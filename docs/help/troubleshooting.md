# Troubleshooting

**Windows says the download is a virus.** It's a known false alarm for new apps. See [Install the app](install.md#if-windows-warns-you).

**Nothing happens when people board or greedies land.** Check **Settings**: the status line at the top should show the game, the chat log and the blocklist with ✓. Make sure chat logging is on in the game and the app has the right file. See [Find your chat log](chat-log.md).

**"isn't a chat log" when choosing the file.** You picked the game (`.exe`) or another file. Choose the file you named when turning on chat logging. See [Find your chat log](chat-log.md).

**Settings says "Game log: Not linked yet".** The game's own log (yohoho.log) gives battle turns, puzzles and leaving the ship. The app finds it by itself for the standard and Steam versions once the game is open; **Find again** searches straight away. If it still isn't found, use **Choose the file yourself** and pick `yohoho.log` (or `yohoho_` and a number):
- Standard version: `C:\Users\<you>\AppData\Local\Puzzle Pirates\app`
- Steam: right-click Puzzle Pirates in your Steam library › **Manage** › **Browse local files**.

With two games open, do a duty puzzle on each so the app can tell their logs apart.

**Planks or payments don't happen.** The app only types into the game while it, or the game, is the window in front, and you're at the keyboard. If you're in a puzzle, it waits until you finish. **Plank now** always works straight away.

**Two games open.** The app follows the pirate you're playing: once another game window has been in front for 10 to 15 seconds, it switches to that pirate's chat log, pillage and docking (quick alt-tabs don't count). If you'd rather it stuck to one pirate, for example your main running the pillage while you puzzle on an alt, choose **Stay with this pirate** in **Settings › Following**.

## Still stuck? Get help

<div class="get-help">
<ol>
<li>In the app, go to <b>Settings › Updates &amp; help</b> and click <b>Copy diagnostics</b>. It copies versions, settings and recent errors: no chat log contents, names from the blocklist or sign-in details.</li>
<li>Tell us what happened and what you expected, and paste the diagnostics in.</li>
</ol>
<div class="get-help-ways">
<div class="get-help-way">
<b>Send a message</b>
<span>Sign in with Discord, then write to the maintainer. The reply comes as a Discord message.</span>
<a class="button" href="/contact">Open the contact form</a>
</div>
<div class="get-help-way">
<b>Ask on Discord</b>
<span>Questions, bug reports and ideas on the Barnacle server. Other players can often help too.</span>
<a class="button ghost" href="https://discord.gg/Ae5wU2MKzx">Join the Discord server</a>
</div>
</div>
</div>
