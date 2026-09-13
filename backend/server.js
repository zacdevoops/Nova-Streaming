const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const express = require("express");
const cors = require("cors");

const PORT = Number(process.env.PORT || 8787);
const REGION = process.env.NOVA_REGION || "MA";
const YTDLP_TIMEOUT_MS = Number(process.env.YTDLP_TIMEOUT_MS || 18000);
const RESULT_LIMIT = Number(process.env.NOVA_RESULT_LIMIT || 12);

const app = express();
app.use(cors());
app.use(express.json());

const categoryQueries = {
  all: "youtube trending Morocco",
  trending: "youtube trending Morocco",
  music: "music videos trending Morocco",
  podcasts: "popular podcasts full episodes",
  news: "latest Morocco news",
  gaming: "gaming videos trending",
  live: "live music stream"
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
    url: youtubeUrl(item)
  };
}

function normalizeFormats(formats = []) {
  return formats
    .filter((format) => format && (format.vcodec !== "none" || format.acodec !== "none"))
    .slice(-18)
    .map((format) => ({
      id: String(format.format_id || format.format || ""),
      label: format.format_note || format.resolution || format.ext || "format",
      ext: format.ext,
      height: format.height,
      fps: format.fps,
      filesize: format.filesize || format.filesize_approx,
      hasVideo: format.vcodec && format.vcodec !== "none",
      hasAudio: format.acodec && format.acodec !== "none"
    }));
}

async function fetchSearch(query, category = "trending") {
  const data = await runYtDlp([
    "--dump-single-json",
    "--flat-playlist",
    "--no-warnings",
    `ytsearch${RESULT_LIMIT}:${query}`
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
    response.status(503).json({ ok: false, error: "yt-dlp unavailable", detail: error.message });
  }
});

app.get("/api/trending", async (request, response) => {
  const rawCategory = String(request.query.category || "trending").toLowerCase();
  const category = categoryQueries[rawCategory] ? rawCategory : "trending";
  const region = String(request.query.region || REGION).toUpperCase();
  const query = `${categoryQueries[category]} ${region}`;

  try {
    const items = await fetchSearch(query, category === "all" ? "trending" : category);
    response.json({ ok: true, category, region, items });
  } catch (error) {
    response.status(502).json({ ok: false, category, region, error: "Unable to fetch trending metadata", detail: error.message });
  }
});

app.get("/api/search", async (request, response) => {
  const query = String(request.query.q || "").trim();
  if (!query) {
    response.status(400).json({ ok: false, error: "Missing search query" });
    return;
  }

  try {
    const items = await fetchSearch(query, "trending");
    response.json({ ok: true, query, items });
  } catch (error) {
    response.status(502).json({ ok: false, query, error: "Unable to fetch search metadata", detail: error.message });
  }
});

app.get("/api/video/:id", async (request, response) => {
  const id = String(request.params.id || "").trim();
  if (!id) {
    response.status(400).json({ ok: false, error: "Missing video id" });
    return;
  }

  const url = id.startsWith("http") ? id : `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

  try {
    const detail = await runYtDlp(["--dump-single-json", "--no-playlist", "--no-warnings", url], 22000);
    response.json({
      ok: true,
      item: {
        ...normalizeItem(detail, "trending"),
        description: detail.description || "",
        thumbnails: Array.isArray(detail.thumbnails) ? detail.thumbnails.map((thumb) => thumb.url).filter(Boolean) : [],
        formats: normalizeFormats(detail.formats)
      }
    });
  } catch (error) {
    response.status(502).json({ ok: false, id, error: "Unable to fetch video metadata", detail: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`NOVA yt-dlp backend running on http://localhost:${PORT}`);
});
