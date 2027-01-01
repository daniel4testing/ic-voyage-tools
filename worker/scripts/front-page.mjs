// barnacle.here's front page (1.6.0): what Barnacle is, a look at the app, where to get it, how to start,
// and links to the help pages (helpme.barnacle.here, and the same pages on barnacle.here). No scripts:
// the site's policy allows none. Barney is the locked master drawing (docs/barney/barney-master.svg).

import { HERO_CSS, PAUSE, scenes } from "./barney-scenes.mjs";

const REPO = "https://github.com/daniel4testing/ic-voyage-tools";
const STORE = "https://apps.microsoft.com/detail/9NTN6SD06B56";
const DOWNLOAD = `${REPO}/releases/latest`;
const DISCORD = "https://discord.gg/Ae5wU2MKzx";
const HELP_HOME = "https://helpme.barnacle.here";
const COFFEE = "https://buymeacoffee.com/barnacledev";

/** What Google shows for the front page: the words players search for (Puzzle Pirates, YPP, tools) */
export const FRONT_TITLE = "Barnacle: free Puzzle Pirates (YPP) tools for Windows";
export const FRONT_DESCRIPTION = "Barnacle is a free Windows app that sits beside Puzzle Pirates: blocklist warnings, greedy pay, a damage counter and a sea monster hunt clock.";

const FEATURES = [
  { img: "app-warnings", h: 865, alt: "The Warnings tab: two blocklisted pirates flagged as they board", title: "Know who's coming aboard",
    text: "Keep your own blocklist, share it with people you trust, or join theirs. Barnacle warns you the moment a listed pirate applies for the job or boards, with a Plank now button.",
    link: "/warnings", more: "Warnings and blocklists" },
  { img: "app-pillage", h: 912, alt: "The Pillage tab: greedy hits counted per pirate, with pay owed", title: "Greedy pay, done for you",
    text: "Greedy hits counted live from your chat log, your own pay rules, then /pay sent one pirate at a time, each one checked against the game's Success line.",
    link: "/pillage", more: "Pillages and pay" },
  { img: "app-damage", h: 819, alt: "The Damage tab: shots on both ships counted to max", title: "Every shot on both ships",
    text: "A damage counter in the other ship's cannonballs, with keyboard shortcuts, battle turns, and the score ready to post to vessel chat.",
    link: "/damage", more: "The damage counter" },
  { img: "app-smh", h: 725, alt: "The Hunt tab: the segment clock and gunner pay", title: "Sea monster hunts on the clock",
    text: "A segment clock that keeps in step with the game, Purser Pete's breaks, and gunner pay at every break, automatic or by hand.",
    link: "/smh", more: "Sea monster hunts" },
];

const STEPS = [
  ["Install it", "From the Microsoft Store, or the installer on GitHub.", "/install", "Installing"],
  ["Turn on chat logging", "In Puzzle Pirates, then point Barnacle at your chat log.", "/chat-log", "Your chat log"],
  ["Sign in with Discord", "Optional: for shared lists and Discord DMs.", "/sign-in", "Signing in"],
  ["Dock it beside the game", "It sits next to your game window and follows it.", "/setup", "Setting up"],
];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The front page. `barney` is the master SVG's markup. */
export function frontPage(barney, small = "", coffee = "", tags = "") {
  const art = scenes(barney).hero;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(FRONT_TITLE)}</title>
${tags}
<link rel="stylesheet" href="/help.css">
<link rel="stylesheet" href="/front.css">
</head>
<body class="front">
<header class="bar"><a class="brand" href="/">${small}Barnacle</a><nav class="top"><a href="/help">Help</a><a href="/league">Leagues</a><a href="${DISCORD}">Discord</a><a href="/contact">Contact</a><a class="nav-coffee" href="${COFFEE}">Buy Barney a coffee</a></nav></header>
<main>
<section class="hero">
  <div class="hero-text">
    <p class="kicker">Free voyage tools for Puzzle Pirates</p>
    <h1>Barnacle</h1>
    <p class="lead">A small Windows app that sits beside your game window and takes care of the busywork on pillages and sea monster hunts: blocklist warnings, greedy pay, a damage counter and the hunt clock.</p>
    <p class="cta"><a class="button" href="${STORE}">Get it from the Microsoft Store</a><a class="button ghost" href="${DOWNLOAD}">Download for Windows</a></p>
    <p class="try-it"><a href="/try"><b>Try it in your browser first</b></a>: nothing to install, and it works on a Mac too.</p>
    <p class="small">Windows 10 and 11 · free · no account needed · <a href="/download">what's new</a> · <a href="/install">install help</a></p>
  </div>
  <div class="hero-art">${art}</div>
</section>

<section class="features">
${FEATURES.map((f) => `  <article class="feature">
    <img src="/img/${f.img}.webp" alt="${esc(f.alt)}" width="645" height="${f.h}" loading="lazy">
    <div><h2>${esc(f.title)}</h2><p>${esc(f.text)}</p><p><a href="${f.link}">${esc(f.more)} →</a></p></div>
  </article>`).join("\n")}
</section>

<section class="also">
  <h2>And a few more things</h2>
  <ul>
    <li><a href="/crew"><b>Crew</b></a>: who's aboard, jobbers and applicants, and their Yoweb standings in the puzzles you pick.</li>
    <li><a href="/discord-dms"><b>Discord DMs</b></a> (optional): tells and alerts sent to you while you're puzzling or away.</li>
    <li><a href="/pillage"><b>Hand-off</b></a>: pass a running pillage to another pirate with a short code.</li>
    <li><a href="/quartermaster"><b>Used QuarterMaster (QM)?</b></a> See which of its jobs Barnacle does today.</li>
    <li><a href="/smh#kraken-hunt"><b>Kraken Hunt</b></a>: the entry clock, who brought what, and when to get out of the zone.</li>
    <li><a href="/history"><b>Full history</b></a> and <a href="/pirate-page"><b>your own page</b></a>: every run you've led, and a page to show the best of them, if you want one.</li>
    <li><a href="/bugle"><b>The Barnacle Bugle</b></a>: a funny newspaper about every trip, for your crew to read.</li>
    <li><a href="/roadmap"><b>What's next</b></a>: looking after your shoppes, in 2.0.</li>
  </ul>
</section>

<section class="start">
  <h2>Get started in four steps</h2>
  <ol class="steps">
${STEPS.map(([t, d, l, m]) => `    <li><b>${esc(t)}</b><span>${esc(d)}</span><a href="${l}">${esc(m)} →</a></li>`).join("\n")}
  </ol>
  <p class="small">Every screen in the app has a <b>?</b> that opens its help page.</p>
</section>

<section class="fair">
  <h2>Plays fair</h2>
  <p>Barnacle reads the game's own log files on your PC. It never hires anyone with /job, and the only commands it ever types are <code>/pay</code>, <code>/plank</code>, <code>/mute</code>, <code>/vessel</code> and <code>/crew</code>, only with the game in front and you at the keyboard. Your chat log never leaves your PC. Read <a href="/security">what it can and can't do</a>, the <a href="/privacy">privacy notes</a> and the <a href="/terms">terms</a>.</p>
</section>

<section class="coffee">
  <div class="coffee-face">${coffee}</div>
  <div class="coffee-text">
    <h2>Buy Barney a coffee</h2>
    <p>Barnacle is free and always will be: no ads, no paywall, no account needed. Barney has counted a thousand greedies for you and asked for nothing. Well. Almost nothing.</p>
    <p>If it saves your pillages, a coffee keeps him going, and keeps new features coming.</p>
  </div>
  <div class="coffee-cta">
    <a class="button" href="${COFFEE}">Buy Barney a coffee</a>
    <span class="small">On Buy Me a Coffee. Entirely optional.</span>
  </div>
</section>

<section class="links">
  <a class="card" href="${HELP_HOME}"><b>Help pages</b><span>Setup, every tab, and what to do when something's wrong.</span></a>
  <a class="card" href="${DISCORD}"><b>Discord server</b><span>Questions, bug reports and ideas.</span></a>
  <a class="card" href="/contact"><b>Contact</b><span>Anything else, straight to the maintainer.</span></a>
</section>
</main>
<footer>Made by players. Not made or endorsed by Grey Havens. · <a href="/help">Help</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/security">Security</a> · <a href="${REPO}">Source</a> ${PAUSE}</footer>
</body>
</html>
`;
}

export const FRONT_CSS = `/* barnacle.here's front page, in the app's 1.6 look; help.css (same tokens) underneath */
body.front main { max-width: 64rem; }
body.front footer { max-width: 64rem; }
.bar .top { margin-left: auto; display: flex; gap: 1.2rem; font-size: 0.95rem; }
.bar .top a { color: var(--sage-2); text-decoration: none; font-weight: 700; }
.bar .top a:hover { color: var(--sun); }
.hero { display: grid; grid-template-columns: 1.3fr 1fr; gap: 2rem; align-items: center; padding: 2.4rem 0 1.6rem; }
.kicker { color: var(--salt); font: 1.15rem var(--head); margin: 0; }
.hero h1 { font-size: 3.4rem; margin: 0.1rem 0 0.6rem; color: var(--sun); }
.lead { font-size: 1.1rem; max-width: 34rem; }
.cta { display: flex; flex-wrap: wrap; gap: 0.7rem; margin: 1.4rem 0 0.6rem; }
.hero-art { display: flex; justify-content: center; }
.hero-art .barney { width: 100%; max-width: 21rem; height: auto; filter: drop-shadow(0 12px 22px rgba(0, 0, 0, 0.45)); }
.features { display: grid; gap: 1.2rem; margin: 1.4rem 0; }
.feature { display: grid; grid-template-columns: 15rem 1fr; gap: 1.6rem; align-items: center; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-radius: 10px; padding: 1.2rem; }
.feature:nth-child(even) { grid-template-columns: 1fr 15rem; }
.feature:nth-child(even) img { order: 2; }
.feature img { width: 100%; height: auto; margin: 0; border: 2px solid var(--gold); box-shadow: 0 0 0 1px var(--edge), 0 12px 28px rgba(0, 0, 0, 0.4); border-radius: 8px; }
.feature h2, .also h2, .start h2, .fair h2 { border-top: 0; margin-top: 0; padding-top: 0; }
.feature h2 { font-size: 1.6rem; }
.feature p { margin: 0.5rem 0; }
.also, .start { margin: 2.4rem 0; }
.also ul { padding-left: 1.2rem; }
.steps { list-style: none; counter-reset: step; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.9rem; }
.steps li { counter-increment: step; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-radius: 10px; padding: 0.9rem 1rem; display: flex; flex-direction: column; gap: 0.3rem; }
.steps li::before { content: counter(step); font: 2rem/1 var(--head); color: var(--yellow); }
.steps b { font: 1.1rem var(--head); }
.steps span { color: var(--salt); font-size: 0.95rem; flex: 1; }
.fair { margin: 2.4rem 0; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-top: 4px solid var(--brass); border-radius: 10px; padding: 1rem 1.3rem; }
.links { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.9rem; margin: 2.4rem 0 1rem; }
.card { display: flex; flex-direction: column; gap: 0.3rem; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-radius: 10px; padding: 0.9rem 1rem; text-decoration: none; color: var(--parchment); }
.card:hover { border-color: var(--brass); }
.card b { font: 1.15rem var(--head); color: var(--parchment); }
.card span { color: var(--salt); font-size: 0.92rem; }
.bar .top a.nav-coffee { color: var(--navy); background: var(--brass); padding: 0.15rem 0.75rem; border-radius: 14px; box-shadow: 0 0 0 1px var(--edge); }
.bar .top a.nav-coffee:hover { color: var(--navy); filter: brightness(1.08); }
.coffee { display: grid; grid-template-columns: 11rem 1fr auto; gap: 1.6rem; align-items: center; margin: 2.4rem 0; padding: 1.3rem 1.6rem;
  background: linear-gradient(100deg, #24485c, var(--deck) 55%); border: 2px solid var(--gold); box-shadow: 0 0 0 1px var(--edge), 0 14px 30px rgba(0, 0, 0, 0.35); border-radius: 10px; }
.coffee h2 { border-top: 0; margin: 0 0 0.4rem; padding-top: 0; font-size: 1.7rem; color: var(--sun); }
.coffee p { margin: 0.3rem 0; }
.coffee-cta { display: flex; flex-direction: column; align-items: center; gap: 0.45rem; text-align: center; }
.coffee-cta .button { font-size: 1.1rem; padding: 0.75rem 1.4rem; white-space: nowrap; }
@media (max-width: 52rem) {
  .hero { grid-template-columns: 1fr; padding-top: 1.2rem; }
  .hero-art { order: -1; }
  .hero-art .barney { max-width: 12rem; }
  .hero h1 { font-size: 2.6rem; }
  .feature, .feature:nth-child(even) { grid-template-columns: 1fr; }
  .feature:nth-child(even) img { order: 0; }
  .feature img { max-width: 18rem; justify-self: center; }
  .steps { grid-template-columns: 1fr 1fr; }
  .links { grid-template-columns: 1fr; }
  .coffee { grid-template-columns: 8rem 1fr; }
  .coffee-cta { grid-column: 1 / -1; }
  .bar .top a.nav-coffee { display: none; }
}
@media (max-width: 30rem) { .steps, .links { grid-template-columns: 1fr; } .bar .top { gap: 0.8rem; } .brand { font-size: 1.1rem; } .coffee { grid-template-columns: 1fr; text-align: center; padding: 1.1rem; } .coffee-face { width: 9rem; margin: 0 auto; } }
${HERO_CSS}`;
