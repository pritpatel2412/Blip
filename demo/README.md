# Blip launch video — re-render guide

Everything for the launch video lives here and in `brag-output/` (the working
HyperFrames project). Final deliverables land in `demo/out/`.

## Re-render everything (one command)

```bash
node demo/scripts/render-all.mjs
```

That computes voiceover timings, patches audio durations, checks + renders all
four compositions (delivery quality), and post-processes the main cut:
loudness normalization (−14 LUFS integrated, −1 dBTP true peak), the silent
captions-only variant, the poster frame, the contact sheet and `blip-launch.srt`.

Useful flags: `--post-only` (skip re-rendering), `--no-gif` (skip the gif).

### Swap in your own voiceover

1. Record 9 lines (see `demo/script.md`), with a real pause between each.
2. Save it as `demo/audio/voiceover.wav` (mono or stereo, any sample rate).
3. Run `node demo/scripts/render-all.mjs`.

`demo/scripts/compute-timings.mjs` splits the file by silence (≥0.35 s below
−38 dB), matches the 9 segments to the 9 lines in order, patches every
composition's audio clips, regenerates the `.srt`, and re-renders. Scene slots
are fixed (sum 84 s) — if a line is longer than its scene's room, the script
warns. Note: on-screen visual beats stay on the storyboard's timing; only the
voice + captions + SRT re-time.

## Outputs (in `demo/out/`)

Launch film files live in `demo/out/launch/`; the product-demo loop lives in
`demo/out/demo/`.

| File | What it is |
|---|---|
| `launch/blip-launch-16x9-1080p.mp4` | Main cut, 84 s, 1920×1080 @ 30 fps, voiceover + captions + music |
| `launch/blip-launch-16x9-captions-only.mp4` | Same cut, no audio (autoplay-muted use) |
| `launch/blip-teaser-16x9.mp4` | 21 s teaser |
| `launch/blip-launch-9x16.mp4` | Vertical social cut, 1080×1920, safe margins respected |
| `demo/blip-readme.gif` | 8 s loop, pet states + timeline (≤8 MB) |
| `launch/blip-launch-poster.png` | Poster frame (end card at 80 s) |
| `launch/blip-launch-contact-sheet.png` | 10 frames at scene boundaries |
| `launch/blip-launch.srt` | Full voiceover captions |

## Source of truth

- `demo/FEATURE_AUDIT.md` — every claim in the video, verified against the code.
- `demo/storyboard.md` — scene-by-scene shot list.
- `demo/script.md` — final voiceover script + timings.
- `brag-output/brag-plan.md` + `brag-output/composition-brief.md` — the creative brief.

## Toolchain + licenses (all free, local)

- **HyperFrames CLI 0.10.7** — composition, check, render.
- **GSAP 3.15** (vendored in `assets/vendor/`, standard Webflow/GSAP license) — animation.
- **Fredoka** (OFL 1.1, Google Fonts) — display/UI typeface, vendored in `assets/fonts/`.
- **Voiceover (guide): Kokoro-82M**, voice `af_heart`, run locally via
  `npx hyperframes tts`.
  - Model: Kokoro-82M v1.0 (hexgrad), **Apache-2.0** — commercial use permitted.
  - Runtime: kokoro-onnx (thewh1teagle), **MIT**.
  - Synthetic voice, no real person cloned or imitated.
- **Music:** "Happy Beats / Business Moves Vol. 12" by Sascha Ende (ende.app),
  **CC BY 4.0** — used at −17 dB under the voice; attribution:
  *Music: "Happy Beats / Business Moves Vol. 12" by Sascha Ende, CC BY 4.0
  (ende.app), modified (trimmed/faded).*
- **Pet sprites & logo:** Blip's own assets (`assets/pets/*`, `assets/brand/`), used as-is.
- **SFX:** none (the video is voice + bed only).

## Kept local by design

This branch is **local-only**: `git config branch.demo-video.pushRemote no-push`
makes any `git push` from `demo-video` fail instead of uploading. `origin`
has no `demo-video` branch. To publish anything, remove that guard and push
explicitly.

## Working project layout

```
brag-output/
  composition/            main 16:9 (root + 9 scene sub-compositions)
  composition-teaser/     21 s teaser (single file)
  composition-vertical/   9:16 recomposition (single file)
  composition-gif/        8 s README loop (single file)
  vo/                     guide TTS lines (line01..09.wav + .txt)
  renders/                raw renders
  timings.json            computed voiceover timings
demo/
  out/                    final deliverables
  scripts/                compute-timings.mjs, render-all.mjs
  audio/                  drop voiceover.wav here to re-voice the film
```

No product-code changes were needed for this video: all demo data is synthetic
and lives inside the compositions (see `demo/FEATURE_AUDIT.md` §5).
