# NOVA

NOVA is a dark-first React Native app for discovering YouTube metadata and playing YouTube videos with the embedded YouTube IFrame player. yt-dlp is used by the backend for metadata only; NOVA does not extract YouTube playback streams or download YouTube content.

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

NOVA uses a local Node backend and `yt-dlp` for search, trending, and video metadata only. YouTube playback runs in the app through the embedded IFrame player. Install `yt-dlp` first, then run:

```bash
npm run backend
```

The backend starts on `http://localhost:8787` and exposes:

- `GET /health`
- `GET /api/trending?category=music&region=MA`
- `GET /api/search?q=lofi`
- `GET /api/video/:id`
- `GET /api/suggestions`

There are no playback-stream, stream-proxy, or YouTube-download endpoints.

## Playback and downloads

- YouTube video playback uses `react-native-youtube-iframe` and `react-native-webview`.
- NOVA does not extract or provide audio-only playback for YouTube videos.
- Audio playback is limited to a local audio file or an explicitly supplied podcast RSS audio URL.
- Download controls are hidden unless a non-YouTube source has verified open/podcast rights and provides a direct HTTPS media URL. Unknown rights mean no download control.
- YouTube downloads are never offered, including for videos marked Creative Commons.

## Run the mobile app

```bash
npm install
npm run start
```

Expo reads the backend URL from `.env`:

```bash
EXPO_PUBLIC_NOVA_API_URL=http://localhost:8787
```

To start the Expo development server:

```bash
npm run start
```
