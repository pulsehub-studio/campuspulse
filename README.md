# PulseHub Studio · CampusPulse (`v2.9.2`)

[![PulseHub App Portal](https://img.shields.io/badge/PulseHub-App%20Directory-0F172A?style=for-the-badge)](https://pulsehub-studio.github.io/campuspulse/apps/)
[![Live Web App (PWA)](https://img.shields.io/badge/PWA-Live%20Web%20App-4F46E5?style=for-the-badge&logo=googlechrome&logoColor=white)](https://pulsehub-studio.github.io/campuspulse/)
[![Android APK v2.9.2](https://img.shields.io/badge/Android%20APK-v2.9.2-10B981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/pulsehub-studio/campuspulse/releases/latest/download/CampusPulse-v2.9.2.apk)
[![Latest Release](https://img.shields.io/github/v/release/pulsehub-studio/campuspulse?style=for-the-badge&color=0EA5E9)](https://github.com/pulsehub-studio/campuspulse/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-64748B?style=for-the-badge)](./LICENSE)

**CampusPulse** is a lightweight, offline-first **college attendance & Mon–Sat timetable tracker** with **Supabase cloud sync**, **multi-ABI (`32-bit` + `64-bit`) Android support**, **daily smart reminders**, **Terms & Privacy**, and **one-tap account deletion** — available as a **native Android APK** and an **installable iPhone / Desktop PWA**.

---

## Downloads & Portals

| Channel | Link | Notes |
| --- | --- | --- |
| **Android APK (Native)** | [**Download `CampusPulse-v2.9.2.apk`**](https://github.com/pulsehub-studio/campuspulse/releases/latest/download/CampusPulse-v2.9.2.apk) | Android 7.0+ (`armeabi-v7a` + `arm64-v8a`), R8 release-signed, no installer permission, smart reminders, cloud login & offline sync |
| **iPhone 15+ / Desktop PWA** | [**Launch Live Web App**](https://pulsehub-studio.github.io/campuspulse/) | iOS Safari → **Share → Add to Home Screen** (`offline + cloud sync`) |
| **PulseHub App Directory** | [**Open PulseHub Portal**](https://pulsehub-studio.github.io/campuspulse/apps/) | Clean storefront & installer guide for all PulseHub releases |
| **Terms & Privacy** | [**Read Terms & Privacy Policy**](https://pulsehub-studio.github.io/campuspulse/terms.html) | Transparent privacy & self-service account deletion policy |
| **Offline HTML Bundle** | Included in [**GitHub Releases (`v2.9.2`)**](https://github.com/pulsehub-studio/campuspulse/releases/tag/v2.9.2) | Self-contained `campuspulse-standalone.html` |
| **User Guide & Terms (PDF)** | [**Download `CampusPulse-User-Guide-v2.8.0.pdf`**](https://pulsehub-studio.github.io/campuspulse/CampusPulse-User-Guide-v2.8.0.pdf) | Step-by-step plain-English handbook, daily usage, privacy & T&C *(also attached in GitHub Releases)* |

---

## Android APK Installation & User Guide (`v2.9.2`)

### 1. Download & Install the APK
1. Tap [**Download `CampusPulse-v2.9.2.apk`**](https://github.com/pulsehub-studio/campuspulse/releases/latest/download/CampusPulse-v2.9.2.apk) above (or from the **Assets** list on the [Releases page](https://github.com/pulsehub-studio/campuspulse/releases/latest)).
2. Open the downloaded `.apk` file from your browser downloads or Android **Files / Downloads** app.
3. **First-time sideload permission:** If Android shows *"For your security, your phone isn't allowed to install unknown apps"*, tap **Settings → Allow from this source**, return, and tap **Install**. *(Note: `v2.8.0` updates seamlessly over `v2.6.0`/`v2.7.0` using our release key and enables `INTERNET` only over HTTPS.)*

### 2. Create Your Cloud + Offline Student Profile
- Open **CampusPulse** and tap **Create Account** *(or **Sign In** with the same Email & Password you already used on APK or Web)*.
- Your credentials sync safely via **Supabase Auth** + Row-Level-Secured storage (`student_workspaces`), while local salted hashes let you keep signing in and marking attendance offline inside classrooms.
- Enter your **Name, Email, Roll Number, College, Semester**, pick your **Safe Attendance Goal** (`75%` default, adjustable `60%–95%`), and select your **Holiday Region**.

### 3. Build Your Timetable (`Timetable Builder`)
1. From **Home**, tap **Timetable Builder** *(or go to **Subjects → Builder**)*.
2. For each subject, enter:
   - **Code** (e.g., `CS101`), **Subject Name**, and optional **Faculty**
   - Toggle **Theory** and/or **Practical / Lab**
   - Tap your **Mon–Sat weekdays** and optionally add timings (e.g., `10:00 - 11:00`)
3. Tap **+ Add Subject** for additional courses, preview the schedule inside the **Mon–Sat Grid** tab, and tap **Save Subjects & Schedule**.
4. **Joining mid-semester?** Open **Subjects → Edit (pencil icon)** on any subject and enter your **Prior Baseline** (`attended / conducted` classes already held before installing the app) so percentages and safe-skip counts start accurate from day one.

### 4. Mark Daily Attendance, Swap Classes & Log Extras
On **Home**, today's scheduled classes appear automatically:
- **`P · Present`** — marks today's session attended *(tapping another option updates today's entry in-place without duplicates)*.
- **`A · Absent`** — marks today's session missed.
- **`Off · Cancelled`** — excludes a cancelled session from your attendance denominator.
- **`⇄ Swap`** — when a faculty replaces another teacher's period, pick the replacing subject; CampusPulse marks the original slot substituted and automatically logs **`+1 Extra Attended`** for the replacing subject.
- **`+ Extra`** *(or **Log / Swap**)* — logs extra classes or makeup labs on any date.

### 5. Safe-to-Skip Allowance, Weekly Grid, Calendar & Updates
- **Safe Bunks & Recovery:** Home and each Subject card display **"Safe to skip X"** or **"Attend next Y"** to maintain your goal %. Tap any subject to open **Subject Detail** and test scenarios in the **What-If Simulator**.
- **Weekly Grid & Calendar:** Tap **Schedule** (Home) or **Profile → Weekly Grid** to browse Mon–Sat classes. Use the **Calendar** tab to inspect history, Sundays (marked off automatically), synced holidays, and custom college holidays.
- **Backup, Subject Sharing & Updates:** Go to **Profile → App Record & Data** to **Export Record** (`.json` containing subjects, timetable slots, baselines, logs, and holidays) or **Import Record** (`.json` or older `.csv` — choose *Subjects Only*, *Merge*, or *Replace All*). Tap **Check Update** anytime for new PulseHub releases.

---

## iPhone 15+ & Desktop Quick Install (No APK Required)

1. Open [**https://pulsehub-studio.github.io/campuspulse/**](https://pulsehub-studio.github.io/campuspulse/) in **Safari** (iPhone) or **Chrome/Edge** (Desktop).
2. On iPhone: tap **Share** (`□↑`) → **Add to Home Screen**.
3. Launches full-screen with the CampusPulse icon and works offline.

---

## Troubleshooting & FAQ

- **Can't tap Install on the APK?** Make sure "Install unknown apps" is enabled for the browser or file manager you used to open `CampusPulse-v2.4.0.apk`, and check that you have ~50 MB free space.
- **Need to report a bug or request a feature?** [**Open an Issue on GitHub**](https://github.com/pulsehub-studio/campuspulse/issues/new/choose).

---

## Local Commands

```bash
pnpm test    # Run Node unit test suite (tests/*.test.mjs)
pnpm build   # Build dist/ PWA, PulseHub portal & standalone HTML
pnpm dev     # Serve locally at http://localhost:8080
```

*Developer attribution and contact details are embedded inside each packaged APK (`Profile → About & Developer`, `assets/DEVELOPER.txt`) and standalone web bundle.*
