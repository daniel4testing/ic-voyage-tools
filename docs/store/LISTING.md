# Microsoft Store listing (copy into Partner Center)

**Name:** Barnacle Voyage Tools (the app itself is called Barnacle)

**Short description** (up to about 270 characters):
A Puzzle Pirates helper for pillages and sea monster hunts: blocklist warnings, greedy counts and pay, a damage counter, sea monster hunt timer and gunner pay, crew skills, and optional Discord DMs for tells while you're away.

**Description:**
Barnacle sits beside Puzzle Pirates and takes care of the busywork during pillages and sea monster hunts.

• Blocklists: keep your own list of pirates to watch out for, share it with people you invite, or join theirs. Know the moment one applies or comes aboard, with one-click planking.
• Greedy pay: greedy hits counted live, your pay rules (including a top basher bonus), and /pay sent for you, one pirate at a time.
• Damage counter: count damage in the other ship's cannonballs, with keyboard shortcuts and battle turns.
• Sea monster hunts: a segment timer that stays in step with the game, gunner pay at every break (sent for you, or copy each /pay to pay by hand), and a pay report for vessel chat.
• Crew: who's aboard, jobbers and applicants, and their Yoweb standings in the duty puzzles you choose.
• Discord DMs (optional): tells, alerts and chosen chat sent to your own Discord DMs while you're idle or puzzling. Nothing is stored.

It works by reading the game's own log files on your computer, and types only the chat commands Puzzle Pirates allows third-party tools to use. Free, with no ads: if you like it, you can buy Barney a coffee.

**Product features** (one per box, up to 200 characters each; click "Add more" after the fifth):
1. Blocklist warnings: know the moment a pirate on your list applies or comes aboard, with one-click planking
2. Keep your own blocklist, share it with officers you invite, or join theirs
3. Greedy hits counted live during pillages, per battle or for the whole pillage
4. Greedy pay by your own rules, including a top basher bonus, with /pay sent for you one pirate at a time
5. Damage counter in the other ship's cannonballs, with keyboard shortcuts and a compact score for vessel chat
6. Sea monster hunts: a segment timer in step with the game, gunner pay at every break and a pay report
7. Crew list with jobbers and applicants, and their Yoweb standings in the duty puzzles you choose
8. Optional Discord DMs: tells and chosen chat sent to you while you're idle or puzzling, never stored

**Keywords** (up to 7): Puzzle Pirates, YPP, pillage, greedy counter, sea monster hunt, blocklist, IC's Voyage Tools

**Copyright and trademark info:** © 2026 Pengybr. Puzzle Pirates is a trademark of Grey Havens. Barnacle is a fan-made tool, not affiliated with or endorsed by Grey Havens.

**What's new in this version** (1.7):
• Quick block and plank: Block and Plank next to a pirate on the Crew tab.
• Damage counter: your ship's type fills in by itself when you board. "Posted" shows only once the line is in your chat, and a double click posts once.
• Discord profile: friends see "Playing Barnacle", with a moving Barney. Choose how much it shows in Settings.
• Thank-you message: when you divide the booty, Barnacle thanks your jobbers in vessel chat and mentions Barnacle. Untick it on the Pillage tab if you'd rather not.
• Put the tabs in your own order: drag them.
• Docked, Barnacle stays with the game instead of on top of everything, and minimises and comes back with it.
• Long greedy lists and pay reports: copy them one chat line at a time.
• Hand-off codes are always short. Making one needs a Discord sign-in; taking over doesn't.
• Sign out everywhere: a new button in Settings that signs you out on every PC.
• Fixes: Copy score follows "Score only"; Barnacle no longer picks up the game log from your last session; security fixes.

**What was new in 1.6.5:**
• Blockade warnings: 5 minutes before jobbing opens for a blockade on your ocean, Barney fires up a card with the island, the flags and the times, in your own computer's time. Once it starts, the card shows each round, the breaks and the score until it's over.
• End pillage: end a pillage by hand. It goes to History and you can still pay. Start new pillage also saves an unfinished pillage to History first.
• The hand-off code now carries the crew list too.
• The Pillage tab opens 10 seconds after the grapple, so there's time to fill in the damage report.
• Sea monster hunts: the gunner list shows only pirates who have gunned this hunt.
• Fixes: the Crew tab keeps its ship when a jobber takes the job; an empty pillage no longer shows as "0 battles".
• Barney wears a Santa hat until January 6.

**What was new in 1.6.1:**
• Shared blocklists check for changes every minute while you're aboard a ship with something happening, and right away when you go aboard or a pirate applies or comes aboard; otherwise every 15 minutes. Warnings stay as fresh as before, with far fewer server requests.

**What was new in 1.6.0** (for reference):
A whole new look, with Barney the barnacle as your guide.
• Short hand-off codes: hand a pillage to the next officer with a short code instead of a long one.
• Sea monster hunts: copy each /pay to pay by hand, and post or copy a pay report to vessel chat.
• Greedies: switch between this battle and the whole pillage; the damage score reads enemy first.
• Start new pillage now clears the damage counter too.
• Buy Barney a coffee: a small note now and then, which you can turn off in Settings.
• Help pages at helpme.barnacle.here, and a Discord server for questions and ideas.

**Category:** Utilities & tools
**Privacy policy URL:** https://barnacle.here/privacy
**Website:** https://barnacle.here
**Support contact:** https://barnacle.here/contact (or the Discord server: https://discord.gg/Ae5wU2MKzx)

**Screenshots:** the four images in this folder (screenshot-*.png, 2732×1536: 1366×768 at double resolution, 16:9). Made from the real app with made-up pirates: `cd app && npx vite build && STORE_SHOTS=<folder> npx playwright test e2e/store-shots.spec.ts`, then framed with the headline on the left. 1: blocklist warnings. 2: greedy pay. 3: damage counter. 4: sea monster hunt clock.

**Search terms:** Puzzle Pirates, YPP, pillage, greedy, sea monster hunt

---

# Notes for certification (Submission options › Notes for certification)

Barnacle is a companion app for the online game Puzzle Pirates (Grey Havens). It reads the game's chat log and the game client's own log on the user's PC, and types a small set of chat commands (/pay, /plank, /mute, /vessel) into the game window when the player asks, or when an automatic option is on. One is on from the start (1.7): after the player divides a pillage's booty, a single fixed thank-you line that names Barnacle goes to their ship's chat; a tickbox on the Pillage tab turns it off. Grey Havens' third-party software rules for Puzzle Pirates allow tools to read these logs and to type these commands.

Testing without the game: the app opens and all tabs and settings can be explored. Without Puzzle Pirates running, it shows "Getting started" steps. Sign-in (Discord) is optional: it's only needed to share a blocklist or join one shared by invitation, and for Discord DMs. Everything else, including a personal blocklist, works without signing in.

Buy Barney a coffee: now and then, when nothing is happening, the app shows a small note asking for an optional donation. Its button only opens https://buymeacoffee.com/barnacledev in the browser; no payment happens inside the app, nothing is unlocked by paying, and the switch in Settings › Updates & help › Support Barnacle turns the notes off.

Blockade warnings (1.6.5): the app reads the game's public blockade list (https://<ocean>.puzzlepirates.com/yoweb/blockade/json.wm) a few times a day, and about every minute while a blockade on the player's ocean is being played; nothing is sent.

Discord profile (1.7): while the app is open it tells the Discord desktop app on the same PC to show "Playing Barnacle", with a picture and a button to barnacle.here. Settings › Discord profile chooses how much it shows; pirate, ship and crew names are never included. Without Discord running, nothing happens.

runFullTrust is needed because it's a desktop app that reads the game's log files and types into the game window. It doesn't install drivers or services, and has no background tasks after it's closed. Source code: https://github.com/daniel4testing/ic-voyage-tools
