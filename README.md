# CampusPulse (`v2.2.0`) — Smart Attendance & Timetable Tracker

[![Live Web App (PWA)](https://img.shields.io/badge/PWA-Live%20Web%20App-4F46E5?style=for-the-badge&logo=googlechrome&logoColor=white)](https://premjitchoudhury8-art.github.io/campuspulse/)
[![Android APK v2.2.0](https://img.shields.io/badge/Android%20APK-v2.2.0-10B981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest/download/CampusPulse-v2.2.0.apk)
[![Latest Release](https://img.shields.io/github/v/release/premjitchoudhury8-art/campuspulse?style=for-the-badge&color=0EA5E9)](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge)](./LICENSE)

**CampusPulse** is a modern, zero-clutter **college attendance & timetable tracker** built for students across **all streams & universities** (Engineering, Science, Arts, Commerce, Medical, Pharmacy, Law, and more). Available as a **native Android APK** and an **installable offline PWA** for **iPhone 15+ (iOS Safari)**, Android, and desktop browsers.

---

## Quick Downloads & Access

| Platform | How to Get It | Notes |
| --- | --- | --- |
| **Android APK (Native)** | [**Download `CampusPulse-v2.2.0.apk`**](https://github.com/premjitchoudhury8-art/campuspulse/releases/latest/download/CampusPulse-v2.2.0.apk) | Offline ML Kit OCR, Jetpack Compose UI, automatic in-app updates |
| **iPhone 15+ / Desktop / Browser PWA** | [**Open Live Web App**](https://premjitchoudhury8-art.github.io/campuspulse/) | iOS Safari → **Share → Add to Home Screen** (`offline-ready`) |
| **Single-File Offline HTML** | Included in [**GitHub Releases (`v2.2.0`)**](https://github.com/premjitchoudhury8-art/campuspulse/releases/tag/v2.2.0) | Self-contained `campuspulse-standalone.html` for offline sharing |

---

## Key Features (`v2.2.0`)

- **Clean Universal Onboarding:** Zero pre-loaded demo accounts or hardcoded subjects — create a local student profile, set your attendance target (`60%–95%`), and add or scan your own timetable.
- **Quick 3-Tap Daily Attendance:** Fast **`P · Present`**, **`A · Absent`**, and **`Off · Cancelled`** logging for scheduled classes, replacing ambiguous actions with clear, single-tap feedback.
- **Real Class Swap & Extra Class Tracking:**
  - **`Swap` (`⇄`)**: When faculty swap a period, mark the scheduled class as substituted and automatically log **`+1 Extra Attended`** for the replacing subject.
  - **`+ Extra`**: Record extra lectures or labs on any day directly from Dashboard or Subject Detail.
- **Safe-to-Skip & Prior Baseline Calculator:** Enter **Prior Baseline** (`attended` / `conducted` before installing the app) per subject so percentages, `"Safe to skip X classes"`, `"Attend next X classes"`, and What-If simulations stay accurate from day one.
- **AI & Offline OCR Timetable Scanner + Mon–Sat Weekly Grid:**
  - **Android APK**: **Google ML Kit Text Recognition** offline image OCR + **Adler32-safe PDF text extractor** + optional **Gemini Vision (`gemini-2.5-flash`)** smart parser with editable Mon–Sat grid preview.
  - **Web App / PWA**: Client-side PDF stream extraction + optional **Gemini Vision** image/PDF parsing + interactive **Weekly Mon–Sat Grid**.
- **Holiday Sync & Sunday Off:** Sundays automatically treated as non-working days, with optional regional/national holiday sync and custom holiday editing.
- **Site-Managed In-App App Updater:** Checks [`version.json`](https://premjitchoudhury8-art.github.io/campuspulse/version.json) automatically so Android users get one-tap APK update notifications whenever a new release ships.
- **Offline Privacy & CSV Reports:** All attendance records live locally on your device, with one-tap CSV export & iOS/Android Share Sheet support.

---

## Publishing App Updates (`version.json` Flow)

CampusPulse Android checks [`src/version.json`](src/version.json) hosted on GitHub Pages:

1. Upload the signed/built APK (e.g., `CampusPulse-v2.3.0.apk`) to a new **GitHub Release** tag.
2. Increment `latestVersionCode` (above `7`), set `latestVersionName`, update `apkUrl` and `releaseNotes` in `src/version.json`, and push to `main`.
3. Existing Android installs detect the new version automatically on startup or via **Profile → Check for Update**.

---

## Local Web Development

```bash
pnpm test    # Run Node unit test suite (tests/*.test.mjs)
pnpm build   # Build PWA dist/ & dist/campuspulse-standalone.html
pnpm dev     # Serve locally at http://localhost:8080
```

---

## Developer

**Premjit Choudhury**  
Email: [pconline.in@gmail.com](mailto:pconline.in@gmail.com)  

*Independent software developer building minimal, reliable mobile & web apps that make everyday college life and attendance tracking effortless.*
