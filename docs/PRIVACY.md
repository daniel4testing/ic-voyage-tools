# Privacy policy: Barnacle

*Last updated: December 2026*

*Parts marked 1.8 or 2.0 are about versions still being tested. They don't apply to the version you get from the Store or the download page yet.*

Barnacle is a free helper app for the game Puzzle Pirates. This page explains what it does with your information. The full technical details are in the [security guide](SECURITY.md), and all the code is [public on GitHub](https://github.com/daniel4testing/ic-voyage-tools).

## In short

- **No telemetry, analytics, ads or tracking.** We don't sell or share data.
- Almost everything stays **on your computer**.
- Only a few features use the internet, as described below. Almost all of them are optional.

## What stays on your computer

The app reads the game's **chat log** and the game's **own log** (files the game writes on your computer) to follow pillages, battles and who's aboard. From the game's own log it also takes the name, ID number and type of the ship you board, so the Damage counter can fill in your ship. That's remembered on your computer only. From 1.8, in SMH mode, for the Kraken tab, it reads the logs of every Puzzle Pirates game you have open on the same ocean, not only the pirate it's following, because each game misses some of what the others see. What it counts (who brought which treasure) stays on your computer. To find your chat log by itself, it looks at the **file names** in a few folders (your user folder, Documents, Desktop, Downloads and the game's folders) for files named after the pirate you're playing; it opens only those, to check they're chat logs. Your settings, pillage and hunt history, and the app's state are saved on your computer only. From 1.8, the history also keeps the details of each finished pillage, Atlantis run and kraken run, for the **full history** window (from 2.0): the ship, the times, each battle, the PoE the game says you got, chests, greedies, greedy pay, who divided the booty, and **the names of the pirates who were aboard**. From 2.0 it also keeps what you add yourself (routes, Kraken's blood, notes, corrections, the booty of an Atlantis run), and tells you on the Crew tab how often a pirate has sailed with you. If you click **Add past runs from my chat log**, it reads your whole chat log once to find past pillages and Atlantis runs, and keeps the same details of those. If you paste a **screenshot of the booty**, Barnacle reads the numbers in it on your computer and forgets the picture. If you click **Save to a file** in the full history, the file goes to your own Downloads folder, and what happens to it is up to you. None of this is sent anywhere, unless you switch on a **pirate page** (below). A run you delete can be put back for 30 days, then it's gone for good. **Clear history** (in History) erases the history of the pirate you're playing, details included, and uninstalling the app deletes everything.

**Your shoppes** (from 2.0). What you put into Barnacle for Business stays on your computer (except the shoppes you choose to show on a pirate page, what phone notifications need if you switch them on, and the shoppes you share with your managers, all below): your shoppes and stalls, their orders, stock, prices, wages, rent and coffers, the Building Records you paste from the game, your goals, and the names of the owner, the managers, the staff (with your notes about them) and who ordered, sold or bought something there. If you click **Watch the game** there, Barnacle takes a picture of the game's own window every two seconds, only while the game is in front and you're using the computer, and never while you're in a puzzle. It looks for a shoppe's orders, staff or wages page and the panel that says which shoppe you're in, reads those on your computer, and forgets every picture right away: none is saved or sent. It's off until you click it, and every time you open the window. This is the only time Barnacle takes a picture of anything. You can delete each shoppe and each pirate on your staff in the window, and uninstalling the app deletes everything.

## What uses the internet, and why

- **Signing in with Discord** (optional). Discord tells our service your Discord user ID and name. If you tick **Join the Barnacle Discord server**, Discord also gives our service a one-time permission to add you to that server: it's used once, right away, and not kept. Our service is a small program on Cloudflare run by the app's maintainer. The app keeps a sign-in token on your computer for 30 days. If you use **Sign out everywhere**, our service keeps your Discord ID and when you pressed it for 30 days, so it can refuse the older sign-ins.
- **Your blocklist.** "My list" is kept **only on your computer** unless you share it. If you **share** a list, our service stores it (the pirates, oceans, reasons, when a temporary entry ends, and who added them: the pirate name, which members can see, and the Discord name, which is never shown to anyone), its name, your Discord name and ID and your pirate name as its owner, and the Discord names, IDs and pirate names of the people who join it (only pirate names are ever shown in the app), so they can be warned too. If the owner removes someone, their Discord ID and pirate name are kept with the list so they can't rejoin with the same link, until the owner lets them back in or deletes the list. Only people with its invitation link can join, and there's no way for other players to search or browse lists. You choose whether members see the reasons. **The maintainer can see shared lists** (names, reasons and members) to review them under the [terms of use](help/terms.md), when someone reports one and as part of moderation, and can remove a list that breaks the terms. You can delete a shared list at any time, which deletes everything about it; members can leave at any time. A shared list nobody has used for **over 2 years** (no new pirates, no removals, and nobody opening or syncing it) is deleted automatically, with everything in it.
- **Your pirate page** (optional, from 2.0, off unless you switch it on). To make one you sign in with Discord and say a phrase in the game. Barnacle looks for that phrase in your chat log for five minutes and sends our service only the phrase, never other chat. Our service keeps your pirate name and ocean, your Discord ID and name (never shown on the page), how the page looks, a random name for each PC you use (so a second one adds to the page), and, **while the page is on**, the numbers it shows: only the parts you ticked, worked out on your computer from runs you led. If you tick **Pirates who sailed with you**, that includes their pirate names. If you pick shoppes, it includes their name, type, island, whether you own or manage them, your line about them, and, if you add them, that you're hiring and up to five things each one sells, with their prices unless you leave those out. Never coffers, orders, staff or how much is in stock. **Anyone with the address can see the page.** Search engines are asked not to list it, and it has no ads or tracking. While it's on, new numbers are sent after each pillage. Switched off, the numbers are deleted from our service at once and the address stays yours; **Delete my page** deletes everything. If somebody else passes the phrase check for your pirate too, their Discord ID and name are kept until it's settled. The maintainer can see pages, change their address, take them down and delete them. If a pirate asks not to be named on other people's pages, we take the name off all of them and keep that pirate name and ocean, only to leave it off from then on. A page not changed for over 2 years is deleted automatically.
- **Shoppes you share** (optional, from 2.0, off unless you share one or join one). A shoppe you share goes through our service so that everybody in it sees the same: its orders, stock, prices, wages, rent and coffers, its Building Records, the goals that are only for it, your notes, its staff with their badges, labor, pay and your notes about them, and who changed what. All of it is **encrypted on your computer first**, and so are the pirate names of the people in it. The key is only in the invite code, so we can't read any of it. The page an invite link opens shows the code without sending it to us: it's after the # in the link. What our service does know is the Discord ID of everybody in a shared shoppe, who shares it, when each one joined, when it was last saved and used, and how big it is. **The people you invite can read everything in it**, and keep what they had when they leave or you remove them, so tell your staff if you write about them. **Stop sharing** deletes the copy on our server at once. It's also deleted when nobody in it has opened Barnacle for a year.
- **Shoppe notifications on your phone** (optional, from 2.0, off unless you switch it on). So they can come with your PC off, our service keeps your Discord ID; the names of your shoppes and the day each one's rent is due; the names of the pirates on your staff with the days their badge dusts and their labor runs out, and which puzzle it's for; the time of day you picked and your time zone; and, for each phone you link, the address its browser gives for sending it notifications, what kind of phone it is, and when you linked it. If you tick a market alert, it also keeps each shoppe's ocean and island, the names of what it sells, and what the last look at the market found for those. Never your coffers, orders, stock, notes or the prices in Barnacle. While Barnacle is open it can also send your phone what it notices, such as orders being ready; our service passes that on and doesn't keep it. For the market alerts, our service reads the game's public market list for your ocean at most once an hour, once for everybody who asked, and says nothing about you when it does. Notifications travel through your phone's browser maker (Google, Apple, Mozilla or Microsoft), encrypted so only your phone can read them. The page on your phone has no tracking. You can remove a phone at any time, and **Switch it off and delete the copy** deletes everything at once. It's also deleted when Barnacle hasn't been in touch for 180 days.
- **Lists you join.** A copy is kept on your computer so warnings work offline. It's checked for changes (a quick "no change" most times, all your lists in one request) about once a minute while you're aboard a ship and something is happening there, right away when you go aboard or a pirate applies or comes aboard, and every 15 minutes otherwise.
- **Chat sent to your Discord DMs** (optional, off unless you turn it on and agree). Only the lines you chose (tells, alerts, chosen chat, chat with your words) are sent, only while you're idle or in a puzzle, as you set. Our service passes them to Discord as a private DM to you and **stores nothing, not even in its logs**. Discord keeps the DMs in your DM history.
- **Barnacle on your Discord profile** (from 1.7). While Barnacle and the Discord app are both open on your PC, Barnacle tells the Discord app to show "Playing Barnacle" on your profile, the way games do, so people who can see your activity on Discord see it. In Settings you choose how much: only the name (how it starts), what you're doing (pillage, SMH or watching a blockade), or also the ocean, battles and time. A timer shows how long it's been going, or how long Barnacle's been open. It never includes your pirate, ship or crew, or anyone else's name. It goes straight to Discord, not through our service, and we don't get or keep any of it. Discord loads Barney's picture from barnacle.here; its address says only the date and hour, whether a blockade is on, and whether it's a beta version, not who you are. To hide it, turn off activity sharing in Discord's settings.
- **Reports and bans.** If you report a shared list from the app, our service keeps the report (which list, your Discord name and ID, your note, and when) until the maintainer deals with it, then for 90 days more; the list's owner isn't told who reported it. If a Discord account is blocked under the terms of use, our service keeps its Discord ID and name, the maintainer's note on why, and when, so it can turn the account away from the online features. That's kept while the ban stands and deleted when it's lifted.
- **The contact form** ([barnacle.here/contact](https://barnacle.here/contact)). You sign in with Discord to send a message, so we know who to reply to. Your message, your Discord name and ID, and the pirate name you add are sent to the maintainer as a private Discord message and **not stored by our service**. It only keeps when you last sent a message, for a day, to stop spam.
- **Short hand-off codes.** When you hand off a pillage while signed in, the app uploads the hand-off (battles, greedies, crew and who was paid, and your pay rules) and gets a short code like BRN-K7Q2-M9XD. Anyone with that code can download it for **24 hours**, then it's deleted. Your Discord ID is kept with it only to limit how many you make. Not signed in, the app doesn't make a code and uploads nothing.
- **Crew skills** (optional). The app looks up public Yoweb pages (Grey Havens' website) for the pirates you hire, at most once a day per pirate. From 1.8, in SMH mode, it does the same with their public trophy pages, if you ask to see kraken trophies, and for any pirate you type into the lookup box. What it reads stays on your computer. From 2.0, Barnacle for Business reads the same public pages for your staff's crafting levels: at most once a day each when you open a shoppe they work at, or when you click for it. **Add my shoppes** reads the page of the pirate you play, or one you type, to list their shoppes. It also reads the game's public Tax Rates page while you look at what things cost. Nothing about you is sent. When its window opens, it also asks our own server (`lists.barnacle.here`) which limited edition ships and paints can be ordered now. That needs no sign-in, and nothing about you or your shoppes goes with it.
- **Blockade warnings** (on unless you switch them off). The app reads the game's public blockade list for your ocean (Emerald, Meridian or Cerulean) on Grey Havens' website a few times a day, and about every minute while a blockade there is being played (for the rounds and score). It sends nothing about you; the list stays on your PC.
- **Ship pictures** are stored in the app (from 1.7), so showing them contacts nobody. Earlier versions load them from YPPedia, the game's public wiki.
- **Buy Barney a coffee** (optional). The button, in the app, on our site and at the bottom of a pirate page, opens Barney's [Buy Me a Coffee](https://buymeacoffee.com/barnacledev) page in your browser; the app sends nothing to it or to us. Anything you do there is between you and Buy Me a Coffee. When Barney's coffee notes are due is kept on your computer, with your settings.
- **Updates** (GitHub edition only) are checked on GitHub. The Microsoft Store edition is updated by the Store.

## Your choices

The app works without signing in, and almost all internet features are optional. Barnacle on your Discord profile has no off switch in the app, but you can hide it in Discord's settings. You can sign out, stop sharing or delete a list, leave a list, switch off or delete your pirate page, turn off Discord DMs, or uninstall at any time.

## Who's responsible

Barnacle is run by one player, **Pengybr**, who decides what happens to the data described here (the "controller" in privacy law). For anything about your personal data, email **penguinbrypp@gmail.com**. For anything else, use the [contact form](https://barnacle.here/contact).

## Why we use it

- **Shared lists and reports:** our legitimate interest, and that of the players who keep the lists, in protecting their ships and crews from pirates who caused trouble before. Lists can't be searched, only members see them, and anyone on one can object (see below).
- **Your pirate page:** your consent. You switch it on, and you can switch it off at any time. For other pirates' names on it, our legitimate interest in letting players show who they sail with; anyone named can object (see below).
- **Shoppes you share:** what you asked us to do when you share or join one. For the pirates named in it, our legitimate interest in letting the people who run a shoppe do it together; we can't read it.
- **Shoppe notifications on your phone:** your consent. You switch them on, and you can switch them off at any time. For the names of the pirates on your staff, our legitimate interest in reminding you about their dates; only you get them.
- **Discord DMs and joining the Barnacle Discord server:** your consent. You turn them on, and you can turn them off at any time.
- **Barnacle on your Discord profile:** our legitimate interest in letting players' friends find Barnacle. It starts on showing only the app's name, and you can hide it in Discord's settings.
- **Signing in, short hand-off codes and the contact form:** they're needed to give you the feature you asked for.

## How long we keep it

| What | How long |
|---|---|
| Shared lists | While they're used. A list nobody has used for over 2 years is deleted automatically. Deleting a list deletes everything in it at once. |
| Reports of a shared list | Until the maintainer deals with them, then 90 days |
| Bans | While the ban stands |
| What a pirate page shows | While it's on. Switching it off deletes it at once. |
| A pirate page's address, layout and owner | Until you delete the page or ask us to, or over 2 years without a change |
| A pirate name that asked not to be on other people's pages | Until that pirate asks us to forget it |
| The phrase to say in the game | 5 minutes to use it; a used one is deleted at once, an unused one at the next daily cleanup |
| A shared shoppe (which we can't read) and who's in it | Until the one who shares it stops, or a year without anybody in it opening Barnacle |
| An invite to a shared shoppe | 7 days to use it; a used one is deleted at once, an unused one at the next daily cleanup |
| Phone notifications: the names, dates and linked phones | Until you switch them off, or 180 days without Barnacle being in touch |
| The code to link a phone | 10 minutes to use it; a used one is deleted at once, an unused one at the next daily cleanup |
| Short hand-off codes | 24 hours |
| When you last used the contact form | 1 day |
| When you used Sign out everywhere | 30 days |
| Chat sent to your Discord DMs, and contact-form messages | Not stored by our service at all |
| Your sign-in on your PC | 30 days |

Our service's logs keep only errors and warnings, never IP addresses, Discord IDs or the content of your lists.

## Who else handles it

- **Cloudflare** runs our service and its database.
- **Discord** handles sign-in, the DMs you turn on, Barnacle on your Discord profile, and the Barnacle Discord server.
- **Your phone's browser maker** (Google, Apple, Mozilla or Microsoft) delivers the phone notifications you turn on, without being able to read them.
- **GitHub** hosts the code, the releases and the app's updates (GitHub edition).

Cloudflare and Discord process data in the United States, so it may leave your country; both use the standard safeguards the law asks for. We don't sell or share data with anyone else.

## Your rights

Wherever you live, you can ask us to:

- **show you** what we hold about you (access);
- **correct** it;
- **delete** it;
- **stop using** it (object), including if you're on someone's shared list or pirate page. **You don't need the app or a Discord account for this:** just email us with your pirate name and ocean. Lists can be reviewed and entries removed.

Email **penguinbrypp@gmail.com**. We'll answer within one month, sooner where the law asks for it (a copy of your data within 15 days in Brazil). If you're not happy with the answer, you can complain to your data protection authority: the **ANPD** in Brazil, or the authority in your EU country.

## Contact

Personal data requests: **penguinbrypp@gmail.com**. Anything else: the [contact form](https://barnacle.here/contact), or [open an issue on GitHub](https://github.com/daniel4testing/ic-voyage-tools/issues).
