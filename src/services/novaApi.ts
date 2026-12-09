export type NovaCategory = "all" | "trending" | "music" | "podcasts" | "news" | "gaming" | "live";

export type NovaApiItem = {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration?: string;
  views?: string;
  category: Exclude<NovaCategory, "all">;
  source: "youtube-data-api-v3";
  provider: "youtube";
  url: string;
  description?: string;
};

type ItemsResponse = {
  ok: boolean;
  items?: NovaApiItem[];
  nextPageToken?: string | null;
  error?: string;
};

type VideoResponse = {
  ok: boolean;
  item?: NovaApiItem;
  error?: string;
};

type ApiErrorPayload = { error?: string; code?: string };

export class NovaApiError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = "NovaApiError";
  }
}

export function isYouTubeQuotaError(error: unknown): error is NovaApiError {
  return error instanceof NovaApiError && error.code === "quota";
}

export const NOVA_API_URL = (process.env.EXPO_PUBLIC_API_URL || "http://localhost:8787").replace(/\/+$/, "");
const DEFAULT_TIMEOUT_MS = 12000;

const categoryQueries: Record<NovaCategory, string> = {
  all: "popular videos",
  trending: "trending videos",
  music: "trending music videos",
  podcasts: "popular podcast episodes",
  news: "latest news",
  gaming: "trending gaming videos",
  live: "live streams"
};

async function requestJson<T>(path: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${NOVA_API_URL}${path}`, { signal: controller.signal });
    const body = await response.json() as T & ApiErrorPayload;
    if (!response.ok) throw new NovaApiError(body.error || `Request failed with ${response.status}`, body.code);
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchTrending(category: NovaCategory, region = "MA") {
  const params = new URLSearchParams({ q: categoryQueries[category], category, region, limit: "12" });
  const body = await requestJson<ItemsResponse>(`/api/search?${params.toString()}`);
  return body.items || [];
}

export async function searchVideos(query: string, region = "MA") {
  const params = new URLSearchParams({ q: query, region });
  const body = await requestJson<ItemsResponse>(`/api/search?${params.toString()}`);
  return body.items || [];
}

export async function fetchSuggestions(input: {
  id: string;
  region?: string;
  limit?: number;
  pageToken?: string;
}) {
  const params = new URLSearchParams({ region: input.region || "MA", limit: String(input.limit || 10) });
  if (input.pageToken) params.set("pageToken", input.pageToken);
  const body = await requestJson<ItemsResponse>(`/api/related/${encodeURIComponent(input.id)}?${params.toString()}`);
  return { items: body.items || [], nextPageToken: body.nextPageToken || undefined };
}

export async function fetchVideoDetails(id: string) {
  const body = await requestJson<VideoResponse>(`/api/video/${encodeURIComponent(id)}`);
  if (!body.item) throw new Error(body.error || "Video not found");
  return body.item;
}

export async function checkHealth() {
  return requestJson<{ ok: boolean; service?: string; error?: string }>("/health", 4000);
}
