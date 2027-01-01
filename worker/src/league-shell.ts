// What the pages of the two leagues and the market share: the frame, the folder tabs, the ocean in the title with its list, the arrows from
// one week or month to the next, and the search box. The look is docs/site/league/league.css. Everything works without scripts.
import { esc } from "./moderation";
import type { Ocean } from "./names";
import { BLOCKADE_OCEANS } from "./blockade-league";

export const SITE = "https://barnacle.here";
export type League = "crews" | "blockades" | "market";
const NAMES: Record<League, string> = { crews: "The Crew League", blockades: "The Blockade League", market: "The Market" };
const HOW: Record<League, string> = { crews: "crew-league", blockades: "blockade-league", market: "market-prices" };
const FOOT: Record<League, string> = {
  crews: `From the game's own public battle records, read twice a week. Nothing here comes from Barnacle's players. Would yer crew rather not be here? <a href="/contact">Tell us</a>, and it's gone.`,
  blockades: `From the game's own public list of blockades, read every Monday. Nothing here comes from Barnacle's players. Would yer flag rather not be here? <a href="/contact">Tell us</a>, and it's gone.`,
  market: "From the game's own public market list, read once a day. Nothing here comes from Barnacle's players, and no shoppe or owner is named.",
};
export const leagueAddress = (league: League, o: Ocean) => `${league === "market" ? "/market" : league === "blockades" ? "/league/blockades" : "/league"}${o === "Emerald" ? "" : `/${o.toLowerCase()}`}`;

export interface Page { league: League; ocean: Ocean; title: string; about: string; address: string; body: string; status?: number; card?: string | null; index?: boolean }
export function leagueHtml(p: Page): Response {
  const there = (l: League): Ocean => (l === "blockades" && !(BLOCKADE_OCEANS as readonly string[]).includes(p.ocean) ? "Emerald" : p.ocean);
  const fold = (["crews", "blockades", "market"] as const).map((l) => `<a href="${leagueAddress(l, there(l))}"${l === p.league ? ' aria-current="page"' : ""}>${NAMES[l].slice(4).replace(/ League$/, "<span>&nbsp;League</span>")}</a>`).join("");
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${p.index ? "" : '<meta name="robots" content="noindex">'}<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.about)}"><link rel="canonical" href="${SITE}${esc(p.address)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${NAMES[p.league]}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.about)}"><meta property="og:image" content="${SITE}${p.league === "market" ? "/market/card.png" : "/bugle/battle.png"}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/league/league.css"><script src="/league/league.js" defer></script>${p.league === "market" ? '<link rel="stylesheet" href="/market/market.css"><script src="/market/market.js" defer></script>' : ""}${p.card ? `<script type="application/json" id="discord:component-embed">${p.card}</script>` : ""}</head>
<body><header class="bar"><a class="brand" href="/"><img src="/img/barnacle-icon.png" alt="" width="34" height="34">Barnacle</a><a href="/${HOW[p.league]}">How it works</a></header><main><nav class="fold" aria-label="Leagues">${fold}</nav><div class="paper">${p.body}</div></main>
<footer>${FOOT[p.league]}<br>A fan-made page, not from the makers of Puzzle Pirates. <a href="/privacy">Privacy</a></footer></body></html>`, { status: p.status ?? 200, headers: {
    "content-type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } });
}

/** The ocean as the page's title. Pressing it opens the list of oceans. `beside`: what stands on the right. */
export const oceanTop = (league: League, now: Ocean, oceans: readonly Ocean[], beside = "") => `<div class="top"><details class="pick"><summary><h1>${now}<span class="sr"> Ocean. Pick another</span></h1></summary><nav class="menu" aria-label="Oceans">${oceans.map((o) => `<a href="${leagueAddress(league, o)}"${o === now ? ' aria-current="page"' : ""}>${o}</a>`).join("")}</nav></details>${beside}</div>`;
/** The dates, with an arrow to the ones before and after. Null: there are none. */
export const dates = (now: string, before: string | null, after: string | null, note = "") => `<div class="when">${before ? `<a class="step" href="${esc(before)}" aria-label="Earlier"></a>` : '<span class="step"></span>'}<h2>${now}</h2>${after ? `<a class="step nx" href="${esc(after)}" aria-label="Later"></a>` : '<span class="step nx"></span>'}${note ? `<p>${note}</p>` : ""}</div>`;
export const finder = (action: string, field: "crew" | "flag", value = "") => `<form class="srch" action="${action}" method="get" role="search"><input name="${field}" maxlength="50" value="${esc(value)}" autocomplete="off" required aria-label="Find yer ${field}" placeholder="Find yer ${field}"><button aria-label="Find it"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M12.5 12.5l5.5 5.5"/></svg></button></form>`;
/** The link to share, with its copy button (league.js shows it). */
export const copyLink = (address: string) => `<label for="link">The link, for Discord or anywhere</label><div class="copy"><input id="link" readonly value="${esc(address)}"><button class="btn" id="copy" hidden>Copy the link</button></div>`;
