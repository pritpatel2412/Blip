# Blip Outbound Network Endpoints

All core tracking, local rules classification, SQLite storage, WinRT/Tesseract OCR, **Call Awareness** (Windows `HKCU` ConsentStore registry), **Window-Rect Crop OCR**, **Day Replay**, **Battery Saver** (`powerMonitor`), focus sprints, deterministic **OpenUI** layout templates, and share PNG export work **100% offline**.

| Endpoint | Purpose | Payload Sent | Consent / Off Switch |
|---|---|---|---|
| `https://github.com/pritpatel2412/Blip/releases/latest/download/latest.yml` & `release-assets.githubusercontent.com` | In-app automatic update checks and delta `.blockmap`/NSIS downloads (`electron-updater`). | None (standard static HTTP GET; zero user IDs or telemetry). | **Settings → Automatically check and download Blip updates**, also surfaced during Onboarding. |
| `https://api.groq.com/openai/v1/*` | Optional user-key classification of unknown windows (`max 30` rows/batch) & nightly summary / OpenUI layout generation (`stream: true`). | Redacted window title, app name, max 300 chars OCR (`classify`); numeric daily aggregates + short labels + sanitized goals (`summary` / `OpenUI`). Raw images and keystrokes are never sent. | Disabled until user enters a Groq API key (`gsk_...`) or sets provider to `Offline Rules`. |
| `https://generativelanguage.googleapis.com/*` | Optional user-key fallback classification & classic nightly summary generation. | Same redacted fields as above. | Disabled until user enters a Gemini API key (`AIza...`) or sets provider to `Offline Rules`. |

### Build-Time Telemetry Stripping (`@openuidev/lang-core`)

`@openuidev/lang-core@1.3.0` ships static CloudFront/PostHog telemetry URL strings (`dgoeivjus9jfp.cloudfront.net`) intended for opt-in runtime telemetry (`OPENUI_RUNTIME_TELEMETRY_ENABLED=1`) or `openui.com` Cloud hosting. Blip does not use OpenUI Cloud, sets `publishObservability={false}` in the renderer, and applies `stripOpenUiTelemetryPlugin` in `vite.config.ts` so the production `dist/` bundles contain **zero** external font, CDN, or telemetry URLs (`network` E2E audit: `0` external renderer requests).
