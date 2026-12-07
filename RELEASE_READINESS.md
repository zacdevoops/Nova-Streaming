# NOVA Release Readiness

## Current architecture

- The mobile app uses Expo SDK 58, React Native 0.88, and React 19.3.
- YouTube discovery metadata comes from the official YouTube Data API v3 through the Cloudflare Worker in `worker/`.
- The Worker key is the `YOUTUBE_API_KEY` secret. It is not part of app configuration or source code.
- Worker responses use a five-minute Cloudflare Cache API TTL.
- YouTube playback uses the embedded IFrame player.

## Local validation

- Configure `worker/.dev.vars` with `YOUTUBE_API_KEY` and start it using `npm run worker:dev`.
- Set `EXPO_PUBLIC_API_URL` to the local Worker URL before starting Expo.
- Run `npm run typecheck` and `npm run lint`.
- The Worker has not been deployed from this repository change. A Cloudflare account, secret provisioning, and production URL still need to be configured by the project owner.

## Remaining release checks

- Verify Worker API calls and Cache API hits on a Cloudflare preview or deployed Worker.
- Confirm Google Cloud quota, key restrictions, and YouTube Data API v3 access.
- Verify YouTube IFrame playback, application lifecycle behavior, and PiP expectations on physical iOS and Android devices.
- Provide privacy policy, support links, icons, screenshots, and store listing materials.
- Configure store signing credentials and internal testing records.
- Confirm production API URL and Expo environment values before initiating a store build.
