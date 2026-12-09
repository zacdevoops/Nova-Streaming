interface Env {
  YOUTUBE_API_KEY: string;
  NOVA_CACHE: KVNamespace;
  RATE_LIMITER: RateLimit;
}

interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options: { expirationTtl: number }): Promise<void>;
}

interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

type Category = "all" | "trending" | "music" | "podcasts" | "news" | "gaming" | "live";

interface ApiVideo {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration?: string;
  views?: string;
  category: Exclude<Category, "all">;
  source: "youtube-data-api-v3";
  provider: "youtube";
  url: string;
  description?: string;
}

interface YoutubeVideo {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: Record<string, { url?: string }>;
    liveBroadcastContent?: string;
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string };
}

interface YoutubeResponse<T> {
  items?: T[];
  nextPageToken?: string;
  error?: { message?: string; errors?: Array<{ reason?: string }> };
}

const API_ROOT = "https://www.googleapis.com/youtube/v3";
const CATEGORIES = new Set<Category>(["all", "trending", "music", "podcasts", "news", "gaming", "live"]);
const CATEGORY_QUERIES: Record<Category, string> = {
  all: "popular videos",
  trending: "trending videos",
  music: "trending music videos",
  podcasts: "popular podcast episodes",
  news: "latest news",
  gaming: "trending gaming videos",
  live: "live streams"
};

class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

function json(data: unknown, status = 200, extraHeaders: HeadersInit = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders
    }
  });
}

const LEGAL_PAGE_STYLE = `
  :root { color-scheme: dark; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #0e0d0b; color: #f4efe6; font-size: 16px; line-height: 1.65; }
  main { width: min(100% - 32px, 760px); margin: 0 auto; padding: 32px 0 56px; }
  header { margin-bottom: 28px; padding-bottom: 20px; border-bottom: 1px solid #302a22; }
  .brand { margin: 0 0 8px; color: #d6a24a; font-size: 13px; font-weight: 700; letter-spacing: .18em; }
  h1 { margin: 0; font-size: clamp(28px, 8vw, 38px); line-height: 1.15; }
  section { margin: 0 0 28px; padding: 20px; border: 1px solid #302a22; border-radius: 18px; background: #1a1814; }
  section + section { margin-top: 18px; }
  h2 { margin: 0 0 12px; color: #f0c978; font-size: 21px; line-height: 1.3; }
  p { margin: 0 0 12px; }
  p:last-child { margin-bottom: 0; }
  a { color: #f0c978; text-underline-offset: 3px; overflow-wrap: anywhere; }
  footer { display: flex; flex-wrap: wrap; gap: 8px 20px; padding: 4px 4px 0; }
  @media (max-width: 420px) { main { width: min(100% - 24px, 760px); padding-top: 24px; } section { padding: 16px; } }
`;

const LEGAL_PAGE_CONTENT: Record<"privacy" | "terms", { title: string; french: string; english: string }> = {
  privacy: {
    title: "Politique de confidentialité · Privacy Policy",
    french: `<h2>Français</h2>
      <p>NOVA est une application de lecture de vidéos et de podcasts. Elle utilise les services API YouTube. Pour en savoir plus, consultez la <a href="https://policies.google.com/privacy" rel="noopener noreferrer">politique de confidentialité de Google</a> et les <a href="https://www.youtube.com/t/terms" rel="noopener noreferrer">conditions d’utilisation de YouTube</a>.</p>
      <p>Aucun compte n’est nécessaire pour utiliser NOVA. NOVA ne vend pas vos données personnelles. Vos favoris et votre historique restent stockés sur votre appareil.</p>
      <p>Le serveur peut journaliser temporairement votre adresse IP afin de limiter les abus et protéger le service.</p>
      <p>Contact : <a href="mailto:ADRESSE">zacdevoops@gmail.com</a></p>`,
    english: `<h2>English</h2>
      <p>NOVA is an app for playing videos and podcasts. It uses YouTube API Services. For more information, see Google's <a href="https://policies.google.com/privacy" rel="noopener noreferrer">Privacy Policy</a> and YouTube's <a href="https://www.youtube.com/t/terms" rel="noopener noreferrer">Terms of Service</a>.</p>
      <p>No account is required to use NOVA. NOVA does not sell personal data. Your favorites and viewing history remain stored on your device.</p>
      <p>The server may temporarily log your IP address to limit abuse and protect the service.</p>
      <p>Contact: <a href="mailto:ADRESSE">zacdevoops@gmail.com</a></p>`
  },
  terms: {
    title: "Conditions d’utilisation · Terms of Service",
    french: `<h2>Français</h2>
      <p>NOVA est destinée à un usage personnel.</p>
      <p>Les contenus sont fournis par YouTube et par des flux RSS. Les éditeurs de ces contenus en sont responsables.</p>
      <p>NOVA ne garantit pas la disponibilité, la continuité ni le maintien d’un contenu ou d’un flux.</p>`,
    english: `<h2>English</h2>
      <p>NOVA is intended for personal use.</p>
      <p>Content is provided by YouTube and RSS feeds. The publishers of that content are responsible for it.</p>
      <p>NOVA does not guarantee the availability, continuity, or continued presence of any content or feed.</p>`
  }
};

function legalPage(pathname: "/privacy" | "/terms") {
  const page = LEGAL_PAGE_CONTENT[pathname.slice(1) as "privacy" | "terms"];
  const html = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0e0d0b">
    <title>${page.title}</title>
    <style>${LEGAL_PAGE_STYLE}</style>
  </head>
  <body>
    <main>
      <header><p class="brand">NOVA</p><h1>${page.title}</h1></header>
      <section lang="fr">${page.french}</section>
      <section lang="en">${page.english}</section>
      <footer><a href="/privacy">Confidentialité · Privacy</a><a href="/terms">Conditions · Terms</a></footer>
    </main>
  </body>
</html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cache-control": "public, max-age=3600"
    }
  });
}

function withCacheHeaders(response: Response, result: "HIT" | "MISS") {
  const headers = new Headers(response.headers);
  headers.set("x-nova-cache", result);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function cacheKey(request: Request) {
  const url = new URL(request.url);
  const params = [...url.searchParams.entries()].sort(([keyA, valueA], [keyB, valueB]) => (
    keyA.localeCompare(keyB) || valueA.localeCompare(valueB)
  ));
  const query = new URLSearchParams();
  for (const [key, value] of params) query.append(key, value);
  const canonical = `${url.pathname}${params.length ? `?${query.toString()}` : ""}`;
  if (new TextEncoder().encode(canonical).length <= 512) return canonical;

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${url.pathname}:sha256:${hex}`;
}

async function cachedJson(env: Env, request: Request, ttlSeconds: number, build: () => Promise<unknown>): Promise<Response> {
  const key = await cacheKey(request);
  try {
    const cached = await env.NOVA_CACHE.get(key);
    if (cached) return withCacheHeaders(json(JSON.parse(cached)), "HIT");
  } catch (error) {
    console.warn("NOVA KV cache read failed; fetching fresh data.", error);
  }

  const payload = await build();
  try {
    await env.NOVA_CACHE.put(key, JSON.stringify(payload), { expirationTtl: ttlSeconds });
  } catch (error) {
    console.warn("NOVA KV cache write failed; returning fresh data.", error);
  }
  return withCacheHeaders(json(payload, 200, { "cache-control": "no-store" }), "MISS");
}

async function youtubeGet<T>(env: Env, resource: string, params: Record<string, string>): Promise<YoutubeResponse<T>> {
  if (!env.YOUTUBE_API_KEY) throw new ApiError(503, "Worker secret YOUTUBE_API_KEY is not configured.");
  const url = new URL(`${API_ROOT}/${resource}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("key", env.YOUTUBE_API_KEY);

  const response = await fetch(url);
  const payload = await response.json() as YoutubeResponse<T>;
  if (!response.ok) {
    const reasons = payload.error?.errors?.map((item) => item.reason || "") || [];
    const isQuotaError = response.status === 403 && reasons.some((reason) => (
      ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded", "userRateLimitExceeded"].includes(reason)
    ));
    if (isQuotaError) {
      throw new ApiError(503, "YouTube API quota has been reached. Please try again later.", "quota");
    }
    const status = response.status === 403 ? 503 : response.status === 429 ? 429 : 502;
    throw new ApiError(status, response.status === 403
      ? "YouTube Data API rejected the request. Check API enablement, key restrictions, and quota."
      : "YouTube Data API request failed.");
  }
  return payload;
}

function thumbnailFrom(thumbnails?: Record<string, { url?: string }>) {
  return thumbnails?.maxres?.url
    || thumbnails?.standard?.url
    || thumbnails?.high?.url
    || thumbnails?.medium?.url
    || thumbnails?.default?.url
    || "";
}

function formatDuration(value?: string) {
  if (!value) return undefined;
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return undefined;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatViews(value?: string) {
  if (!value) return undefined;
  const count = Number(value);
  if (!Number.isFinite(count)) return undefined;
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1)}B views`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M views`;
  if (count >= 1_000) return `${Math.round(count / 1_000)}K views`;
  return `${count} views`;
}

function normalizeVideo(video: YoutubeVideo, category: Category, includeDescription = false): ApiVideo {
  const snippet = video.snippet || {};
  return {
    id: video.id,
    title: snippet.title || "Untitled video",
    channel: snippet.channelTitle || "YouTube",
    thumbnail: thumbnailFrom(snippet.thumbnails),
    duration: formatDuration(video.contentDetails?.duration)
      || (snippet.liveBroadcastContent === "live" ? "Live" : undefined),
    views: formatViews(video.statistics?.viewCount),
    category: category === "all" ? "trending" : category,
    source: "youtube-data-api-v3",
    provider: "youtube",
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
    ...(includeDescription ? { description: snippet.description || "" } : {})
  };
}

async function getVideos(env: Env, ids: string[], category: Category, includeDescription = false) {
  if (ids.length === 0) return [];
  const response = await youtubeGet<YoutubeVideo>(env, "videos", {
    part: "snippet,contentDetails,statistics",
    id: ids.join(",")
  });
  const byId = new Map((response.items || []).map((video) => [video.id, video]));
  return ids.flatMap((id) => {
    const video = byId.get(id);
    return video ? [normalizeVideo(video, category, includeDescription)] : [];
  });
}

async function searchVideos(env: Env, options: {
  query: string;
  region: string;
  category: Category;
  pageToken?: string;
  maxResults: number;
}) {
  const result = await youtubeGet<{ id?: { videoId?: string } }>(env, "search", {
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    safeSearch: "moderate",
    order: "relevance",
    maxResults: String(options.maxResults),
    q: options.query,
    regionCode: options.region,
    ...(options.pageToken ? { pageToken: options.pageToken } : {})
  });
  const ids = (result.items || []).map((item) => item.id?.videoId).filter((id): id is string => Boolean(id));
  const items = await getVideos(env, ids, options.category);
  return { items, nextPageToken: result.nextPageToken || null };
}

async function getVideo(env: Env, id: string) {
  const items = await getVideos(env, [id], "trending", true);
  return items[0] || null;
}

function validVideoId(id: string) {
  return /^[A-Za-z0-9_-]{11}$/.test(id);
}

function validateRegion(region: string) {
  return /^[A-Za-z]{2}$/.test(region) ? region.toUpperCase() : null;
}

function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return json({ ok: false, ...(error.code ? { code: error.code } : {}), error: error.message }, error.status);
  }
  return json({ ok: false, error: "Unexpected Worker error." }, 500);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const rate = await env.RATE_LIMITER.limit({ key: ip });
      if (!rate.success) {
        return json({ ok: false, code: "rate_limited", error: "Rate limit exceeded. Try again shortly." }, 429, {
          "retry-after": "60"
        });
      }
    } catch (error) {
      console.error("NOVA rate limiter failed.", error);
      return json({ ok: false, code: "rate_limiter_unavailable", error: "Request protection is temporarily unavailable." }, 503);
    }
    if (request.method !== "GET") return json({ ok: false, error: "Method not allowed." }, 405);
    if (url.pathname === "/privacy" || url.pathname === "/terms") {
      return legalPage(url.pathname);
    }
    if (url.pathname === "/health") {
      return json({ ok: Boolean(env.YOUTUBE_API_KEY), service: "nova-youtube-data-api-v3" }, env.YOUTUBE_API_KEY ? 200 : 503);
    }

    try {
      if (url.pathname === "/api/search") {
        const query = (url.searchParams.get("q") || "").trim();
        if (!query || query.length > 200 || /[\u0000-\u001f]/.test(query)) {
          return json({ ok: false, error: "q must contain 1 to 200 printable characters." }, 400);
        }
        const region = validateRegion(url.searchParams.get("region") || "MA");
        if (!region) return json({ ok: false, error: "region must be a two-letter country code." }, 400);
        const rawCategory = (url.searchParams.get("category") || "trending").toLowerCase() as Category;
        const category = CATEGORIES.has(rawCategory) ? rawCategory : "trending";
        const maxResults = Math.min(Math.max(Number(url.searchParams.get("limit")) || 10, 1), 20);
        const pageToken = url.searchParams.get("pageToken") || undefined;
        return await cachedJson(env, request, 60 * 60, async () => ({
          ok: true,
          ...(await searchVideos(env, { query, region, category, maxResults, pageToken }))
        }));
      }

      const videoMatch = url.pathname.match(/^\/api\/video\/([^/]+)$/);
      if (videoMatch) {
        const id = decodeURIComponent(videoMatch[1]);
        if (!validVideoId(id)) return json({ ok: false, error: "A valid YouTube video id is required." }, 400);
        return await cachedJson(env, request, 24 * 60 * 60, async () => {
          const item = await getVideo(env, id);
          if (!item) throw new ApiError(404, "Video not found.");
          return { ok: true, item };
        });
      }

      const relatedMatch = url.pathname.match(/^\/api\/related\/([^/]+)$/);
      if (relatedMatch) {
        const id = decodeURIComponent(relatedMatch[1]);
        if (!validVideoId(id)) return json({ ok: false, error: "A valid YouTube video id is required." }, 400);
        const region = validateRegion(url.searchParams.get("region") || "MA");
        if (!region) return json({ ok: false, error: "region must be a two-letter country code." }, 400);
        const maxResults = Math.min(Math.max(Number(url.searchParams.get("limit")) || 10, 1), 20);
        const pageToken = url.searchParams.get("pageToken") || undefined;
        const payload = await (async () => {
          const seed = await getVideo(env, id);
          if (!seed) throw new ApiError(404, "Video not found.");
          const result = await searchVideos(env, {
            query: seed.title,
            region,
            category: seed.category,
            maxResults: Math.min(maxResults + 1, 20),
            pageToken
          });
          const items = result.items.filter((video) => video.id !== id).slice(0, maxResults);
          return { ok: true, items, nextPageToken: result.nextPageToken };
        })();
        return json(payload);
      }

      return json({ ok: false, error: "Not found." }, 404);
    } catch (error) {
      return errorResponse(error);
    }
  }
};
