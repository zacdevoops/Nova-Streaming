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

The Worker exposes `GET /api/search`, `GET /api/video/:id`, and `GET /api/related/:id`. Search responses include normalized video title, channel, thumbnail, duration, and views. Video details add the description. The related route searches with the seed video's title because YouTube removed the former `relatedToVideoId` search parameter.

The Worker caches successful responses for five minutes with the Cache API. Cache entries are keyed by route and query parameters, so repeated searches and details requests reuse results in the same Cloudflare cache location.

YouTube's current default quota is **100 `search.list` requests per day**, with each request costing one unit from its separate search quota bucket. Other Data API methods use a separate shared 10,000-unit daily quota. A search also makes a `videos.list` request to enrich results with duration and view counts, so cache hits help reduce both kinds of API calls. See Google's [current quota rules](https://developers.google.com/youtube/data/determine_quota_cost).

Cloudflare's Cache API is available locally with Wrangler. In production, functional Cache API operations require the Worker to be deployed on a custom domain; cache contents are local to the data center that populated them and do not replicate globally. The current `workers.dev` setting is for development/preview; configure a custom domain before relying on this cache for production quota savings. See [Cloudflare Cache API limitations](https://developers.cloudflare.com/workers/runtime-apis/cache/).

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
