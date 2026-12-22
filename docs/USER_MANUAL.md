# Blip Desktop — User Manual

**Version:** 1.0.9 · **Platform:** Windows 11 (64-bit / x64) · **License:** MIT

---

## 1. Installation & Portable Mode

### Option A: Windows Installer (`Blip-Setup-1.0.9.exe`)
1. Download `Blip-Setup-1.0.9.exe` from GitHub Releases.
2. Run the installer. You may choose a custom installation folder (`allowToChangeInstallationDirectory: true`).
3. Launch **Blip** from the Start Menu or Desktop shortcut.

### Option B: Portable Executable (`Blip-Portable-1.0.9.exe`)
1. Build or download `Blip-Portable-1.0.9.exe`.
2. Double-click to run directly with **no installation required**.

All local data is stored in `%APPDATA%\blip\blip.db` and logs in `%APPDATA%\blip\logs\blip-app.log`.

---

## 2. First-Run Onboarding
1. Read and accept the local-first privacy summary.
2. Pick one of 10 animated pixel companions (e.g., Mochi, Axolotl, Capybara, Dragon, Raccoon) and name it.
3. *(Optional)* Paste a free Groq or Gemini API key for cloud-assisted summaries — keys are encrypted with Windows DPAPI (`safeStorage`). Skip to run 100% offline.

---

## 3. Daily Workflow
- **Taskbar Companion:** Blip sits on your taskbar and changes expression (`idle`, `focused`, `distracted`, `thinking`, `celebrate`, `sleepy`, `sleeping`, `alert`) based on your active window and daily goals.
- **Pin Goals (`Dashboard → Goals & Focus`):** Add 1–3 daily goals tagged by category (`coding`, `writing`, `learning`, `communication`, `admin`).
- **Focus Sprint:** Start a 25m or 50m sprint from the tray menu or Dashboard. Progress appears live as a hairline in the Dashboard header **and** on the Windows taskbar button.
- **Today / Replay / Nightly / Weekly / Year in Blips:** Review your activity timeline, replay the day, generate evidence-backed nightly recaps, and track streaks.

---

## 4. Mouse & Keyboard Controls

| Control / Shortcut | Action |
|---|---|
| Drag pet | Move pet along the taskbar (magnetically snaps to bottom edge) |
| Double-click pet | Hop pet to the next spot along the taskbar |
| Right-click pet / tray | Open flat context menu (≤ 2 levels) |
| `Ctrl + Alt + P` | Pause / Resume tracking *(global)* |
| `Ctrl + Alt + R` | Reset pet to default taskbar position *(global)* |
| `Ctrl + 1` … `Ctrl + 6` | Switch Dashboard tabs |
| `Ctrl + ,` | Open Settings & Privacy |
| `?` | Toggle Keyboard Shortcuts cheat-sheet |
| `Esc` | Close open modal / dialog |

---

## 5. Privacy Controls & Data Deletion
- **Titles Only Mode:** Disables screen OCR completely.
- **Blocklist Shield:** Skip specified apps/keywords and Incognito/InPrivate windows automatically.
- **View Last Payload:** Inspect the exact redacted prompt sent to any optional LLM provider.
- **Delete All Data:** Opens an in-app confirmation modal before permanently wiping all local segments, goals, summaries, rules, and API keys.

---

## 6. Reporting a Bug (With Redacted Logs)
1. Open **Tray → 🐞 Report a Bug** or **Dashboard → Settings → Audit & Data Maintenance → Report Bug / Send Logs**.
2. Blip displays system diagnostics (version, OS, Electron/Node versions, uptime) and the **automatically redacted** tail of `blip-app.log` (API keys, JWTs, emails, phone numbers, URLs with queries, and 6+ digit numbers are stripped).
3. Click **Email to Developer** to open a pre-filled email draft (`pritptl2412@gmail.com`), **Copy Report** to paste elsewhere, or **Open Log Folder** to inspect the raw log file locally.

---

## 7. Auto-Updates & Troubleshooting
- Blip checks GitHub Releases periodically (`Settings → About Blip → Check for Updates`). Download progress is shown in the Settings card, Dashboard header hairline, and Windows taskbar icon.
- If the pet ever goes off-screen after changing monitors, press **`Ctrl + Alt + R`**.
- To run completely offline, select **Offline Rules & Templates Only (No Cloud)** in Settings.
