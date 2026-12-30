# Barney: the locked drawing

Barney the barnacle is final. This page records exactly how he is drawn so that nobody,
person or AI, redraws or "improves" him. Every Barney in the app is built from the same
body, and a test (`app/test/barney-lock.test.ts`) fails, which stops the build, if any
drawing of him changes.

**Master drawing:** [`docs/barney/barney-master.svg`](barney/barney-master.svg), an exact
copy of the header Barney in `app/index.html`. All numbers below are in its 100-unit
drawing space (viewBox `11 35 78 54`).

## Where he lives

| Drawing | File |
|---|---|
| Header Barney (the master) | `app/index.html` (`<svg class="barney">`) |
| Cheer, sad, sleepy, coin | `app/src/barney-faces.ts` |
| Coffee notes: hungry, sad, crying, grumpy (approved Dec 17) | `app/src/barney-faces.ts`, made by `docs/barney/coffee-faces.py` |
| War mode: the cannon, for blockade warnings (approved Dec 18) | `app/src/barney-faces.ts`, made by `docs/barney/war-faces.py` |
| Snorkel, for sink runs in Atlantis (1.9, approved Dec 30) | `app/src/barney-faces.ts`, made by `docs/barney/sink-face.mjs` from the master copy |
| Discord profile: calm, Santa hat, cannon, animated (1.7) | `docs/site/img/discord-barney-*.gif`, made by `docs/barney/discord-gifs.mjs` from the drawings above |
| Discord profile: counting coins (shoppes) and dodging tentacles (Kraken Hunt), animated (2.0, approved Dec 25) | `docs/site/img/discord-barney-{coins,tentacles}.gif`, drawn in `docs/barney/discord-scenes.mjs` from the master copy |
| The website's bigger moments: hiding in his shell, the flag, the ✓ sign (approved Dec 22) | `worker/scripts/barney-scenes.mjs`, cut from the master copy |
| DJ Barney, dancing and asleep with his headphones, in the music bar (2.0, approved Dec 28) | `app/src/barney-faces.ts`, made by `docs/barney/music-faces.py` |
| Pixel Barney at the shoppe counters (2.0) | `app/src/shoppe-pics/`, made by `app/scripts/shoppe-scenes.py` |
| App and Store icons | `app/src-tauri/icons/` (PNG and ICO) |
| Master copy | `docs/barney/barney-master.svg` |

## Colours (exact hex)

| Part | Colour |
|---|---|
| Shell plates, left to right | `#a7aa8e`, `#c9caaf`, `#ebead5`, `#d9d9c1`, `#b3b59a` |
| Seams between plates | `#8d8f74` |
| Opening (dark mouth) | `#0f2633` |
| Lip (the zigzag) | `#ebead5` |
| Outline (shell, lip, eyes, pupils) | `#2a2208` |
| Eye whites, glints, shine stripe | `#ffffff` |
| Ground shadow | `#000000` at 28% |
| Props only (coin, sparkles) | `#f0d64a` with `#2a2208` outline |
| Props only (sleep Zs) | `#9fb3bb` |

## Shape and proportions

- **Shell:** a trapezoid, base from x 14 to 86 at y 84 (72 wide), top from x 33 to 67 at
  y 50 (34 wide), 34 high. The top is a little under half the base.
- **Plates:** five upright plates meeting at the top at x 39, 46, 54, 61 and at the base at
  x 27, 42, 58, 73. The middle plate is the lightest; the outer ones are the darkest.
- **Seams:** four lines along the plate joins, 1.6 wide.
- **Opening:** an ellipse centred at (50, 50), 30 wide and 9 high.
- **Lip:** a zigzag of five points across the opening (x 33 to 67, points up to y 46), with a
  soft curve underneath down to y 55.5. Outline 2, rounded joins.
- **Shine:** one white stripe from (45, 56) to (41, 79), 2.6 wide, 55% opacity, round ends.
- **Ground shadow:** an ellipse centred at (50, 85), 76 wide and 8 high.

## Eyes

- Two eyes, centred at (42.5, 45) and (57.5, 45): 15 apart, peeking over the lip.
- Each eye: radius 6.8, white, outline 2.4.
- Pupil: radius 3.3, `#2a2208`, set 2.4 right and 0.5 down from the eye's centre.
- Glint: radius 1, white, at the pupil's upper right (3.4 right, 0.8 up from the eye's centre).

## Outline

- Shell outline: `#2a2208`, width 3, rounded joins.
- Lip outline 2, eye outline 2.4, both `#2a2208`.

## What may change, and what never changes

**May change** (new poses or faces still need Pengybr's okay first, built from these same
shapes and colours):

- Where the pupils look, how the eyes open, blink or pop (scale), and the expression drawn
  with them.
- Small props around him: the coin, sparkles, sleep Zs.
- His small beige arm, holding a prop (coffee, cannon, flag, sign). It ends in a round tip: never a hand or fingers.
- His headphones in the music bar: yellow (`#f0d64a`, cups `#d1b82a`), the band behind his eyes and the cups in front.
- Seasonal props drawn as a separate layer on top of him: the Santa hat (Dec 15 to Jan 6, `app/src/santa-hat.ts`,
  `.bn-hat` in `app/index.html`). While he wears it he is shown 12% smaller and 1.5px lower to make room.
- Animation (hop, slump, nudge, glance), size on screen and cropping (viewBox).

**Never changes:**

- The shell: its outline, the five plates, the seams, the opening, the lip and the shine.
- The colours above.
- The outline colour and widths.
- The ground shadow.

## Changing a drawing on purpose

1. Get Pengybr's okay first, for the exact change.
2. Make the change from the existing shapes (never redraw).
3. Run `cd app && npx vitest run test/barney-lock.test.ts`. It fails and prints the new
   fingerprints.
4. Only with Pengybr's okay, paste them into `app/test/barney-lock.json` and say so in the
   commit message.
