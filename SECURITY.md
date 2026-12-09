# IC's Voyage Tools: security and file guide

This document explains, in plain terms, what IC's Voyage Tools can and can't do, what data goes where, and what every file in this repository is for. Everything here can be checked against the source code in this repository; file names are given so you can look.

## The short version

- The desktop app **reads one file**: the Puzzle Pirates chat log you choose. It never uploads it. It reads it to spot events such as "Tbarry has come aboard."
- The app **types into Puzzle Pirates only three kinds of command**: `/plank Name`, `/pay Name amount`, and `/vessel <damage score>`. Anything else is refused by the app's own native code before a key is pressed.
- It only types **when you click a button**, or for the automatic features (auto-plank, auto-posting the damage score) **only while the game window is in front and someone has used the keyboard or mouse in the last 5 minutes**.
- The only server it talks to is **our own Cloudflare Worker**, to download the blocklist. Sign-in is through Discord and asks only for your **basic Discord identity** (username and ID): not your email, messages, or server list.
- There's **no telemetry, analytics, ads or auto-updater**. The installer needs **no administrator rights**.
- Your **Puzzle Pirates password is never involved**. The app doesn't log into the game, connect to the game's servers, or modify any game files.

## How the pieces fit together

```
Your PC                                  Cloudflare (our Worker)             Discord
┌──────────────────────────┐   HTTPS    ┌──────────────────────────┐        ┌─────────┐
│ IC's Voyage Tools app    │──────────▶│ /api/blocklist           │        │ /block  │
│  • reads your chat log   │  blocklist │ blocklist database (D1)  │◀──────│ commands│
│  • shows warnings        │  download  │ web page + sign-in       │        └─────────┘
│  • types /plank /pay     │            └──────────────────────────┘
│    /vessel into the game │
└──────────────────────────┘
   chat log never leaves your PC
```

There are two parts:

1. **The Worker** (`worker/`) runs on Cloudflare. It stores the blocklist, answers the Discord `/block` commands, serves the read-only blocklist web page, and hands the list to signed-in officers' apps.
2. **The desktop app** (`app/`) runs on your Windows PC. It's built with [Tauri](https://tauri.app): the window is a web page (HTML, CSS and TypeScript in `app/src/`), and a small native part written in Rust (`app/src-tauri/src/lib.rs`) does the few things a web page can't: read the chat log, find the game window, type into it, and dock beside it.

## What data goes where

| Data | Where it lives | Who can see it |
|---|---|---|
| Your chat log | Only on your PC. The app reads new lines and keeps nothing from it except the pillage counts below. | Only you |
| Blocklist entries: pirate name, ocean, reason, who added or removed it (Discord name and ID), dates | The Worker's database on Cloudflare | Anyone who can see the blocklist channel on Discord, through the commands, the web page or the app |
| Change history (every add, remove, restore and reason edit) | The Worker's database. Nothing is ever deleted. | Server admins with Cloudflare access |
| Your Discord sign-in | A signed token in the app's local storage on your PC (lasts 30 days), or a browser cookie for the web page (12 hours) | Only you. It can't be used to read your Discord account; it only proves to the Worker who you are. |
| Settings, pay rules, pillage and greedy counts, damage counter, which ship type each vessel is | The app's local storage on your PC | Only you |

**What the Worker never receives:** your chat log, your tells, your game password, your pillage or greedy data, or anything about your PC.

**Sign-in scope:** the Discord sign-in uses only the `identify` scope (`worker/src/auth.ts`), which gives the Worker your Discord user ID and name. Whether you may see the list is checked by the Worker's own bot: it asks Discord whether your account can view the blocklist channel (`worker/src/access.ts`). This is re-checked every 15 minutes, so removing someone from the channel locks them out of the app and web page soon after.

## What the app can do on your PC

The native part only exposes these functions to the app window (`app/src-tauri/src/lib.rs`):

| Function | What it does | Limits |
|---|---|---|
| `read_log` | Reads new lines from the chat log file | Read-only. It reads the path the app passes, and the app only passes the file you picked in the file chooser. It starts at the end of the file, so your old history isn't processed. |
| `find_client_windows` | Lists the titles of open windows starting with "Puzzle Pirates - " | Titles only, e.g. "Puzzle Pirates - Pengybr on the Emerald ocean". No screenshots or window contents. |
| `client_in_front` | Checks whether the game window is the active window | Yes or no only |
| `idle_seconds` | How long since the last keyboard or mouse input on the PC | A number of seconds only. It doesn't record what was typed. This is how auto-actions pause when you're away. |
| `game_command` | Types one chat command and Enter into the game | Only `/plank` with a valid pirate name, `/pay` with a valid pirate name and an amount from 1 to 50,000,000, or `/vessel` with up to 120 plain characters. Anything else is rejected before typing. Without a click, it refuses unless the game is already the window in front, so it can't type into another program. |
| `dock_to_client` | Moves the app's own window beside the game window | Moves only its own window |
| `start_login_listener` | Opens a temporary address on your PC (`127.0.0.1` only, not reachable from the internet) for Discord sign-in to return to | Accepts one sign-in reply, then closes. Gives up after 5 minutes. |

The app window's permissions are listed in `app/src-tauri/capabilities/default.json`: basic window functions, flashing the taskbar for warnings, the file-open dialog (used only for choosing the chat log), and opening a web link in your browser (used only for sign-in). It has no general file-system, shell, process or clipboard-reading access.

**Network:** the app's code makes one kind of request: downloading the blocklist from the Worker address in `app/src/config.ts` (`app/src/main.ts`, `syncBlocklist`). For transparency: the app window's content policy (`app/src-tauri/tauri.conf.json`) allows HTTPS connections in general rather than only to that one address, so the guarantee comes from the code itself, which you can review.

## Puzzle Pirates rules

Grey Havens publishes a list of what third-party software may do ([Official:Third Party Software](https://yppedia.puzzlepirates.com/Official:Third_Party_Software)). The app was designed against that list:

| Grey Havens allows | How the app uses it |
|---|---|
| Reading the chat log as saved to file | All warnings, pillage tracking, greedy counts and payment confirmations come from the chat log |
| Entering chat commands from an allowed list, with no unattended use and normal chat rules | Only `/plank`, `/pay` and `/vessel`, all on Grey Havens' list. Automatic actions pause after 5 minutes without input. Automatic damage posts happen at most once every 30 seconds. |
| Reading public ocean websites at normal manual rates | Not used |
| Modifying game files (not allowed) | Never done. The app never writes to the game's files or folder. |

Grey Havens doesn't approve specific programs, so, as with any tool, each player is responsible for how they use it.

## Building and trusting the installer

- The installer is built by **GitHub Actions** from the code in this repository (`.github/workflows/build-app.yml`). Nobody builds it on their own PC, and anyone can read the workflow and the build logs on the repository's Actions tab.
- The installer is **not code-signed**, which is why Windows shows an "unknown publisher" warning. Code-signing certificates cost money each year and wouldn't change what the program does.
- It installs **for your Windows user only**, with no administrator rights, and can be uninstalled from Windows Settings → Apps like any program.
- To build it yourself instead, install Node.js and Rust, then run `npm install` and `npm run tauri build` in the `app` folder.

## Honest limits and risks

- **Anyone with access to your Windows account** could read the app's local storage, including your sign-in token. That token only allows downloading the blocklist, and it expires after 30 days.
- **Anyone who can see the blocklist channel can edit the list.** That's by design. Every change is posted in the channel and recorded in the history, and removals can be undone with `/block restore`.
- **The app trusts the game's window title.** If another program named its window "Puzzle Pirates - …" and was in front, an automatic plank or damage post could type into it. The typed text would still only be one of the three allowed commands.
- **Typing goes to the game's chat box.** If you've half-typed something, the command gets added to it, and the game will usually reject it. The app tells you when a plank or payment isn't confirmed.
- **Server secrets** (the Discord bot token, the sign-in signing key and the command registration key) are stored as encrypted secrets in Cloudflare, not in this repository.

## File by file

### Repository root

| File | Purpose |
|---|---|
| `README.md` | Overview of the features and how to use them |
| `SETUP.md` | Step-by-step setup of Discord, Cloudflare and GitHub, using only the browser |
| `.gitignore` | Tells Git which generated folders not to store (downloaded packages, build output) |
| `.github/workflows/build-app.yml` | The GitHub Actions recipe that builds the Windows installer: it checks the Worker address is set, installs packages, runs the tests, builds, and publishes a release |
| `docs/SECURITY.md` | This document |

### Worker (`worker/`), the Cloudflare server

| File | Purpose |
|---|---|
| `wrangler.toml` | Cloudflare settings: the Worker's name, the Discord app, server and channel IDs (not secret), and the database link. Secrets are not stored here. |
| `package.json` | The development tools the Worker uses (Cloudflare's Wrangler, TypeScript, test tools). None of these are shipped to anyone's PC. |
| `tsconfig.json` | TypeScript compiler settings |
| `migrations/0001_blocklist.sql` | Creates the database tables: blocklist entries and their change history |
| `migrations/0002_audit_detail.sql` | Lets the history record reason edits, keeping the old reason |
| `src/index.ts` | The entry point. Routes each web address: Discord commands, the app's blocklist download, the web page, sign-in, and the command registration link. Checks Discord's signature on every command and the app's sign-in token on every download, and only accepts the app's window as a cross-site caller. |
| `src/discord.ts` | Checks that Discord commands really come from Discord (Ed25519 signatures), and formats replies so they never ping anyone and can't inject formatting |
| `src/commands.ts` | The `/block add`, `remove`, `restore`, `reason`, `info` and `list` commands. Only works in the blocklist channel, and checks names, reasons and expiry days. |
| `src/command-definitions.ts` | The `/block` command's options as shown in Discord |
| `src/blocklist.ts` | All database reads and writes for the blocklist. Removals are reversible, and every change is written to the history. |
| `src/names.ts` | Checks and tidies pirate names (one word, optional -East/-West) and the list of oceans |
| `src/access.ts` | Works out whether a Discord user can see the blocklist channel, following Discord's own permission rules |
| `src/auth.ts` | Discord sign-in for the web page and the app (`identify` scope only), plus the 15-minute access re-check |
| `src/session.ts` | Creates and checks signed sign-in tokens and cookies (HMAC-SHA256). A tampered or expired token is rejected. |
| `src/page.ts` | The read-only blocklist web page and its script. Shows names using plain text only (no HTML injection) under a strict content policy. |
| `test/blocklist.test.ts` | 28 automated tests: duplicates, removal and restore, expiry, channel restriction, signature checks, permissions, forged cookies, the app sign-in and download |

### Desktop app (`app/`), what officers install

| File | Purpose |
|---|---|
| `package.json`, `package-lock.json` | The web libraries the app uses (Tauri's API, its dialog and link-opener plugins) and development tools, with exact versions locked |
| `tsconfig.json`, `vite.config.ts` | TypeScript and build settings |
| `index.html` | The layout of the app window: the four tabs and their controls |
| `app-icon.png` | The source image for the app's icon |
| `src/config.ts` | The Worker's address, the only server the app contacts |
| `src/main.ts` | The app's main logic: tabs, the once-a-second chat log check, the once-a-minute blocklist download, warnings, auto-plank, greedy pay, damage counter, docking and settings |
| `src/auth.ts` | Discord sign-in from the app: opens your browser and receives the sign-in on a temporary local address |
| `src/logparse.ts` | Recognises the chat log lines the app uses (boarding, job applications, planks, battles, greedies, payments, booty division). Strict patterns, so chat messages can't fake them. |
| `src/matcher.ts` | Matches boardings and applications against the blocklist (same ocean only, never yourself, at most once every two minutes per pirate) |
| `src/pillage.ts` | Follows a pillage from the log and works out greedy pay from your rules |
| `src/damage.ts` | The damage counter's calculations, in the other ship's cannonballs |
| `src/ships.ts` | Ship data from YPPedia (cannon size, pillage max, ram and rock damage, crew, mass, volume) and the ship icons |
| `src/sound.ts` | Generates the warning sound (no sound file) |
| `src/styles.css` | The app's look |
| `test/app.test.ts`, `test/features.test.ts` | 24 automated tests: log patterns, warnings, pillage tracking, greedy pay, damage maths |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | The Rust libraries the native part uses (Tauri, Microsoft's `windows` library), with exact versions locked |
| `src-tauri/build.rs` | Standard Tauri build step |
| `src-tauri/tauri.conf.json` | App name, version, window settings (always on top, size), content security policy, and installer settings (per-user install) |
| `src-tauri/capabilities/default.json` | The exact list of permissions the app window has (see above) |
| `src-tauri/src/main.rs` | Starts the app |
| `src-tauri/src/lib.rs` | The native part: reading the chat log, finding the game window, idle time, typing the three allowed commands (with validation), docking, and the sign-in listener |
| `src-tauri/icons/` | The app's icons at different sizes |

## Reporting a problem

If you think something in the app or Worker is unsafe, contact the maintainer privately on Discord rather than posting details publicly, so it can be fixed first.
