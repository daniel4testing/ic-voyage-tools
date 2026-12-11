# Privacy policy: IC's Voyage Tools

*Last updated: December 2026*

IC's Voyage Tools is a free, open-source helper app for officers in the game Puzzle Pirates. This page explains what it does with your information. The full technical details are in [SECURITY.md](SECURITY.md), and all the code is public in this repository.

## In short

- **No telemetry, analytics, ads or tracking.** We don't sell or share data.
- Almost everything stays **on your computer**.
- Only a few optional features use the internet, as described below.

## What stays on your computer

The app reads the game's **chat log** and the game's **own log** (files the game writes on your computer) to follow pillages, battles and who's aboard. Your settings, pillage and hunt history, and the app's state are saved on your computer only. You can delete them by uninstalling the app.

## What uses the internet, and why

- **Signing in with Discord** (optional, for the blocklist). Discord tells our service your Discord user ID and name, and whether you can see your flag's blocklist channel. Our service is a small program on Cloudflare run by the app's maintainer. It keeps a sign-in token on your computer for 30 days, and keeps nothing else about you.
- **The blocklist.** When signed in, the app downloads your flag's blocklist, a list of pirate names and reasons kept by your flag's officers. If you add, edit or remove an entry, that change (the pirate, the reason, and who made the change) is saved in the blocklist and posted in your flag's blocklist channel on Discord. Officers who can see that channel see it.
- **Chat sent to your Discord DMs** (optional, off unless you turn it on and agree). Only the lines you chose (tells, alerts, chosen chat, chat with your words) are sent, only while you're idle or in a puzzle, as you set. Our service passes them to Discord as a private DM to you and **stores nothing, not even in its logs**. Discord keeps the DMs in your DM history.
- **Crew skills** (optional). The app looks up public Yoweb pages (Grey Havens' website) for the pirates you hire, at most once a day per pirate.
- **Ship pictures** come from YPPedia, the game's public wiki.
- **Updates** (GitHub edition only) are checked on GitHub. The Microsoft Store edition is updated by the Store.

## Your choices

All internet features are optional: the app works without signing in. You can sign out, turn off Discord DMs, or uninstall at any time. To have a blocklist entry about you reviewed, contact the flag that keeps that list.

## Contact

Questions or requests: open an issue on this repository's GitHub page, or contact the maintainer through the Imperial Coalition flag in Puzzle Pirates.
