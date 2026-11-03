# NOVA Release Readiness

Audit date: 2026-11-03

## Current state

- Expo SDK 58, React Native 0.88, and React 19.3 are configured. Expo Doctor passes all 20 checks.
- The iOS bundle identifier and Android application ID are `com.zacdevoops.novastreaming`. Android targets API 36 and iOS deployment target is 16.4.
- The Expo project is linked to `@zactest/nova-media-hub` (`62bc3c6a-a292-48fe-af9e-fba4f738d965`).
- EAS preview and production build profiles, a manual internal-store release workflow, and a GitHub quality workflow are present.
- `expo-av` has been removed. Shared audio/video playback now uses the maintained `expo-audio` and `expo-video` modules.
- Background audio, lock-screen controls, iOS Picture in Picture, and a persistent global audio mini-player are configured. A native iOS simulator preview build is in progress; Expo Go cannot validate these native capabilities.
- Downloads now use native background tasks with pause/resume, persisted task metadata, and local-file playback. The API returns downloadable formats only for IDs explicitly added to `NOVA_DOWNLOAD_ALLOWLIST`; the list is empty by default, so no third-party item is currently authorized or downloadable.
- The backend responds at `/health`; a live yt-dlp request to `/api/trending?category=music&region=MA` returned normalized real music results during this audit.
- No public HTTPS backend URL or linked Railway project is configured. Railway CLI authentication is expired.
- No Apple App Store Connect / Google Play app records or store signing credentials are configured in EAS.

## Recommended deployment architecture

Use EAS Build and Submit for iOS and Android binaries, with GitHub Actions running checks on pushes and pull requests. Keep store upload manual and limited to TestFlight and Google Play Internal Testing. Host the separate yt-dlp Node service as a Docker service on Railway behind HTTPS, then pass its stable URL into the production EAS environment. This keeps Python/yt-dlp out of the mobile binary and store delivery process.

The backend's current rate limiting and cache state are process-local; use shared infrastructure if it is horizontally scaled. Add uptime/error monitoring before inviting external testers.

## Changes made

- Upgraded the application from Expo SDK 51 / React Native 0.74 to SDK 58 / React Native 0.88, aligned its Expo modules, and migrated playback from `expo-av` to `expo-video` and `expo-audio`.
- Configured store identifiers, iOS deployment target, Android API 36 through `expo-build-properties`, and an EAS project ID.
- Added `eas.json`, a quality workflow, and a manually triggered release workflow. The workflow requires an HTTPS backend URL and submits only to TestFlight / Google Play Internal Testing.
- Added a Dockerfile and Railway health/restart configuration for the backend; added Helmet, request limits, CORS origin restrictions, input validation, and production-safe error responses.
- Added backend Node dependencies and lockfile. `npm audit --prefix backend` should be used for backend dependency review; the root audit reports 11 moderate advisories in Expo's tooling tree and its automated fix would require a breaking Expo downgrade.
- Added an ESLint flat config, root lint/test scripts, and six backend smoke/security tests; CI now runs lint and tests.
- Added rights-gated download streaming, persistent download/playback manifests, Android foreground-service permissions, and native background downloader integration.
- Added the `release:check` script and this readiness report.

## Validation performed

- `npm run typecheck`: passed.
- `npm run lint`: passed with 0 errors and 18 non-blocking warnings (unused declarations, existing hook dependency notices, and array type style).
- `npm test`: passed, 6 backend tests, including invalid format and no-rights download rejection.
- `npx expo-doctor`: passed, 20/20 checks.
- `git diff --check`: passed.
- `npx expo export --platform ios --platform android`: passed for both production JS bundles.
- Backend `/health`: passed; yt-dlp reported version `2026.07.04`.
- The booted iPhone 17 (iOS 26.3) simulator displayed live MA music results from the backend with no red screen.
- EAS iOS simulator preview build `d1cddfb6-7357-429c-8d59-415e3fc7b0dd` succeeded and installed/launched on iPhone 17 (iOS 26.3). It exercised live Home/Details results, inline video playback, seek controls, and the rights-gated empty download sheet. PiP entry is not supported by this simulator; the app showed its fallback notice and kept playback in Details.
- On the latest Expo Go JS bundle, switching Details to Audio exposed a Back control; tapping it returned to Home while the global mini-player stayed visible. Audio remained active after backgrounding/reopening the native preview. Exact lock-screen controls and PiP behavior still need physical-device verification.
- A local Android `:app:assembleDebug` build passed after Expo prebuild, compiling the configured media and background-downloader modules. The generated native project was removed after the check; no Android emulator/device is attached, so runtime lifecycle behavior remains unverified.
- EAS created a remote Android keystore while preparing the preview build; it is held by EAS and is not in the repository. The queued cloud build was canceled after the local Gradle build succeeded.
- Docker image build was not run: Docker CLI is not installed on this Mac, so the Railway container still needs a remote build/deployment check.
- `npm audit --omit=dev`: 11 moderate advisories remain in Expo tooling dependency tree; no high or critical advisories remain after non-breaking updates. The remaining upstream Expo `glob` / `minimatch` advisories suggest only a breaking Expo downgrade as the automated fix, so no forced downgrade was applied.
- An iPhone 17 simulator on iOS 26.3 booted. The first Expo Go attempt exposed a Metro `transformFile` error and a local Expo signing-settings temp-file race while multiple Metro/export processes were active. After stopping the overlapping processes and restarting Metro cleanly, NOVA opened with no red screen. The Home screen showed real MA music results; inline video played; Audio created the mini-player; tapping the mini-player returned to video at the same displayed position (2:38).
- No IPA/AAB production build, store upload, Railway deployment, or public release was run.

## Release blockers

1. **Device playback verification:** EAS produced and launched an iOS simulator preview, but PiP is unavailable in this simulator. Verify PiP and lock-screen playback on a physical iPhone; verify Android foreground audio/download behavior on an Android device. Local Xcode 26.3 is below Expo SDK 58's 26.4 requirement, so local native builds are unavailable. [Expo SDK 58 requirements](https://docs.expo.dev/versions/v58.0.0/).
2. **Production API:** deploy the backend and provide its stable HTTPS URL. The local `.env` URL is not suitable for a store build.
3. **Store access:** create the App Store Connect and Play Console records, then configure Apple distribution credentials and a Google Play service account in EAS. Keep all credentials in vendor secret stores, not Git.
4. **Store assets and declarations:** supply the app icon and launch artwork, privacy policy/support URLs, listing copy, screenshots, and accurate privacy/data disclosures. No app icon or store listing assets are present.
5. **Authorized download validation:** the allowlist is empty by default and no rights-cleared test asset was provided. The download UI/API and native task path are implemented, but an authorized end-to-end file transfer has not been exercised. Do not populate the allowlist until NOVA has documented rights for each item.
6. **Content rights and platform policy:** NOVA extracts and streams third-party YouTube media using yt-dlp. Apple requires authorization for third-party content and warns that streaming/downloading can violate service terms; YouTube's terms restrict downloading and other use outside the service's permitted methods. Get documented rights and policy approval before store submission; otherwise use an authorized playback method and remove unauthorized stream extraction. [Apple App Review Guidelines 5.2](https://developer.apple.com/app-store/review/guidelines/), [YouTube Terms](https://uk.youtube.com/t/terms).
7. **Background playback verification:** verify lock-screen audio, PiP enter/exit, force-quit behavior, and downloader recovery on a native build/device. iOS cancels native background downloads when a user force-quits the app.
8. **App identity:** confirm that the `com.zacdevoops.novastreaming` identifiers and seller/developer identity are final before registering the store records.

## Cost outline

- EAS Free currently includes 15 iOS and 15 Android builds per month at low priority; Starter is $19/month and includes $45 of build credit. [Expo pricing](https://expo.dev/pricing).
- Railway Hobby is $5/month minimum with $5 resource usage included; usage above that is billed as overage. [Railway pricing](https://docs.railway.com/pricing/plans).
- Apple Developer Program membership is $99/year; Google Play Console registration is a one-time $25 fee. Taxes and country-specific pricing may differ. [Apple membership](https://developer.apple.com/programs/), [Google Play registration](https://support.google.com/googleplay/android-developer/answer/6112435).
- Google Play submissions now require target API 36 or higher. [Google target API policy](https://support.google.com/googleplay/android-developer/answer/11926878).

## Before public release

- [ ] Configure `EXPO_TOKEN` as a GitHub Actions secret and configure store signing credentials/app records in EAS.
- [ ] Deploy backend to Railway, configure HTTPS and production environment variables, and confirm health and yt-dlp requests externally.
- [ ] Run cloud production builds and install/test on current physical iOS and Android devices.
- [ ] Verify search, details, video/audio playback continuity, mini-player, network failures, app lifecycle, and permissions on both platforms.
- [ ] Resolve third-party media rights and store-policy compliance; replace unauthorized extraction if necessary.
- [ ] Provide a rights-cleared allowlisted media item and verify complete/pause/resume/cancel/reopen flows on native iOS and Android.
- [ ] Decide how favorites/history persist.
- [ ] Add all privacy, policy, support, icon, screenshot, and store listing materials.
- [ ] Upload builds to TestFlight and Play Internal Testing; collect review feedback.
- [ ] Obtain the user's explicit approval before any public release.
