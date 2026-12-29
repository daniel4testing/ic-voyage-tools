// barnacle.here/try: "Try Barnacle in your browser" (Barnacle Lite). The app itself is in a frame, built from app/ into
// help-site/try/app by `npm run lite` there; docs/site/try/page.js puts it in the page, or in a small window over the game.
const STORE = "https://apps.microsoft.com/detail/9NTN6SD06B56";
const DISCORD = "https://discord.gg/Ae5wU2MKzx";
const COFFEE = "https://buymeacoffee.com/barnacledev";

export const TRY_TITLE = "Try Barnacle in your browser: free Puzzle Pirates tools";
export const TRY_DESCRIPTION = "See Barnacle count a pretend Puzzle Pirates pillage, then try it with your own chat log. In your browser: nothing to install, no account.";

const YES = '<td class="yes">Yes</td>', APP = '<td class="app">Windows app</td>';
const ROWS = [
  ["Blocklist warnings, with sound", YES],
  ["Greedies counted, and what you owe each pirate", YES],
  ["Damage counter, hunt clock and kraken bombing calls", YES],
  ["Your pillages and hunts kept in a history", YES],
  ["Paying the crew", "<td>You copy each /pay and paste it</td>"],
  ["Paying, planking and posting typed for you", APP],
  ["Battle turns and your ship, read from the game's own log", APP],
  ["Sits against the game's window, with shortcuts", APP],
  ["Shared blocklists, tells as Discord DMs, your own web page", APP],
];

export const tryPage = (small, face, tags) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TRY_TITLE}</title>
${tags}
<link rel="stylesheet" href="/help.css">
<link rel="stylesheet" href="/try/page.css">
</head>
<body class="try">
<header class="bar"><a class="brand" href="/">${small}Barnacle</a><nav class="top"><a href="/lite">Help</a><a href="${DISCORD}">Discord</a><a class="nav-coffee" href="${COFFEE}">Buy Barney a coffee</a></nav></header>
<main>
<section class="intro">
  <h1>Try Barnacle in your browser</h1>
  <p class="lead"><span class="wide">Barney counts your greedies, warns you about troublemakers and works out the pay. </span>Watch Barney do a pretend pillage, then let him read your own chat log.</p>
</section>
<section class="stage">
  <div class="frame" id="frame"><noscript><p>Barnacle needs JavaScript to run in your browser. <a href="/download">Get the Windows app</a> instead.</p></noscript></div>
  <div class="floating" id="floating" hidden><div class="face">${face}</div><p>Barnacle is floating above your game. Leave this tab open.</p><button type="button" id="back">Bring it back here</button></div>
</section>
<section class="about">
  <p class="stays"><b>Your chat log stays on your computer.</b> This page reads it there and never sends any of it anywhere. <a href="/privacy#barnacle-lite">Privacy</a></p>
  <h2>Want the full version?</h2>
  <p>The Windows app does everything you see here, and it types for you too: one click pays the whole crew. It's free as well.</p>
  <p class="cta"><a class="button" href="${STORE}" rel="noopener">Get the Windows app</a><a class="button ghost" href="/download">Other ways to get it</a></p>
</section>
<section class="compare">
  <div class="table"><table>
    <thead><tr><th>What Barney does</th><th>In your browser</th></tr></thead>
    <tbody>
${ROWS.map(([what, here]) => `      <tr><td>${what}</td>${here}</tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="small">Counting while you play works in Chrome and Edge on a computer: Windows, Mac or Linux. The pretend pillage plays anywhere. <a href="/lite#which-browsers">Why?</a></p>
</section>
</main>
<footer>Made by players. Not made or endorsed by Grey Havens. · <a href="/lite">Help</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/security">Security</a> · <a href="/contact">Contact</a></footer>
<script src="/try/page.js"></script>
</body>
</html>
`;
