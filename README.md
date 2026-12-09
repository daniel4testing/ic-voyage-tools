# IC's Voyage Tools

Officer tools for Puzzle Pirates, in the spirit of the old QuarterMaster. Windows only.

- `worker/` — Cloudflare Worker: Discord `/block` commands, the blocklist database (D1), the blocklist web page, and the API the desktop app reads.
- `app/` — the desktop app officers run next to the Puzzle Pirates client (Tauri). It follows the chat log and warns when a blocklisted pirate applies for a job or comes aboard.
- `.github/workflows/build-app.yml` — builds the Windows installer and publishes it as a GitHub release.

## Blocklist commands

Only work in the designated blocklist channel. Anyone who can see that channel can use them.

| Command | What it does | Visible to |
|---|---|---|
| `/block add pirate ocean reason [days]` | Adds a pirate. `days` makes it expire automatically. | Everyone in the channel |
| `/block remove pirate ocean` | Removes a pirate (reversible). | Everyone in the channel |
| `/block restore pirate ocean` | Undoes the last removal. | Everyone in the channel |
| `/block reason pirate ocean reason` | Changes the reason on a listed pirate. The old reason is kept in the history. | Everyone in the channel |
| `/block info pirate [ocean]` | Shows the pirate's history. | Only you |
| `/block list [ocean]` | Shows everyone on the list. | Only you |

Adds, removals, restores and reason changes are posted publicly in the channel so every change is visible. Nothing is ever deleted from the database.

## Web page

The Worker's main address shows the blocklist as a read-only page. People sign in with Discord, and only those who can see the blocklist channel get in. Access is re-checked every 15 minutes, so taking someone out of the channel locks them out of the page too.

## Setup

Everything is done in the browser: GitHub, the Cloudflare dashboard and the Discord developer portal. See `SETUP.md` for the step-by-step guide.

## Desktop app

Officers download the installer from the repository's **Releases** page. On first run:

1. Click **Sign in with Discord**. The browser opens; after signing in, come back to the app.
2. Click **Choose** next to Chat log and pick your Puzzle Pirates chat log file.
3. Keep Puzzle Pirates open. The app reads your pirate and ocean from the client window title.

The app only warns about pirates listed for the ocean you're on, and never about you. The same pirate and event warns at most once every two minutes.

The window has four tabs: **Warnings** (blocklist), **Pillage** (battles, greedies and greedy pay), **Damage** (damage counter) and **Settings**. In Settings, **Dock** keeps the window against the game's left or right edge and moves it along with the game.

### Pillage and greedy pay

The app follows the pillage from the chat log: it starts when the vessel is set to Pillaging (or meets its first brigand) and ends when the booty is divided. Each battle shows Won, Lost, Disengaged or Sunk; a battle is won when the plunder line is followed by "Ye received … initial cut". Battles cut off by logging out show as Unfinished.

Greedy hits are counted per pirate per battle. **Pay rules** (saved per computer):

- a set amount per greedy, or a total shared by greedies
- a minimum number of greedies, and a most-per-pirate cap
- greedies from won battles only, or all battles
- skip pirates who were planked, or who left the ship

You never pay yourself. **Pay greedies** shows the total, asks once, then types `/pay Name amount` for each pirate in turn, waiting for the game's "Success" line (up to a minute, in case the game asks you to confirm) before the next. Payments that fail are listed with the game's reason, and anyone already paid is skipped if you run it again. The pillage is saved, so closing the app doesn't lose the counts.

### Damage counter

Buttons for hits, rams and rocks on our ship and the enemy, with undo; it resets when the log shows a new battle. Posting to vessel chat can be off, on **Post now**, or automatic after changes (at most every 30 seconds, only while the game is in front and you're at the keyboard). Damage never appears in the chat log, so the counts are entered by hand.

### Auto-plank

Off by default; each officer turns it on in their own app. When a listed pirate comes aboard, the app types `/plank Name` and Enter into the game, but only if:

- the Puzzle Pirates window is the one in front (it never types into another window), and
- someone has used the keyboard or mouse in the last 5 minutes (the game's rules forbid unattended use).

Otherwise the warning shows **Plank now**, which brings the game to the front and planks. The app watches for the game's "forced X to walk the plank" line to confirm, and says so if no confirmation arrives within 15 seconds (for example, no plank rights on that ship, or text already in the chat box). Applications never trigger a plank, since the pirate isn't aboard.

## Development

```bash
cd app
npm install
npm test          # log parsing and warning rules
npm run tauri dev # run the app locally (needs Rust and Windows)

cd worker
npm test          # runs against a real SQLite database with the same schema as D1
npm run typecheck
npm run dev       # local Worker (run npm run db:migrate:local first)
```

## Updating

Push changes to GitHub and Cloudflare redeploys automatically. If a change adds a file in `worker/migrations/`, paste it into the D1 console (setup step 3). If it changes the `/block` options, open the register link again (setup step 8).

## App API

The app signs in through `/auth/app`, which uses the same Discord sign-in and channel check as the web page and hands the app a 30-day token. `GET /api/blocklist` with `Authorization: Bearer <token>` returns every active entry and supports `If-None-Match`. Access is re-checked every 15 minutes; a refreshed token comes back in `X-Refreshed-Token`.

`APP_API_KEY` is now only used for the command registration link.
