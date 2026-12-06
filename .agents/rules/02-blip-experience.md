---
trigger: always_on
description: Blip look and feel, motion, copy voice and delight standards. Applies to any UI, animation or text change.
---

# Blip experience rules ("make it feel alive, cute and polished")

## Look
- Flat brand only: off-white #F6F3EE, ink #1F1A17, coral #FF6B4A as the single accent. No gradients, glow, glassmorphism or stock effects. Depth comes from scale, layering and flat shadows.
- Pixel art stays crisp: integer scaling, nearest-neighbor rendering (`image-rendering: pixelated`). Use the sprites in assets/pets only. Never redraw a pet. Accessories and auras are separate transparent PNG layers.
- Typography: one rounded geometric sans, matching the logo wordmark.

## Motion
- Entrances use `cubic-bezier(0.22, 1, 0.36, 1)` for 180 to 320 ms. Exits are faster. Pets use springs and squash-and-stretch snapped to the pixel grid.
- Animate transform and opacity only. At most 3 things moving at once. 60 fps on the target machine.
- Respect reduced motion (static or minimal alternatives).

## Every feature ships with five things
1. A visible pet reaction. 2. A short message. 3. An off switch in Settings. 4. A friendly empty state. 5. A "why" explanation (what caused this, in plain words).

## Voice of the pet
- Warm, playful, short: bubbles are 12 words or fewer. Second person. Celebrate effort and comebacks.
- NEVER shame, guilt-trip, scare, or use fake urgency. The pet never dies, leaves or gets "punished". Its worst state is cozy and sleepy, and it recovers fast.
- All text lives in `src/strings/en.json` with keys (no hard-coded strings), with variants per personality dial. This makes Hindi, Gujarati and Hinglish packs possible later.

## Interaction delight
- Hover: the pet looks at the cursor. Click: hearts and a happy hop. Double-click: a jump. Drag: it dangles while carried. Idle: tiny behaviors (blink, stretch, yawn) on a seeded random schedule. It sleeps at night and wakes on activity.

## Accessibility and polish
- Keyboard reachable controls, sufficient contrast, status never shown by color alone, text at least 12 px, sound OFF by default.
- Check every screen at 100% and 150% display scaling, with a light and a dark taskbar.
- If something looks like a developer placeholder, it is not done.
