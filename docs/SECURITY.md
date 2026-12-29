# Barnacle: security and file guide

This document explains, in plain terms, what Barnacle can and can't do, what data goes where, and what every file in the [app's GitHub repository](https://github.com/daniel4testing/ic-voyage-tools) is for. Everything here can be checked against that source code; file names are given so you can look.

*Parts marked 2.0 are about a version still being tested. 1.8 is built from the same code without Barnacle for Business (`src/edition.ts`, `edition.mjs`): the native part refuses to open its window, and the commands that picture or copy from the game answer only that window.*

## The short version

- The desktop app **reads the Puzzle Pirates chat log** you choose, to spot events such as "Tbarry has come aboard", and, from 1.1, **the game's own client log** (`yohoho_*.log`, which Grey Havens' rules also allow), to know battle turns, which puzzle you're in, and when you leave a ship. It never uploads either.
- The app **types into Puzzle Pirates only four kinds of command**: `/plank Name`, `/pay Name amount`, `/mute Name` (from 1.8, for the pirates on a list, when you click **Mute**) and `/vessel` with a short message (the damage score, greedy counts, summaries, or one fixed thank-you line). Anything else is refused by the app's own native code before a key is pressed.
- It only types **when you click a button**, or for the automatic features (auto-plank, auto-posting the damage score or greedy count, the thank-you after you divide the booty, automatic gunner pay in sea monster hunts) **only while the game or the app itself is the window in front and someone has used the keyboard or mouse in the last 5 minutes**.
- **Blocklists are kept and changed in the app only:** your own list, and shared lists you can edit.
- From 1.5 each person has **their own blocklist**, kept **only on their PC** unless they share it. A shared list is stored by the Worker and can only be joined with its **invitation link** (lists can't be searched or browsed). Owners choose whether members see reasons, who may edit, and can delete the list (and everything in it) at any time. The flag's old Discord-based list (below) is kept read-only for older app versions until it's switched off.
- From 1.2 it can also read **public Yoweb pirate pages** (`<ocean>.puzzlepirates.com/yoweb/pirate.wm`) to show jobbers' duty-puzzle standings, but only for the skills you tick in the Crew tab, at most once a day per pirate and one at a time. From 1.8, in SMH mode, it reads their public trophy pages the same way, for pirates you look up or, once you tick **Kraken**, job applicants. Grey Havens' rules allow reading public ocean pages at a normal pace.
- The only server of ours it talks to is **our own Cloudflare Worker**, for shared lists, sign-in, and the Discord DMs, pirate page, shared shoppes and phone notifications you turn on, plus this repository's GitHub releases to check for updates. Ship pictures are stored in the app (before 1.7 they were loaded from **YPPedia**, the official Puzzle Pirates wiki). The app window itself is **blocked from connecting to the internet** by its content policy; those downloads are made by the app's native code, which only accepts those addresses. Sign-in is through Discord and asks only for your **basic Discord identity** (username and ID): not your email, messages, or server list.
- **Gunner pay has limits** too (from 1.6.0): up to 20,000 PoE per segment or 200,000 for a hunt, or 50,000 and 1,000,000 with "Allow higher pay" (the same switch). A fixed hunt amount is only paid by itself when the game ends the hunt.
- **Automatic gunner pay never types over you** (from 1.5.10): it waits until the keyboard and mouse have been still for 2 seconds, skips gunners the game shows were already paid, retypes a payment only when the game answered "Unknown command" (nothing was paid), and stops rather than typing on when a payment gets no answer.
- **Giving money back after a sink run** (1.9) only happens when you click **Pay back** and confirm. It's one `/pay` at a time, each checked against the game's own "Success" line, and never more than what that pirate sent and hasn't used.
- **Greedy pay has limits** (from 1.5.6): up to 5,000 PoE per greedy and a 100,000 top basher bonus, or 15,000 and 500,000 if the player turns on "Allow higher pay" on their own PC. A **hand-off code** from someone else can't change those limits: its pay rules are checked field by field and only used if they're within the receiver's limits, and the preview shows who the code says it's from, its rules and who it marks as paid.
- **Chat forwarded to Discord** is escaped, so another player's tell can't show up as a disguised clickable link from the bot.
- **Keyboard shortcuts** (off unless you turn them on) listen only for the exact key combinations listed in Settings. They change the damage counter, start the kraken count, open the pirate lookup, or type one of the fixed kraken lines into vessel chat (1.8, in SMH mode). The app never sees any other keys you press.
- **Only one copy** of the app runs at a time; starting it again brings the open one to the front.
- **Updates** come only from this repository's GitHub releases, and the app installs one only if it's signed with the maintainer's private key (checked against a public key built into the app). By default it asks before installing.
- **Sending chat to Discord is off unless you turn it on**, and asks you to agree first. When on, only the lines you chose (tells, alerts, trade or global chat, chat with your watched words) are sent, only while you're idle or in a puzzle (as you set), and only to **your own** Discord DMs. Our server passes them straight to Discord and **stores nothing, not even in its logs**.
- There's **no telemetry, analytics or ads**. The installer needs **no administrator rights**.
- Your **Puzzle Pirates password is never involved**. The app doesn't log into the game, connect to the game's servers, or modify any game files.

## How the pieces fit together

```
Your PC                                  Cloudflare (our Worker)             Discord
┌──────────────────────────┐   HTTPS    ┌──────────────────────────┐        ┌──────────┐
│ Barnacle app             │──────────▶│ /api/lists (shared lists)│        │ sign-in  │
│  • reads your chat log   │            │ database (D1)            │◀──────▶│ bot DMs  │
│  • shows warnings        │            │ sign-in, hand-off codes  │        └──────────┘
│  • types /plank /pay     │            │ help site, contact form  │
│    /mute /vessel in game │            └──────────────────────────┘
└──────────────────────────┘
   chat log never leaves your PC
```

There are two parts:

1. **The Worker** (`worker/`) runs on Cloudflare. It stores shared lists, signs players in with Discord, sends the Discord DMs players turn on, keeps hand-off codes for 24 hours, and serves the help site, the contact form and the admin page.
2. **The desktop app** (`app/`) runs on your Windows PC. It's built with [Tauri](https://tauri.app): the window is a web page (HTML, CSS and TypeScript in `app/src/`), and a small native part written in Rust (`app/src-tauri/src/lib.rs`) does the few things a web page can't: read the chat log, find the game window, type into it, and dock beside it.

## What data goes where

| Data | Where it lives | Who can see it |
|---|---|---|
| The game's client log (`yohoho_*.log`) | Only on your PC. The app only uses battle-turn lines, puzzle start/end lines and "Vessel change" lines from it. The file also contains your **account login name** and technical details; the app ignores them and never stores or sends them. | Only you |
| Your chat log | Only on your PC. The app reads new lines and keeps no lines from it, only what it counts from them: the pillage counts and the history below. | Only you |
| Shared lists (1.5): their name, owner (Discord name and ID; from 1.5.1 also their pirate name, the only name shown), invitation code, whether reasons are shown; their pirates (name, ocean, reason, when a temporary entry ends, who added them: their pirate name, plus their Discord name kept on the server and never sent to the app, from 1.5.1, `0005_list_extras.sql`); members (Discord name and ID, from 1.5.1 their pirate name, editor or not); from 1.5.6, people the owner removed (Discord ID, pirate name, when), so the invitation link doesn't let them back in (`0006_list_removed.sql`) | The Worker's database on Cloudflare (`migrations/0004_shared_lists.sql`) | The owner and the members who joined with the invitation link (reasons only if the owner allows). Deleted entirely when the owner deletes the list, or automatically when nobody has used it for over 2 years (1.6.0: `last_used`, noted at most once a day, `0009_retention.sql`). |
| Your own list ("My list"), and copies of lists you joined | Only on your PC (the app's storage) | Only you |
| Your Discord sign-in | A signed token in the app's local storage on your PC (lasts 30 days, or until you use **Sign out everywhere**), or a browser cookie for the contact form or admin page (12 hours) | Only you. It can't be used to read your Discord account; it only proves to the Worker who you are. |
| Settings, pay rules, pillage and greedy counts, damage counter, which ship type each vessel is, which chat log belongs to which pirate | The app's local storage on your PC | Only you |
| Chat you chose to forward to Discord (only if you turned it on and agreed) | Never stored by the app or our server. Lines wait a few seconds in the app's memory, go to the Worker, which DMs them to you and keeps nothing (not the messages, not a log of them). Discord keeps the DMs in your DM history. | Only you |
| A sink run in progress (1.9): who paid you and how much, who was aboard each ship that sank, money given back | The app's local storage on your PC | Only you. Never sent anywhere. The names are erased when you close the run; the ships and totals stay in History. |
| History of your pillages and hunts; the current hunt (segments, gunners, pay); "While you were away" notes; looked-up Yoweb standings and kraken trophies | The app's local storage on your PC | Only you. "While you were away" includes tells you received; it's only shown on your screen and never sent anywhere. |
| Details of each finished pillage, Atlantis run and kraken run (1.8): ship, times, battles, your own cuts and the chests as the game wrote them, greedies, greedy pay, who divided the booty, and the names of the pirates aboard | The app's own database on your PC (IndexedDB, `src/run-db.ts`), and the run in progress in its local storage | Only you. Never sent anywhere. **Clear history** erases them for the pirate you're following. |
| What you add to those runs (1.8): routes, Kraken's blood, who navigated, notes, corrections, the booty you typed or pasted, and which runs you deleted | A second database beside the first (`barnacle-history-edits`), so the game's own numbers are never overwritten; your routes and the pillage in progress in the app's local storage | Only you. Never sent anywhere. Deleted runs are erased after 30 days, and **Clear history** erases all of it. |
| Your shoppes and staff (2.0): orders, stock, prices, wages, rent, coffers, notes, the Building Records you paste (sales, purchases, orders and rent, line by line, with the pirates and ships in them), and the names of owners, managers, staff and buyers | The app's own database on your PC (IndexedDB `barnacle-business`, `src/biz-db.ts`) | Only you. Never sent anywhere, except what you put on a pirate page, what phone notifications need and the shoppes you share (next rows). Reading a pirate's levels asks the game's website for that pirate's public page. Deleting a shoppe erases it with its records, and deleting a pirate erases them; **Delete these records** erases only the records. |
| A shared shoppe (2.0, off unless you share or join one): everything above about that one shoppe, the prices typed for materials it can use, and who changed what | The Worker's database (`shared_shoppes`, `shared_shoppe_parts`, `shared_shoppe_people`, `shared_shoppe_invites`, `0015_shared_shoppes.sql`), encrypted in the app; and on the PC of everybody in it. The keys are in the app's own database on those PCs | The people who were invited. The Worker and the maintainer see only which Discord accounts share something, when, and how big it is. Deleted when the one who shares it stops, or after a year without use. |
| Phone notifications (2.0, off unless switched on): names and rent days of shoppes whose coffers look too low for the rent; staff names with the days badges dust and labor runs out; time of day and time zone; for the market alerts, each shoppe's ocean, island and what it sells; the phones' push addresses | The Worker's database (`phone_people`, `phones`, `phone_codes`, `0014_phones.sql`), under your Discord ID | Only you, on your phones. The maintainer's admin page shows how many people use it, not their data. Never coffers, prices, orders, stock or notes. Deleted when you switch it off, or after 180 days without the app being in touch. |
| **Remind me** for 2.0 (1.8, only if you press it): your Discord ID and when you asked | The Worker's database (`reminders`), until the DM is sent or you take it back, and never over a year | Nobody else. The admin page shows only how many asked |
| Pictures of the game's window (2.0), while **Watch the game** is on | Nowhere: each is read in the app's memory on your PC and dropped | Only you |
| What you copy in the game (2.0), while **Watch the game** is on | Nowhere: a table or records go into that shoppe on your PC, anything else is dropped | Only you |
| A screenshot of the booty you paste (1.8) | Nowhere: it's read in the app's memory on your PC, only the numbers are kept, and the picture is dropped | Only you |
| Diagnostics (Settings → Copy diagnostics) | Copied to your clipboard only when you click | Whoever you paste it to. It has versions, settings, whether things are working, and recent error messages: no chat log contents, blocklist names or sign-in details. |

**What the Worker never receives:** your chat log, your tells, your game password, your pillage or greedy data (except hand-off codes and pirate pages you make), or anything about your PC (except its time zone, for phone notifications).

**Sign-in scope:** the Discord sign-in uses the `identify` scope (`worker/src/auth.ts`), which gives the Worker your Discord user ID and name. In the app, when **Join the Barnacle Discord server** is ticked, it adds `guilds.join`: the Worker uses that sign-in's access token once, right away, to add you to the Barnacle server (`BARNACLE_GUILD_ID`), and doesn't keep it. That shared server is what lets the bot send your Discord DMs.

**Who can sign in:** anyone with a Discord account can sign in from the app (for shared lists and Discord DMs). From 1.6.0 there's no flag channel check any more; shared lists check membership on every request (`getAppUser`, tested in `worker/test/lists.test.ts`).

**Sign out everywhere** (from 1.7, Settings › Account): the Worker notes when you pressed it (`sign_outs`, `0012_sign_outs.sql`: your Discord ID and the time, deleted after 30 days) and refuses every sign-in made before that, on any PC and on the web pages. A PC signed out this way keeps the copies of joined lists it already had. Plain **Sign out** only forgets the sign-in on that PC.

**Speed limits** (from 1.7, `worker/src/gate.ts`): each account can send about 20 batches of Discord DMs and 120 other requests a minute; past that the Worker answers "wait a minute". Cloudflare counts them in memory, and nothing is stored.

**Pirate names on shared lists aren't checked.** Each person's app says which pirate they play, and the Worker has no way to confirm it. So the invitation page and the app say "someone who says they're …". Trust the person who sent you the link, not the name.

## Moderation (1.6.0)

- **Terms of use.** The app asks for them on first run and again when they change (`TERMS_VERSION` in `app/src/main.ts`); it types nothing into the game before they're accepted.
- **Bans.** `banned_users` (Worker database) lists Discord accounts blocked under the terms. Every `/api/` call from a banned account gets `403 {"error":"banned"}`, and sign-in turns them away. The app then signs out, keeps every list on the PC and says why. A ban is kept while it stands and deleted when the admin lifts it.
- **Reports.** Members of a shared list can report it (`POST /api/lists/<id>/report`): one open report per person and list, kept in `list_reports` until the admin marks it dealt with, then deleted 90 days later (1.6.0, `src/retention.ts`). The admin gets a bot DM.
- **Contact form** on the help site (`/contact`). Sign in with Discord to send (any account, no flag channel needed). The message goes to the admin as a bot DM, with no pings or masked links, and isn't stored; `contact_sent` keeps only when each account last sent, for a day, to allow 3 messages an hour and 10 a day. The form carries a signed token, so another site can't send it for you.
- **Pirate pages** (1.8, `worker/src/pages.ts`), at `barnacle.here/<ocean>/<pirate>`. Making one takes a Discord sign-in and saying a phrase the Worker picked, in the game, within five minutes; a phrase works once. **The check has a limit:** the app reports what it saw in the chat log on that PC, so somebody who changes the app or their log could claim a pirate that isn't theirs. That's why pages say their numbers aren't checked, there's no "verified" mark, and a second claim pauses the page until the admin settles it. Everything the app sends is checked and cut to size again by the Worker, and shown as plain text: no links, pictures or HTML of the player's own. Pages carry `noindex`. Switched off, the content column is emptied. On the admin page, the admin can change a page's address (never to another page's), take it down, delete it with everything kept about it, and leave a pirate's name off everybody's pages. At most 12 pages an account.
- **Admin page** (`/admin` on the lists address). Only the Discord account in the `ADMIN_DISCORD_ID` secret can open it, after signing in for it. It lists shared lists (with reasons and members), open reports and bans; it can delete a list, ban and lift bans, post the rules button in the Barnacle server's #rules, remove the old /block command, and choose which Barney shows on players' Discord profiles (from 1.7: `worker/src/barneys.ts`, tables in `0011_barneys.sql`; uploads must be square GIFs up to 1 MB, and nothing about players is kept). Every form carries a signed token, deleting and banning ask once more, everything players typed is escaped, and the page has a strict policy with no scripts at all. From 2.0 it also switches limited edition ships and paints on and off.
- **Rules button** in the Barnacle Discord server (`worker/src/rules.ts`). Pressing **I agree to the rules** in #rules sends the Worker a signed Discord interaction (checked like every other one); the Worker gives that account the role in `BARNACLE_MEMBER_ROLE_ID`, only in the server in `BARNACLE_GUILD_ID`, and answers only the person who pressed. Nothing is stored. For this the bot needs **Manage Roles** in that server, with its own role above that role (keep it below moderator roles). Joining the server from the app's sign-in gives no role: new members press the button like everyone else.

## What the app can do on your PC

The native part only exposes these functions to the app window (`app/src-tauri/src/lib.rs`):

| Function | What it does | Limits |
|---|---|---|
| `read_log` | Reads new lines from the chat log file | Read-only, and from 1.7 the native code itself opens only game logs on this PC (`src/logpath.rs`): a file named like the game's logs (`yohoho*.log` or `<Pirate>_<ocean>_…`), or one with chat log lines in it. Network addresses (`\\server\…`) are refused without being contacted. The app only passes the file you picked (or found for another of your pirates). It carries on from where it last stopped, up to 2 MB back, so a battle isn't missed while you were on another pirate or the app was closed; older history isn't processed, unless you click **Add past runs from my chat log** (2.0): then the file is read once from the start, only to find past pillages and Atlantis runs. Lines it catches up on never trigger auto-plank, sounds or automatic posts. |
| `read_log_tail` | Reads the last part of the same chat log when the app starts or you switch pirates | The same files only as `read_log`. Up to the last 512 KB of the file you chose, read once, only to work out which vessel you're aboard (or which crew you're jobbing for) and whether a battle is going on. From 1.8, the setup guide also reads up to the last 4 MB once, to show you your last pillage; it keeps nothing from it. Like everything from the log, it stays on your PC. |
| `find_client_logs` | Lists the game's own log files (`yohoho*.log`) in the folders the game can be installed in: `%LOCALAPPDATA%\Puzzle Pirates\app` (standard), `%APPDATA%\Three Rings Design\Puzzle Pirates` (older installs), the Puzzle Pirates folders of your Steam libraries, and a folder you chose yourself | Only file names, sizes and dates in those folders. To find Steam, it reads where Steam is installed from Windows' registry (`Software\Valve\Steam`), and Steam's own list of library folders (`steamapps\libraryfolders.vdf`); it changes nothing. The app then reads the newest logs (with `read_log` / `read_log_tail`) to find the one belonging to the pirate you follow. |
| `find_client_windows` | Lists the titles of open windows starting with "Puzzle Pirates - " | Titles only, e.g. "Puzzle Pirates - Pengybr on the Emerald ocean". No window contents. |
| `client_in_front` | Checks whether the game window is the active window | Yes or no only |
| `front_client` | The title of the game window in front, if it's a game window | Reads one window title. Lets the app follow the pirate being played. |
| `idle_seconds` | How long since the last keyboard or mouse input on the PC | A number of seconds only. It doesn't record what was typed. This is how auto-actions pause when you're away. |
| `game_command` | Types one chat command and Enter into the game | Only `/plank` or `/mute` (1.8) with a valid pirate name, `/pay` with a valid pirate name and an amount from 1 to 50,000,000, `/vessel` with up to 120 plain characters, or the end-of-pillage thank-you (from 1.7), a fixed line kept in the native code that the window can ask for but not change. Anything else is rejected before typing. It only ever types into the game window of the pirate the app is following (by its title, e.g. "Puzzle Pirates - Pengybr on the …"), never another pirate's window. Without a click, it refuses unless the game or the app itself is the window in front. If one of the app's windows is in front (you were just clicking its buttons), it brings the game forward before typing. If anything else is in front, it refuses, so it can't type into another program. From 1.8 the whole line goes to Windows in one go (`src-tauri/typing`), so your own keys can't end up in it. It checks whether Ctrl, Alt and Shift are held down, and no other key. What you're writing in the chat box is cut with the same keys and pasted back right after. |
| `dock_to_client`, `undock` | Moves the app's own window beside the followed pirate's game window, and says whether there was room. From 1.7 it also keeps the window just above the game (instead of on top of everything) and minimises and reopens it with the game; `undock` puts "always on top" back | Moves, minimises and reopens only its own window. Of the game, it reads only where its window is and whether it's minimised; of other programs, only whether their windows are in front of the game. |
| `open_enemy_window`, `close_enemy_window` | Opens or closes the second window used by the Split damage layout | It's the same app, with the same permissions. Never more than one at a time. |
| `open_history_window` | Opens the full history in a second window (1.8), or brings it to the front | It's the same app, with the same permissions and the same content policy. Never more than one at a time. |
| `open_business_window` | Opens Barnacle for Business in its own window (2.0), or brings it to the front | It's the same app, with the same content policy, and with none of the permissions listed below the table. Never more than one at a time. |
| `read_duty_reports` | Reads the game's own file of one pirate's duty reports, for **On duty** on a pirate page (1.8) | Only `exported_data\<ocean>\duty_reports_<Pirate>.jsonl` in the folders the game can be installed in, or one you chose yourself. It's given an ocean and a pirate's name, both checked, never a path. The app asks for it only while **Read my duty reports** is ticked, and only totals leave your PC. |
| `open_page_window` | Opens **My page** in its own window (1.8), or brings it to the front | It's the same app, with the same content policy, and with none of the permissions listed below the table. Never more than one at a time. |
| `watch_beside`, `watch_full` | Puts the Barnacle for Business window beside the game, small, while **Watch the game** is on (2.0), and back to how it was | Moves only that window, never the game's. They take nothing but which side to use. |
| `game_picture` | Takes a picture of the game's window, for **Watch the game** (2.0) | Only the game's own window, never the screen or what lies over it, and only while the game is in front and the keyboard or mouse was used in the last 2 minutes. Only the Barnacle for Business window gets it, and only while you have Watch the game switched on. It goes straight to that window's memory: nothing is written to disk. |
| `game_copy` | Reads the text the game last copied, for **Watch the game** (2.0) | Windows names the window that made a copy. It's opened only when that window belongs to the game's own program, while the game or Barnacle itself is in front, and only when it was copied after you started watching. Copies made in any other program are never opened. Only the Barnacle for Business window gets it, which uses it only when it's a prices, products or inventory table or Building Records. Nothing else is kept. |
| `game_tip` | Shows Barney's pop-up over the game, or takes it away, while **Watch the game** is on (2.0) | A small see-through window of the app's own that says what to copy next. It lies over the game's window and is never part of it: Windows passes every click through it to the game, it can't take the keyboard, and the game's window isn't moved or changed. It's hidden whenever the game isn't in front, and goes away by itself after 15 seconds without news. Only the Barnacle for Business window can ask for it, and gives only a place and a size. The pop-up's page has none of the permissions listed below the table. |
| `set_damage_state`, `get_damage_state`, `enemy_action` | Pass the damage counter between the main window and the enemy window | Held in the app's memory only (not saved, not sent anywhere). The enemy window holds no data of its own; its clicks are applied by the main window. |
| `lists_api` | Your shared lists: list them, join one by invitation, fetch a list, and changes to lists you own or edit. Also hand-off codes, your pirate pages (1.8), shared shoppes (2.0), phone notifications (2.0), the reminder for 2.0 (1.8) and **Sign out everywhere** | Only our own server (`https://lists.barnacle.here`, fixed in the native code from 1.7), and there only `/api/lists…`, `/api/handoff…`, `/api/pages…`, `/api/shoppes…`, `/api/phone…`, `/api/remind` and `/api/signout-everywhere` (letters, digits, `/`, `_`, `-` only); GET, POST or DELETE; doesn't follow redirects; sends your app sign-in token. |
| `fetch_pirate_page` | Downloads one pirate's public Yoweb page | Only `https://<ocean>.puzzlepirates.com/yoweb/pirate.wm?target=<pirate>`, for the four oceans and a valid pirate name. The app only asks for pirates on your crew list or who applied, only if you've ticked skills to show, at most once a day each, one every few seconds. From 2.0, also for your staff in Barnacle for Business: at most once a day each when you open a shoppe they work at, or when you click for it, at least six seconds apart. **Add my shoppes** asks for the page of the pirate you play, or one you type. Nothing about you is sent. |
| `fetch_tax_page` | Downloads an ocean's public Tax Rates page (from 2.0), for the costs in Barnacle for Business | Only `https://<ocean>.puzzlepirates.com/yoweb/econ/taxrates.wm`, for the four oceans, at most once an hour while you look at costs or recipes, or when you click **Check again** (not twice in a minute). Nothing about you is sent. |
| `fetch_market_list` | Downloads an ocean's public market list (from 2.0), to compare a shoppe's prices with the others on its island in Barnacle for Business | Only `https://<ocean>.puzzlepirates.com/yoweb/econ/buysell.wm`, for the four oceans, at most once an hour while you look at a shoppe's Overview or Prices, once for all your shoppes there, or when you click **Check again** (not twice in five minutes). The last list is kept on your PC (IndexedDB `barnacle-market`). Nothing about you is sent. |
| `fetch_limited` | Asks which limited edition ships and paints can be ordered now, with their recipes (from 2.0) | Only `https://lists.barnacle.here/api/limited`, once each time Barnacle for Business opens. No sign-in and nothing about you is sent. The answer is checked: only names, amounts and hours are used. |
| `fetch_trophy_page` | Downloads one pirate's public Yoweb trophy page (from 1.8), for the kraken trophies in the Crew tab | Only `https://<ocean>.puzzlepirates.com/yoweb/trophy/`, with a valid pirate name and, for the trophies the page folds away under Hidden, the number in its own **Show** link. Only in SMH mode: for a pirate you typed in, or for job applicants and jobbers aboard if you've ticked **Kraken**. Each page at most once a day, and never less than 6 seconds after any other pirate page. Nothing about you is sent. |
| `show_app` | Brings the app's own window forward when you press the **Look up a pirate** shortcut (from 1.8) | Its own window only. |
| `discord_notify` | Sends a batch of chat lines you chose to forward, to the Worker's `/api/notify`, which DMs them to you | Only our own server's `/api/notify` (fixed in the native code from 1.7), at most 12,000 characters at a time. Only called if you turned forwarding on and agreed, and only while you're idle or in a puzzle, as you set. The Worker only ever DMs the signed-in person, and never stores or logs the lines. |
| `set_discord_activity` | Shows Barnacle on your Discord profile (from 1.7, `src/discord.rs`), through the pipe the Discord app opens on your PC (`\\.\pipe\discord-ipc-0` to `9`) | The window can only choose two lines of up to 128 characters, a start time, the date and hour, and which Barney goes with it (usual, blockade, Kraken Hunt or shoppes); the app's name, the site the picture comes from and the button (both barnacle.here) are fixed. What the lines say is decided in `src/presence.ts`: never a pirate, ship, crew or shoppe name, and never money or stock. No sign-in or token is used, and nothing goes to our server. Discord loads the pictures itself. |
| `find_chat_log` | When you switch to another pirate, looks for that pirate's chat log next to the log you chose before | Reads only the **file names** in that one folder, looking for ones starting with the pirate's name and ocean. Never opens or reads other files. |
| `search_chat_logs` | Finds the chat log of the pirate you're playing by itself (1.5.2), so you don't have to look for it | Reads only the **file names** directly inside a few folders: the folder of a chat log you chose before, your Windows user folder, Documents, Desktop, Downloads (and their OneDrive versions), the game's own folders, and, from 1.8, the folders directly inside Documents and Desktop (at most 200 of each, and nothing deeper). It only returns files whose names start with that pirate's name and ocean, like `Pengybr_emerald_…`. The app then reads the end of each (with `read_log_tail`) only to check it really is a chat log. Nothing else is opened. |
| `list_chat_logs` | Finds chat logs before the game is open (1.8), so the setup guide can ask "Is this you?" | Reads only the **file names** in the same folders as `search_chat_logs`, and returns only files named like a chat log (`<Pirate>_<ocean>_…`, on one of the game's four oceans). The app then reads the end of each (with `read_log_tail`) only to check it really is a chat log. Used only while the setup guide is on that step. |
| `save_list_file`, `open_list_file` | Save a blocklist to a file, and open one on another PC (1.8, `src/listfile.rs`) | You pick the file in Windows' own box, never the app window. It holds only oceans, pirate names, reasons and end dates. An opened file must be one Barnacle saved, up to 4 MB, and anything in it that isn't an ocean or a pirate name is left out. |
| `fix_check`, `fix_info`, `fix_ready` | Get a small fix to the app's own pages (1.8, `src/fix.rs`), say which one is in use, and that it works | Downloads only from this repository's GitHub release of the version you have, and keeps only what's signed with the update key and made for exactly that version. The window can't choose the address. See [Small fixes](#small-fixes). |
| `start_login_listener` | Opens a temporary address on your PC (`127.0.0.1` only, not reachable from the internet) for Discord sign-in to return to | Accepts one sign-in reply, then closes. Gives up after 5 minutes. |

The app window's permissions are listed in `app/src-tauri/capabilities/default.json`: basic window functions, flashing the taskbar for warnings, the file-open dialog (used only for choosing the chat log), and opening a web link in your browser (used only for sign-in). It can check for and install signed updates, and restart itself afterwards. It can also register **global keyboard shortcuts**, which is how the damage counter shortcuts work while you're in the game. Windows only tells the app when one of those exact combinations is pressed; the app doesn't see any other keystrokes, and nothing is registered unless you turn shortcuts on in Settings. It has no general file-system, shell or process access. It looks at what's on the clipboard only when you paste something, or click a paste button (when it types a command it sets the clipboard's contents aside for about a second, without looking at them: see [Honest limits](#honest-limits-and-risks)): **Paste a screenshot** (2.0) looks only for a picture, and **Paste stock and prices** in Barnacle for Business (2.0) for the tables the game copies.

**Network:** the app window's content policy (`app/src-tauri/tauri.conf.json`) allows **no internet connections** from the window at all, and it can't load images from outside the app (from 1.7 the ship pictures are stored in the app). From 1.8 the policy also allows WebAssembly (`'wasm-unsafe-eval'`), which the picture reader needs; it doesn't allow scripts from outside the app, nor `eval`. (A [small fix](#small-fixes) becomes a part of the app: the native code checks its signature before any window sees it.) Everything the app sends or downloads is done by its native code, each command accepting only its own kind of address: shared lists (`lists_api`), Discord DMs (`discord_notify`), Yoweb pages (`fetch_pirate_page`, `fetch_trophy_page`) and the update check (see Updates). So the "only talks to our server" promise doesn't depend on reading the app's TypeScript.

## Updates

- **What it checks:** when the app starts (and every six hours while it's open), it downloads a small file, `latest.json`, from this repository's newest GitHub release. The file says which version is newest and where its installer is. Nothing about you or your PC is sent, beyond the normal web request.
- **What it installs:** only an installer whose signature matches the public key in `app/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`). Releases are signed during the GitHub build with a private key stored as an encrypted repository secret; it isn't in this repository and isn't on anyone's PC. A tampered or unsigned file is refused.
- **When:** by default the app shows "Version X is available" and only installs when you click **Install and restart**. In Settings you can choose to install automatically when the app starts instead (never mid-session).
- **How:** the same per-user installer as a manual install, run in passive mode (a progress window, no questions), then the app reopens. Settings, sign-in and counts are kept.
- **Turning it off:** there's no setting to stop the check itself, but the app never installs anything without your click unless you turn on automatic installs.

## Small fixes

From 1.8 a fix to what Barnacle's windows show can reach you without a new version. The windows are pages that come with the app; a small fix is a newer set of those pages.

- **What it checks:** when the app starts, and every six hours, it looks in this repository's GitHub release of the version you have for a small file that says which fix is newest (`fix-github.json`, or `fix-store.json` for the Microsoft Store edition). Nothing about you or your PC is sent, beyond the normal web request.
- **What it accepts:** only a fix whose signature matches the same public key as the app's updates, made for exactly your version and edition, and newer than the one you have. The native code checks this before it keeps a fix, and again each time the app starts. Anything else is refused.
- **What it can change:** only the pages: texts, looks, and how they work things out. The pages can type the allowed commands and read the chat log, just like those that came with the app, which is why they have to be signed. What the native part can do at all (its commands, what each one accepts, the content policy) stays exactly as it was installed. The build refuses to make a fix when anything in `app/src-tauri` changed.
- **When:** it's downloaded by itself and used from the next start. The app says so and offers **Restart now**. If you chose to install updates automatically, it restarts right away when it finds one while starting, never later.
- **If it doesn't work:** the pages have to say they started. If they don't within a minute, or in two starts, Barnacle drops that fix for good and goes back to the last pages that worked, or its own.
- **Where it's kept:** `%LOCALAPPDATA%\com.imperialcoalition.voyagetools\fixes`.
- **Turning it off:** untick **Get small fixes by themselves** in Settings.

## Puzzle Pirates rules

Grey Havens publishes a list of what third-party software may do ([Official:Third Party Software](https://yppedia.puzzlepirates.com/Official:Third_Party_Software)). The app was designed against that list:

| Grey Havens allows | How the app uses it |
|---|---|
| Reading the chat log as saved to file | All warnings, pillage tracking, greedy counts and payment confirmations come from the chat log |
| Reading `yohoho.log` | Battle turns (for the damage counter's turn line and once-per-turn posts), whether you're in a puzzle (automatic actions wait until you're out), and leaving a ship |
| Entering chat commands from an allowed list, with no unattended use and normal chat rules | Only `/plank`, `/pay`, `/mute` and `/vessel`, all on Grey Havens' list. Automatic actions pause after 5 minutes without input. `/mute` is typed only after you click **Mute**, one every 3 seconds or so, and it waits when you leave the game, start a puzzle or step away. Automatic damage posts happen at most once every 30 seconds. |
| Reading text that's normally visible in the game while not playing a puzzle | The booty's numbers (1.8), from a screenshot you take and paste yourself, and a shoppe's orders, staff, panel, tabs and buttons (2.0), from pictures of the game's window while you have **Watch the game** switched on. It takes none while the game's log says you're in a puzzle. |
| Automating the selection and copying of text, and scroll bars, to read tables | Not used. You scroll and copy; the app only reads. |
| Reading public ocean websites at normal manual rates | Pirates' public pages, the tax rates and the blockade list, at the slow pace described above. For the market alerts on a phone (2.0), the Worker reads an ocean's public market list at most once an hour, once for everybody who asked, and only while somebody asked. This is the one thing that happens with nobody at a PC, which the rules don't settle either way; the admin page has a button that stops it for everyone. |
| Modifying game files (not allowed) | Never done. The app never writes to the game's files or folder. |

The list says nothing about a window that lies over the game, like Barney's pop-up in a shoppe (2.0). It only tells you where to click yourself, it isn't shown in a puzzle, and it can be switched off.

Grey Havens doesn't approve specific programs, so, as with any tool, each player is responsible for how they use it.

## Building and trusting the installer

- The installer is built by **GitHub Actions** from the code in this repository (`.github/workflows/build-app.yml`). Nobody builds it on their own PC, and anyone can read the workflow and the build logs on the repository's Actions tab.
- The installer is **not code-signed** for Windows, which is why Windows shows an "unknown publisher" warning on a first install. Code-signing certificates cost money each year and wouldn't change what the program does. (In-app updates use a separate, free signature that the app itself checks; see Updates above.)
- It installs **for your Windows user only**, with no administrator rights, and can be uninstalled from Windows Settings → Apps like any program.
- To build it yourself instead, install Node.js and Rust, then run `npm install` and `npm run tauri build` in the `app` folder.

## Honest limits and risks

- **Anyone with access to your Windows account** could read the app's local storage, including your sign-in token. That token only works for your shared lists, Discord DMs and hand-off codes, and it expires after 30 days. If you think someone has it, use **Settings › Account › Sign out everywhere** (from 1.7).
- **The app trusts the game's window title.** If another program named its window "Puzzle Pirates - …", an automatic plank or damage post could type into it instead of the game. The typed text would still only be one of the three allowed commands.
- **Typing goes to the game's chat box.** From 1.8, half-written text there is cut first and pasted back in front of anything you wrote since, with the cursor at the end. For about a second your text is on the Windows clipboard. What the clipboard had before is held in memory and put back; neither is read, stored or sent. A clipboard manager, or Windows' own clipboard history if you've turned it on, may keep a copy of the text. If the clipboard can't be held (another program has it open, or it's over 128 MB), nothing is cut and the command gets added to what you wrote, as it always did before 1.8. The app tells you when a plank or payment isn't confirmed. If another program comes to the front right after a command, your text isn't pasted there: it stays on the clipboard. Posts are looked for in your chat log before the app says "Posted".
- **Shared shoppes (2.0):** each has a random 256-bit key, made in the app of whoever shares it. What's sent is gzipped and encrypted with AES-GCM, tied to that shoppe and that part of it (`lock` in `src/biz-share.ts`). An invite code has 100 random bits. From it the app makes two things: a fingerprint, which the server finds the invite by, and the key that the shoppe's key is locked with. The code itself never reaches the server: in the link it's after the #, and barnacle.here/join may not connect to anything (`connect-src 'none'`). An invite works once, for 7 days. The server checks the membership for every request, lets only the owner invite and remove people, and only takes a save made on top of the newest version. Taking somebody off stops what they get, but the key isn't changed: it can't take back what they had. What comes in is checked before it's used (`checkDoc`), because whoever has the code runs their own app.
- **Phone notifications (2.0):** a phone is linked with a code shown on the PC: 8 characters, 10 minutes, once, and 20 tries a minute from one connection (counted in memory, not stored). Whoever types it gets that person's notifications until the phone is removed, so don't show it to others. The Worker only sends to the push services of Google, Apple, Mozilla and Microsoft (`isPushAddress`), and encrypts each notification for that phone (RFC 8291). Its signing key is made on first use and kept in the database, encrypted with the sign-in signing key.
- **Server secrets** (the Discord bot token and the sign-in signing key) are stored as encrypted secrets in Cloudflare, not in this repository.
- **The update signing key** is the most sensitive secret: anyone holding it *and* able to publish releases on this repository could push an update or a small fix. It's stored only as a GitHub repository secret. If it's ever exposed, generate a new pair, put the new public key in `tauri.conf.json`, and release; older versions will then need one manual install.

## File by file

### Repository root

| File | Purpose |
|---|---|
| `README.md` | Overview of the features and how to use them |
| `SETUP.md` | Step-by-step setup of Discord, Cloudflare and GitHub, using only the browser |
| `.gitignore` | Tells Git which generated folders not to store (downloaded packages, build output) |
| `.github/workflows/build-app.yml` | The GitHub Actions recipe: first runs every test (Worker, app, click-through), and only if they pass builds the Windows installer. It checks the Worker address and signing key are set, points updates at this repository, installs packages, runs the tests, builds, signs the update, and publishes a release with its `latest.json` and your release notes. The ready-made steps it uses are pinned to exact commits, so changed code can't slip in |
| `docs/SECURITY.md` | This document |

### Worker (`worker/`), the Cloudflare server

| File | Purpose |
|---|---|
| `wrangler.toml` | Cloudflare settings: the Worker's name, the Discord app, server and channel IDs (not secret), the database link, the help site's folder (`[assets]`), and logging. Logs keep only the Worker's own error messages and warnings, for 3 days: the record of each request (with the caller's IP address and location) is turned off (`invocation_logs = false`). The Worker only answers on its own addresses (`workers_dev = false`). Secrets are not stored here. |
| `src/help.ts` | The help site on **barnacle.here** (and the older **helpme.ostras.net**, so old links keep working): serves only the pages in `help-site/`, read-only, with a strict page policy (no scripts at all; only barnacle.here/phone and barnacle.here/join run their own script). None of the blocklist's addresses answer on the help address. |
| `help-site/` | The help pages as plain HTML, built from `docs/help/`, `docs/PRIVACY.md` and `docs/SECURITY.md`. Don't edit by hand. |
| `scripts/build-help.mjs` | Builds `help-site/` from those files (`npm run help`). |
| `package.json` | The development tools the Worker uses (Cloudflare's Wrangler, TypeScript, test tools). None of these are shipped to anyone's PC. |
| `tsconfig.json` | TypeScript compiler settings |
| `migrations/0001_blocklist.sql` | Creates the database tables: blocklist entries and their change history |
| `migrations/0002_audit_detail.sql` | Lets the history record reason edits, keeping the old reason |
| `migrations/0003_list_version.sql` | Adds a one-row version counter, so checking whether the list changed reads one row instead of the whole list |
| `migrations/0004_shared_lists.sql` | The shared lists, their pirates and their members (1.5) |
| `migrations/0010_drop_flag_blocklist.sql` | Deletes the old flag blocklist and its history (1.6.0): its pirates were copied into the flag's shared list first |
| `migrations/0012_sign_outs.sql` | When each account last used **Sign out everywhere** (1.7) |
| `migrations/0013_pirate_pages.sql` | Pirate pages, who else claimed one, the phrases to say, and the names pages leave out (1.8) |
| `src/pages.ts`, `src/phrases.ts` | Pirate pages (1.8): the phrase check, saving, switching off, deleting, showing one, and the admin's part |
| `migrations/0014_phones.sql` | Phone notifications: the dates, the linked phones, codes, the signing key, and when each market list was last read (2.0) |
| `src/phone.ts`, `src/phone-news.ts`, `src/push.ts` | Phone notifications (2.0): the app's and the phone page's requests, the timer (dates every 5 minutes, one ocean's market list at a time), what's worth telling, and sending it encrypted |
| `migrations/0015_shared_shoppes.sql` | Shared shoppes: the encrypted parts, who's in them, and open invites (2.0) |
| `migrations/0016_limited.sql` | Limited edition ships and paints: which can be ordered now, and recipes written on the admin page (2.0). Nothing about players |
| `migrations/0017_reminders.sql` | Who asked for a DM when 2.0 is out (1.8) |
| `src/remind.ts` | **Remind me** for 2.0 (1.8): asking and taking it back, only for your own account. The text of both DMs is fixed. Nothing goes to everyone before the admin presses a button on the admin page and confirms it; then a timer sends five every 5 minutes, and each row is deleted once its DM is sent |
| `src/shared-shoppes.ts` | Shared shoppes (2.0): who may read and save them, invites, leaving and deleting, the page an invite opens, and the admin's part |
| `src/page-view.ts` | What a pirate page looks like, and the check on everything it shows. The app's preview uses the same file |
| `src/badges.ts` | The badges on a pirate page (1.9): names, levels and medals. The app uses the same file. The Worker works out each level itself from the number it's sent |
| `src/db.ts` | The parts of the database the Worker uses, so the tests run the same code on SQLite |
| `migrations/0009_retention.sql` | Adds when each shared list was last used, so lists unused for over 2 years can be deleted (1.6.0) |
| `src/retention.ts` | How long data is kept (1.6.0): once a day, inside an ordinary request (no scheduled job), deletes phone notifications unused for 180 days (2.0), shared shoppes unused for a year (2.0), shared lists and pirate pages unused for over 2 years, blocklist history and removed or ended entries older than 12 months, and reports dealt with over 90 days ago. A failure is logged as a warning and never fails the request. |
| `src/lists.ts` | Shared lists: create, view, change, settings, members, join by invitation, leave, delete; the invitation page's details (never the pirates). Every request checks the person's role in that list. |
| `src/index.ts` | The entry point. Routes the shared list endpoints (`/api/lists…`), the invitation page (`/l/…`, which shows a list's name and owner, never its pirates, and isn't indexed by search engines). (The one-time link that moved the old flag list in 1.5 has been removed.) Also handles chat forwarding from the app (`/api/notify`): DMs the signed-in player, and only them, the lines their app sent, without storing them or writing them to the logs (only Discord's status is logged if a DM fails). The old `/block` command only answers that it's retired; the lists address's home page sends people to barnacle.here (1.6.0). |
| `src/handoff.ts` | Short hand-off codes (1.6.0). A signed-in player uploads a hand-off code (at most 300 KB, 20 an hour) and gets an 8-character random code (40 bits; letters and digits that can't be misread); anyone with it can fetch it for 24 hours, then it's deleted. The Worker never reads what's inside. |
| `src/discord.ts` | Checks that Discord commands really come from Discord (Ed25519 signatures) and were sent in the last 5 minutes, and formats replies so they never ping anyone and can't inject formatting |
| `src/gate.ts` | **Sign out everywhere** and the speed limits (from 1.7) |
| `src/rules.ts` | The **I agree to the rules** button in the Barnacle server's #rules (1.6.0): gives the presser the Barnacle User role and answers only them; also posts the message with the button, from the admin page. Stores nothing. |
| `src/names.ts` | Checks and tidies pirate names (one word, optional -East/-West) and the list of oceans |
| `src/auth.ts` | Discord sign-in for the web page, the app, the contact form and the admin page (`identify`, plus `guilds.join` once when the app asks to join the Barnacle server), and bans at sign-in |
| `src/session.ts` | Creates and checks signed sign-in tokens and cookies (HMAC-SHA256). A tampered or expired token is rejected. |
| `test/lists.test.ts` | 6 automated tests for shared lists: invitations, roles, hidden reasons, new links, leaving, deleting (everything is removed), the invitation page, sign-in for people outside the flag, and moving the old list |

### Desktop app (`app/`), what players install

| File | Purpose |
|---|---|
| `package.json`, `package-lock.json` | The web libraries the app uses (Tauri's API, its dialog and link-opener plugins) and development tools, with exact versions locked |
| `tsconfig.json`, `vite.config.ts` | TypeScript and build settings (the build has two pages: the main window and the enemy window) |
| `index.html` | The layout of the app window: the four tabs and their controls |
| `enemy.html`, `src/enemy.ts` | The enemy window used by the Split damage layout. It shows the enemy card, docks on the other side of the game, and sends its clicks to the main window. |
| `app-icon.png` | The source image for the app's icon |
| `src/config.ts` | The Worker's address, the only server the app contacts |
| `src/main.ts` | The app's main logic: tabs, the once-a-second chat log check, the once-a-minute blocklist download (and shared lists' once-a-minute change check while the game runs), warnings, auto-plank, greedy pay, damage counter, docking and settings |
| `src/auth.ts` | Discord sign-in from the app: opens your browser and receives the sign-in on a temporary local address |
| `src/firstlook.ts` | The setup guide's "Is this you?" and "Your last pillage" (1.8): whose log a file name says it is, and the last pillage counted from the log's end |
| `src/practice.ts` | The pretend pillage (1.8): a made-up example that plays inside its own window. It types nothing into the game, sends nothing and saves nothing |
| `src/soon.ts`, `src/soon/earned.png` | **Shoppes, coming soon** (1.8): the small screen about Barnacle for Business, with a picture of a made-up shoppe, and **Remind me** |
| `src/logparse.ts` | Recognises the chat log lines the app uses (boarding, job applications, planks, battles, greedies, payments, booty division). Strict patterns, so chat messages can't fake them. |
| `src/hunt.ts` | The SMH segment clock: 10:30 segments, the duty report and 1:00 break (about 1:14 in all), pausing for Purser Pete, and lining up with the game's segment-end lines |
| `src/listpanel.ts`, `src/mutes.ts` | **Move or mute a list** on the Warnings tab (1.8): a blocklist to a file and back, and when each `/mute` may be typed |
| `src/kraken.ts` | Kraken Hunt (1.8): reads the chat and game log lines about a kraken lair, and works out who brought what, your own boat's pickups, and the bombing count |
| `src/krakentab.ts` | The Kraken tab: reads the logs of every game open on the same ocean (with the same commands as above, only in SMH mode), shows the clock and the counts, and has the vessel chat warnings. It types those by itself only if you choose **Post for me**, and never after 5 minutes without input |
| `src/coffee.ts` | Barney's coffee notes (1.6.0): when the small "Buy Barney a coffee" card shows on the Warnings tab. Keeps a few dates in the app's storage; the button only opens https://buymeacoffee.com/barnacledev in the browser, and nothing is sent anywhere. Off with a switch in Settings. |
| `src/history.ts` | History of finished pillages and hunts, weekly totals, and the copy-as-a-table text |
| `src/run-details.ts` | The details of each finished run (1.8), followed from the chat log beside the pillage and hunt counts. Haunted Seas and Cursed Isles aren't kept |
| `src/run-db.ts` | Writes those details to the app's database on this PC, one run at a time, and what you add to a run into a second one beside it |
| `history.html`, `src/history-window.ts`, `src/history-edit.ts`, `src/history-look.ts`, `src/history-window.css` | The full history window (1.8): the list, its filters and totals, the Edit form, and how it looks |
| `src/history-worker.ts`, `src/history-calc.ts`, `src/history-ask.ts` | All the adding up, in a background worker so the app never waits for it |
| `src/history-file.ts` | Saving the history to a file and loading it again: every run in a file is checked before it's added |
| `src/run-edits.ts` | What you add or correct, laid over the game's own numbers, and when a run is marked "Manually edited" |
| `business.html`, `src/business-window.ts`, `src/biz-shoppe-page.ts`, `src/biz-staff-page.ts`, `src/biz-recipe-page.ts`, `src/biz-look.ts`, `src/biz-state.ts`, `src/business-window.css` | Barnacle for Business (2.0): its window, its pages, and how they look |
| `src/biz-watch.ts`, `src/biz-see.ts`, `src/biz-read.ts`, `src/biz-parse.ts` | Watch the game (2.0): when it asks for a picture, how it tells a shoppe page from anything else by its colours, reading it, and the tables you paste |
| `src/biz-copies.ts`, `src/biz-news.ts` | What you copy in the game while it's watched (2.0): when it's asked for, which shoppe it goes to, and what's different from before |
| `tip.html`, `src/tip-window.ts`, `src/tip-window.css`, `src/biz-pointer.ts`, `src/biz-tips.ts`, `src/biz-spots.ts` | Barney's pop-up over the game (2.0): its page, when it shows, what it asks for next, and finding the tabs and buttons it points at by their colours |
| `src/biz-digits.ts` | Tells the numbers in the orders and the wages apart by their pixels, without the text reader (2.0) |
| `src/biz-tree.ts`, `src/biz-recipe-data.ts`, `src/biz-due.ts`, `src/biz-apply.ts`, `src/biz-types.ts`, `src/biz-db.ts` | Recipes and costs, what needs you, putting what was read into a shoppe, and saving it |
| `src/biz-labor.ts` | How a pirate's hours of labor are shared between their jobs, and shoppes with more labor than they can use (2.0) |
| `src/biz-show.ts` | What a pirate page says about a shoppe (2.0): the fields in My page, and the switch in the shoppe |
| `src/biz-share.ts`, `src/biz-share-sync.ts`, `src/biz-share-page.ts` | Sharing a shoppe (2.0): what goes along and how it's encrypted, how two people's changes become one, keeping it up to date from the main window, and the Sharing tab |
| `src/biz-phone-page.ts`, `src/phone-data.ts`, `src/phonetab.ts` | Notifications on your phone (2.0): the Phone page, exactly what leaves the PC for it, and sending it from the main window |
| `src/biz-start.ts` | The **Getting started** list in Barnacle for Business (2.0) |
| `src/window-help.ts`, `src/help-pages.ts`, `src/newtab.ts` | The **?** beside each heading in the other windows, their first-time cards, and Barney's coffee there. Those windows can't open your browser: they ask the main window, which only opens a help page by its name or the coffee page |
| `src/biz-mine.ts` | **Add my shoppes** (2.0): the shoppes and stalls a pirate owns or manages, from their public Yoweb page |
| `src/biz-moves.ts` | Finds the goods one of your shoppes sent to another on a ship, by the records of both (2.0) |
| `src/biz-ledger.ts`, `src/biz-ledger-page.ts` | The ledger (2.0): reads the Building Records you paste, adds up what came in and went out, and works out the profit |
| `src/biz-tax.ts` | The game's sales tax (2.0): reads the values from the ocean's public Tax Rates page and works out the tax on an order |
| `src/biz-market.ts`, `src/biz-prices.ts` | Prices on your island (2.0): reads the ocean's public market list, keeps the last one on this PC, compares your prices with it, and shows that on the Overview and the Prices tab |
| `src/biz-doubloons.ts`, `src/biz-doubloon-data.ts` | How many doubloons an order takes to deliver (2.0): a list from YPPedia that comes with the app, your own price for a doubloon and your own numbers, kept on this PC. Nothing is downloaded |
| `src/biz-limited.ts` | Limited edition ships and paints (2.0): asks the server which can be ordered now, and goes by the month without it |
| `src/biz-levels.ts` | Which labor a pirate can do at each crafting puzzle (2.0), from their public Yoweb page |
| `src/biz-art.ts`, `src/biz-art.css`, `src/biz-sayings.ts`, `src/shoppe-pics/`, `scripts/shoppe-scenes.py` | How Barnacle for Business looks (2.0): our own pictures of shoppes, goods and pirates, and what Barney says. Nothing is loaded from the internet |
| `src/duty-stats.ts` | Adds up the game's duty reports for a pirate page (1.8) |
| `src/sinkrun.ts`, `src/sinktab.ts` | Sink runs in the Atlantis tab (1.9): who paid, who owes, the ships sunk, and giving money back |
| `src/badge-count.ts`, `src/badge-card.ts` | Counts badges from the run history, and Barney's card for a new one (1.9) |
| `src/waiting.ts`, `src/waiting-game.ts`, `src/game-badges.ts` | Barney's small waiting game (1.9): the boat that leads to it, the game itself (`docs/site/wait/game.js`, stored in the app, sends nothing), and the badges it gives |
| `mypage.html`, `src/page-window.ts`, `src/page-window.css` | My page (1.8): the phrase, the editor and the preview |
| `src/page-stats.ts`, `src/page-api.ts` | Working out what the page shows, from runs you led, and sending it |
| `src/pagetab.ts` | The main window's part: listening for the phrase in the chat log, and sending a page that's on again after a pillage |
| `src/biztab.ts` | The Shoppes tab in the main window (2.0) |
| `src/run-extras.ts` | The history's parts in the main window (1.8): Kraken's blood and the route, the Atlantis booty, this week's numbers, who sailed with you before |
| `src/old-log.ts` | Finds past pillages and Atlantis runs in your old chat log, when you ask |
| `src/booty-read.ts` | Reads the booty's numbers from a picture you paste, with Tesseract (Apache-2.0; its files are built into the app and never downloaded). A chest count is only taken when its weight and volume match it exactly |
| `src/islands.ts`, `src/suggest.ts` | Every ocean's islands, and the list that offers them as you type |
| `src/skills.ts` | Reads duty-puzzle standings from a Yoweb pirate page (on Yoweb, each skill is named by its icon's label; the ocean-wide standing is used, and the archipelago one kept alongside) |
| `src/trophies.ts` | Reads the kraken trophies from a Yoweb trophy page (1.8), and decides when a page may be read again |
| `src/trophytab.ts` | The trophy cards on the Crew tab (SMH mode, 1.8): the lookup box, which suggests names from your chat log, and the list of applicants and lookups |
| `test/fixtures/yoweb-piracy-skills.html` | The skills table from a real Yoweb page (layout only, no name or other details), so the reader is tested against the real format |
| `src/lists.ts` | Your own list and the lists you joined: adding, removing, combining them for warnings (each warning says which list) |
| `src/handoff.ts` | Pillage hand-off codes: the pillage (battles, greedies, crew status), payments made, pay rules and the Crew tab's list (names, crew or jobber, aboard/left/planked, time aboard, ship; 1.6.5), compressed into a code players send each other. The app always swaps it for a short code (BRN-XXXX-XXXX) through the Worker (`/api/handoff`); the code taken back from the Worker is checked exactly like a pasted one. Making one needs a sign-in; not signed in, nothing is uploaded. Long codes from older versions can still be pasted. Pasted codes are strictly checked (pirate names, numbers, sizes) and refused if anything's wrong. |
| `src/forward.ts` | Which chat lines are forwarded to your Discord DMs (if you turned it on): tells, alerts, chosen channels, watched words; never your own lines; floods cut short |
| `src/clientlog.ts` | Reads the game's client log: battle turns, which puzzle you're in, and boarding/leaving a ship. Only plain-text messages are used, since the game's internal names change between versions. |
| `src/crew.ts` | The Crew tab: who's aboard (crew or jobber, since when), who left or was planked, from the chat log |
| `src/matcher.ts` | Matches boardings and applications against the blocklist (same ocean only, never yourself, at most once every two minutes per pirate) |
| `src/pillage.ts` | Follows a pillage from the log, works out greedy pay from your rules, and writes the post-battle greedy count and the end-of-pillage summary |
| `src/thanks.ts` | The end-of-pillage thank-you line (1.7), and when it's posted: once, only by the pirate who divided the booty |
| `src/damage.ts` | The damage counter's calculations, in the other ship's cannonballs, and the actions shared by both windows and the shortcuts |
| `src/card.ts` | The ship card, the ship dropdown and the compact scoreboard, shared by both windows |
| `src/shortcuts.ts` | The keyboard shortcuts: their defaults, which key combinations are allowed, and clash checks |
| `src/edition.ts` | Whether this is the Microsoft Store edition (built with `VITE_STORE=1`). The Store edition never checks GitHub for new versions: the Store updates it. It does get [small fixes](#small-fixes) from there. |
| `src/links.ts` | The address of the help pages (barnacle.here) and which help page each **?** opens. Help links open in your web browser; the app window itself still has no internet access. |
| `.github/store/` | How the Microsoft Store package is made: its manifest (the app's identity, icons, and the two capabilities it asks for: internet access and running as a normal desktop app) and the packaging script |
| `docs/PRIVACY.md` | The privacy policy (also the Store's privacy policy link) |
| `docs/site/join/` | The page at barnacle.here/join (2.0), which an invite to a shared shoppe opens. It shows the code and loads nothing from other sites |
| `docs/site/phone/` | The page at barnacle.here/phone (2.0): its look, its script, and the small part that shows a notification when it arrives. It loads nothing from other sites |
| `docs/help/` | Plain-language help pages with screenshots |
| `src/util.ts` | Small helpers for building the page and saving settings |
| `src/ships.ts` | Ship data from YPPedia (cannon size, pillage max, ram and rock damage, crew, mass, volume), each ship's picture (stored in `src/ship-pics/`), and the simple drawing shown when no ship is picked |
| `src/sound.ts` | Generates the warning sound and shortcut tick (no sound files) |
| `scripts/pack-fix.mjs`, `scripts/try-fix.ps1` | Put the pages of a small fix in one file, and try one in the real program (`.github/workflows/native.yml`: on Windows, for each pull request that changes the native part, with a key made for that run) |
| `src-tauri/typing/` | Typing a command in one go, with what you're writing in the chat box set aside and given back (1.8). `tests/` tries it on Windows against a stand-in for the game's window |
| `src-tauri/src/fix.rs`, `src-tauri/fixes/` | [Small fixes](#small-fixes): downloading, checking the signature, keeping them, and going back when one doesn't work |
| `src/updates.ts` | Checks for updates and small fixes, shows the update banner, and installs signed updates when you click (or at startup if you chose automatic installs) |
| `src/styles.css` | The app's look |
| `e2e/*.spec.ts`, `e2e/fake-native.ts`, `playwright.config.ts` | Click-through tests of the app's interface, run on every build before the installer is made: every Damage button in every layout, two clients, restarts, the enemy window, the Crew tab, blocklist changes, battle turns, holding automatic actions in a puzzle, that automatic posts never repeat, SMH mode (segment clock, Purser Pete, gunner pay), crew skills, History, "While you were away" and Tabs to show. `fake-native.ts` stands in for the native side. |
| `test/*.test.ts` | 79 automated tests: log patterns, warnings, pillage tracking, greedy pay, damage maths, shortcut recording |
| `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock` | The Rust libraries the native part uses (Tauri, its global shortcut, updater, process and single-instance plugins, Microsoft's `windows` library), with exact versions locked |
| `src-tauri/build.rs` | Standard Tauri build step |
| `src-tauri/tauri.conf.json` | App name, version, window settings (always on top unless docked, size), content security policy, installer settings (per-user install), and the updater's public key and update address |
| `src-tauri/capabilities/default.json` | The exact list of permissions the app window has (see above) |
| `src-tauri/src/main.rs` | Starts the app |
| `src-tauri/src/lib.rs` | The native part: reading the chat log, finding the game window, idle time, typing the allowed commands (with validation), docking, the enemy window, the shortcut, updater and restart plugins, and the sign-in listener |
| `src-tauri/src/listfile.rs` | Saves and opens blocklist files, and checks what's in them (1.8) |
| `src-tauri/src/dutyfile.rs` | Finds and reads the game's duty report file of one pirate, for a pirate page (2.0) |
| `src-tauri/src/logpath.rs` | Which files the app may open: only the game's logs, only on this PC (1.7) |
| `src-tauri/src/discord.rs` | Barnacle on your Discord profile: talks to the Discord app on your PC |
| `src-tauri/icons/` | The app's icons at different sizes |

## Reporting a problem

If you think something in the app or Worker is unsafe, contact the maintainer privately on Discord rather than posting details publicly, so it can be fixed first.
