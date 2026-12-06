# PulseHub · CampusPulse (`v2.3.0`)

[![PulseHub App Portal](https://img.shields.io/badge/PulseHub-App%20Directory-0F172A?style=for-the-badge)](https://premjitchoudhury8-art.github.io/campuspulse/apps/)
[![Live Web App (PWA)](https://img.shields.io/badge/PWA-Live%20Web%20App-4F46E5?style=for-the-badge&logo=googlechrome&logoColor=white)](https://premjitchoudhury8-art.github.io/campuspulse/)
[![Android APK v2.3.0](https://img.shields.io/badge/Android%20APK-v2.3.0-10B981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest/download/CampusPulse-v2.3.0.apk)
[![Latest Release](https://img.shields.io/github/v/release/premjitchoudhury8-art/campuspulse?style=for-the-badge&color=0EA5E9)](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge)](./LICENSE)

**PulseHub** is the official release hub & web distribution home for **CampusPulse** — a universal, offline-first college attendance & timetable tracker built for students across all streams, available as a **native Android APK** and an **installable iOS 15+ / Desktop PWA**.

---

## Downloads & Portals

| Channel | Link | Notes |
| --- | --- | --- |
| **PulseHub App Directory** | [**Open PulseHub Portal**](https://premjitchoudhury8-art.github.io/campuspulse/apps/) | Clean storefront for all PulseHub APKs & Web Apps |
| **Android APK (Native)** | [**Download `CampusPulse-v2.3.0.apk`**](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest/download/CampusPulse-v2.3.0.apk) | Offline ML Kit OCR + Gemini Vision + In-App Updater |
| **iPhone 15+ / Desktop PWA** | [**Launch Live Web App**](https://premjitchoudhury8-art.github.io/campuspulse/) | iOS Safari → **Share → Add to Home Screen** (`offline-ready`) |
| **Offline HTML Bundle** | Included in [**GitHub Releases (`v2.3.0`)**](https://github.com/premjitchoudhury8-art/campuspulse/releases/tag/v2.3.0) | Self-contained `campuspulse-standalone.html` |

---

## What's Inside `v2.3.0`

- **Multi-Semester & Batch Timetable Importer:** Filter master college sheets by **Semester** (e.g., `1st SEM`, `2nd SEM`, `7th SEM`) and **Batch / Group** (e.g., `Gr-A`, `Gr-B`, `Gr-C`) before or after scanning.
- **Skew-Tolerant Offline Table OCR + Gemini Vision:** Handles vertically centered Day cells, tilted photos, merged multi-hour practical blocks, and faculty lists like `(TKB / SP)` without splitting names.
- **Live Slot Synchronization & Smart Subject Updates:** Editing days or re-uploading reconciles the **Mon–Sat Weekly Timetable Grid** automatically and merges matching subjects cleanly without duplicates.
- **Quick `P · A · Off`, Real Class Swap & Extra Class:** Fast daily tracking plus one-tap **Class Swap (`⇄`)** that credits `+1 Extra Attended` to the replacing subject.
- **Prior Baseline Support:** Enter pre-app attended/conducted totals so mid-semester percentages and safe-skip counts start accurate from day one.
- **Site-Managed In-App Updater:** Checks [`version.json`](https://premjitchoudhury8-art.github.io/campuspulse/version.json) automatically so Android users get notified whenever a new APK version is released.

---

## Pushing Future Releases on PulseHub

1. Upload the new APK asset (e.g., `CampusPulse-v2.4.0.apk`) to a new **GitHub Release**.
2. Increment `latestVersionCode`, `latestVersionName`, `apkUrl`, and `releaseNotes` in [`src/version.json`](src/version.json) and push to `main`.
3. Add new app cards cleanly to [`src/apps/index.html`](src/apps/index.html) whenever you launch additional APKs under PulseHub.

---

## Local Commands

```bash
pnpm test    # Run Node unit test suite (tests/*.test.mjs)
pnpm build   # Build dist/ PWA, PulseHub portal & standalone HTML
pnpm dev     # Serve locally at http://localhost:8080
```

*Developer attribution and direct contact details are embedded inside each APK (`Profile → About & Developer`, `assets/DEVELOPER.txt`) and offline bundle.*
