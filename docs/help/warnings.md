# Warnings and the blocklist

When a pirate on one of your blocklists **applies for a job** or **comes aboard**, the app plays a sound, flashes the taskbar and shows them on the **Warnings** tab, with the reason and which list they're on.

![A warning](img/warning.png)

- **Plank now** types `/plank Name` into the game for you.
- **Auto-plank** (Settings › Warnings) planks listed pirates by itself when they come aboard, but only while you're at the keyboard with the game (or the app) in front. If you're in a puzzle, it waits until you finish.
- If they come straight back after being planked, you're warned again.
- **Listed by** shows the pirate who added them to the list (never a Discord name).

### Closing warnings

- **✕** on a warning closes it. With two or more, **Clear all** closes them all.
- A warning closes by itself **1 minute after the game confirms the plank**, and when you **remove the pirate** from the list.
- Every other warning closes after **30 minutes**. Change that in **Settings › Old warnings** (15 minutes, 1 hour, or keep them until you close them).

## Your blocklists

**My list** is your own, kept only on your PC. It works without signing in.

- **Add a pirate** (Warnings tab), **Block** next to someone on the [Crew tab](crew.md), or **Edit reason** / **Remove** on a warning. **Undo** brings back a removed pirate.
- **Block** on the Crew tab adds them in one click, with a standard reason. **Add a pirate** lets you write your own.
- **Add and plank**, beside Add, puts them on the list and types `/plank Name` into the game. It asks for a second click first, and only works on the ocean you're playing on.
- **Manage lists** shows every pirate on a list, with Edit and Remove.
- **Days** (optional) makes an entry temporary: give a number from 1 to 365. The warning says "Temporary, until …", and the pirate drops off the list by themselves when it ends. Leave Days empty to keep them until you remove them. Editing a reason keeps the end date.

### Sharing your list

In **Manage lists**, choose **Share this list** (you need to be [signed in](sign-in.md)). You get an **invitation link**: send it to the people you want in.

- Only people with the link can join. There's no way to search or browse lists.
- **Show the reasons** or share **names only**.
- **People in this list**: let someone **edit** it too, or remove them. Someone you remove **can't rejoin** with the invitation link: they show under **Removed**, with **Let back in** if it was a mistake.
- **Make a new link** if the old one got around: it stops working for anyone who hasn't joined yet.
- **Stop sharing** deletes the online copy. Your list stays on your PC.

### Joining someone's list

Lists and their members always show **pirate names**, never Discord names. A list made before 1.5.1 says "shared with you" until its owner opens 1.5.1 with the game running.

**Join a list**, paste the invitation link, and **Join**. You're warned about its pirates too, and warnings say which list they're on. Untick a list to stop using it for a while, or **Leave** it in Manage lists. If the owner lets you edit, you can add pirates to it: pick the list in the Add form. The pirate name on an invitation is what the sender's app says, and Barnacle can't check it, so only join if you trust whoever sent you the link.

### Using lists fairly

Shared lists are for keeping your crew safe, not for calling people out. The [terms of use](terms.md) ask everyone to:

- Keep reasons **short and factual**: what happened, not insults.
- **Never** use a list to harass, shame or target anyone, and never post a list's contents in public chat. Puzzle Pirates' own harassment rules apply whatever tool you use.
- Remember that the **owner** of a shared list is responsible for what's on it.

**Report this list** (in Manage lists, on a list you've joined) sends it to the maintainer for review, with an optional note. The owner isn't told who reported it. A list that breaks the terms can be removed, and the account behind it blocked from Barnacle's online features. Not in the list but think you're on it unfairly? Use the [contact form](contact.md).

## Move or mute a list

From 1.8. Click **Move a list to another PC, or mute it in the game** on the Warnings tab, and choose a list: yours, or a shared one you can change. Untick anyone you don't want.

### To another PC

1. On the old PC, click **Save as a file**. Copy the file to the new PC (a USB stick, email or cloud folder all work).
2. On the new PC, click **Open a file**, choose the list to add them to, and click **Add**.

- The file has the pirates' names and oceans, your reasons, and the end dates of temporary entries. Anyone you give it to can read them.
- Pirates already on the list stay as they are.
- With **Auto-plank** on, anyone you add is planked when they come aboard, so check the names first.
- A shared list takes about a minute for every 90 pirates, and everyone in it is warned about them too.

### Mute them in the game

The game keeps its mute list on one PC only. With your pirates on a Barnacle list, you can mute them again on any PC: log in on their ocean and click **Mute**. Barnacle types `/mute Name` for each one, about 20 a minute.

- Keep the game in front, and don't type in it meanwhile. It waits if you open another program, start a puzzle or use the keyboard or mouse, and pauses if nobody has touched the PC for 5 minutes.
- **Stop** ends it. **Mute** again carries on with the rest, as long as you haven't closed Barnacle.
- Check the result in the game, in the options under **Mute list**. The game itself warns you when a mute list goes over 750 names.
- Barnacle can't bring in pirates you've already muted in the game: add them to a list first.

## Blockade warnings

Five minutes before blockade jobbing opens on your ocean (35 minutes before a blockade starts), a card with Barney at his cannon appears at the top of the Warnings tab. It names each island and the flags, attacker first (the Brigand King in purple) and says when jobbing opens and when the first round starts, in your computer's own time. Blockades that start at the same time share one card. If blockades are still being played when a new warning comes, they stay on the card under **Under way**.

Once the blockade starts, the card stays and Barney shrinks beside the headline. Each island shows the round being played (or the break) and the rounds each side has won, for example "Round 2 · 1–0", and under it the flags and this round's points (or the next round's time during a break). When it's over, the winner's name turns green. The card goes away by itself when the blockade is over.

- **▾** shows less: each island with its round, rounds won and flags, without the points, and a small Barney. **▸** shows more again. The app remembers your choice for the next card.
- **✕** closes the card whenever you like.
- Event blockades are left out. Works on Emerald, Meridian and Cerulean.
- With **Discord DMs** set to **Tells and alerts**, the warning is also sent to your DMs while you're away or in a puzzle.

The app reads the game's public blockade list a few times a day, and about every minute while a blockade on your ocean is being played, and sends nothing about you. Don't want the warnings? Untick **Blockades** in **Settings › Warnings**.

## Barney's coffee notes

Barnacle is free and always will be. Now and then, when there are no warnings and no battle, a small note from Barney appears at the bottom of the Warnings tab asking for a coffee. The first comes a few days after you start using 1.6, the next 15 days after you click **Maybe later**, then 30, then about every two months, each with a different Barney. **Buy Barney a coffee** opens [his Buy Me a Coffee page](https://buymeacoffee.com/barnacledev) in your browser.

Don't want them? Untick **Barney's coffee notes** in **Settings › Support Barnacle**. The app sends nothing about this anywhere: the dates are kept on your PC with your settings.
