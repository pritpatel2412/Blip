# Changelog

All notable changes to Blip are documented in this file.

## [1.0.1] - 2026-12-06

### Added
- Native Windows WinRT `Windows.Media.Ocr` primary OCR path with offline bundled `tesseract.js` (`eng.traineddata.gz`) fallback and 3-minute idle teardown.
- Native `better-sqlite3` WAL database adapter (`abi.txt` safety guard + `sql.js` automatic fallback), composite indexes, 64-entry statement cache, single-pass daily summary aggregation, and revision-gated IPC timeline caching.
- `React.lazy` renderer code-splitting so `PetOverlay` does not parse `DashboardApp`, `Onboarding`, or `SettingsView` on launch.
- Pure overlay geometry bounds helper (`src/main/overlayBounds.ts`), fixed-size `setBounds` positioning to prevent Windows 125%/150% DPI window height drift, display-metric change clamping, and `Ctrl+Alt+R` (`Reset Pet Position`) rescue hotkey + tray/pet context menu actions.
- Clear field labels (`Goal title (required)` / `Optional app keywords`) and inline validation feedback in the Dashboard Goals form.

### Fixed
- Fixed double-click taskbar hops and drags drifting off the bottom edge of scaled Windows displays.
- Fixed Release CI workflow (`windows-2022` runner + job `env:` secret checks) so tagged builds publish `Blip.Setup.<version>.exe` cleanly.

## [1.0.0] - 2026-12-02

### Changed
- Renamed PET to Blip (`"Blip. Your tiny workday buddy."`), updating package identity (`blip` / `com.blip.app`), Windows installer metadata (`Blip Setup <version>.exe`), application windows, tray menu, onboarding, settings About section, prompts, and documentation.
- Added one-time automatic `userData` migration from legacy `pet-desktop` (`pet.db`) to `blip` (`blip.db`) while keeping the original data directory intact as a backup, schema version v2 metadata tracking, legacy login-item cleanup, and `BLIP_DEBUG` with deprecated `PET_DEBUG` fallback.
