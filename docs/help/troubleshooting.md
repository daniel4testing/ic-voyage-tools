# Troubleshooting

**Windows says the download is a virus.** It's a known false alarm for new apps. See [Install the app](install.md#if-windows-warns-you).

**Nothing happens when people board or greedies land.** Check **Settings**: the status line at the top should show the game, the chat log and the blocklist with ✓. Make sure chat logging is on in the game and the app has the right file. See [Find your chat log](chat-log.md).

**"isn't a chat log" when choosing the file.** You picked the game (`.exe`) or another file. Choose the file you named when turning on chat logging. See [Find your chat log](chat-log.md).

**Settings says "Game log: Not linked yet".** The game's own log (yohoho.log) gives battle turns, puzzles and leaving the ship. The app finds it by itself for the standard and Steam versions once the game is open; **Find again** searches straight away. If it still isn't found, use **Choose the file yourself** and pick `yohoho.log` (or `yohoho_` and a number):
- Standard version: `C:\Users\<you>\AppData\Local\Puzzle Pirates\app`
- Steam: right-click Puzzle Pirates in your Steam library › **Manage** › **Browse local files**.
With two games open, do a duty puzzle on each so the app can tell their logs apart.

**Planks or payments don't happen.** The app only types into the game while it, or the game, is the window in front, and you're at the keyboard. If you're in a puzzle, it waits until you finish. **Plank now** always works straight away.

**Two games open.** The app follows one pirate. Switch with **Settings › Following**.

**Still stuck?** In **Settings › Help**, click **Copy diagnostics** and paste it to your officer or the app's maintainer. It has no chat contents or private details.
