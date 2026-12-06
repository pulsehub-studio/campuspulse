# Changelog

All notable **PulseHub** releases for **CampusPulse** (Android APK & Web App / PWA) are documented here.

## [v2.3.0] — 2026-12-06

### Fixed & Improved
- **Multi-Semester & Batch Filtering**: Added **Semester** (e.g., `2nd SEM`) and **Batch / Group** (e.g., `Gr-A`) filters across AI Vision, offline ML Kit OCR, Web OCR, and pasted text, plus offline re-filtering on already-uploaded files.
- **Skew-Tolerant Day-Band Table OCR**: Fixed multi-row alignment bugs where rows physically above a vertically-centered Day label (like `1st SEM` above `MON`) were shifted or dropped, eliminated tilted-photo column drift, and handled `(TKB / SP)` faculty parentheses without splitting fragments.
- **Subject Edit & Weekly Slot Sync**: Editing subject weekdays or importing updates now reconciles `timetableSlots` immediately and matches existing subjects by code or normalized name cleanly.
- **Transparent AI Diagnostics & Browser OCR**: Surfaced Gemini API error messages instead of silently dropping them, and added optional browser OCR fallback for Web image uploads.
- **PulseHub Storefront**: Added anonymous **PulseHub** multi-APK portal at `/apps/` alongside updated release metadata.

## [v2.2.0] — 2026-12-06
- Added Mon–Sat Weekly Timetable Grid, real Class Swap (`⇄`) & Extra Class flows, prior baseline attendance metrics, Adler32-safe PDF stream extraction, and site-managed in-app APK updater.

## [v2.1.0] — 2026-12-02
- Launched iOS 15+ / Desktop / Android PWA parity edition on GitHub Pages with offline Service Worker caching and single-file standalone HTML build.
