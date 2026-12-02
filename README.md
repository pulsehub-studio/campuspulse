# CampusPulse Web App & iOS/Android PWA (`v2.0.0`)

Installable **Progressive Web App (PWA)** with full feature parity with the CampusPulse Android APK — designed for **iPhone 15 and newer**, Android, and desktop browsers.

**Developer:** Premjit Choudhury (PC) · `pcworks.in@gmail.com`

---

## Features (100% Parity with Android APK)

- **Aurora Indigo & Mint Design:** Automatic Light / Dark / System theme, animated splash screen, spring progress rings & bars, iPhone safe-area padding (`viewport-fit=cover`).
- **Safe-to-Skip & What-If Calculator:** Exact basis-points calculation showing `"Safe to skip X classes/practicals"` or `"Attend next X classes/practicals for Y%"`, plus live What-If simulator.
- **Exact Log Status Rules:**
  - **Theory:** Present (`P`), Absent (`A`), Cancelled (`C`), Replaced by Other Subject (`R`), Extra Class (`E`).
  - **Practical:** Present (`P`), Absent (`A`), Cancelled (`C`) only.
- **Calendar & Western Odisha Holiday Sync:** Sundays automatically marked off; online ICS sync + built-in 2025–2027 Western Odisha local & national festivals + custom holidays.
- **Timetable Importer (PDF / Photo / Preset):** Offline `FlateDecode` PDF text extraction, photo preview, and built-in Barpali presets (`1st SEM`, `2nd SEM`, `7th SEM` × `Group A/B/C`) with full draft editing.
- **Offline Storage & CSV Export:** Persistent local accounts + sample data (`alex@campus.edu` / `student123`) + native iOS Share Sheet / CSV download.

---

## Install & Share Seamlessly on iPhone 15+

1. Push `campuspulse-web` to a GitHub repository (`main` branch) and enable **Settings → Pages → Source: GitHub Actions**.
2. GitHub gives you a permanent HTTPS link (`https://<username>.github.io/<repo>/`).
3. Share that link on WhatsApp / Messages.
4. On any iPhone: open the link in **Safari → Share → Add to Home Screen**.
   - Launches full-screen with the CampusPulse icon and works **offline**.

---

## Local Commands

```bash
pnpm test    # Run domain & store unit tests (Node built-in test runner)
pnpm build   # Build dist/ PWA & standalone single-file HTML
pnpm dev     # Serve locally at http://localhost:8080
```
