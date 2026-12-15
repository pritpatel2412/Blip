# Blip OpenUI Launch Demo Script (60–90 seconds)

**Format:** 1080p60 screen capture on Windows 11, 100% display scaling (optional inset zoom on pet sprite).  
**Setup before recording:** Launch Blip with `BLIP_DEMO=1` (or enable **Settings -> About Blip (click version 5x) -> Developer & Demo Mode**) so Blip runs cleanly against an isolated in-memory sample workday (`Demo data` footer visible, personal `blip.db` untouched).

---

## Shot List

| Time | Beat | Visual Action | Voiceover / On-Screen Line |
| --- | --- | --- | --- |
| **0:00 – 0:12** | **1. Pet Reaction** | Desktop with **VS Code** & **Figma** open; Mochi (or Minty) sits cleanly beside the taskbar, hovering/celebrating after finishing `"Ship the landing page"` while subtle status pill pulses. | *"Meet Blip — a local-first pixel companion on Windows that pays attention to your workday without recording keystrokes or keeping screenshots on disk."* |
| **0:12 – 0:26** | **2. Demo Workday Context** | Open **Dashboard -> Today**; glance over the timeline (deep coding blocks, 3 meetings, 2 brief break detours) and note the quiet `"Demo data"` bar at the bottom. | *"Today's timeline already tracks focus score, category mix, and drift automatically — zero manual timers."* |
| **0:26 – 0:44** | **3. OpenUI Nightly Recap & Live Streaming** | Switch to the **Nightly** tab -> click **`Under the hood`** so the split drawer opens beside the recap -> click **`Replay generation`** (or **`Generate Summary`**). Watch typed OpenUI DSL lines stream on the left while **StatTiles**, **FocusTimeline**, **CategoryBars**, **GoalChecklist**, **PetSays**, and **NextStepCard** pop into place on the right in Blip's dark Framer UI. | *"At night, instead of dumping a wall of text, Blip streams a validated OpenUI component tree tailored to today's focus rhythm — reactive cards, interactive goals, and strict host data bindings."* |
| **0:44 – 0:58** | **4. Interactive Action & Share Card** | Click **`Set as tomorrow's first step`** on the experiment card (green confirmation toast appears, persisting the goal locally for tomorrow). Then click **`Share PNG`** -> save and quickly preview the generated dark **Nightly Recap PNG** card (pet celebrate sprite, Focus Score, Focused Time, Streak, Category mix). | *"Turn tomorrow's one experiment into a real next-day goal in one click — or export an allowlisted PNG summary card with zero personal window titles."* |
| **0:58 – 1:15** | **5. Privacy & Offline Guarantee** | Click **`Why this layout?`** on the spotlight banner and briefly toggle offline / show **Settings -> Privacy Audit (Inspect Last Payload)**. | *"Raw OCR and screenshots stay strictly in volatile RAM and are discarded right after capture. Only aggregate metrics and short activity labels compile your recap — and it degrades seamlessly to a zero-network offline layout when disconnected."* |
| **1:15 – 1:25** | **6. Call to Action** | End on the pet hopping beside the Nightly Recap card with subtle lower-third card: **Open Source · MIT License**. | *"Blip is free, open-source, and local-first. Try it or read the code at `github.com/pritpatel2412/Blip`."* |

---

## Recording Checklist

- [ ] Launch with `BLIP_DEMO=1` (confirm **`Demo data`** footer pill is visible and personal database is untouched).
- [ ] Verify desktop scaling is `100%` or `125%`, notifications silenced (**Do Not Disturb** ON), terminal clutter hidden.
- [ ] Show `"Under the hood"` split pane cleanly for at least 6 seconds during generation/replay so viewers see raw OpenUI DSL compiling live into Framer cards.
- [ ] Verify **Share PNG** preview card shows only allowlisted stats (`FOCUS SCORE`, `FOCUSED TIME`, `BEST STREAK`, `GOALS DONE`, category mix) — never real repo or browser titles.
- [ ] End card URL: `https://github.com/pritpatel2412/Blip` · Docs/site: `https://meetblip.vercel.app/`
