export type NovaCategory = "all" | "trending" | "music" | "podcasts" | "news" | "gaming" | "live";

export type NovaApiItem = {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration?: string;
  views?: string;
  category: Exclude<NovaCategory, "all">;
  source: "yt-dlp";
  url: string;
  description?: string;
  thumbnails?: string[];
  formats?: NovaApiFormat[];
  downloadsAllowed?: boolean;
};

export type NovaDownloadQuality = "4K" | "1440p" | "1080p" | "720p" | "480p" | "360p" | "MP3" | "M4A";

export type NovaDownloadFormat = {
  formatId: string;
  type: "video" | "audio";
  quality: NovaDownloadQuality;
  qualityLabel?: NovaDownloadQuality;
  ext: "mp4" | "webm" | "mp3" | "m4a";
  height?: number;
  filesize?: number;
  filesizeLabel?: string;
  hasAudio?: boolean;
  hasVideo?: boolean;
  requiresMerge?: boolean;
  audioFormatId?: string;
};

export type NovaApiFormat = NovaDownloadFormat;

type TrendingResponse = {
  ok: boolean;
  items?: NovaApiItem[];
  hasMore?: boolean;
  error?: string;
};

type VideoResponse = {
  ok: boolean;
  item?: NovaApiItem;
  error?: string;
};

export type NovaPlayback = {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration?: string;
  url?: string;
  sourceUrl?: string;
  streamUrl: string;
  streamType: "video" | "audio";
  kind?: "video" | "audio";
  ext?: string;
  mimeType?: string;
  headers?: Record<string, string>;
  formats?: NovaDownloadFormat[];
};

type PlaybackResponse = {
  ok: boolean;
  playback?: NovaPlayback;
  error?: string;
};

export const NOVA_API_URL = process.env.EXPO_PUBLIC_NOVA_API_URL || "http://localhost:8787";
const API_URL = NOVA_API_URL;
const DEFAULT_TIMEOUT_MS = 9000;

async function requestJson<T>(path: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_URL}${path}`, { signal: controller.signal });
    const body = (await response.json()) as T & { error?: string; detail?: string };
    if (!response.ok) {
      throw new Error(body.detail || body.error || `Request failed with ${response.status}`);
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTrending(category: NovaCategory, region = "MA") {
  const params = new URLSearchParams({ category, region });
  const body = await requestJson<TrendingResponse>(`/api/trending?${params.toString()}`);
  return body.items || [];
}

export async function searchVideos(query: string) {
  const params = new URLSearchParams({ q: query });
  const body = await requestJson<TrendingResponse>(`/api/search?${params.toString()}`);
  return body.items || [];
}

export async function fetchSuggestions(input: {
  id?: string;
  channel?: string;
  category?: NovaCategory;
  region?: string;
  limit?: number;
  offset?: number;
}) {
  const params = new URLSearchParams();
  if (input.id) params.set("id", input.id);
  if (input.channel) params.set("channel", input.channel);
  if (input.category) params.set("category", input.category);
  params.set("region", input.region || "MA");
  params.set("limit", String(input.limit || 10));
  params.set("offset", String(input.offset || 0));
  const body = await requestJson<TrendingResponse>(`/api/suggestions?${params.toString()}`, 22000);
  return {
    items: body.items || [],
    hasMore: Boolean(body.hasMore)
  };
}

export async function fetchVideoDetails(id: string) {
  const body = await requestJson<VideoResponse>(`/api/video/${encodeURIComponent(id)}`, 22000);
  if (!body.item) throw new Error(body.error || "Video not found");
  return body.item;
}

export async function getPlayback(id: string, options?: { mode?: "video" | "audio" }) {
  const mode = options?.mode === "audio" ? "audio" : "video";
  const suffix = mode === "audio" ? "?mode=audio" : "";
  const body = await requestJson<PlaybackResponse>(`/api/playback/${encodeURIComponent(id)}${suffix}`, 22000);
  if (!body.playback?.streamUrl) throw new Error(body.error || "No playable stream found");
  const streamType = body.playback.streamType || body.playback.kind || mode;
  return {
    ...body.playback,
    streamType,
    sourceUrl: body.playback.sourceUrl || body.playback.url
  };
}

export function getAudioPlayback(id: string) {
  return getPlayback(id, { mode: "audio" });
}

export function getStreamProxyUrl(id: string, options?: { mode?: "video" | "audio" }) {
  const suffix = options?.mode === "audio" ? "?mode=audio" : "";
  return `${API_URL}/api/stream/${encodeURIComponent(id)}${suffix}`;
}

export function getDownloadUrl(id: string, formatId: string) {
  const params = new URLSearchParams({ formatId });
  return `${API_URL}/api/download/${encodeURIComponent(id)}?${params.toString()}`;
}

export async function checkHealth() {
  return requestJson<{ ok: boolean; backend?: string; ytDlp?: string; error?: string }>("/health", 4000);
}
