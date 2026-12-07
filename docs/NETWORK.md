# Blip Outbound Network Endpoints

All core tracking, local rules classification, SQLite storage, WinRT/Tesseract OCR, focus sprints, and template summaries work **100% offline**.

| Endpoint | Purpose | Payload Sent | Consent / Off Switch |
|---|---|---|---|
| `https://github.com/pritpatel2412/Blip/releases/latest/download/latest.yml` & `release-assets.githubusercontent.com` | In-app automatic update checks and delta `.blockmap`/NSIS downloads (`electron-updater`). | None (standard static HTTP GET; zero user IDs or telemetry). | **Settings → Automatically check and download Blip updates**, also surfaced during Onboarding. |
| `https://api.groq.com/openai/v1/*` | Optional user-key classification of unknown windows & nightly summary generation. | Redacted window title, app name, max 300 chars OCR (`classify`); numeric daily aggregates + short labels (`summary`). | Disabled until user enters a Groq API key (`gsk_...`) or sets provider to `Offline Rules`. |
| `https://generativelanguage.googleapis.com/*` | Optional user-key fallback classification & nightly summary generation. | Same redacted fields as above. | Disabled until user enters a Gemini API key (`AIza...`) or sets provider to `Offline Rules`. |
