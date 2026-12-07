# Changelog

All notable **PulseHub** releases for **CampusPulse** (Android APK & Web App / PWA) are documented here.

## [v2.5.0] — 2026-12-07

### Added & Improved
- **Portable App Record Export & Import**: Replaced `Save CSV` / `Share CSV` on Profile with **`Export Record`** (Save or Share portable `.json` backup containing subjects, Mon–Sat timings, baselines, attendance logs, and holidays) and **`Import Record`** (accepts `.json` or legacy `.csv` with choice of *Subjects Only*, *Merge Subjects & Logs*, or *Replace All* across Android APK and Web PWA).
- **Version Badge Fix**: Fixed About & Developer card on Android Profile to read `BuildConfig.VERSION_NAME` dynamically.

## [v2.4.0] — 2026-12-06

### Changed & Simplified
- **Pure Manual Timetable Builder**: Removed flaky PDF/photo upload, ML Kit OCR, AI key UI, and pasted text parsing across Android and Web; replaced with a dedicated manual **Timetable Builder** supporting optional Theory & Practical time slots plus live **Mon–Sat Grid** preview.
- **Lightweight Android APK**: Removed Google ML Kit native `.so` bloat, cutting APK size and accelerating startup & builds.

## [v2.3.0] — 2026-12-06
- Added PulseHub storefront (`/apps/`), live Weekly Grid slot synchronization (`syncSlotsWithDays`), and anonymous PulseHub repo structure.

## [v2.2.0] — 2026-12-06
- Added Mon–Sat Weekly Timetable Grid, real Class Swap (`⇄`) & Extra Class flows, prior baseline attendance metrics, and site-managed in-app APK updater.

## [v2.1.0] — 2026-12-02
- Launched iOS 15+ / Desktop / Android PWA parity edition on GitHub Pages with offline Service Worker caching and single-file standalone HTML build.
