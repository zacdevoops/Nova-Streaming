# NOVA

NOVA is a dark-first React Native prototype for a premium YouTube media hub: search, watch, download, continue playback, and manage a local library without account-based flows.

## Run the backend

NOVA uses a local Node backend for `yt-dlp` metadata. Install `yt-dlp` first, then run:

```bash
npm run backend
```

The backend starts on `http://localhost:8787` and exposes:

- `GET /health`
- `GET /api/trending?category=music&region=MA`
- `GET /api/search?q=lofi`
- `GET /api/video/:id`

## Run the mobile app

```bash
npm install
npm run start
```

Expo reads the backend URL from `.env`:

```bash
EXPO_PUBLIC_NOVA_API_URL=http://localhost:8787
```
