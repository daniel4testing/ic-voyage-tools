# IC's Voyage Tools

Officer tools for Puzzle Pirates, in the spirit of the old QuarterMaster. Windows only.

- `worker/` — Cloudflare Worker: Discord `/block` commands, the blocklist database (D1), the blocklist web page, and the API the desktop app reads.
- `app/` — the desktop helper (coming next).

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

## Development

```bash
cd worker
npm test          # runs against a real SQLite database with the same schema as D1
npm run typecheck
npm run dev       # local Worker (run npm run db:migrate:local first)
```

## Updating

Push changes to GitHub and Cloudflare redeploys automatically. If a change adds a file in `worker/migrations/`, paste it into the D1 console (setup step 3). If it changes the `/block` options, open the register link again (setup step 8).

## App API

`GET /api/blocklist` with `Authorization: Bearer <APP_API_KEY>` returns every active entry. It supports `If-None-Match`, so the app can check every minute cheaply. The shared key is temporary until Discord login is added to the app.
