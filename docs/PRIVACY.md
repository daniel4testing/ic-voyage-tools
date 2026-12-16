# Privacy policy: Barnacle

*Last updated: December 2026*

Barnacle is a free, open-source helper app for officers in the game Puzzle Pirates. This page explains what it does with your information. The full technical details are in the [security guide](SECURITY.md), and all the code is [public on GitHub](https://github.com/daniel4testing/ic-voyage-tools).

## In short

- **No telemetry, analytics, ads or tracking.** We don't sell or share data.
- Almost everything stays **on your computer**.
- Only a few optional features use the internet, as described below.

## What stays on your computer

The app reads the game's **chat log** and the game's **own log** (files the game writes on your computer) to follow pillages, battles and who's aboard. To find your chat log by itself, it looks at the **file names** in a few folders (your user folder, Documents, Desktop, Downloads and the game's folders) for files named after the pirate you're playing; it opens only those, to check they're chat logs. Your settings, pillage and hunt history, and the app's state are saved on your computer only. You can delete them by uninstalling the app.

## What uses the internet, and why

- **Signing in with Discord** (optional). Discord tells our service your Discord user ID and name. If you tick **Join the Barnacle Discord server**, Discord also gives our service a one-time permission to add you to that server: it's used once, right away, and not kept. Our service is a small program on Cloudflare run by the app's maintainer. The app keeps a sign-in token on your computer for 30 days.
- **Your blocklist.** "My list" is kept **only on your computer** unless you share it. If you **share** a list, our service stores it (the pirates, oceans, reasons, when a temporary entry ends, and who added them: the pirate name, which members can see, and the Discord name, which is never shown to anyone), its name, your Discord name and ID and your pirate name as its owner, and the Discord names, IDs and pirate names of the people who join it (only pirate names are ever shown in the app), so they can be warned too. If the owner removes someone, their Discord ID and pirate name are kept with the list so they can't rejoin with the same link, until the owner lets them back in or deletes the list. Only people with its invitation link can join, and there's no way for other players to search or browse lists. You choose whether members see the reasons. **The maintainer can see shared lists** (names, reasons and members) to review them under the [terms of use](help/terms.md), when someone reports one and as part of moderation, and can remove a list that breaks the terms. You can delete a shared list at any time, which deletes everything about it; members can leave at any time.
- **Lists you join.** A copy is kept on your computer so warnings work offline. It's checked for changes about once a minute while the game is running (a quick "no change" most times), and every 15 minutes otherwise.
- **Chat sent to your Discord DMs** (optional, off unless you turn it on and agree). Only the lines you chose (tells, alerts, chosen chat, chat with your words) are sent, only while you're idle or in a puzzle, as you set. Our service passes them to Discord as a private DM to you and **stores nothing, not even in its logs**. Discord keeps the DMs in your DM history.
- **Reports and bans.** If you report a shared list from the app, our service keeps the report (which list, your Discord name and ID, your note, and when) until the maintainer deals with it; the list's owner isn't told who reported it. If a Discord account is blocked under the terms of use, our service keeps its Discord ID and name, the maintainer's note on why, and when, so it can turn the account away from the online features.
- **The contact form** ([barnacle.here/contact](https://barnacle.here/contact)). You sign in with Discord to send a message, so we know who to reply to. Your message, your Discord name and ID, and the pirate name you add are sent to the maintainer as a private Discord message and **not stored by our service**. It only keeps when you last sent a message, for a day, to stop spam.
- **Short hand-off codes.** When you hand off a pillage while signed in, the app uploads the hand-off (battles, greedies, crew and who was paid, and your pay rules) and gets a short code like BRN-K7Q2-M9XD. Anyone with that code can download it for **24 hours**, then it's deleted. Your Discord ID is kept with it only to limit how many you make. Not signed in, you get the long code instead, which never leaves your PC except where you send it.
- **Crew skills** (optional). The app looks up public Yoweb pages (Grey Havens' website) for the pirates you hire, at most once a day per pirate.
- **Ship pictures** come from YPPedia, the game's public wiki.
- **Updates** (GitHub edition only) are checked on GitHub. The Microsoft Store edition is updated by the Store.

## Your choices

All internet features are optional: the app works without signing in. You can sign out, stop sharing or delete a list, leave a list, turn off Discord DMs, or uninstall at any time. If you believe you're on someone's shared list unfairly, use the [contact form](https://barnacle.here/contact): shared lists can be reviewed and removed.

## Contact

Questions or requests: use the [contact form](https://barnacle.here/contact), or [open an issue on GitHub](https://github.com/daniel4testing/ic-voyage-tools/issues).
