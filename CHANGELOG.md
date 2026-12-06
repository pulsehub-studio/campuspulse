# Changelog

All notable changes to **CampusPulse** (Android APK & Web App / PWA) are documented here.

## [v2.2.0] — 2026-12-06

### Added
- **Weekly Mon–Sat Timetable Grid** across Android and Web App (`WeeklyTimetableScreen` & `weeklyTimetableView`).
- **Real Class Swap (`⇄`) & Extra Class (`+ Extra`) Flows**: Swapping a scheduled class automatically credits `+1 Extra Attended` to the replacing subject.
- **Prior Baseline Attendance**: Support for pre-app `attended` / `conducted` counts per subject so mid-semester percentages and safe-bunk targets remain exact.
- **Offline ML Kit OCR & Optional Gemini Vision (`gemini-2.5-flash`)** timetable extraction with editable grid preview before saving.
- **Site-Managed In-App Updater**: Android checks `https://premjitchoudhury8-art.github.io/campuspulse/version.json` on startup / Profile, downloads APK updates, and opens the Android package installer (`FileProvider`).

### Fixed & Changed
- **Adler32-safe PDF FlateDecode extraction** fixing stream truncation when compressed PDF data ended in `0x0D` / `0x0A`.
- Simplified daily quick-tap actions to **`P · Present`**, **`A · Absent`**, and **`Off · Cancelled`**.
- Removed all pre-loaded demo accounts and B.Pharm/local college presets for a clean universal college setup.
- Fixed `100%` safe-state edge case handling, email validation rules, and Subject Detail filter behavior.
- Updated developer attribution to **Premjit Choudhury** (`pconline.in@gmail.com`).

## [v2.1.0] — 2026-12-02
- Launched iOS 15+ / Desktop / Android PWA parity edition on GitHub Pages with offline Service Worker caching and single-file standalone HTML build.
