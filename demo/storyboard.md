# Blip launch video — storyboard

Main cut: 1920×1080 @ 30 fps, 84 s. Flat brand system: off-white `#F6F3EE`,
ink `#1F1A17`, single accent coral `#FF6B4A` (text accent `#E96244` for WCAG).
Type: Fredoka, word-by-word entrances (blur 6→0 + opacity, 0.13 s each, 0.067 s
stagger). Eases: `power4.out`/`expo`-family arrivals, `power3.in` exits, exits
40–50% shorter. All pixel art integer-scaled, `image-rendering: pixelated`.
Every claim on screen is verified in `demo/FEATURE_AUDIT.md`.

| Scene | Time | Beat |
|---|---|---|
| 1. Hook | 0–6s | "You work all day. Then someone asks, — what did you actually get done?" word-by-word; five generic flat windows (invented apps only) jitter, then collapse into a single coral dot (waves of 3+2, power4.in). Dot pops at the last word. |
| 2. Meet Blip | 6–14s | Match cut: the dot grows into Mochi (real cat sprite) with pixel-quantized squash & stretch, taskbar line rises, bubble "Hi! I'm Mochi 🐾", captions "Meet Blip. / A tiny pixel pet / that understands your workday." Exit: pet zooms past camera (power3.in, cut at fastest frame). |
| 3. Morning goal | 14–22s | Goals & Focus card (real labels: "Today's Top 1–3 Goals", "Morning ritual", placeholder "e.g., Ship authentication flow or write thesis chapter", category chips, "Add Goal"). Cursor enters on a curve, types "Ship the offline sync engine", clicks Add Goal, row lands; pet nods; "Mood 80%" meter fills. Captions "Set your goal. / Blip keeps the thread." Dip cut out. |
| 4. Flow state | 22–32s | Day time-lapse: clock 09:00→17:30 ticks; window crossfades fluxnotes→Blink Code→Browser (capybara video)→Blink Code; Mint focused → Boba idle → Bandit distracted → Bandit alert with the REAL nudge template "Notice you wandered off a bit — no worries at all! Let's take one small step forward." → Mint focused. Captions "…when you're locked in / …start to drift / A gentle nudge. / Never a lecture." |
| 5. Pick your buddy | 32–42s | All 10 real sprites pop in a 5×2 grid, each with a signature move: Mochi sparkle, Mint flame puff (pixel squares), Lotl head-bob, Capy sway, Boba bounce, Tardi helmet tap, Peeper full spin, Sir Pickle sword raise, Spore flash + burst, Bandit flips a pixel star coin. Cursor picks Bandit; card lifts, others dim; Bandit shrinks into the dashboard header spot (match cut into scene 6). Captions "Ten different buddies. / From a calm capybara / to a disco mushroom. / Pick yours." |
| 6. The timeline | 42–52s | Dashboard Today tab (real labels): Focus Score counts 0→72/100, Total Active Time 5h 40m, Context Switches 12, Category Breakdown bars (coding 62% coral, learning 18, writing 8, entertainment 7, admin 5), Live Activity Stream rows. Rack-focus: score content pushes in 1.5×, other panels dim. Captions "Your day becomes a clear timeline. / …what actually moved forward." |
| 7. Nightly reflection | 52–64s | Colour flood to ink (night). Capy (sleepy) blinks with pixel zzz; cursor taps "Generate Summary"; card opens: headline "Deep work, shipped, and one honest detour.", then Daily Wins ×3, Attention Traps ×2, One Experiment for Tomorrow, "Note from Capy" (celebrate sprite, real app pattern). Sections slide in one by one. Captions "Every night, Blip sums up / what you got done, / what pulled your attention, / one small first step for tomorrow." |
| 8. Private by design | 64–73s | Iris wipe from the night into off-white. Flow diagram exactly as coded: Screenshot (≤900 px, in memory) → OCR on device (no upload) → Image deleted (buffer released) → Snippet stays local (cleared after 7 days); stamp "never written to disk". Real settings rows click on: Titles Only Mode, Blocklist Keywords, Pause tracking (Ctrl+Alt+P), Delete all my data; real app line quoted: "Raw OCR never leaves your device." Captions "Built to be private. / Screenshots are read and deleted. / Never saved. / Pause, block apps, erase everything." Exit: coral circle iris-in covers the frame. |
| 9. Launch close | 73–84s | Coral flood resolves; all 10 pets cross the stage in a conga line (enter, squash-land, bounce, exit; 0.42 s apart); Bandit flips the star coin up into the logo mark; logo lands (real `blip-logo-transparent.png`), confetti pixel squares; lockup: "Blip. Your tiny workday buddy." / "Free for Windows. Launching today." / `[download link]` button. Held ~2 s to 84 s. |

## Transitions (5 kinds, all caused)

1. Carry-across: dot → Mochi (S1→S2).
2. Zoom-through the pet (S2→S3).
3. Dip cut on the nod (S3→S4).
4. Hard cut mid-state (S4→S5) and carry-across: Bandit shrinks into the
   dashboard header (S5→S6).
5. Colour flood to ink (S6→S7) and iris circle wipes on the logo's dot
   (S7→S8→S9).

## Motion budget

At most 3 simultaneous movers per moment; 0.4 s rhythm units; titles land dead
still and hold (≥0.8 s for any readable line); no linear UI motion; pixel
squash/stretch quantized to the sprite grid.

## Variants

- **Teaser (21 s)**: hook → meet → buddies grid → end card (VO lines 1, 2, 5, 9).
- **Vertical (84 s)**: same nine scenes recomposed for 1080×1920 inside the
  9:16 safe zone (text inside 288–1248 down / 120–888 across, narrowing to 780
  below y 840); buddies scene becomes a smooth 10-pet carousel.
- **README gif (8 s loop)**: Mochi cycling 7 states + focus score counting up +
  mini timeline bar + wordmark.
