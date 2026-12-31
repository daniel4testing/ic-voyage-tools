# Barnacle design guide

Last updated: Dec 15, 2026. The source of truth for how the app looks from 1.6 on: check every change against it, and update it in the same pull request when a design choice changes.

## Purpose and principles

The 1.6 look, "Calm", borrows Puzzle Pirates' own palette (deep sea blue, gold frames, yellow numbers, the sage chat strip), and it is calm so you can read it at a glance in the middle of a fight. Every rule below follows from that.

![The five main tabs at 360 px: Warnings, Pillage, Damage, Crew and Hunt](docs/design/overview.png)

*The app at its usual docked width (360 px), mid-pillage and mid-hunt.*

Who it's for: players running a pillage or a sea monster hunt with the game open beside the app. The app is docked next to the game, often in a narrow window, and is glanced at for seconds between puzzles. It's a transient tool, not a place to work for hours.

The principles, in the order they win when they clash:

1. **Readable mid-fight.** The numbers you act on (damage, shots to max, the hunt clock) are the biggest and brightest things on screen.
2. **One meaning per color.** Gold means selected or the main action. Yellow means a number. Red means danger or an enemy. Green means good or done. Nothing uses those colors for decoration.
3. **One style per kind of thing.** All actions are buttons, never links, and a button looks the same on every tab. Links are only for help and for going somewhere.
4. **Nothing spills or gets cut, at any width.** Every screen works from 280 px wide (a squeezed docked window at 150% scaling) up to a full screen.
5. **The two Split windows mirror each other.** Docked side by side, every row of our ship and the enemy ship sits at the same height.
6. **Quiet until it matters.** Tips are hidden unless switched on, and cards only get a colored top edge when they need attention.

The styles live in two files. `app/src/styles.css` is the base layout. `app/src/look.css` loads after it and holds everything in this guide. When the two disagree, `look.css` wins.

## Colors

Use the tokens in `look.css` `:root`, never new hex values. The few fixed hex values in the second table are the only ones allowed outside the tokens.

![Color swatches for every token, with hex values and uses](docs/design/colors.png)

| Token | Hex | Use it for |
| --- | --- | --- |
| `--harbor` | #142f3d | Window background |
| `--deck` | #1b3d4f | Cards and panels, unselected tabs |
| `--deck-2` | #0f2633 | Wells: inputs, picture frames, bars, the header |
| `--parchment` | #e6ecee | Main text, headings, button labels |
| `--salt` | #9fb3bb | Secondary text, hints, labels, disabled |
| `--brass` | #d1b82a | Selected tab, the main (primary) button, selected switch side |
| `--gold` | #b4a135 | The Pillage / SMH mode switch: its outline and selected side |
| `--sun` | #f0d64a | Focus outline, warning-ish highlights |
| `--yellow` | #fff262 | Numbers only: shots, damage, counts, the hunt clock |
| `--edge` | #3a2f0c | Dark edge around gold frames and the selected tab |
| `--navy` | #022158 | Text on brass, gold and sage |
| `--sage` | #d7d7be | The chat strip (score, pillage summary) |
| `--sage-2` | #c4c7ac | Outlined button labels, −/+ boxes on the strip |
| `--steel` | #68839e | Quiet outlines, picture frames, help "?" |
| `--rule` | #2b5670 | Divider lines between rows |
| `--us` | #7fb4e8 | Our ship: its title and damage bar |
| `--them` | #ef8a72 | The enemy ship: its title and damage bar |
| `--alarm` | #ef8a72 | Errors, blocklist warnings, lost battles |
| `--good` | #8fc79a | Won battles, paid, status OK, the hunt break |

| Fixed value | Use it for |
| --- | --- |
| #7f7442 | Card frames (muted brass, so gold stays for "selected") |
| #4a6878 | Outlines of secondary buttons, inputs, dropdowns and switches |
| #2b5670 / #356a86 | Shot buttons (Damage tab) and their hover |
| #22465a | Hover fill of outlined buttons, Undo, jump links |
| #a9c9e6 | Links and fold-out titles ("Pay rules", "Ship details") |
| #f4a492 / #b8604c | Danger buttons: label / outline |
| #9a2f1f | The losses number on the sage strip |
| #e6b84a | Status dot: needs attention |

Text contrast is checked against its background: body text at least 4.5:1, so `--salt` is the dimmest text allowed on `--deck`.

## Type

Two fonts: Bree Serif, the pirate font, for headings, tabs and numbers, and Tahoma for everything you read or press.

| Font | Stack | Use it for |
| --- | --- | --- |
| Heading font | `var(--head)`: "Bree Serif", Georgia, serif | Headings, tabs, the enemy strip, big numbers, table headers, the hunt clock |
| Body font | Tahoma, Verdana, "Segoe UI", sans-serif | Body text, buttons (bold, 700), labels, inputs, ship names |

Bree Serif ships inside the app (`@fontsource/bree-serif`, imported at the top of `main.ts` and `enemy.ts`), so it never depends on what's installed. It has one weight: always `font-weight: 400`, never bold.

The base size is 14 px. Use rem so Windows scaling enlarges everything evenly.

| Role | Size | Font | Example |
| --- | --- | --- | --- |
| Hunt clock | 3.2rem | Heading, yellow | 0:59 |
| Damage numbers | 1rem to 1.55rem (scales with the card) | Heading, yellow | 0 / 6 |
| Page heading (h1) | 1.15rem | Heading | Blocklists |
| Section heading (h2) | 1.05rem | Heading | Greedies |
| Card titles | 1rem | Heading, our blue or enemy red | Our ship |
| Buttons | 1rem; small buttons 0.85rem | Body, bold | Add pirate |
| Tabs | 0.86rem (0.74rem at 320 px and under) | Heading | Warnings |
| Body and table text | 14 px | Body | Pengybr on Emerald |
| Ship type, name, percentage | 0.875rem | Body | Sloop |
| Hints and secondary lines | 0.78rem to 0.85rem | Body, `--salt` | 0 pirates · only on this PC |
| Tiny labels under numbers | 0.6875rem | Body, `--salt` | to max |

Rules:

- Yellow is for numbers only. Headings are parchment, not yellow.
- Italics only for placeholders ("Not aboard", "No battle"), never for names.
- No ALL CAPS and no letter spacing on labels, except the small "SHOTS TAKEN / MAXED AT" row.
- Numbers in table columns use tabular figures (font-variant-numeric: tabular-nums) so they line up.

## Spacing, corners and frames

Every block on a tab is 0.75rem (about 10 px) from the next, set once on the tab's column, so you never add margins between cards.

| What | Value |
| --- | --- |
| Gap between blocks on a tab | 0.75rem |
| Gap below the tabs (top of a tab) | 1.05rem |
| Gap between buttons in a row | 0.35rem (0.3rem in tight rows) |
| Gap between shot buttons | 0.45rem |
| Card padding | 0.75rem 0.8rem (panels); 0.7rem (score card, hunt clock); 0.55rem (compact ship cards) |
| Row padding in lists | 0.35rem to 0.4rem top and bottom, 0.6rem sides |
| Header bar padding | 0.6rem 0.9rem 0.7rem (0.7rem sides when narrow) |
| Tabs row padding | 0.6rem top, 8px sides, 3px gap between tabs |

| Corners | Radius |
| --- | --- |
| Cards and panels | 10px |
| Tabs | 9px top corners only |
| Buttons, switches, shot buttons | 14px (pill-like) |
| Inputs, dropdowns, picture frames, list wells | 8px |
| −/+ boxes on the strip | 4px |

Frames and lines:

- **Top-level cards** get the frame: 2px solid #7f7442 with a 1px `--edge` shadow around it. Nothing inside a card gets a frame of its own.
- **Rows inside a card** are separated by a 1px `--rule` line, never boxed.
- **Attention** is a 4px colored top edge on the card: `--alarm` for a blocklisted pirate, `--brass` for an applicant, `--good` for the pay card, `--brass` for the hunt clock.
- **Battle rows** get a 4px left edge: green won, red lost or sunk, steel in progress.
- **A divider** (1px #2f4b5a) sets off something rare or risky, like "Start a new pillage" or the Settings jump buttons.

Window sizes:

| Window | Default | Smallest |
| --- | --- | --- |
| Main window | 360 × (game height when docked) | 300 wide when moved by hand; 280 when docking squeezes it |
| Enemy window (Split) | 340 × 640 | 280 × 380 |

The app docks beside the game and takes the game's height. If the space beside the game is narrower than the window, docking shrinks it, down to 280 px (`MIN_DOCK_WIDTH` in `lib.rs`). So every screen must work at 280 px.

## Components

Reuse these classes. A new screen built only from them already looks right.

![The components as they look in the app: buttons, switches, the chat strip, tabs, alert card, table, score card, hunt clock, pay card and shot buttons](docs/design/components.png)

*Every component below, as it looks in the app.*

### Buttons

There are four kinds of button. Pick by importance, not by place.

| Kind | Class | Looks like | Use it for |
| --- | --- | --- | --- |
| Main action | `primary` | Brass fill, navy text, dark edge | The one thing this card is for: Pay 2 gunners, Plank. At most one per card. |
| Action | `secondary` (+ `small-btn` in cards and rows) | Transparent, 1px #4a6878 outline, `--sage-2` text; #22465a on hover | Everything else: Add pirate, Manage lists, Copy, Edit, Remove |
| Danger | `secondary small-btn danger` | Salmon text and outline | Deletes or wipes data: Delete this list, Start a new pillage. Always asks first. |
| Shot button | `cmp-btn` / `act` | Filled #2b5670, pixel icon, flashes yellow when pressed | Only the Damage tab's One shot, Two shots, Rock / edge, Ram |

- A disabled main button turns into a dashed outline with `--salt` text, so it never looks pressable ("Nobody left to pay").
- Actions are always buttons. Links (`link`, #a9c9e6, dotted underline) are only for help and for going somewhere.
- Buttons in a row sit in a `btn-row` with even gaps. Never separate them with " · ".
- Labels say what happens, in two or three words: "Hand off this pillage", not "Hand off".
- Small buttons inside tables and alert cards shrink to 0.78rem and 24px tall.

### Switches

`seg` is a two-sided switch with a 1px #4a6878 outline; the selected side fills with `--brass`. Use it for views (This pillage / History, Per segment / Fixed for the hunt). `seg mini` is the small inline one (Battle / Pillage). Labels stay on one line.

### Tabs

Heading font, 0.86rem, on a `--deck-2` row with a 3px `--brass` line underneath. The selected tab fills with `--brass` and navy text. Tabs grow to their label's width and share the leftover space; only at 320 px and under do they shrink, using smaller text at the same row height.

### Cards and panels

`panel` is the standard card: `--deck` fill, the muted brass frame, 10px corners, a heading with its pixel icon and a "?" help button beside it. Other cards use the same frame: `score-panel`, `ship-card`, `cmp-col`, `hunt-clock`, `cards li` (alerts), `modal-box`.

### The chat strip

The game's sage strip, with a pointed right end, for one-line summaries: the Wins / Losses score and "Pillage since 20:05: 1 battle." Sage background, navy text, heading font. Keep content clear of the point (about 12 px).

### Inputs and dropdowns

`--deck-2` fill, 1px #4a6878 outline, 8px corners; a 2px `--sun` outline on focus. A dropdown is never wider than its box. Number fields that hold money are text fields that show commas (5,000).

### Lists and tables

Rows are separated by 1px `--rule` lines, never boxed. Table headers (`grid th`) use the heading font in `--sun` with a 2px `--gold` line under them.

### Alerts

A blocklisted pirate is a card (`cards li`) with a 4px red top edge, a skull and their name. An applicant gets a brass top edge and a bell. Under the name: what happened, the reason, the time in game, then the actions as small buttons.

### Help

Every heading or setting that needs explaining gets a round "?" (`qhelp`, steel outline) right after its label, never on a line of its own. Tips under settings are hidden unless "Show tips under each setting" is on; safety notes always show.

### Status

The dot in the header: green reading, amber needs attention, red not reading, steel off. In Settings, status is plain text with a ✓ or –, not chips.

## Damage counter layouts

The damage counter is the screen read mid-fight, so it has the strictest rules: our ship and the enemy ship are always mirror images.

| Layout | When | What it shows |
| --- | --- | --- |
| Compact | Default under 620 px wide | Two ship cards side by side, the shot buttons in two columns under them, one Ram button across both, then the score card |
| Wide | 620 px and wider | The same, with more room: card contents are centred |
| Split | Chosen in Settings | Our ship in the main window, the enemy in its own window docked on the other side of the game |

![Compact layout next to the Split layout's two windows](docs/design/split.png)

*Compact on the left. Split on the right: the enemy window's strip matches the tabs row, so both cards start at the same height.*

![The Wide layout at 720 px](docs/design/wide.png)

*Wide: the same cards with more room, contents centred.*

Each ship card has the same rows in the same order: title (Our ship in `--us` blue with an anchor, Enemy in `--them` red with a skull), the ship picker, the picture, the vessel name, the damage number, the damage bar.

Mirror rules:

- **The vessel name always has its own row** under the picture, whether short or long, so both cards keep the same shape.
- **A card never stretches** to match the other's height: rows keep their own height (`align-content: start`).
- **The enemy's ship picture is flipped**, so the two ships face each other.
- **The damage number gets a full-width row**, sized from 1rem to 1.55rem to fit "99.5 / 99.5".
- **Split windows line up row for row.** The enemy window's strip under its title bar has exactly the tabs row's height, padding, border, font and line height, and its card starts after the same 1.05rem gap. If you change the tabs, change `.enemy-strip .strip-tab` the same way.

The score card holds the Wins / Losses strip, then Post to vessel, Copy score and the ⋯ menu, then the "Post to vessel chat" choice with the help "?" at the end of that row.

When keyboard shortcuts are on, each shot button shows its key in small `--salt` text under the label.

## Icons and images

All icons are our own pixel drawings on a 12 × 12 grid, so they match the game's look without copying its art.

- **Where they live:** `app/scripts/pixel-icons.py` draws them and writes `app/src/icons.css`, one CSS variable per icon (`--icon-skull`, `--icon-coin` …). Never edit `icons.css` by hand: change the script and run it again.
- **How to use one:** add `data-icon="skull"` to a heading or button. It draws the icon before the label at 22 × 22 px (20 px on shot buttons, 18 px in narrow windows), crisp with `image-rendering: pixelated`.
- **The set:** bell, scroll, flag, pirate, chest, coin, hourglass, compass, gear, ball, skull, bottle, shot1, shot2, rock, ram, anchorlight.
- **Meanings:** skull = enemy or blocklisted, bell = someone applied, coin = pay or wins, bottle = post to vessel chat, scroll = copy or history, flag = blocklists. Keep one meaning per icon.
- **Decoration goes first when space runs out.** At 340 px and under, the icons on the score strip and its buttons are hidden; the words stay.

**Barney's coffee notes** (1.6.0, `app/src/coffee.ts`): a card at the bottom of the Warnings tab, never a pop-up, and never next to a warning or during a battle. First 3 days after 1.6 first runs, then 15, 30 and every 60 days after "Maybe later", 90 after "Buy Barney a coffee", each with the next of four Barneys (hungry, sad, crying, grumpy). Off with the switch in Settings › Support Barnacle. **Standing note:** keep adding messages over time, including seasonal Barneys (Santa in December, Easter, Halloween); each new face needs Pengybr's okay and is built from Barney's own shapes.

**Barney is locked.** His exact colours, shapes and what may or may not change are in [docs/BARNEY.md](docs/BARNEY.md), with the master drawing in `docs/barney/barney-master.svg`. A test fingerprints every drawing of him and stops the build if one changes; the fingerprints are only updated with Pengybr's okay.

**The app icon is Barney the barnacle** (`app/src-tauri/icons/`, made from the brand kit). It is the one exception to the frame rule: its tile is ringed in `--brass` #d1b82a with a thin dark `--edge` line, so it stands out on the taskbar and in the Store. Inside the app, cards keep the muted #7f7442 frame. In the header Barney blinks and glances; on a blocklist warning his eyes pop. On the One shot and Two shots buttons he cheers ("Yay!") or looks sad ("Barnacles!"). Only the app's "Animate Barney" setting keeps him still; Windows' animation setting doesn't, because many players turn that off for speed.

Ship pictures are the game's own dock pictures (© Grey Havens), stored in `app/src/ship-pics/`. Every ship sits in the same frame: 96 × 66 px with the picture fitted inside 84 × 52 (58 × 42 thumbnails on compact cards), so a war frigate and a sloop look the same size. Never scale ships to their real size: players read that as a bug.

## Writing

Write like a pirate talking on the vessel: short, plain, in the game's own words.

| Rule | Write | Not |
| --- | --- | --- |
| Game words, the way players say them | greedies, pillage, SMH, jobber, plank, PoE | hits, raid, hunt event |
| Players, crew or "you", never "officers" (nobody says it that way in game); only the game's own chat names say officer | whoever is taking over | the officer taking over |
| Buttons say what happens | Pay 2 gunners | Submit, OK, Confirm |
| Pirate names only, never Discord names | Bilgesnout | Primer#1234 |
| Made-up pirates in pictures, examples and tests, never real players, above all on a blocklist | Marrowind, Quillfin | A name from a real chat log |
| Money with commas, "PoE" after totals | 5,000 each (10,000 PoE) | 5000 |
| Times as hours and minutes, the full time on hover | 20:05 | 20:05:00 |
| Status in the moment | Counting greedies… | Ending… |
| Empty states say what will appear and when | Finished pillages and hunts show up here. | No data |
| Errors say what happened and what to do | Choose your chat log in Settings to get warnings. | Error: no log |

More rules:

- Sentence case everywhere ("Manage lists", not "Manage Lists").
- Never blame the game or the player in a message, but do explain when a limit comes from the game ("The game only logs pirates coming aboard after you did").
- Confirmation boxes name the thing and what will be lost: "Replace your current pillage (3 battles) with Pengybr's?"
- Anything typed into the game is only ever `/pay`, `/plank` or `/vessel`, and the app shows the exact text before it's sent.

## Narrow windows and Windows scaling

Windows scaling makes the window narrower in CSS pixels: a 437-pixel-wide window at 150% is only 291 px to the app. With docking squeezing windows down to 280 px, that's the width every screen is designed and tested for.

![The Damage tab at 360 px and at 280 px](docs/design/narrow.png)

*The same screen at 360 and 280 px: smaller tab text and tighter strip, nothing cut or spilling.*

When space runs out, give things up in this order:

1. Decorative icons (the score strip and its buttons, at 340 px and under).
2. Padding and gaps.
3. Text size, a step at a time, never below 0.74rem, and the row height stays the same.
4. Wrapping: a label goes above its control, a two-word button wraps to two lines.
5. Never: cutting a button or tab label with "…" (long ship and vessel names may end in "…", with the full name on hover), making the window scroll sideways, or anything spilling past its card.

The width steps in `look.css`:

| Width | What changes |
| --- | --- |
| 620 px and over | Damage counter switches to Wide |
| 460 px and under | Header drops the app name (the title bar already shows it) |
| 420 px and under | Smaller title; Settings labels sit above their controls |
| 380 px and under | Shot buttons tighten so "Rock / edge" stays on one line |
| 360 px and under | "Post to vessel chat" sits above its dropdown |
| 340 px and under | Score strip and its buttons drop their icons |
| 320 px and under | Tabs shrink to 0.74rem at the same height; hand-off buttons may wrap |
| 300 px and under | Score strip tightens to its smallest size |

Two rules that keep the rest from breaking:

- **Everything inside a card can shrink:** `min-width: 0` on flex and grid children, and `minmax(0, 1fr)` instead of `1fr` in grids. Without it, one long word or dropdown option makes the whole card wider than the window.
- **Change things only inside a width step.** The tabs bug in beta 9.7 came from letting tabs shrink at every width, which cut "Warnings" at normal sizes.

## Building and checking a screen

Build from the parts above, then check it the way a player will see it: narrow, docked, mid-fight.

| File | What's in it |
| --- | --- |
| `app/src/styles.css` | Base layout (loaded first) |
| `app/src/look.css` | The 1.6 look: every rule in this guide (loaded second, wins) |
| `app/src/icons.css` | Pixel icons, generated by `app/scripts/pixel-icons.py` |
| `app/index.html` / `app/enemy.html` | The main window / the Split enemy window |
| `app/src/card.ts` | The ship cards and shot buttons, shared by both windows |
| `app/e2e/` | Screen tests (Playwright) |

The screen tests that guard the design:

| Test | Checks |
| --- | --- |
| `narrow-280.spec.ts` | Nothing spills past the window edge on any tab at 280 px, in Pillage and SMH, Compact and Split |
| `tab-labels.spec.ts` | No tab label is cut, at 280 to 720 px |
| `narrow-text.spec.ts` | Shot buttons stay on one line and the post choice isn't cut, at 280 to 420 px |
| `design-96.spec.ts` | The score strip and its buttons stay inside the card at 280 to 420 px |
| `split-align.spec.ts` | The two Split windows line up row for row and don't scroll sideways |

Before a new screen or change ships:

- [ ] Only tokens and the listed fixed colors; no new hex values
- [ ] At most one main (brass) button per card; every other action is an outlined button
- [ ] Yellow only on numbers; no new meanings for gold, red or green
- [ ] Looked at at 280, 360 and 720 px, Compact and Split, Pillage and SMH
- [ ] Checked at 150% Windows scaling on a real PC, not just in tests
- [ ] If it touches the damage cards or the tabs: both Split windows still line up
- [ ] Labels follow the Writing rules; pirate names only
- [ ] New width rules sit inside a media query, and a test covers them
- [ ] Before / after screenshots go with the beta notes
