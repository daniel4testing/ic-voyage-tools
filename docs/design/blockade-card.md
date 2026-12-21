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

## Live rounds, local time (1.6.5-beta.2, Dec 19)

Asked by Pengybr after Saturday's first real blockades:

- **The card stays once the blockade starts** and goes away by itself when it's over (or with ✕). Blockades being
  played at the same time share one card; a new warning for blockades about to start takes the card's headline, and any still being played stay listed under an "Under way" heading (Dec 20: beta.4 dropped them; real list `app/test/fixtures/blockades-meridian-2026-12-20-live-and-soon.json`).
- **Expanded:** under each island, "Round 2 under way · rounds won 0–1 · points 95–157" (attacker first, like the
  boxes), or "Break between rounds · next round at 19:55 · rounds won 1–0", or "Over: Black Flag won 2–1".
- **Collapsed:** each line ends with "Round 2 · 0–1" (or "Break · 1–0").
- **Barney fires every 45 seconds** while the card is up and the Warnings tab is open, and when you open the tab
  for a new warning (beta.3; firing only once made him look stuck).
- **The Warnings tab shows "1"** for a new blockade warning while another tab is open (beta.3).
- **Times on the computer's own clock**, in its own style ("18:30" or "6:30 PM"), not game time.
- **Reading the list:** every minute during a round, every 5 minutes in a break (every minute just before the next
  round), every minute around a start. Otherwise as before.
- **JSON while live** (real copy: `app/test/fixtures/blockades-emerald-2026-12-19-live.json`): `state` "active",
  `roundStarted` true during a round, `round` counted from 0 (0 = first round), `roundTime` the round's start,
  `teams[].roundsWon` and `teams[].points` (this round's). The end (seen Dec 20,
  `app/test/fixtures/blockades-emerald-2026-12-20-pukru-live.json`): `state` "completed", `round` -1, `winner` = the
  winning team's `teamId`, two rounds won. Not yet seen: a break; the app reads it as `roundStarted` false.
- **beta.2 bug, fixed in beta.3:** a list read more than 40 minutes before a start could wait 2 hours, so the card
  stayed on "starting now". The app now never waits past a blockade's start.

## Shorter card (1.6.5, Dec 20)

Asked by Pengybr after a design review (mockups approved Dec 20): with 5 blockades the live card was taller than the window.

- **Flags in plain text**, attacker first: "No Strings Attached vs No Bamboozles". No red or green boxes, because
  neither side is good or bad for the player (red means danger, green means good). The Brigand King keeps purple
  text; when a blockade is over, the winner's name turns `--good`.
- **Island names without "Island"** ("Kasidim"). The Discord DM keeps the full name.
- **One block per island**, divided by `--rule` lines: the island in bold with the round and rounds won on the right
  ("Round 2 · 0–1"), then the flags with this round's points on the right ("pts 95–157", in `--yellow`), or
  "next 19:55" during a break.
- **Before it starts:** big Barney with the cannon stays; the opening times sit under the headline.
- **Once it starts** (`.live`): Barney shrinks to 58 × 40 beside the headline; the line under it is
  "Updated every minute."
- **Collapsed:** the small Barney on the left, ▸ and ✕ at the top right on the first island's line (Pengybr: they always
  stay there; the first line keeps room for them). Each island keeps its name, round score and flags (Pengybr wants
  the flags kept), without the points. Below 340 px wide the small Barney steps aside so names fit.
