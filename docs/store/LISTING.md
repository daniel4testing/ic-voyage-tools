# Microsoft Store listing (copy into Partner Center)

**Name:** Barnacle Voyage Tools (the app itself is called Barnacle)

**Short description** (up to about 270 characters):
A Puzzle Pirates helper for pillages and sea monster hunts: blocklist warnings, greedy counts and pay, a damage counter, sea monster hunt timer and gunner pay, crew skills, and optional Discord DMs for tells while you're away.

**Description:**
Barnacle sits beside Puzzle Pirates and takes care of the busywork during pillages and sea monster hunts.

• Blocklists: keep your own list of pirates to watch out for, share it with people you invite, or join theirs. Know the moment one applies or comes aboard, with one-click planking.
• Greedy pay: greedy hits counted live, your pay rules (including a top basher bonus), and /pay sent for you, one pirate at a time. Each battle's greedies can go to vessel chat when it ends.
• Damage counter: count damage in the other ship's cannonballs, with keyboard shortcuts and battle turns.
• Sea monster hunts: a segment timer that stays in step with the game, and gunner pay at every break.
• Crew: who's aboard, jobbers and applicants, and their Yoweb standings in the duty puzzles you choose.
• Discord DMs (optional): tells, alerts and chosen chat sent to your own Discord DMs while you're idle or puzzling, for players of any flag. Nothing is stored.

It works by reading the game's own log files on your computer, and types only the chat commands Puzzle Pirates allows third-party tools to use. Free to use.

**Category:** Utilities & tools
**Privacy policy URL:** https://barnacle.here/privacy
**Website:** https://barnacle.here
**Support contact:** https://barnacle.here/contact

**What's new in this version** (Submission › Store listings › What's new in this version):
```
Barnacle 1.6.0: IC's Voyage Tools has a new name and a new look.

- Meet Barney the barnacle. He blinks in the header and reacts when a blocklisted pirate boards (you can turn the animation off).
- A calmer, redesigned interface that's easier to read mid-pillage.
- Greedy posting: send each battle's greedies to vessel chat automatically when it ends, or post them by hand.
- Discord DMs for every flag: tick "Join the Barnacle Discord server" at sign-in.
- Short terms of use and fair-use rules for shared lists, with a way to report a list.
- Help, contact and the 2.0 roadmap at barnacle.here.

Your settings and blocklists carry over.
```

**Screenshots:** the four images in this folder (screenshot-*.png, 1366×768). They still show the old name and the 1.5 look: replace them with 1.6 ones before the 1.6.0 submission.

**Search terms:** Puzzle Pirates, YPP, pillage, greedy, sea monster hunt

---

# Notes for certification (Submission options › Notes for certification)

Barnacle is a companion app for the online game Puzzle Pirates (Grey Havens). It reads the game's chat log and the game client's own log on the user's PC, and types a small set of chat commands (/pay, /plank, /vessel) into the game window when the player asks, or when they've turned on an automatic option. Grey Havens' third-party software rules for Puzzle Pirates allow tools to read these logs and to type these commands.

Testing without the game: on first run the app shows short terms of use; choose Accept to continue. Then all tabs and settings can be explored. Without Puzzle Pirates running, it shows "Getting started" steps. Sign-in (Discord) is optional: it's only needed to share a blocklist or join one shared by invitation, and for Discord DMs. Everything else, including a personal blocklist, works without signing in.

runFullTrust is needed because it's a desktop app that reads the game's log files and types into the game window. It doesn't install drivers or services, and has no background tasks after it's closed. Source code: https://github.com/daniel4testing/ic-voyage-tools
