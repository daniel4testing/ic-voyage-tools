# Microsoft Store listing (copy into Partner Center)

**Name:** IC's Voyage Tools

**Short description** (up to about 270 characters):
A helper for Puzzle Pirates officers: blocklist warnings, greedy counts and pay, a damage counter, sea monster hunt timer and gunner pay, crew skills, and optional Discord DMs for tells while you're away.

**Description:**
IC's Voyage Tools sits beside Puzzle Pirates and takes care of an officer's busywork during pillages and sea monster hunts.

• Blocklists: keep your own list of pirates to watch out for, share it with people you invite, or join theirs. Know the moment one applies or comes aboard, with one-click planking.
• Greedy pay: greedy hits counted live, your pay rules (including a top basher bonus), and /pay sent for you, one pirate at a time.
• Damage counter: count damage in the other ship's cannonballs, with keyboard shortcuts and battle turns.
• Sea monster hunts: a segment timer that stays in step with the game, and gunner pay at every break.
• Crew: who's aboard, jobbers and applicants, and their Yoweb standings in the duty puzzles you choose.
• Discord DMs (optional): tells, alerts and chosen chat sent to your own Discord DMs while you're idle or puzzling. Nothing is stored.

It works by reading the game's own log files on your computer, and types only the chat commands Puzzle Pirates allows third-party tools to use. Free and open source.

**Category:** Utilities & tools
**Privacy policy URL:** https://github.com/YOUR-NAME/ic-voyage-tools/blob/main/docs/PRIVACY.md
**Website:** https://github.com/YOUR-NAME/ic-voyage-tools
**Support contact:** https://github.com/YOUR-NAME/ic-voyage-tools/issues

**Screenshots:** the four images in this folder (screenshot-*.png, 1366×768).

**Search terms:** Puzzle Pirates, YPP, pillage, greedy, officer

---

# Notes for certification (Submission options › Notes for certification)

IC's Voyage Tools is a companion app for the online game Puzzle Pirates (Grey Havens). It reads the game's chat log and the game client's own log on the user's PC, and types a small set of chat commands (/pay, /plank, /vessel) into the game window when the officer asks, or when they've turned on an automatic option. Grey Havens' third-party software rules for Puzzle Pirates allow tools to read these logs and to type these commands.

Testing without the game: the app opens and all tabs and settings can be explored. Without Puzzle Pirates running, it shows "Getting started" steps. Sign-in (Discord) is optional: it's only needed to share a blocklist or join one shared by invitation, and for Discord DMs. Everything else, including a personal blocklist, works without signing in.

runFullTrust is needed because it's a desktop app that reads the game's log files and types into the game window. It doesn't install drivers or services, and has no background tasks after it's closed. Source code: https://github.com/YOUR-NAME/ic-voyage-tools
