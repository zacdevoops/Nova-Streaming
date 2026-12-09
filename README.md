# NOVA

NOVA is a React Native app that discovers YouTube videos with the official YouTube Data API v3 and plays them with YouTube's embedded IFrame player. The API service is a Cloudflare Worker in `worker/`.

## Requirements

- Node.js 22 or newer
- A Google Cloud project with YouTube Data API v3 enabled and an API key
- Wrangler for local Worker development (installed with the root npm dependencies)

## Set up the local Worker

Create `worker/.dev.vars` and put the API key there. Do not put it in Expo variables, source files, or `wrangler.toml`:

```dotenv
YOUTUBE_API_KEY="your-google-api-key"
```

Start the Worker from the repository root:

```bash
npm install
npm run worker:dev
```

Wrangler serves the Worker at `http://localhost:8787`. Check it with:

```bash
curl http://localhost:8787/health
curl 'http://localhost:8787/api/search?q=lofi&region=MA'
curl 'http://localhost:8787/api/video/VIDEO_ID'
curl 'http://localhost:8787/api/related/VIDEO_ID?region=MA'
```

The Worker exposes `GET /api/search`, `GET /api/video/:id`, and `GET /api/related/:id`. Search responses include normalized video title, channel, thumbnail, duration, and views. Video details add the description. The related route searches with the seed video's title because YouTube removed the former `relatedToVideoId` search parameter. No CORS headers are returned; the React Native app calls the Worker directly.

## Worker production bindings

Create the KV namespace used by the Worker cache:

```bash
npx wrangler kv namespace create NOVA_CACHE --config worker/wrangler.toml
```

Copy the namespace ID printed by Wrangler into the `id` field of `[[kv_namespaces]]` in `worker/wrangler.toml`, replacing the all-zero placeholder. The Worker caches successful `/api/search` results (including category and other query parameters) for one hour, and `/api/video/:id` details for 24 hours. Cache keys use the request path plus query parameters sorted by name and value; unusually long keys are SHA-256 hashed to fit Cloudflare KV's key limit. KV read/write failures fall back to fresh API results.

The `RATE_LIMITER` binding is configured for 60 requests per IP per 60-second window. Cloudflare's Rate Limiting binding is approximate and counts are separate by Cloudflare location, so short bursts may exceed the threshold; see [Cloudflare Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/). `workers_dev = true` remains enabled for the current app URL. A custom-domain route is documented as a commented example in `worker/wrangler.toml`.

When YouTube returns a 403 quota error, the Worker returns HTTP 503 with `{ "ok": false, "code": "quota" }`; the app displays a dedicated quota notice and keeps its local fallback content available.

YouTube's current default quota is **100 `search.list` requests per day**, with each request costing one unit from its separate search quota bucket. Other Data API methods use a separate shared 10,000-unit daily quota. A search also makes a `videos.list` request to enrich results with duration and view counts, so cache hits help reduce both kinds of API calls. See Google's [current quota rules](https://developers.google.com/youtube/data/determine_quota_cost).

## Start the Expo app

Copy `.env.example` to `.env`. The local API URL defaults to `http://localhost:8787`:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8787
EXPO_PUBLIC_NOVA_REGION=MA
```

Then run:

```bash
npm run start
```

For a physical phone, set `EXPO_PUBLIC_API_URL` to the development machine's LAN address. Expo reads public variables at bundle time, so restart Metro after changing `.env`.

## Worker secret on Cloudflare

For a later Worker deployment, provision the secret with Wrangler rather than adding it to a config file:

```bash
npx wrangler secret put YOUTUBE_API_KEY --config worker/wrangler.toml
```

This repository change does not deploy the Worker.
