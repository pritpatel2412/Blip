# Blip launch video — final voiceover script

Founder-style, warm, calm, first person. Guide voice: Kokoro-82M `af_heart`, ~2.7 words/s.
Timings are for the guide track (`brag-output/vo/line01..09.wav`); `demo/scripts/compute-timings.mjs`
re-measures them from `demo/audio/voiceover.wav` if you drop in your own recording.

| # | Scene (slot) | Line | Start | Duration | Ends |
|---|---|---|---|---|---|
| 1 | Hook (0–6s) | You work all day. Then someone asks, what did you actually get done? | 0.5s | 3.75s | 4.25s |
| 2 | Meet Blip (6–14s) | Meet Blip. A tiny pixel pet that lives on your desktop and understands your workday. | 6.5s | 5.12s | 11.6s |
| 3 | Morning goal (14–22s) | Start the day by telling Blip your goals. It keeps the thread, so you don't have to. | 14.4s | 4.63s | 19.0s |
| 4 | Flow state (22–32s) | As you work, Blip notices when you're locked in, and when you start to drift. A gentle nudge, never a lecture. | 22.4s | 6.46s | 28.9s |
| 5 | Pick your buddy (32–42s) | And it's yours. Ten different buddies, from a calm capybara to a disco mushroom. Pick the one that feels like you. | 32.5s | 6.98s | 39.5s |
| 6 | The timeline (42–52s) | Your day becomes a clear timeline. Not just time in apps, but what actually moved forward. | 42.4s | 5.27s | 47.7s |
| 7 | Nightly reflection (52–64s) | Every night, Blip sums up what you got done, what pulled your attention, and one small first step for tomorrow. | 52.4s | 6.04s | 58.4s |
| 8 | Private by design (64–73s) | And it's built to be private. Screenshots are read and deleted, never saved. Pause, block apps, or erase everything, any time. | 64.4s | 7.81s | 72.2s |
| 9 | Launch close (73–84s) | Blip. Your tiny workday buddy. Free for Windows. Launching today. | 77.8s | 3.80s | 81.6s |

## Edits made to the draft for claim accuracy

- Line 7: draft said *"what's still open"* — the app's nightly summary has no
  "open loops" field (see `demo/FEATURE_AUDIT.md`). Changed to *"what pulled
  your attention"*, which matches the real `time_sinks` / "Attention Traps" section.
- Line 8: trimmed so the whole line fits the 9s scene slot.
- "Free for Windows. Launching today." is founder-supplied launch copy
  (no pricing metadata exists in the repo to verify it against).

## Burned-in captions (also exported as blip-launch.srt)

The burned captions are short, chunked versions of these lines (3–6 words per
group, one group at a time) — the video stays fully understandable muted.
The `.srt` carries the full lines above, timed by `compute-timings.mjs`.
