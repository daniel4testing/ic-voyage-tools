# Barnacle

A free Windows app for **Puzzle Pirates** (YPP): blocklist warnings, greedy pay, a damage counter and sea monster hunt tools, beside your game window. Website: **[barnacle.here](https://barnacle.here)**. Used QuarterMaster (QM) before? See [what Barnacle does instead](https://barnacle.here/quartermaster).

YPP Voyage Tools. Formerly IC's Voyage Tools: same app, settings and blocklists, new name from 1.6.0.

**Blocklists (1.5):** everyone has their own list, kept on their PC; share it by invitation link, and join lists others share with you. See [the help page](docs/help/warnings.md#your-blocklists).

**Install:** from the [Microsoft Store](https://apps.microsoft.com/detail/9NTN6SD06B56) (no Windows warnings), or the installer on the Releases page. **Privacy:** see [docs/PRIVACY.md](docs/PRIVACY.md).

**Help:** the step-by-step help pages are at **[barnacle.here](https://barnacle.here)** (their source files are in [docs/help](docs/help/README.md)): installing (and what to do if Windows warns about it), finding your chat log, signing in, and using each tab.

Tools for running pillages and sea monster hunts in Puzzle Pirates, in the spirit of the old QuarterMaster. Windows only.

- `worker/` — Cloudflare Worker: shared blocklists (D1 database), Discord sign-in and DMs, hand-off codes, the contact form and admin page, and the help site (barnacle.here).
- `app/` — the desktop app players run next to the Puzzle Pirates client (Tauri). It follows the chat log and warns when a blocklisted pirate applies for a job or comes aboard.
- `.github/workflows/build-app.yml` — builds the Windows installer and publishes it as a GitHub release.
- `docs/SECURITY.md` — what the app can and can't do, what data goes where, and what every file is for.

## Setup

Everything is done in the browser: GitHub, the Cloudflare dashboard and the Discord developer portal. See `SETUP.md` for the step-by-step guide.

## Desktop app

Players download the installer from the repository's **Releases** page. On first run:

1. Click **Sign in with Discord**. The browser opens; after signing in, come back to the app.
2. Open Puzzle Pirates: the app finds that pirate's chat log by itself (files named `<Pirate>_<ocean>_…` in your user folder, Documents, Desktop, Downloads or the game's folders). If it's somewhere else, click **Choose** next to Chat log and pick it.
3. Keep Puzzle Pirates open. The app reads your pirate and ocean from the client window title.

The app only warns about pirates listed for the ocean you're on, and never about you. The same pirate and event warns at most once every two minutes.

On first run the Warnings tab shows a **Getting started** list (chat logging, sign-in, chat log, game, dock) that ticks itself off. Each pirate has its own chat log, pillage, greedy pay and damage counter. With more than one game open, the app keeps following the same pirate even when you bring another game window to the front; switch with **Settings → Following**. Commands are only typed into the followed pirate's window. When you come back to a pirate (or reopen the app), it catches up on the log lines it missed, so battles and greedies still count; those older lines don't trigger auto-plank, sounds or automatic posts. **Settings → Copy diagnostics** copies details for bug reports. Only one copy of the app runs at a time: opening it again (for example from a pinned taskbar icon) brings the running one to the front.

The window has five tabs: **Warnings** (blocklist), **Pillage** (battles, greedies and greedy pay), **Damage** (damage counter), **Crew** (who's aboard) and **Settings** (grouped, with a status line at the top showing the game, chat log and blocklist). In Settings, **Dock** keeps the window against the game's left or right edge and moves it along with the game.

### Pillage and SMH modes

The **Pillage | SMH** switch at the top changes what the app is for. When the vessel starts a sea monster hunt ("Exploring the …"), a banner offers to switch to SMH mode; it never switches by itself.

In **SMH mode** the Pillage and Damage tabs make way for **Atlantis** (the segment clock and gunner pay) and **Kraken** (the entry clock, who brought what, and the bombing timer), and greedy features are off (there are no greedies in a hunt). Warnings, Crew and everything else stay.

- **Segment clock.** When you're on the board, type what the game's counter shows (segment or break, e.g. "5:12") once. The app then counts every segment (10:30) and break (the duty report plus the 1:00 break, about 1:14 in all) by itself, shows "Segment 3 · 4:58", pauses while Purser Pete checks, and lines itself up with the game whenever the segment-end lines appear. **Resync** if it ever looks off.
- **Gunner pay.** Tick who's gunning (anyone aboard, or add a name). At each segment end, a card offers "Pay Blinkbarrel, Jackabilge 7,000 each"; or turn on **Pay automatically at every break**. Payments are typed one at a time and checked against the game's "Success" lines, and wait if you're mid-puzzle. Gunner pay never counts as greedy pay.
- **End this hunt** (or switching back to Pillage, or leaving the ship) adds the hunt to History.

### Shoppes and stalls (2.0)

**Barnacle for Business** (rent, orders, staff, restocking, costs and a ledger, in its own window) is in the same code, but a 1.x version is built without it: the version number decides (`app/edition.mjs`). To try it from source, build with `VITE_SHOPPES=1`. See [the help page](docs/help/shoppes.md).

### Your pirate page and full history (1.8)

Click your pirate's name at the top. **Full history** opens every run in a second window; **My page** makes a page at barnacle.here that you can share, only if you switch it on. See [the full history](docs/help/history.md) and [your pirate page](docs/help/pirate-page.md).

### History

In the Pillage tab, **This pillage | History** shows finished pillages and hunts: the week's totals (pillages, battles won, plunder, average length), the best pillage, and each entry with plunder or treasure, top greedier or gunner pay. **Copy as a table** pastes into a spreadsheet. History stays on your PC. The top greedier is counted like the pay rules at the time (won battles only, by default); entries saved before 1.4.6 counted every battle and say "all battles".

### While you were away

After 3 minutes without keyboard or mouse, the app starts noting what happens: tells, job applications, blocklist warnings, battle results and hunt segments. When you're back, a **While you were away** card on the Warnings tab lists them until you click **Got it**.

### Pillage hand-off

**Pillage › Hand off this pillage** makes a code with the battles, greedies, payments and pay rules; whoever is taking over pastes it in **Take over a pillage** and carries on, without paying anyone twice. See [the help page](docs/help/pillage.md#handing-over-the-pillage).

### Discord DMs (opt-in)

**Settings › Discord DMs** sends chosen chat to your own Discord DMs while you're idle (3+ minutes) and/or in a puzzle: **Tells**, or **Tells and alerts** (job applications, blocklisted pirates, your ship attacked), plus any **chat channels** you pick (crew, officer, flag, flag officer, broadcasts, battle, trade, shouts, global, local), any chat with your **words to watch for**, and an optional **warning before the game's idle logoff**. Off by default, and you agree to a privacy note first: nothing is stored, the Worker just passes lines on to your DMs. See [the help page](docs/help/discord-dms.md).

### Tabs to show

**Settings → Tabs** hides tabs you don't use (Pillage/Atlantis and Kraken, Damage, Crew).

### Crew

Pick **Skills shown** (any of Sailing, Rigging, Carpentry, Patching, Bilging, Duty Navigation, Gunning, Swordfighting, Rumble) to see those standings, from each pirate's public Yoweb page, beside everyone aboard and everyone who **applied for the job**. Only ticked skills are shown and looked up, at most once a day per pirate.

In **SMH mode**, **Trophies shown** adds job applicants' best kraken trophies (eggs, bombing, ink, chests) from their public Yoweb trophy page, and a box looks up any pirate by name.

Who's aboard since you boarded: each pirate marked **crew** or **jobber** (from "has taken a job with …"), the time they came aboard and their greedies this pillage, with blocklisted pirates in red. Pirates who left or were planked are listed below. **Block** adds a pirate to My list in one click (reason "Blocked from the Crew tab", with Undo and Edit reason), and **Plank** under it types `/plank` after a second click to confirm. The game only logs people coming aboard after you did, so it's everyone since you boarded, not necessarily the whole ship.

### The game's client log

The game also writes its own technical log (`yohoho_*.log`, a new file each time it starts, in `%LOCALAPPDATA%\Puzzle Pirates\app`). The app finds the right one by itself, and uses it for three things:

- **Battle turns.** The Damage tab shows the turn ("Turn 4"), and when a turn resolves it says "Turn 4 done: add this turn's hits" and highlights the buttons. With automatic posting on, the damage line is posted once per turn, right after it resolves, and only if something changed.
- **Puzzles.** Auto-plank and automatic posts wait while you're navigating, gunning, swordfighting or in any other puzzle, and go through as soon as you finish (Settings → Warnings → In a puzzle). Plank now and Post now always work straight away.
- **Leaving a ship.** The chat log never says when you step off a ship; the client log does, so "Not aboard a vessel" is exact.

The client log doesn't record damage, so hits are still entered by hand. Everything works without it, just less precisely; Settings shows "Game log: linked" when it's found.

### Warnings

Each warning has a **✕** to close it, and **Clear all** appears when there are two or more. Warnings also close by themselves: 1 minute after the game confirms the plank, when the pirate is removed from the list, and after the time set in **Settings › Old warnings** (15 or 30 minutes, 1 hour, or never; 30 minutes by default). "Listed by" always shows the **pirate** who added them (the one being played), never a Discord name; entries added before 1.5.1 show no "listed by". The same goes for list owners ("by Starrybilge") and the members of your shared list: the app shows pirate names only, never Discord names. Lists made before 1.5.1 show no owner name until the owner opens 1.5.1 with the game running.

### Temporary entries

The Add form has an optional **Days** field (1 to 365). Leave it empty to keep the pirate until removed. A temporary entry says "Temporary, until …" on warnings and in Manage lists, and stops warning when it ends, on every list, shared ones included. Editing the reason keeps the end date.

### Changing the blocklist from the app

Everything happens in the app: **Add a pirate** (Warnings tab), **Block** someone from the Crew tab, and **Edit reason** or **Remove** from a warning (with **Undo**), on your own list or a shared list you can edit. 

### Pillage and greedy pay

The app follows the pillage from the chat log: it starts when the vessel is set to Pillaging (or meets its first brigand) and ends when the booty is divided. Each battle shows Won, Lost, Disengaged or Sunk; a battle is won when the plunder line is followed by "Ye received … initial cut". Battles cut off by logging out show as Unfinished.

Greedy hits are counted per pirate per battle. **Pay rules** (saved per computer):

- a set amount per greedy, or a total shared by greedies
- a minimum number of greedies, and a most-per-pirate cap
- greedies from won battles only, or all battles
- skip pirates who were planked, or who left the ship

When a battle ends (swordfight or rumble), the app can post the greedy count to vessel chat (this battle, then the pillage total), or you can post it with **Post greedy count now**. Long lists are split over several lines.

When the booty is divided, a **Pillage summary** shows battles won and lost, plunder from wins, greedies (and the top greedier), the pillage's length and greedy pay sent, with **Copy** and **Post to vessel**. If you divided it, the app also thanks the crew in vessel chat with one line that mentions Barnacle (untick **Thank the crew at the end** to stop it, or **Copy** it).

You never pay yourself. **Pay greedies** shows the total, asks once, then types `/pay Name amount` for each pirate in turn, waiting for the game's "Success" line (up to a minute, in case the game asks you to confirm) before the next. Payments that fail are listed with the game's reason, and anyone already paid is skipped if you run it again. The pillage is saved, so closing the app doesn't lose the counts.

### Damage counter

Laid out like Plunderly's: an **Our ship** card and an **Enemy** card, each with a ship dropdown, the ship's details (moves per turn, shots per side, cannon size, pilly max, max pirates and swabbies, mass, volume; ☰ hides them), buttons for **One shot**, **Two shots**, **Rock / edge hit** and **Ram** (each with its own undo), and a bar with **Shots taken** and **Maxed at**.

Everything a ship takes is counted in the other ship's cannonballs, so the numbers match what you see in battle: in war frigate vs war frigate, max is at 15 cb's; a war frigate under a xebec's medium guns maxes at 20. Rams and rocks are converted into those cannonballs (a war frigate's ram is 1.5 large balls). Choosing or changing a ship recalculates everything.

The enemy's type is filled in from the log when a battle starts, and our ship is remembered per vessel once picked. Damage clears when the next battle starts. **Wins** and **Losses** count up from the log, with − and + to correct them. **Copy score** copies the score line, **Post to vessel** types it in vessel chat (or automatically after changes), **Reverse cards** swaps which side each card is on (enemy first or ours first; in the Split layout it swaps which side of the game each window docks on), **Reset damage** and **Reset score** clear them. Ship figures come from YPPedia, and each ship's picture is loaded from YPPedia when shown (the simple drawing is used if it can't load).

### Updates

From 0.8.0 the app checks this repository's GitHub releases when it starts and every six hours. When there's a newer version it shows **Install and restart** and, under **What's new**, the notes typed into the **Build app** run; Settings can switch to installing automatically at startup, and has **Check for updates**. Only updates signed with the maintainer's key are installed (see `docs/SECURITY.md`).

### Damage layouts and shortcuts

**Settings → Damage layout** has three choices:

- **Automatic** (default): both ship cards side by side when the window is about 620 px wide or more, and the compact scoreboard when it's narrower.
- **Split**: our ship stays in the main window; the enemy opens in a second window docked on the other side of the game when a battle starts (and while the Damage tab is open). It closes when the battle ends, or with its ✕ until the next battle. If there's no room beside the game, the compact layout is used instead and Split is tried again at the next battle.
- **Compact**: always the compact scoreboard: both ships in two columns, one row of buttons per hit type, an Undo per ship, and ship details folded away.

**Settings → Shortcuts** turns on keyboard shortcuts for the damage counter, so it can be updated without leaving the game. Defaults: Ctrl + Alt + 1–4 for the enemy (one shot, two shots, rock, ram), Ctrl + Alt + Shift + 1–4 for our ship, and Ctrl + Alt + Z to undo the last click. Click a shortcut to change it, then press the new keys. Shortcuts need Ctrl or Alt (or an F key / number pad key), clashes are flagged, and a quiet tick confirms each one when sound is on. They only change the counter; they never type into the game.

### Auto-plank

Off by default; each player turns it on in their own app. When a listed pirate comes aboard, the app types `/plank Name` and Enter into the game, but only if:

- the Puzzle Pirates window or Barnacle is the one in front (if it's this app, it brings the game forward first; it never types into any other program), and
- someone has used the keyboard or mouse in the last 5 minutes (the game's rules forbid unattended use).

Otherwise the warning shows **Plank now**, which brings the game to the front and planks. The app watches for the game's "forced X to walk the plank" line to confirm, and says so if no confirmation arrives within 15 seconds (for example, no plank rights on that ship, or text already in the chat box). Applications never trigger a plank, since the pirate isn't aboard.

## Development

```bash
cd app
npm install
npm test          # unit tests: log parsing, warnings, pillage, damage, crew
npm run e2e       # click-through tests of the interface (needs: npx playwright install chromium)
npm run tauri dev # run the app locally (needs Rust and Windows)

cd worker
npm test          # runs against a real SQLite database with the same schema as D1
npm run typecheck
npm run dev       # local Worker (run npm run db:migrate:local first)
```

## Updating

Push changes to GitHub and Cloudflare redeploys automatically. If a change adds a file in `worker/migrations/`, apply it to the D1 database (setup step 3).

## App API

The app signs in through `/auth/app` (Discord sign-in) and gets a 30-day token. Shared lists are at `/api/lists…` with `Authorization: Bearer <token>`; each list checks its own members. `APP_API_KEY` is only used by the link that removed the old `/block` command from Discord.

## License

Barnacle's code is public so anyone can see what the app does, but it isn't open source. It's under the [PolyForm Strict License 1.0.0](LICENSE.md): you can use the app and read the code for noncommercial purposes, but you can't share copies of it, change it or build other works from it.

The Barnacle name, Barney the barnacle and the rest of the app's art (logo, icons and pictures) aren't covered by that license. All rights reserved. The ship pictures (`app/src/ship-pics/`) come from Puzzle Pirates and are © Grey Havens.

Barnacle is made by players. It isn't made or endorsed by Grey Havens.
