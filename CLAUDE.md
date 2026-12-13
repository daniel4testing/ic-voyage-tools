# Working on IC's Voyage Tools

A Windows desktop app (Tauri) for Puzzle Pirates officers, plus a Cloudflare Worker (blocklists,
sign-in, Discord DMs, and the help site). Read this before changing anything.

## The owner

- The owner plays as **Pengybr** (Imperial Coalition, Emerald). They are not a developer: explain in
  plain words, give numbered steps, and say *why* when you find a problem.
- **Diagnose before fixing.** A reported bug is often something else. Reproduce the owner's exact
  report (their numbers, their pirate names) in a test first.
- When they say "wait" or "nono", stop and listen: they know how the game works better than the code.
- **Ask before building something big**, offering 2–3 clear options. Don't over-ask on small fixes.
- **Be honest about limits:** say what couldn't be tested here (the real Windows install, the Store
  build, real games).

## Grey Havens' rules (never break these)

Anything the app types into the game must follow them. Check every new automatic feature against this:

- Only `/pay`, `/plank` and `/vessel`. Nothing else is ever typed.
- Only with the game window in front, and the officer active on keyboard/mouse in the last 5 minutes.
- Wait while the officer is in a puzzle. One message at a time.

`docs/SECURITY.md` maps each rule to the code. Keep it true.

## Product rules

- **Pirate names only, never Discord names**, anywhere in the app (warnings, "listed by", list owners
  and members, the name at the top).
- **Privacy:** `docs/PRIVACY.md` and `docs/SECURITY.md` must stay true whenever what leaves the PC or
  what the server keeps changes. Chat lines forwarded to Discord DMs are never stored or logged.
  Worker logs keep errors and warnings only (`invocation_logs = false`): no IP addresses.
- **Versions:** fixes and small improvements are a patch (1.5.2 → 1.5.3). Only a big release bumps the
  minor (1.6). The version is in `app/package.json`, `app/src-tauri/tauri.conf.json`,
  `app/src-tauri/Cargo.toml` and `app/src-tauri/Cargo.lock`.

## Files you don't change without asking

- `worker/wrangler.toml` holds the owner's Cloudflare IDs and the database link. Change only what a
  task needs, starting from the current file, and say so in the pull request.
- `app/src/config.ts` holds the Worker address.
- Database migrations (`worker/migrations/`) are run by hand by the owner in the D1 console: a new one
  needs a numbered step in the pull request, and the Worker must keep working before it's run.

## How changes ship

1. Work on a branch and open a pull request with a plain-language summary: what changes, why, what
   was checked, and what the owner does after merging.
2. The **Tests** check runs everything on the pull request. The owner merges.
3. Merging to `main` redeploys the Worker on Cloudflare by itself. The app is released separately:
   Actions › **Build app**, then the Microsoft Store (in batches; payment or typing fixes go sooner).
4. Order when both change: database step first, then the Worker, then the app.

## Tests (run them all before saying something works, and report the real numbers)

- Worker: `cd worker && npm test` (Vitest). Includes a check that `worker/help-site/` matches `docs/`.
- App: `cd app && npm test` (unit), then `npm run e2e` (click-through tests with a fake native side,
  `e2e/fake-native.ts`; they take a few minutes).
- When a test fails, check the test before the app: half the time it's the test's setup. If the code
  is wrong, fix the code; never loosen a test to make it pass.
- In `fake-native.ts`, saved settings reset on every page load, and `yohoho_<ms>.log` files need the
  session's start time or tests get flaky.
- Removing an element from the page: search for its id as text everywhere (a forgotten reference once
  froze the app on start).
- A new Rust command must be added to `generate_handler![…]` or it does nothing.

## Help pages

The help site (https://helpme.ostras.net) is built from `docs/help/*.md`, `docs/PRIVACY.md` and
`docs/SECURITY.md`. After editing any of them run `cd worker && npm run help` and commit
`worker/help-site/` too. Each feature in the app has a small **?** that opens its page and section
(`data-help="page#section"` in `app/index.html`); a test checks every one exists.
