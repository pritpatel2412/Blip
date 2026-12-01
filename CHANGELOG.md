# Changelog

All notable changes to Blip are documented in this file.

## [Unreleased]

### Changed
- Renamed PET to Blip (`"Blip. Your tiny workday buddy."`), updating package identity (`blip` / `com.blip.app`), Windows installer metadata (`Blip Setup <version>.exe`), application windows, tray menu, onboarding, settings About section, prompts, and documentation.
- Added one-time automatic `userData` migration from legacy `pet-desktop` (`pet.db`) to `blip` (`blip.db`) while keeping the original data directory intact as a backup, schema version v2 metadata tracking, legacy login-item cleanup, and `BLIP_DEBUG` with deprecated `PET_DEBUG` fallback.
