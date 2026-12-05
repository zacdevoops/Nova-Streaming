const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

function loadEnvFile() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();
    if (process.env[key] == null) process.env[key] = value;
  }
}

loadEnvFile();

function readPositiveIntegerEnv(name, fallback) {
  const rawValue = process.env[name];
  if (!rawValue) return fallback;

  const parsed = Number(rawValue);
  if (Number.isInteger(parsed) && parsed > 0) return parsed;

  console.warn(`Invalid ${name} value "${rawValue}". Falling back to ${fallback}.`);
  return fallback;
}

const PORT = readPositiveIntegerEnv("PORT", 8787);
const REGION = process.env.NOVA_REGION || "MA";
const YTDLP_TIMEOUT_MS = readPositiveIntegerEnv("YTDLP_TIMEOUT_MS", 18000);
const RESULT_LIMIT = readPositiveIntegerEnv("NOVA_RESULT_LIMIT", 24);
function errorDetail(error) {
  return process.env.NODE_ENV === "production" ? undefined : error.message;
}

const app = express();
app.set("trust proxy", 1);
const allowedOrigins = new Set(
  String(process.env.NOVA_ALLOWED_ORIGINS || "http://localhost:8081,http://localhost:19006")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin));
  }
}));
app.use(helmet());
app.use(express.json({ limit: "32kb" }));
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: "draft-8",
  legacyHeaders: false
}));
const extractorRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { ok: false, error: "Too many metadata requests. Try again shortly." }
});

const categoryQueries = {
  all: "youtube trending",
  trending: "youtube trending",
  music: "music videos trending",
  podcasts: "popular podcasts full episodes",
  news: "latest news",
  gaming: "gaming videos trending",
  live: "live stream"
};

function runYtDlp(args, timeoutMs = YTDLP_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const child = execFile("yt-dlp", args, { timeout: timeoutMs, maxBuffer: 1024 * 1024 * 12 }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error((stderr || error.message || "yt-dlp failed").trim()));
        return;
      }

      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error("yt-dlp returned invalid JSON"));
      }
    });

    child.on("error", (error) => reject(error));
  });
}

function formatDuration(seconds) {
  if (!seconds || Number.isNaN(Number(seconds))) return undefined;
  const total = Number(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatViews(count) {
  const value = Number(count);
  if (!value || Number.isNaN(value)) return undefined;
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B views`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M views`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K views`;
  return `${value} views`;
}

function bestThumbnail(item) {
  if (item.thumbnail) return item.thumbnail;
  if (!Array.isArray(item.thumbnails) || item.thumbnails.length === 0) return "";
  const sorted = [...item.thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0));
  return sorted.find((thumb) => thumb.url)?.url || "";
}

function youtubeUrl(item) {
  if (item.webpage_url) return item.webpage_url;
  if (item.url && String(item.url).startsWith("http")) return item.url;
  if (item.id) return `https://www.youtube.com/watch?v=${item.id}`;
  return "";
}

function normalizeItem(item, category) {
  return {
    id: String(item.id || item.url || item.title || randomUUID()),
    title: item.title || "Untitled video",
    channel: item.channel || item.uploader || item.creator || "YouTube",
    thumbnail: bestThumbnail(item),
    duration: formatDuration(item.duration) || item.duration_string,
    views: formatViews(item.view_count) || item.view_count_text,
    category,
    source: "yt-dlp",
    provider: "youtube",
    url: youtubeUrl(item)
  };
}

const YT_METADATA_ARGS = [
  "--dump-single-json",
  "--skip-download",
  "--no-playlist",
  "--no-warnings",
  "--ignore-no-formats-error",
  "--extractor-args",
  "youtube:player_client=tv_embedded"
];

async function fetchSearch(query, category = "trending", limit = RESULT_LIMIT) {
  const size = Math.min(Math.max(Number(limit) || RESULT_LIMIT, 1), 50);
  const data = await runYtDlp([
    "--dump-single-json",
    "--skip-download",
    "--flat-playlist",
    "--no-warnings",
    `ytsearch${size}:${query}`
  ]);
  const entries = Array.isArray(data.entries) ? data.entries : [];
  return entries.map((entry) => normalizeItem(entry, category));
}

app.get("/health", async (_request, response) => {
  try {
    const version = await new Promise((resolve, reject) => {
      execFile("yt-dlp", ["--version"], { timeout: 4000 }, (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout.trim());
      });
    });

    response.json({ ok: true, backend: "nova-yt-dlp", ytDlp: version, region: REGION });
  } catch (error) {
    response.status(503).json({ ok: false, error: "yt-dlp unavailable", detail: errorDetail(error) });
  }
});

app.get("/api/trending", extractorRateLimit, async (request, response) => {
  const rawCategory = String(request.query.category || "trending").toLowerCase();
  const category = categoryQueries[rawCategory] ? rawCategory : "trending";
  const region = String(request.query.region || REGION).toUpperCase();
  if (!/^[A-Z]{2}$/.test(region)) {
    response.status(400).json({ ok: false, error: "Region must be a two-letter country code" });
    return;
  }
  const query = `${categoryQueries[category]} ${region}`;

  try {
    const items = await fetchSearch(query, category === "all" ? "trending" : category);
    response.json({ ok: true, category, region, items });
  } catch (error) {
    response.status(502).json({ ok: false, category, region, error: "Unable to fetch trending metadata", detail: errorDetail(error) });
  }
});

app.get("/api/search", extractorRateLimit, async (request, response) => {
  const query = String(request.query.q || "").trim();
  if (!query || query.length > 200 || /[\u0000-\u001f]/.test(query)) {
    response.status(400).json({ ok: false, error: "Search query must contain 1 to 200 printable characters" });
    return;
  }

  try {
    const items = await fetchSearch(query, "trending");
    response.json({ ok: true, query, items });
  } catch (error) {
    response.status(502).json({ ok: false, query, error: "Unable to fetch search metadata", detail: errorDetail(error) });
  }
});

app.get("/api/video/:id", extractorRateLimit, async (request, response) => {
  const id = youtubeVideoId(String(request.params.id || "").trim());
  if (!id) {
    response.status(400).json({ ok: false, error: "A valid YouTube video id or URL is required" });
    return;
  }

  const url = watchUrlFromId(id);

  try {
    const detail = await runYtDlp([...YT_METADATA_ARGS, url], 22000);
    response.json({
      ok: true,
      item: {
        ...normalizeItem(detail, "trending"),
        description: detail.description || "",
        thumbnails: Array.isArray(detail.thumbnails) ? detail.thumbnails.map((thumb) => thumb.url).filter(Boolean) : []
      }
    });
  } catch (error) {
    response.status(502).json({ ok: false, id, error: "Unable to fetch video metadata", detail: errorDetail(error) });
  }
});

function watchUrlFromId(id) {
  const videoId = youtubeVideoId(id);
  if (!videoId) throw new Error("Invalid YouTube video id");
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

function youtubeVideoId(value) {
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)) {
      const id = parsed.searchParams.get("v");
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (["youtu.be", "www.youtu.be"].includes(host)) {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}


const SUGGESTION_CACHE_TTL_MS = 8 * 60 * 1000;
const suggestionCache = new Map();

function suggestionQueries(channel, category, region) {
  const mapped = categoryQueries[category] || categoryQueries.trending;
  const queries = [];
  if (channel) queries.push(channel, `${channel} videos`);
  queries.push(`${mapped} ${region}`, `youtube trending ${region}`);
  return [...new Set(queries.filter(Boolean))];
}

async function ensureSuggestionPool(id, channel, category, region, needed) {
  const key = `${id}|${channel}|${category}|${region}`;
  const cached = suggestionCache.get(key);
  const entry = cached && cached.expires > Date.now()
    ? cached
    : { items: [], seen: new Set(), stage: 0, exhausted: false, expires: Date.now() + SUGGESTION_CACHE_TTL_MS };
  if (!cached || cached.expires <= Date.now()) suggestionCache.set(key, entry);

  const queries = suggestionQueries(channel, category, region);
  while (entry.items.length < needed && !entry.exhausted) {
    const query = queries[entry.stage];
    entry.stage += 1;
    if (!query) {
      entry.exhausted = true;
      break;
    }
    try {
      const found = await fetchSearch(query, category, 24);
      for (const item of found) {
        if (!item.id || item.id === id || entry.seen.has(item.id)) continue;
        entry.seen.add(item.id);
        entry.items.push(item);
      }
    } catch {
      // Try the next query variant.
    }
    if (entry.stage >= queries.length) entry.exhausted = true;
  }

  return entry;
}

app.get("/api/suggestions", extractorRateLimit, async (request, response) => {
  const id = String(request.query.id || "").trim();
  const channel = String(request.query.channel || "").trim();
  const rawCategory = String(request.query.category || "trending").toLowerCase();
  const category = categoryQueries[rawCategory] ? rawCategory : "trending";
  const region = String(request.query.region || REGION).toUpperCase();
  const mappedCategory = category === "all" ? "trending" : category;
  const limit = Math.min(Math.max(Number(request.query.limit) || 10, 1), 24);
  const offset = Math.max(Number(request.query.offset) || 0, 0);

  try {
    const pool = await ensureSuggestionPool(id, channel, mappedCategory, region, offset + limit);
    const items = pool.items.slice(offset, offset + limit);
    response.json({
      ok: true,
      id,
      channel,
      category: mappedCategory,
      region,
      limit,
      offset,
      hasMore: offset + items.length < pool.items.length || !pool.exhausted,
      items
    });
  } catch (error) {
    response.status(502).json({ ok: false, error: "Unable to fetch suggestions", detail: errorDetail(error) });
  }
});

app.listen(PORT, () => {
  console.log(`NOVA yt-dlp backend listening on port ${PORT}`);
});
