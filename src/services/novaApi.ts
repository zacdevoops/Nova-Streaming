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
};

export type NovaApiFormat = {
  id: string;
  label: string;
  ext?: string;
  height?: number;
  fps?: number;
  filesize?: number;
  hasVideo?: boolean;
  hasAudio?: boolean;
};

type TrendingResponse = {
  ok: boolean;
  items?: NovaApiItem[];
  error?: string;
};

type VideoResponse = {
  ok: boolean;
  item?: NovaApiItem;
  error?: string;
};

const API_URL = process.env.EXPO_PUBLIC_NOVA_API_URL || "http://localhost:8787";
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

export async function fetchVideoDetails(id: string) {
  const body = await requestJson<VideoResponse>(`/api/video/${encodeURIComponent(id)}`, 11000);
  if (!body.item) throw new Error(body.error || "Video not found");
  return body.item;
}
