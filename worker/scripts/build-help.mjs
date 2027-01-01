// Builds the help site (barnacle.here; helpme.ostras.net still serves it too) from the help files in docs/.
// The Markdown files stay the source: edit them, then run `npm run help` in worker/ and commit
// worker/help-site/ with them. The Worker serves help-site/ on the help address.
//
//   docs/help/README.md   → /help        (the help home; "/" on helpme.* addresses)
//   scripts/front-page.mjs → /           (barnacle.here's front page, 1.6.0)
//   docs/site/img/*       → /img/*      (its pictures)
//   docs/help/<page>.md   → /<page>
//   docs/PRIVACY.md       → /privacy
//   docs/SECURITY.md      → /security
//   docs/help/img/*       → /img/*
//   docs/site/live/*      → /live         (1.9: the pillage, live on a phone or tablet)
//   docs/site/phone/*     → /phone        (2.0: links a phone for shoppe notifications)
//   scripts/try-page.mjs → /try         (1.8: Barnacle Lite; the app in it is built by `npm run lite` in app/)
//   docs/site/play/*      → /play         (the kids' game)
//   docs/site/wait/*      → /wait         (Barney's game for long waits)
//   docs/site/league/*    → /league       (the look of the Crew League and the Blockade League; the Worker makes their pages)
//   (made here)           → /robots.txt and /sitemap.xml, for search engines
import * as FACES from "../../app/src/barney-faces.ts";
import { BARNEY_HEADER, BARNEY_CSS, BARNEY_COFFEE } from "./barney-site.mjs";
import { SCENES } from "../../docs/barney/bugle-scenes.mjs";
import { DOWNLOAD_CSS, PAUSE, scenes } from "./barney-scenes.mjs";
import { EVERY, SECRET, medal, medalFile } from "../src/badges.ts";
import { Marked } from "marked";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { TRY_DESCRIPTION, TRY_TITLE, tryPage } from "./try-page.mjs";
import { FRONT_CSS, FRONT_DESCRIPTION, FRONT_TITLE, frontPage } from "./front-page.mjs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DOCS = resolve(HERE, "../../docs");
export const OUT = resolve(HERE, "../help-site");
const REPO_URL = "https://github.com/daniel4testing/ic-voyage-tools";

/** The one address search engines should list: helpme.* serves the same pages, so each page names this one as the original. */
export const SITE = "https://barnacle.here";

/** The line search engines show under each page's title. A new help page needs one here (the tests check). */
export const DESCRIPTIONS = {
  help: "Help for Barnacle, the free Puzzle Pirates app for Windows: install it, find your chat log, and use every tab on pillages and sea monster hunts.",
  download: "Download Barnacle, the free Puzzle Pirates (YPP) helper app for Windows 10 and 11: the latest version, what you need and what's new.",
  install: "Install Barnacle, the free Puzzle Pirates helper for Windows 10 and 11, from the Microsoft Store or GitHub, and what to do if Windows warns you.",
  "chat-log": "How to turn on chat logging in Puzzle Pirates, where the chat log is saved, and how to choose it in Barnacle.",
  "sign-in": "Sign in to Barnacle with Discord to share blocklists and get Puzzle Pirates tells in your DMs. Optional: most of the app needs no account.",
  setup: "Set up Barnacle beside your Puzzle Pirates window: the setup guide, docking, tabs and layouts.",
  warnings: "Keep a Puzzle Pirates blocklist, share it, and get a warning when a listed pirate applies or comes aboard. Blockade warnings too.",
  pillage: "Count greedy hits live on a Puzzle Pirates pillage, set your own pay rules and top basher bonus, and pay everyone with /pay.",
  "second-screen": "Use your phone or iPad as a second screen for Barnacle: your Puzzle Pirates pillage live, and taps to pay, post, plank and talk.",
  damage: "Count sea battle damage in Puzzle Pirates: shots, rocks and rams on both ships, how close each is to max, and the score for vessel chat.",
  smh: "A segment timer and gunner pay for Puzzle Pirates sea monster hunts (SMH), kept in step with the game.",
  lite: "Barnacle Lite: try Barnacle for Puzzle Pirates in your browser with your own chat log. How it works, which browsers, and what only the Windows app does.",
  crew: "See who's aboard your Puzzle Pirates ship, who applied for the job, and jobbers' Yoweb standings in the puzzles you pick.",
  "discord-dms": "Get Puzzle Pirates tells and alerts in your own Discord DMs while you're puzzling or away.",
  "discord-profile": "Show Barnacle on your Discord profile while you play Puzzle Pirates: what it shows, how to show more or less, and how to hide it.",
  "music-bar": "See what's playing and pause or skip it from Barnacle, the free Puzzle Pirates app: works with Spotify, YouTube in a browser and most players.",
  quartermaster: "QuarterMaster (QM) for Puzzle Pirates no longer works. See which of its jobs Barnacle, a free Windows app, does today: planking, pay, damage and crew.",
  shoppes: "Keep your Puzzle Pirates shoppes and stalls in order: rent, orders, staff, restocking, production costs and recipes, in Barnacle for Business.",
  "shoppe-orders": "Keep track of a Puzzle Pirates shoppe's orders in Barnacle: it reads the Manage Orders and Staff pages while you look at them.",
  "shoppe-stock": "What to restock in your Puzzle Pirates shoppe or stall, how to paste its prices and inventory from the game, and when rent is due.",
  "shoppe-health": "Barnacle Health gives your Puzzle Pirates shoppe or stall a score from 0 to 100, and says what would help it the most.",
  "shoppe-prices": "See which shoppes on your Puzzle Pirates island sell cheaper than you or pay more for materials, from the game's public market list.",
  "shoppe-supply": "Plan a supply run for your Puzzle Pirates shoppes: where each herb, mineral or dye is cheapest, when a bid ticket is worth it, and the sail home.",
  "shoppe-costs": "What each thing costs to make in your Puzzle Pirates shoppe, with materials, labor and sales tax, and how Barnacle works it out.",
  "shoppe-ledger": "What your Puzzle Pirates shoppe earns: paste its Building Records into Barnacle for money in, money out and profit, by week and by product.",
  "shoppe-goals": "Set goals for your Puzzle Pirates shoppes, like stocking up for a blockade or saving for an upgrade, and see how far you are.",
  "shoppe-recipes": "Production trees for Puzzle Pirates recipes: rum, dyes, paints, cloth, cannon balls and more, down to the raw materials.",
  "shoppe-staff": "Labor in Puzzle Pirates shoppes: staff, badges, basic, skilled and expert, hours a day, and when each pirate has to renew.",
  "shoppe-sharing": "Run a Puzzle Pirates shoppe together: share it with your managers in Barnacle, and everybody sees the same orders, staff and numbers.",
  "shoppe-phone": "Get a phone notification when your Puzzle Pirates shoppe's rent is due, a labor badge dusts or something sells out.",
  history: "Every Puzzle Pirates pillage, Atlantis run and kraken run in one place: your own PoE, routes, ships, best battles and Kraken's blood.",
  "crew-league": "How the Crew League ranks Puzzle Pirates crews each week by battles won, and how to share your crew's card on Discord.",
  "blockade-league": "How the Blockade League ranks Puzzle Pirates flags by islands taken and kept, each weekend, month and year, on Emerald, Meridian and Cerulean.",
  bugle: "The Barnacle Bugle: a funny newspaper page about each Puzzle Pirates pillage, kraken hunt or Atlantis run, for your crew to read.",
  "pirate-page": "Make a web page for your Puzzle Pirates pirate with Barnacle: your best pillages and sea monster hunts, showing only what you choose.",
  badges: "Badges for your Puzzle Pirates pirate page: what each one takes, bronze, silver and gold, and how to show one in Discord.",
  roadmap: "What's coming to Barnacle, the free Puzzle Pirates app: shoppe keeping, Evade mode, expeditions and shared live pillages.",
  troubleshooting: "Barnacle isn't warning, counting greedies or finding your Puzzle Pirates chat log? Common problems and how to fix them.",
  terms: "The terms of use for Barnacle, a free, unofficial helper app for Puzzle Pirates.",
  contact: "Report a bug, share an idea or ask a question about Barnacle, the free Puzzle Pirates app.",
  privacy: "What Barnacle, the free Puzzle Pirates helper app, does with your information.",
  security: "What Barnacle can and can't do on your PC and in Puzzle Pirates, what data goes where, and how to check it.",
};

/** Pages about a version that's still being tested. The app's ? links open them, but they say so at the top, and neither the
 *  site's list nor search engines show them. Empty this when that version is out. */
export const TESTING = new Set(["second-screen", "badges", "shoppes", "shoppe-orders", "shoppe-stock", "shoppe-prices", "shoppe-supply", "shoppe-health", "shoppe-costs", "shoppe-goals", "shoppe-ledger", "shoppe-recipes", "shoppe-staff", "shoppe-phone", "shoppe-sharing", "music-bar"]);
const testingNote = (name) => `<blockquote><p><strong>Still being tested.</strong> This is about Barnacle ${["second-screen", "badges"].includes(name) ? "1.9" : "2.0"}, which isn't out yet. The version you can <a href="/download">download</a> doesn't have it.</p></blockquote>\n`;

/** A page's address on the site: "index" → "/", "pillage" → "/pillage" */
const address = (name) => `${SITE}/${name === "index" ? "" : name}`;

/** The tags search engines and link previews (Discord, Reddit) read. */
function searchTags(name, title, description) {
  return `<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${address(name)}">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Barnacle">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${address(name)}">
<meta property="og:image" content="${SITE}/img/social-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Barnacle: voyage tools for Puzzle Pirates">
<meta name="twitter:card" content="summary_large_image">`;
}

/** "Turn it on" → "turn-it-on" (the same rule the app uses for its ? links) */
export const slug = (text) =>
  text.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;|&#\d+;/g, "").replace(/[^a-z0-9 -]/g, "").trim().replace(/\s+/g, "-");

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Where a link in a help file should point on the site. `from` is "help" or "root" (PRIVACY/SECURITY). */
export function siteLink(href, from) {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [path, hash] = href.split("#");
  const tail = hash ? `#${hash}` : "";
  const name = path.split("/").pop();
  if (/^(\.\.\/)?PRIVACY\.md$/.test(path) || (from === "root" && path === "PRIVACY.md")) return `/privacy${tail}`;
  if (/^(\.\.\/)?SECURITY\.md$/.test(path) || (from === "root" && path === "SECURITY.md")) return `/security${tail}`;
  const helpPage = from === "help" ? /^[\w-]+\.md$/.test(path) : /^help\/[\w-]+\.md$/.test(path);
  if (helpPage) return name === "README.md" ? `/help${tail}` : `/${name.replace(/\.md$/, "")}${tail}`;
  if (from === "help" && path.startsWith("img/")) return `/${path}`;
  // Anything else (code files, folders) lives in the repository
  const repoPath = from === "help" ? `docs/help/${path}` : path.startsWith("../") ? path.slice(3) : `docs/${path}`;
  return `${REPO_URL}/blob/main/${repoPath.replace(/^\.\//, "")}${tail}`;
}

function converter(from) {
  const marked = new Marked({ gfm: true });
  marked.use({
    walkTokens(token) {
      if (token.type === "link" || token.type === "image") token.href = siteLink(token.href, from);
    },
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        return depth === 1 ? `<h1>${inner}</h1>\n` : `<h${depth} id="${slug(text)}">${inner}</h${depth}>\n`;
      },
      image({ href, title, text }) {
        return `<img src="${escape(href)}" alt="${escape(text)}"${title ? ` title="${escape(title)}"` : ""} loading="lazy">`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const outside = /^https?:/.test(href);
        return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ""}${outside ? ' rel="noopener"' : ""}>${inner}</a>`;
      },
      table(token) {
        return `<div class="table">${this.constructor.prototype.table.call(this, token)}</div>\n`;
      },
    },
  });
  return marked;
}

const BARNEY_SMALL = BARNEY_HEADER;
const MASTER = readFileSync(join(DOCS, "barney", "barney-master.svg"), "utf8");

/** Pictures a help file asks for with a comment such as <!-- barney:flag --> (GitHub shows the file without them). */
const { flag, sign } = scenes(MASTER);
const PICTURES = {
  flag: `<div class="dl-art">${flag}<img src="/img/app-pillage.webp" alt="Barnacle's Pillage tab: greedy hits counted per pirate, with pay owed" width="645" height="912"></div>`,
  sign,
};
const pictures = (html) => html.replace(/<!-- barney:(\w+) -->/g, (_, k) => {
  if (!PICTURES[k]) throw new Error(`No Barney picture called "${k}"`);
  return PICTURES[k];
});

function page(name, title, body) {
  const isHome = name === "help", isDownload = name === "download"; // /download is a landing page: its own look, no "All help"
  const head = isHome ? "Barnacle help: Puzzle Pirates voyage tools" : /Puzzle Pirates/.test(title) ? `${title} · Barnacle` : /Barnacle/.test(title) ? `${title} · Puzzle Pirates` : `${title} · Barnacle for Puzzle Pirates`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(head)}</title>
${searchTags(name, head, DESCRIPTIONS[name] ?? "")}${TESTING.has(name) ? '\n<meta name="robots" content="noindex">' : ""}
<link rel="stylesheet" href="/help.css">${isDownload ? '\n<link rel="stylesheet" href="/download.css">' : ""}
</head>
<body${isDownload ? ' class="download"' : ""}>
<header class="bar"><a class="brand" href="/">${BARNEY_SMALL}Barnacle</a><a class="sub" href="/help">Help</a></header>
<main>
${isHome || isDownload ? "" : '<p class="crumb"><a href="/help">← All help</a></p>\n'}<article>
${TESTING.has(name) ? body.replace("</h1>\n", `</h1>\n${testingNote(name)}`) : body}</article>
</main>
<footer><a href="/help">Help</a> · <a href="/troubleshooting">Something wrong?</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/contact">Contact</a> · <a href="/security">Security</a> · <a href="${REPO_URL}" rel="noopener">Source code</a>${isDownload ? ` ${PAUSE}` : ""}</footer>
</body>
</html>
`;
}

const CSS = `/* The help site in the app's 1.6 look ("Calm", DESIGN.md): the same tokens as app/src/look.css */
@font-face { font-family: "Bree Serif"; src: url(/fonts/bree-serif.woff2) format("woff2"); font-weight: 400; font-display: swap; }
:root { --harbor: #142f3d; --deck: #1b3d4f; --deck-2: #0f2633; --parchment: #e6ecee; --salt: #9fb3bb; --brass: #d1b82a;
  --rule: #2b5670; --gold: #b4a135; --edge: #3a2f0c; --sun: #f0d64a; --yellow: #fff262; --navy: #022158; --sage-2: #c4c7ac;
  --steel: #68839e; --alarm: #ef8a72; --good: #8fc79a; --link: var(--sun); --frame-muted: #7f7442; --outline: #4a6878;
  --head: "Bree Serif", Georgia, serif; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--harbor); color: var(--parchment); font: 16px/1.6 Tahoma, Verdana, "Segoe UI", sans-serif; }
a { color: var(--link); text-decoration: underline dotted rgba(240, 214, 74, 0.6); text-underline-offset: 3px; }
a:hover { color: var(--parchment); }
.bar { display: flex; align-items: center; gap: 0.7rem; padding: 1.15rem 1.1rem 0.6rem; background: var(--deck-2); border-bottom: 1px solid var(--gold); }
.brand { display: inline-flex; align-items: center; gap: 0.5rem; font: 1.3rem var(--head); color: var(--sun); text-decoration: none; }
.sub { color: var(--salt); font: 1rem var(--head); text-decoration: none; }
main { max-width: 46rem; margin: 0 auto; padding: 1rem 1.1rem 2.5rem; }
.crumb { margin: 0 0 0.5rem; font-size: 0.9rem; }
h1, h2, h3 { font-family: var(--head); font-weight: 400; line-height: 1.25; color: var(--parchment); }
h1 { font-size: 2rem; margin: 0.6rem 0 0.8rem; }
h2 { font-size: 1.4rem; margin: 2rem 0 0.5rem; padding-top: 0.7rem; border-top: 1px solid var(--rule); }
h3 { font-size: 1.15rem; margin: 1.4rem 0 0.4rem; color: var(--sun); }
strong, b { color: var(--parchment); }
:target { scroll-margin-top: 1rem; animation: flash 2s ease-out; }
@keyframes flash { from { background: rgba(209, 184, 42, 0.22); } to { background: transparent; } }
img { display: block; max-width: 100%; height: auto; margin: 0.9rem 0; border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-radius: 10px; }
code { background: var(--deck-2); padding: 0.05em 0.35em; border-radius: 4px; font-size: 0.92em; }
pre { background: var(--deck-2); padding: 0.7rem 0.9rem; border-radius: 8px; overflow-x: auto; }
pre code { padding: 0; background: none; }
blockquote { margin: 1rem 0; padding: 0.4rem 1rem; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-top: 4px solid var(--brass); border-radius: 10px; }
li { margin: 0.2rem 0; }
li::marker { color: var(--gold); }
.table { overflow-x: auto; margin: 1rem 0; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-radius: 10px; }
table { border-collapse: collapse; font-size: 0.92rem; min-width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 0.45rem 0.7rem; border-bottom: 1px solid var(--rule); }
tr:last-child td { border-bottom: 0; }
th { color: var(--salt); font: 0.95rem var(--head); }
hr { border: 0; border-top: 1px solid var(--rule); margin: 2rem 0; }
footer { max-width: 46rem; margin: 0 auto; padding: 1rem 1.1rem 2rem; border-top: 1px solid var(--rule); color: var(--salt); font-size: 0.9rem; }
/* buttons, like the app's: brass "primary" with navy text, outlined "secondary" */
a.button, form.contact button { display: inline-block; font: 700 1rem Tahoma, Verdana, sans-serif; color: var(--navy); background: var(--brass); border: 0; box-shadow: 0 0 0 1px var(--edge); border-radius: 14px; padding: 0.6rem 1.2rem; text-decoration: none; cursor: pointer; }
a.button:hover, form.contact button:hover { filter: brightness(1.08); color: var(--navy); }
a.button.ghost { background: transparent; color: var(--sage-2); border: 1px solid var(--outline); box-shadow: none; }
a.button.ghost:hover { background: #22465a; color: var(--parchment); }
/* "Still stuck? Get help" at the end of Troubleshooting */
.get-help { margin: 0.8rem 0 1rem; padding: 1rem 1.2rem; background: var(--deck); border: 2px solid var(--frame-muted); box-shadow: 0 0 0 1px var(--edge); border-top: 4px solid var(--brass); border-radius: 10px; }
.get-help ol { margin: 0 0 1rem; padding-left: 1.3rem; }
.get-help-ways { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9rem; }
.get-help-way { display: flex; flex-direction: column; gap: 0.4rem; padding: 0.9rem 1rem; background: var(--deck-2); border-radius: 8px; }
.get-help-way b { font: 1.15rem var(--head); color: var(--parchment); }
.get-help-way span { color: var(--salt); font-size: 0.92rem; flex: 1; }
.get-help-way .button { align-self: flex-start; margin-top: 0.3rem; }
@media (max-width: 36rem) { .get-help-ways { grid-template-columns: 1fr; } }
/* contact form (barnacle.here/contact; filled in by the Worker) */
form.contact { display: grid; gap: 0.8rem; margin: 1rem 0; }
form.contact label { display: grid; gap: 0.3rem; color: var(--salt); font-size: 0.92rem; }
form.contact select, form.contact input, form.contact textarea { font: inherit; color: var(--parchment); background: var(--deck-2); border: 1px solid var(--outline); border-radius: 8px; padding: 0.45rem 0.6rem; }
form.contact select:focus, form.contact input:focus, form.contact textarea:focus { outline: 2px solid var(--sun); }
form.contact textarea { resize: vertical; min-height: 9rem; }
form.contact button { justify-self: start; }
form.contact button.link { font: inherit; color: var(--link); background: none; border: 0; box-shadow: none; padding: 0; text-decoration: underline; }
.who, .small { color: var(--salt); font-size: 0.9rem; }
.error { background: #4a2020; border: 1px solid var(--alarm); padding: 0.5rem 0.8rem; border-radius: 8px; }
.sent { background: #1f4a30; border: 1px solid var(--good); padding: 0.5rem 0.8rem; border-radius: 8px; }
@media (max-width: 30rem) { body { font-size: 15px; } h1 { font-size: 1.6rem; } }
${BARNEY_CSS}`;

/** Everything the site is made of: { "index.html": "...", "img/x.png": Buffer, ... } */
export function buildSite() {
  const files = { "help.css": CSS, "front.css": FRONT_CSS, "download.css": DOWNLOAD_CSS };
  const sources = [
    ...readdirSync(join(DOCS, "help")).filter((f) => f.endsWith(".md")).map((f) => ({ file: join(DOCS, "help", f), from: "help", name: f === "README.md" ? "help" : f.replace(/\.md$/, "") })),
    { file: join(DOCS, "PRIVACY.md"), from: "root", name: "privacy" },
    { file: join(DOCS, "SECURITY.md"), from: "root", name: "security" },
  ];
  for (const s of sources) {
    const md = readFileSync(s.file, "utf8");
    const title = (md.match(/^# (.+)$/m)?.[1] ?? s.name).replace(/[*_`]/g, "");
    files[`${s.name}.html`] = page(s.name, title, pictures(converter(s.from).parse(md)));
  }
  for (const img of readdirSync(join(DOCS, "help", "img"))) files[`img/${img}`] = readFileSync(join(DOCS, "help", "img", img));
  // 1.6.0: the front page and its pictures
  for (const img of readdirSync(join(DOCS, "site", "img"))) files[`img/${img}`] = readFileSync(join(DOCS, "site", "img", img));
  // 2.0: the pictures a pirate page can have (the server and the app's preview use these same files): Barney's approved
  // drawings and the app's own icons as they are, and the six ships
  const svg = (s) => (s.includes("xmlns=") ? s : s.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
  const barneys = { calm: readFileSync(join(DOCS, "barney", "barney-master.svg"), "utf8"), cheer: FACES.BARNEY_CHEER, coin: FACES.BARNEY_COIN, cannon: FACES.BARNEY_WAR_CANNON, sleepy: FACES.BARNEY_SLEEPY, sad: FACES.BARNEY_SAD, grumpy: FACES.BARNEY_COFFEE_GRUMPY, hungry: FACES.BARNEY_COFFEE_HUNGRY };
  for (const [id, face] of Object.entries(barneys)) files[`img/pirate/${id}.svg`] = svg(face);
  const icons = readFileSync(resolve(DOCS, "../app/src/icons.css"), "utf8");
  for (const [id, icon] of Object.entries({ skull: "skull", pirate: "pirate", anchorlight: "anchorlight", compass: "compass", chest: "chest", coins: "coin", kraken: "kraken", keg: "keg", flag: "flag", bottle: "bottle" }))
    files[`img/pirate/${id}.svg`] = decodeURIComponent(icons.match(new RegExp(`--icon-${icon}: url\\("data:image/svg\\+xml,([^"]+)"\\)`))[1]);
  for (const img of readdirSync(join(DOCS, "site", "pirate"))) files[`img/pirate/${img}`] = readFileSync(join(DOCS, "site", "pirate", img));
  // 1.9: the badges' medals, drawn around those same pictures, and the picture each one has under a link (badge-cards.mjs)
  const inMedal = (f) => (f.endsWith(".png") ? `data:image/png;base64,${files[`img/pirate/${f}`].toString("base64")}` : files[`img/pirate/${f}`].toString());
  for (const { badge, level } of EVERY) files[`img/pirate/${medalFile(badge, level)}`] = medal(badge, level, inMedal(badge.icon));
  files[`img/pirate/${SECRET}`] = medal({ steps: [1] }, 1, '<svg viewBox="0 0 60 60"><path d="M20 22a10 10 0 1 1 15 9q-5 3-5 9" fill="none" stroke="#f0d64a" stroke-width="6" stroke-linecap="round"/><circle cx="30" cy="50" r="3.6" fill="#f0d64a"/></svg>');
  for (const img of readdirSync(join(DOCS, "site", "badge"))) files[`img/badge/${img}`] = readFileSync(join(DOCS, "site", "badge", img));
  // 2.0: barnacle.here/phone, which links a phone for shoppe notifications (src/phone.ts serves it)
  for (const f of readdirSync(join(DOCS, "site", "phone"))) files[`phone/${f}`] = readFileSync(join(DOCS, "site", "phone", f));
  // 1.9: barnacle.here/live, the pillage on a phone or tablet (src/live.ts serves it)
  for (const f of readdirSync(join(DOCS, "site", "live"))) files[`live/${f}`] = readFileSync(join(DOCS, "site", "live", f));
  // 2.0: barnacle.here/join, which an invite to a shared shoppe opens (src/shared-shoppes.ts serves it)
  for (const f of readdirSync(join(DOCS, "site", "join"))) files[`join/${f}`] = readFileSync(join(DOCS, "site", "join", f));
  // barnacle.here/play, the kids' game, and /wait, Barney's game for long waits (src/play.ts serves them)
  for (const game of ["play", "wait"]) for (const f of readdirSync(join(DOCS, "site", game)).filter((f) => !f.endsWith(".d.ts"))) files[`${game}/${f}`] = readFileSync(join(DOCS, "site", game, f));
  // 1.8: the Barnacle Bugle's look, its pictures and their link previews (src/bugle.ts serves the pages)
  for (const f of readdirSync(join(DOCS, "site", "bugle"))) files[`bugle/${f}`] = readFileSync(join(DOCS, "site", "bugle", f));
  // The two leagues' look and their small script (src/crew-league-view.ts and src/blockade-league-view.ts serve the pages)
  for (const f of readdirSync(join(DOCS, "site", "league"))) files[`league/${f}`] = readFileSync(join(DOCS, "site", "league", f));
  for (const [id, scene] of Object.entries(SCENES)) files[`bugle/${id}.svg`] = scene;
  for (const id of ["swords", "skull", "pirate", "star", "bottle", "compass", "scroll", "anchor", "book", "ball", "coin", "chest", "kraken", "hourglass"])
    files[`bugle/i-${id}.svg`] = decodeURIComponent(icons.match(new RegExp(`--icon-${id}: url\\("data:image/svg\\+xml,([^"]+)"\\)`))[1]);
  // 1.8: barnacle.here/try, Barnacle Lite (src/try.ts serves it)
  files["try.html"] = tryPage(BARNEY_SMALL, FACES.BARNEY_CHEER, searchTags("try", TRY_TITLE, TRY_DESCRIPTION));
  for (const f of readdirSync(join(DOCS, "site", "try"))) files[`try/${f}`] = readFileSync(join(DOCS, "site", "try", f));
  // 2.0: barnacle.here/supply, a Supply run on the phone (served the same way)
  for (const f of readdirSync(join(DOCS, "site", "supply"))) files[`supply/${f}`] = readFileSync(join(DOCS, "site", "supply", f));
  files["index.html"] = frontPage(MASTER, BARNEY_SMALL, BARNEY_COFFEE, searchTags("index", FRONT_TITLE, FRONT_DESCRIPTION));
  files["fonts/bree-serif.woff2"] = readFileSync(join(DOCS, "site", "fonts", "bree-serif.woff2"));
  // For search engines: every page may be read, and here's the list of them (always barnacle.here's addresses)
  files["robots.txt"] = `User-agent: *\nAllow: /\nDisallow: /auth/\n\nSitemap: ${SITE}/sitemap.xml\n`;
  const pages = ["index", "try", ...sources.map((s) => s.name).filter((n) => !TESTING.has(n))];
  files["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pages.map(address), `${SITE}/league`, `${SITE}/league/blockades`].map((a) => `  <url><loc>${a}</loc></url>`).join("\n")}\n</urlset>\n`;
  return files;
}

/** Each page's section ids, for checking the app's ? links: { "pillage": ["paying", ...] } */
export function anchors(files = buildSite()) {
  const out = {};
  for (const [name, content] of Object.entries(files)) {
    if (!name.endsWith(".html")) continue;
    out[name.replace(/\.html$/, "")] = [...String(content).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = buildSite();
  // try/app stays: `npm run lite` in app/ builds that part
  const clear = (dir, keep) => { for (const f of existsSync(dir) ? readdirSync(dir) : []) if (f !== keep) rmSync(join(dir, f), { recursive: true }); };
  clear(OUT, "try");
  clear(join(OUT, "try"), "app");
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(OUT, name)), { recursive: true });
    writeFileSync(join(OUT, name), content);
  }
  console.log(`Help site: ${Object.keys(files).length} files in worker/help-site/`);
}
