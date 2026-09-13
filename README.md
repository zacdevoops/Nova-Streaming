# NOVA

NOVA is a dark-first React Native prototype for a premium YouTube media hub: search, watch, download, continue playback, and manage a local library without account-based flows.

## Prerequisites

`yt-dlp` is not an npm dependency. Install it globally on the machine that runs the backend.

```bash
brew install yt-dlp
```

Linux/Windows alternative:

```bash
python3 -m pip install -U yt-dlp
```

Copy `.env.example` to `.env` before starting. Expo reads `EXPO_PUBLIC_NOVA_API_URL`.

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
- `GET /api/playback/:id`

## Run the mobile app

```bash
npm install
npm run start
```

Expo reads the backend URL from `.env`:

```bash
EXPO_PUBLIC_NOVA_API_URL=http://localhost:8787
```
