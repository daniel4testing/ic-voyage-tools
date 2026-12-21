# Blockade warning card (planned for 1.6.5)

Approved by Pengybr on Dec 18, 2026. Issue: #36. Mockup: [blockade-card-mockup.gif](blockade-card-mockup.gif)
(expanded on top, collapsed below; made-up flags and island).

## When and what

- 35 minutes before each blockade on the player's ocean (5 minutes before jobbing opens), leaving out "(event)" ones.
- Data from the ocean's yoweb blockade JSON, read by the app itself. Waiting on the JSON captured after Friday's
  declarations to confirm the fields.
- Optional Discord DM, like other warnings.

## The card (Warnings tab, coffee card's frame and style)

- A 4 px strip in `--alarm` on top, so it reads as a warning.
- No buttons. Top right: **▾** to collapse and **✕** to close. The app remembers collapsed or expanded for the next card.
- **Expanded:** Barney firing the cannon across the top (112 px high, on a soft dark patch); the headline
  "Blockade jobbing opens in 5 minutes" in `--head` and `--sun`; the island in bold; the attacker in a red box
  (`--alarm`), "attack", the defender in a green box (`--good`); then "Jobbing opens at **18:00**, the first round
  starts at **18:30**. Best of 3 rounds." with the times in `--yellow`, in game time.
- **Collapsed:** one line: the small cannon Barney (76 × 47), the island, and "Attacker vs Defender" in the same boxes.
  **▸** expands it.
- Barney fires once when the card appears, then rests with the fuse fizzing. "Barney still" stops him.

## Decided after Friday's JSON (Dec 18)

- **One card for all blockades with the same start time** (several often start together), so players aren't spammed.
  Expanded: the headline ("3 blockades: jobbing opens in 5 minutes"), then each island with its flags and times.
  **Collapsed: one line per blockade** (island + defender vs attacker), with the small cannon Barney once.
- **The Brigand King:** role `brigand_king` (with `kingPower`). Shown as "Brigand King" in the attacker's red box.
- **One attacker per blockade:** two flags attacking one island isn't possible any more (older event data had it; ignore).
- **JSON fields used:** `event` (true = skip), `state` ("pending" before), `roundTime` (first round start, ms; to be
  confirmed against the status page's countdown), `island`, `teams[].name`, `teams[].role`.

## Oceans (Dec 18)

- Active oceans with blockades: **Emerald, Meridian, Cerulean**, all at `https://<ocean>.puzzlepirates.com/yoweb/blockade/json.wm`
  with the same format. Obsidian isn't active: no checks there.
- Test files from Friday's declarations: `app/test/fixtures/blockades-{emerald,meridian,cerulean}-2026-12-18.json`
  (Cerulean has none this weekend: the empty case).
- The app reads only that one page per ocean (a new allowed address on the native side); privacy and Store notes get a line.
- Settings: "Blockade warnings", on by default; optional Discord DM like other warnings.

## Barney: war mode, cannon

[`docs/barney/war/barney-war-cannon.svg`](../barney/war/barney-war-cannon.svg) (approved Dec 18). The locked body
from the master drawing, with the slanted "fierce" lids (same technique as the grumpy coffee face) and the coffee
faces' arm holding a lit match to a small deck cannon. Fuse fizz, flash, recoil, cannonball, smoke, and Barney
blinks at the bang. When it goes into the app: add it to docs/BARNEY.md's table and the fingerprint test, with
Pengybr's okay as usual.
