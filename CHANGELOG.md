# Changelog

All notable **PulseHub Studio** releases for **CampusPulse** (Android APK & Web App / PWA) are documented here.

## [v2.9.2] — 2026-12-16

### Fixed
- **Present / Absent Logging Bug**: Replaced custom `Modifier.composed` click modifier on quick-mark buttons with native Material `Surface(onClick)` + instant press scale & ripple feedback.
- **Database Locking & Offline Sync Safety**: Converted `CampusDatabaseHelper` into a WAL-enabled singleton, detached `NotificationScheduler` from re-opening SQLite on UI updates with `runCatching` guards, wired `quickMarkToday` to background cloud push, and protected unpushed offline marks from being overwritten on resume pulls.
- **Midnight / Rapid Tap Fixes**: Passed live `todayIso` via state and added snackbar nonce dismissal so repeated taps always reflect immediately.

## [v2.9.1] — 2026-12-16

### Fixed & Hardened
- **Play Protect & Play Store Compliance**: Removed `REQUEST_INSTALL_PACKAGES` and internal APK package-installer code cleanly; Update prompts now open verified `https://` release links directly in the browser.
- **Polish**: Fixed notification permission preview handling and eliminated remaining Kotlin compiler warnings.

## [v2.9.0] — 2026-12-16

### Added & Hardened
- **Multi-ABI Compatibility (`armeabi-v7a` + `arm64-v8a`)**: Bundled native Compose path binaries for both 32-bit and 64-bit budget Android phones across India.
- **Release Hardening**: Targeted stable SDK `36`, stripped `DebugProbesKt.bin`, removed `assets/DEVELOPER.txt`, disabled `META-INF/version-control-info.textproto`, and restricted `resources.arsc` locales cleanly.
- **PulseHub Studio Branding & Terms Section**: Replaced personal authorship strings across Login, Profile, and Web (`terms.html` + in-app Terms, Conditions & Privacy dialogs).
- **Complete Account Deletion**: Added password-confirmed **Delete Account Permanently** across Android & Web (`delete_my_account` RPC + workspace/local wipe).
- **Daily Smart Attendance & Morning/Holiday Reminders**: Added battery-friendly local reminders (daily fresh morning wake-up / holiday lines + post-last-theory class attendance check) with Profile toggle & preview.

## [v2.8.1] — 2026-12-09

### Fixed & Improved
- **Live Cloud Sync Polish**: Added explicit `?on_conflict=user_id` upsert resolution and verified `GRANT` permissions on `student_workspaces` (`HTTP 201` write + `HTTP 200` read).
- **Automatic Foreground / Tab-Focus Sync**: Added throttled (`12s`) resume/focus auto-sync (`ON_RESUME` on Android, `focus`/`visibilitychange` on Web) plus local-to-cloud upload protection when cloud is still empty.

## [v2.8.0] — 2026-12-09

### Added
- **Seamless Cloud Login & Multi-Device Sync (Supabase):** Students now create one account (Email + Password) and sign in with those **exact same credentials** across **Android APK, Web PWA, and new phone installs**. Attendance logs, subjects, Mon–Sat schedules, baselines, and custom holidays sync automatically over HTTPS (`student_workspaces` protected by strict PostgreSQL Row-Level Security).
- **Offline-First Resilience & Auto-Migration:** Previously created offline local accounts (`v2.6.0`/`v2.7.0`) automatically migrate to your cloud workspace on first Sign In in `v2.8.0`; offline classroom tracking continues working seamlessly without internet and pushes to cloud automatically once online.
- **Cloud Sync Status Card:** Added live cloud sync indicator & **Sync Cloud Now** button in Profile across Android and Web.

## [v2.7.0] — 2026-12-09

### Added & Polished
- **Encrypted Account Backup (`.cpbackup`) & Restore on Login**: Added AES-256-GCM (`PBKDF2-HMAC-SHA256`, `100,000` iterations) password-locked account backups across Android APK and Web PWA. Restoring a `.cpbackup` file right from the **Sign In / Create Account** screen unlocks your original email, password credentials, profile, subjects, baselines, attendance logs, and holidays so you can keep signing in with the exact same ID & password anywhere.
- **Buttery-Smooth Android Motions & Swipeable Tabs**: Replaced abrupt tab switches with interactive `HorizontalPager` touch swiping across **Home ↔ Subjects ↔ Calendar ↔ Profile**, depth scale/alpha parallax, bouncy bottom nav icon springs, smooth `animateContentSize` cards, and spring-backed screen navigation transitions.
- **Network-First PWA Service Worker**: Fixed `sw.js` and **Refresh Web App** cache clearing so Web updates apply immediately on reload while keeping full offline fallback intact.

## [v2.6.0] — 2026-12-08

### Security Hardening & Scanner Cleanliness (Android APK)
- **Proper Signed Release Build**: Switched distribution from debug-key builds to a minified/shrunk (`isMinifyEnabled = true`, `isShrinkResources = true`) R8 release APK signed with a dedicated RSA-2048 release keystore (`CN=PulseHub Studio`), eliminating generic `androiddebugkey` flags and trimming APK size cleanly.
- **Removed Risky Installer Permission**: Removed `REQUEST_INSTALL_PACKAGES` and the internal background APK downloader/installer (`FileProvider` APK launch); update prompts now open verified `https://` release links safely in the device browser.
- **Strict HTTPS Network Policy**: Added `network_security_config.xml` enforcing `cleartextTrafficPermitted="false"` across all app network traffic.

### Bug Fixes (Android & Web)
- **Practical Days Preservation**: Fixed `SubjectFormDialog`, `upsertSubject`, and `bulkImportTimetable` silently copying Theory weekdays into empty Practical schedules when editing or saving Practical-enabled subjects.
- **Smart Class Swap Target Handling**: Fixed `recordClassSwap` so swapping a slot with a Practical-only subject credits `Practical / Present` instead of logging an orphaned Theory entry, and prevented self-swaps.
- **CSV Import Hardening**: Fixed Practical-first legacy CSV rows injecting phantom `[1, 3, 5]` Theory weekdays, and skipped fabricating fake `Present` logs when CSV status cells are blank.
- **UI & Calculation Polish**: Cleared validation errors live on prior-baseline edits, zeroed baselines for disabled components, matched timed-first Weekly Grid sorting on Web, and replaced stale timetable PDF/image copy on Android empty state.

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
