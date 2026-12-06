# CampusPulse Web App & iOS/Android PWA (`v2.1.0`)

Installable **Progressive Web App (PWA)** with full feature parity with the CampusPulse Android APK — designed for **all college students** (Engineering, Science, Arts, Commerce, Medical, Pharmacy & more) on iPhone 15+, Android, and desktop.

**Developer:** Premjit Choudhury · `pconline.in@gmail.com`  
*Independent software developer building minimal, reliable mobile & web apps that make everyday college life and attendance tracking effortless.*

---

## Features (100% Parity with Android APK v2.1.0)

- **Aurora Indigo & Mint Design:** Automatic Light / Dark / System theme, animated splash screen, spring progress rings & bars, iPhone safe-area padding (`viewport-fit=cover`).
- **Clean Start (Zero Pre-loaded Subjects):** Create your own local student account and add or import only your actual classes.
- **Safe-to-Skip & What-If Calculator:** Live safe-skip calculation (`"Safe to skip X classes/practicals"` or `"Attend next X classes/practicals for Y%"`), interactive What-If simulator, and separate Theory vs Practical weekday schedules.
- **In-Place Quick Attendance Logging:** Theory supports Present (`P`), Absent (`A`), Cancelled (`C`), Replaced (`R`), Extra Class (`E`); Practical supports Present (`P`), Absent (`A`), Cancelled (`C`) only. Tapping again today updates your entry cleanly instead of creating duplicates.
- **Calendar & Holidays:** Sundays automatically marked off; online ICS sync + national & optional regional holidays + custom holidays.
- **Universal Timetable Importer (PDF / Photo / Text):** Offline `FlateDecode` PDF text extraction, photo preview, universal pasted timetable parser (`CODE - Subject`, `Subject (Faculty)`, or pipe-delimited rows), and editable drafts.
- **Offline Storage & CSV Export:** Persistent local accounts + native iOS Share Sheet / CSV download.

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
