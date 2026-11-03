const { execFile } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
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
const DOWNLOAD_ALLOWLIST = new Set(
  String(process.env.NOVA_DOWNLOAD_ALLOWLIST || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))
);

function downloadsAllowed(id) {
  return DOWNLOAD_ALLOWLIST.has(id);
}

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

async function fetchSearch(query, category = "trending", limit = RESULT_LIMIT) {
  const size = Math.min(Math.max(Number(limit) || RESULT_LIMIT, 1), 50);
  const data = await runYtDlp([
    "--dump-single-json",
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
    const detail = await runYtDlp([...YT_PLAYER_DUMP_ARGS, url], 22000);
    response.json({
      ok: true,
      item: {
        ...normalizeItem(detail, "trending"),
        description: detail.description || "",
        thumbnails: Array.isArray(detail.thumbnails) ? detail.thumbnails.map((thumb) => thumb.url).filter(Boolean) : [],
        formats: downloadsAllowed(id)
          ? listDownloadFormats(detail).filter((format) => !format.requiresMerge && ["mp4", "m4a"].includes(format.ext))
          : [],
        downloadsAllowed: downloadsAllowed(id)
      }
    });
  } catch (error) {
    response.status(502).json({ ok: false, id, error: "Unable to fetch video metadata", detail: errorDetail(error) });
  }
});

app.get("/api/download/:id", async (request, response) => {
  const id = youtubeVideoId(String(request.params.id || "").trim());
  const formatId = String(request.query.formatId || "").trim();
  if (!id || !/^[A-Za-z0-9._-]{1,32}$/.test(formatId)) {
    response.status(400).json({ ok: false, error: "A valid video id and format id are required" });
    return;
  }
  if (!downloadsAllowed(id)) {
    response.status(403).json({ ok: false, error: "Downloads are disabled for this item. Only explicitly licensed items can be enabled." });
    return;
  }

  const abort = new AbortController();
  const onResponseClose = () => {
    if (!response.writableEnded) abort.abort();
  };
  response.on("close", onResponseClose);

  try {
    const detail = await runYtDlp([...YT_PLAYER_DUMP_ARGS, watchUrlFromId(id)], 22000);
    const selected = (Array.isArray(detail.formats) ? detail.formats : [])
      .find((format) => String(format.format_id || "") === formatId);
    if (!selected || !selected.url || selected.protocol === "m3u8_native" || selected.protocol === "mhtml") {
      response.status(404).json({ ok: false, error: "The selected format is not directly downloadable" });
      return;
    }

    const hasVideo = hasCodec(selected, "vcodec");
    const hasAudio = hasCodec(selected, "acodec");
    const ext = String(selected.ext || "").toLowerCase();
    if ((!hasAudio && !hasVideo) || (hasVideo && !hasAudio) || !["mp4", "m4a"].includes(ext)) {
      response.status(422).json({ ok: false, error: "This format needs a merge or conversion and is not offered for download" });
      return;
    }

    const upstreamUrl = new URL(selected.url);
    if (upstreamUrl.protocol !== "https:" || !/(^|\.)googlevideo\.com$/.test(upstreamUrl.hostname)) {
      response.status(502).json({ ok: false, error: "The media host is not allowed" });
      return;
    }

    const headers = normalizeStreamHeaders(selected.http_headers || detail.http_headers);
    if (request.headers.range) headers.Range = request.headers.range;
    const upstream = await fetch(upstreamUrl, { headers, redirect: "follow", signal: abort.signal });
    if (!upstream.ok && upstream.status !== 206) {
      response.status(upstream.status === 403 ? 502 : upstream.status).json({ ok: false, error: "Upstream download failed" });
      return;
    }

    response.status(upstream.status);
    response.setHeader("Content-Type", ext === "m4a" ? "audio/mp4" : "video/mp4");
    response.setHeader("Content-Disposition", `attachment; filename="${id}.${ext}"`);
    response.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    for (const header of ["content-length", "content-range"]) {
      const value = upstream.headers.get(header);
      if (value) response.setHeader(header, value);
    }
    response.setHeader("Cache-Control", "no-store");
    if (!upstream.body) response.end();
    else Readable.fromWeb(upstream.body).pipe(response);
  } catch (error) {
    if (!response.headersSent) {
      response.status(isTimeoutError(error) ? 504 : 502).json({
        ok: false,
        error: "Unable to prepare this download",
        detail: errorDetail(error)
      });
    }
  } finally {
    response.off("close", onResponseClose);
  }
});

const PLAYBACK_CACHE_TTL_MS = 8 * 60 * 1000;
const playbackCache = new Map();

function isHttpUrl(value) {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function hasCodec(format, key) {
  return Boolean(format && format[key] && format[key] !== "none");
}

function filesizeLabel(bytes) {
  const value = Number(bytes);
  if (!value || Number.isNaN(value)) return undefined;
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} GB`;
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)} MB`;
  if (value >= 1_000) return `${Math.round(value / 1000)} KB`;
  return `${value} B`;
}

const YT_PLAYER_DUMP_ARGS = [
  "--dump-single-json",
  "--no-playlist",
  "--no-warnings",
  "--ignore-no-formats-error",
  "--extractor-args",
  "youtube:player_client=tv_embedded"
];

const YT_PLAYBACK_DUMP_ARGS = [
  "--dump-single-json",
  "--no-playlist",
  "--no-warnings",
  "--ignore-no-formats-error",
  "--extractor-args",
  "youtube:player_client=android,mweb"
];

function formatHeight(format) {
  const direct = Number(format && format.height);
  if (direct) return direct;
  const text = `${(format && format.resolution) || ""} ${(format && format.format_note) || ""} ${(format && format.format) || ""}`;
  if (/2160|4k/i.test(text)) return 2160;
  if (/1440|2k/i.test(text)) return 1440;
  const match = text.match(/(\d{3,4})\s*[pP]|(\d{3,4})\s*x\s*(\d{3,4})/);
  if (match && match[1]) return Number(match[1]);
  if (match && match[3]) return Number(match[3]);
  return 0;
}

function videoQualityLabel(height) {
  const value = Number(height) || 0;
  if (value >= 2160) return "4K";
  if (value >= 1440) return "1440p";
  if (value >= 1080) return "1080p";
  if (value >= 720) return "720p";
  if (value >= 480) return "480p";
  if (value >= 240) return "360p";
  return null;
}

function rawDownloadFormats(detail) {
  const formats = [];
  if (Array.isArray(detail && detail.requested_formats)) formats.push(...detail.requested_formats);
  if (Array.isArray(detail && detail.formats)) formats.push(...detail.formats);
  return formats;
}

function listDownloadFormats(detail) {
  return normalizeDownloadFormats(rawDownloadFormats(detail));
}

function pickBestByKey(list, key) {
  const buckets = new Map();
  for (const item of list) {
    const current = buckets.get(item[key]);
    if (!current || item.score > current.score || (item.score === current.score && (item.filesize || 0) > (current.filesize || 0))) {
      buckets.set(item[key], item);
    }
  }
  return [...buckets.values()];
}

function normalizeDownloadFormats(formats = []) {
  const videos = [];
  const audios = [];

  for (const format of formats) {
    if (!format) continue;
    const protocol = String(format.protocol || "https").toLowerCase();
    if (protocol.includes("mhtml") || protocol.includes("m3u8") || protocol.includes("hls")) continue;

    const hasVideo = hasCodec(format, "vcodec");
    const hasAudio = hasCodec(format, "acodec");
    const size = format.filesize || format.filesize_approx;
    const formatId = String(format.format_id || format.format || "");

    if (hasVideo) {
      const qualityLabel = videoQualityLabel(formatHeight(format));
      if (!qualityLabel) continue;
      const ext = format.ext === "webm" ? "webm" : "mp4";
      videos.push({
        formatId: formatId || qualityLabel,
        type: "video",
        quality: qualityLabel,
        qualityLabel,
        ext,
        height: formatHeight(format) || format.height,
        filesize: size,
        filesizeLabel: filesizeLabel(size),
        hasAudio,
        hasVideo: true,
        requiresMerge: !hasAudio,
        score: (hasAudio ? 30 : 0) + (ext === "mp4" ? 20 : 0) + Math.min(formatHeight(format) || 0, 2160) / 100
      });
      continue;
    }

    if (hasAudio) {
      const ext = format.ext === "mp3" ? "mp3" : format.ext === "webm" ? "webm" : "m4a";
      const qualityLabel = ext === "mp3" ? "MP3" : "M4A";
      audios.push({
        formatId: formatId || qualityLabel,
        type: "audio",
        quality: qualityLabel,
        qualityLabel,
        ext: ext === "webm" ? "m4a" : ext,
        filesize: size,
        filesizeLabel: filesizeLabel(size),
        hasAudio: true,
        hasVideo: false,
        requiresMerge: false,
        score: (format.ext === "m4a" || format.ext === "mp4" ? 40 : 8) + (Number(format.abr) || 0)
      });
    }
  }

  const bestAudio = [...audios].sort((left, right) => right.score - left.score)[0] || null;
  const qualityRank = { "4K": 0, "1440p": 1, "1080p": 2, "720p": 3, "480p": 4, "360p": 5 };
  const videoPicks = pickBestByKey(videos, "qualityLabel").sort((left, right) => qualityRank[left.qualityLabel] - qualityRank[right.qualityLabel]);
  const audioPicks = pickBestByKey(audios, "qualityLabel").sort((left, right) => (left.qualityLabel === "M4A" ? 0 : 1) - (right.qualityLabel === "M4A" ? 0 : 1));

  return [...videoPicks, ...audioPicks].map((item) => {
    const { score, ...rest } = item;
    if (rest.type === "video" && rest.requiresMerge && bestAudio) {
      rest.audioFormatId = bestAudio.formatId;
    }
    return rest;
  });
}

function isTimeoutError(error) {
  return /timeout|timed out|killed|aborted/i.test(String(error && error.message));
}

function isNotFoundError(error) {
  return /unavailable|private video|not found|does not exist|removed|404/i.test(String(error && error.message));
}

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

function headerKey(headers, name) {
  return Object.keys(headers).find((key) => key.toLowerCase() === name.toLowerCase());
}

function normalizeStreamHeaders(raw) {
  const headers = {};
  if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw)) {
      if (value == null || value === "") continue;
      const name = String(key);
      if (/^sec-fetch|^accept-encoding$/i.test(name)) continue;
      headers[name] = String(value);
    }
  }
  headers.Accept = "*/*";
  if (!headerKey(headers, "Referer")) headers.Referer = "https://www.youtube.com/";
  if (!headerKey(headers, "Origin")) headers.Origin = "https://www.youtube.com";
  return headers;
}

function mimeFor(ext, streamType) {
  const kind = ext || "mp4";
  if (streamType === "audio") {
    if (kind === "webm") return "audio/webm";
    if (kind === "mp3") return "audio/mpeg";
    return "audio/mp4";
  }
  if (kind === "webm") return "video/webm";
  if (kind === "3gp") return "video/3gpp";
  return "video/mp4";
}

function protocolOf(format) {
  return String(format.protocol || "https").toLowerCase();
}

function isCombinedFriendly(format) {
  const protocol = protocolOf(format);
  if (protocol.includes("dash") || protocol.includes("mhtml") || protocol.includes("m3u8") || protocol.includes("hls")) {
    return false;
  }
  return protocol.includes("http");
}

function collectFormats(detail) {
  const seen = new Set();
  const formats = [];

  const push = (format) => {
    if (!format || !isHttpUrl(format.url) || seen.has(format.url)) return;
    seen.add(format.url);
    formats.push(format);
  };

  if (Array.isArray(detail.requested_formats)) {
    for (const format of detail.requested_formats) push(format);
  }
  if (Array.isArray(detail.formats)) {
    for (const format of detail.formats) push(format);
  }
  if (isHttpUrl(detail.url)) {
    push({
      url: detail.url,
      ext: detail.ext,
      vcodec: detail.vcodec,
      acodec: detail.acodec,
      height: detail.height,
      protocol: detail.protocol || "https",
      http_headers: detail.http_headers
    });
  }

  return formats;
}

function scoreCombined(format) {
  let score = 0;
  const protocol = protocolOf(format);
  if (protocol === "https" || protocol.startsWith("https")) score += 50;
  if (format.ext === "mp4" || format.container === "mp4") score += 40;
  const height = Number(format.height) || 0;
  if (height > 0 && height <= 1080) score += Math.min(height, 720) / 10;
  if (height > 1080) score -= 30;
  return score;
}

function scoreAudio(format) {
  const rank = format.ext === "m4a" ? 3 : format.ext === "mp4" ? 2 : format.ext === "webm" ? 1 : 0;
  return rank * 100 + (Number(format.abr) || 0);
}

function pickAudioStream(detail) {
  const formats = collectFormats(detail);
  const audioOnly = formats
    .filter((format) => hasCodec(format, "acodec") && !hasCodec(format, "vcodec"))
    .sort((left, right) => scoreAudio(right) - scoreAudio(left));
  const combined = formats
    .filter((format) => hasCodec(format, "acodec") && hasCodec(format, "vcodec") && isCombinedFriendly(format))
    .sort((left, right) => scoreCombined(right) - scoreCombined(left));
  const chosen = audioOnly[0] || combined[0] || null;
  if (!chosen || !chosen.url) return null;
  return {
    streamUrl: chosen.url,
    streamType: "audio",
    kind: "audio",
    ext: chosen.ext || "m4a",
    mimeType: mimeFor(chosen.ext || "m4a", "audio"),
    headers: normalizeStreamHeaders(chosen.http_headers || detail.http_headers)
  };
}

function pickPlaybackStream(detail) {
  const candidates = collectFormats(detail).filter(isCombinedFriendly);

  const combinedMp4 = candidates
    .filter((format) => hasCodec(format, "vcodec") && hasCodec(format, "acodec") && (format.ext === "mp4" || format.container === "mp4") && (format.height == null || format.height <= 1080))
    .sort((left, right) => scoreCombined(right) - scoreCombined(left));

  const combinedAny = candidates
    .filter((format) => hasCodec(format, "vcodec") && hasCodec(format, "acodec") && (format.height == null || format.height <= 1080))
    .sort((left, right) => scoreCombined(right) - scoreCombined(left));

  const combinedHigh = candidates
    .filter((format) => hasCodec(format, "vcodec") && hasCodec(format, "acodec"))
    .sort((left, right) => scoreCombined(right) - scoreCombined(left));

  const audioOnly = candidates
    .filter((format) => hasCodec(format, "acodec") && !hasCodec(format, "vcodec"))
    .sort((left, right) => scoreAudio(right) - scoreAudio(left));

  const chosen = combinedMp4[0] || combinedAny[0] || combinedHigh[0] || audioOnly[0] || null;
  const streamUrl = (chosen && chosen.url) || "";
  if (!streamUrl) return null;

  const streamType = chosen && hasCodec(chosen, "vcodec") ? "video" : "audio";
  const ext = (chosen && chosen.ext) || detail.ext || "mp4";
  return {
    streamUrl,
    streamType,
    kind: streamType,
    ext,
    mimeType: mimeFor(ext, streamType),
    headers: normalizeStreamHeaders((chosen && chosen.http_headers) || detail.http_headers)
  };
}

function sendPlaybackError(response, id, error) {
  if (error && error.code === "NO_STREAM") {
    response.status(404).json({ ok: false, id, error: "No playable stream found" });
    return;
  }
  if (isTimeoutError(error)) {
    response.status(504).json({ ok: false, id, error: "Playback resolve timed out", detail: errorDetail(error) });
    return;
  }
  if (isNotFoundError(error)) {
    response.status(404).json({ ok: false, id, error: "Video not found", detail: errorDetail(error) });
    return;
  }
  response.status(502).json({ ok: false, id, error: "Unable to resolve playback", detail: errorDetail(error) });
}

function buildPlaybackPayload(item, stream, formats) {
  return {
    id: item.id,
    title: item.title,
    channel: item.channel,
    thumbnail: item.thumbnail,
    duration: item.duration,
    streamUrl: stream.streamUrl,
    streamType: stream.streamType,
    kind: stream.streamType,
    mimeType: stream.mimeType,
    ext: stream.ext,
    sourceUrl: item.url,
    url: item.url,
    headers: stream.headers,
    formats
  };
}

async function resolvePlayback(id, mode = "video") {
  const cacheKey = `${id}:${mode}`;
  const cached = playbackCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.playback;

  const watchUrl = watchUrlFromId(id);
  const [playDetail, formatDetail] = await Promise.all([
    runYtDlp([...YT_PLAYBACK_DUMP_ARGS, watchUrl], 22000),
    runYtDlp([...YT_PLAYER_DUMP_ARGS, watchUrl], 22000).catch(() => null)
  ]);

  const formats = listDownloadFormats(formatDetail || playDetail);
  const item = normalizeItem(playDetail, "trending");
  const videoStream = pickPlaybackStream(playDetail);
  const audioStream = pickAudioStream(playDetail) || (videoStream
    ? { ...videoStream, streamType: "audio", kind: "audio", mimeType: mimeFor(videoStream.ext, "audio") }
    : null);
  const stream = mode === "audio" ? audioStream : videoStream;
  if (!stream) {
    const error = new Error(mode === "audio" ? "Audio playback is not available for this video." : "No playable stream found");
    error.code = "NO_STREAM";
    throw error;
  }

  const expires = Date.now() + PLAYBACK_CACHE_TTL_MS;
  if (videoStream) {
    const videoPlayback = buildPlaybackPayload(item, videoStream, formats);
    playbackCache.set(`${id}:video`, { expires, playback: videoPlayback });
    if (item.id !== id) playbackCache.set(`${item.id}:video`, { expires, playback: videoPlayback });
  }
  if (audioStream) {
    const audioPlayback = buildPlaybackPayload(item, audioStream, formats);
    playbackCache.set(`${id}:audio`, { expires, playback: audioPlayback });
    if (item.id !== id) playbackCache.set(`${item.id}:audio`, { expires, playback: audioPlayback });
  }

  return mode === "audio"
    ? buildPlaybackPayload(item, audioStream, formats)
    : buildPlaybackPayload(item, videoStream, formats);
}

app.get("/api/playback/:id", extractorRateLimit, async (request, response) => {
  const id = youtubeVideoId(String(request.params.id || "").trim());
  if (!id) {
    response.status(400).json({ ok: false, error: "A valid YouTube video id is required" });
    return;
  }

  const mode = String(request.query.mode || "video").toLowerCase() === "audio" ? "audio" : "video";

  try {
    const playback = await resolvePlayback(id, mode);
    response.json({ ok: true, playback });
  } catch (error) {
    sendPlaybackError(response, id, error);
  }
});

app.get("/api/stream/:id", async (request, response) => {
  const id = youtubeVideoId(String(request.params.id || "").trim());
  if (!id) {
    response.status(400).json({ ok: false, error: "A valid YouTube video id is required" });
    return;
  }

  const abort = new AbortController();
  const onClose = () => abort.abort();
  request.on("close", onClose);

  try {
    const mode = String(request.query.mode || "video").toLowerCase() === "audio" ? "audio" : "video";
    const playback = await resolvePlayback(id, mode);
    const headers = { ...playback.headers };
    if (request.headers.range) headers.Range = request.headers.range;

    const connectTimer = setTimeout(() => abort.abort(), 15000);
    const upstream = await fetch(playback.streamUrl, {
      headers,
      redirect: "follow",
      signal: abort.signal
    });
    clearTimeout(connectTimer);

    if (!upstream.ok && upstream.status !== 206) {
      response.status(upstream.status === 403 ? 502 : upstream.status).json({
        ok: false,
        id,
        error: "Upstream stream failed",
        detail: `Upstream returned ${upstream.status}`
      });
      return;
    }

    response.status(upstream.status);
    response.setHeader("Content-Type", upstream.headers.get("content-type") || playback.mimeType || "application/octet-stream");
    response.setHeader("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) response.setHeader("Content-Length", contentLength);
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) response.setHeader("Content-Range", contentRange);
    response.setHeader("Cache-Control", "no-store");

    if (!upstream.body) {
      response.end();
      return;
    }

    Readable.fromWeb(upstream.body).pipe(response);
  } catch (error) {
    if (response.headersSent) return;
    sendPlaybackError(response, id, error);
  } finally {
    request.off("close", onClose);
  }
});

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
