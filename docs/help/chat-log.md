# Your chat log

The app works by reading your **chat log**: a text file Puzzle Pirates writes everything in your chat window to. The game only writes it if **chat logging** is turned on, and you choose where it's saved.

## The app finds it by itself

Open Puzzle Pirates and log in. The app looks for that pirate's chat log in the usual places: your **user folder** (for example `C:\Users\YourName`), **Documents**, **Desktop**, **Downloads** (and their OneDrive versions), and the game's own folders. From 1.8 it also looks one folder down in Documents and Desktop, like `Documents\YPP`. The game always starts the file's name with your pirate and ocean, like `Pengybr_emerald_…`, so the app knows which file is yours whatever you named it.

When it finds it, the setup guide shows **✓ Found**, and it's used straight away. From 1.8, the guide can also find it before the game is open: it shows the pirates it found and asks which one is you. To look again later: **Settings › Chat log › Find it for me**.

## No chat log yet? Turn on chat logging

1. In Puzzle Pirates, open **Ye › Options › Chat**.
2. Turn on chat logging and choose where to save it. Your **user folder** or **Documents** is best: the app looks there. Any name works.
3. That's it: while the game is open, the app checks every few seconds and picks it up by itself (or press **Check again** in the setup guide).

## Saved somewhere else? Choose it yourself

If your chat log is in another folder, go to **Settings › Chat log › Choose** and pick the file. It has to be on a drive of your PC (like `C:` or `D:`): the app doesn't open addresses that start with `\\`.

![The chat log setting](img/settings-chat-log.png)

Once chosen, the app shows its name:

![A chat log chosen](img/chat-log-chosen.png)

## Choose the chat log, not the game

A common mix-up is choosing the game itself (a file ending in **`.exe`**, like `PuzzlePirates.exe`). The app refuses it and explains why:

![The app refusing the game's .exe](img/chat-log-refused.png)

The chat log is the file you named when turning on chat logging, and its lines start with a time, like `[21:04:12]`.

## More than one pirate?

Each pirate has its own chat log. When you switch to another pirate, the app looks for that pirate's log by itself: in the same folder as your other log first, then in the usual places. If it can't find it, the Getting started list asks you to choose it.
