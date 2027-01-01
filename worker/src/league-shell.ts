// What barnacle.here's ocean tools share (the ship's log, the Bugle's papers, the two leagues and the market): the frame, the ocean
// on top with its list, the folder tabs under it, the arrows from one week or month to the next, and the search box. One ocean goes
// for every tab: each link keeps it. The look is docs/site/league/league.css. Everything works without scripts.
import { esc } from "./moderation";
import { OCEANS, type Ocean } from "./names";
import { SITE_CSS, siteBar, siteFoot } from "./site-frame";

export const SITE = "https://barnacle.here";
export type League = "log" | "bugle" | "crews" | "blockades" | "market";
const NAMES: Record<League, string> = { log: "The ship's log", bugle: "The Barnacle Bugle", crews: "The Crew League", blockades: "The Blockade League", market: "The Market" };
const TABS: [League, string][] = [["log", "Log"], ["bugle", "Bugle"], ["crews", "Crew<span>&nbsp;League</span>"], ["blockades", "Blockade<span>&nbsp;League</span>"], ["market", "Market"]];
const HOW: Record<League, string> = { log: "ocean-tools", bugle: "", crews: "crew-league", blockades: "blockade-league", market: "market-prices" };
const FOOT: Record<League, string> = {
  log: "From the game's own public pages and the Bugle. Nothing here comes from Barnacle's players.",
  bugle: "Jokes by Barney, a barnacle who works for coffee.",
  crews: `From the game's own public battle records, read twice a week. Nothing here comes from Barnacle's players. Would yer crew rather not be here? <a href="/contact">Tell us</a>, and it's gone.`,
  blockades: `From the game's own public list of blockades, read every Monday. Nothing here comes from Barnacle's players. Would yer flag rather not be here? <a href="/contact">Tell us</a>, and it's gone.`,
  market: "From the game's own public market list, read once a day. Nothing here comes from Barnacle's players, and no shoppe or owner is named.",
};
/** `o`: "" is every ocean, which only the Bugle has. The ship's log always has the ocean in its address. */
export const leagueAddress = (league: League, o: Ocean | "") => (league === "log" ? `/${(o || "Emerald").toLowerCase()}` : league === "bugle" ? `/bugle/papers${o ? `/${o.toLowerCase()}` : ""}` : `${league === "market" ? "/market" : league === "blockades" ? "/league/blockades" : "/league"}${!o || o === "Emerald" ? "" : `/${o.toLowerCase()}`}`);

/** The ocean is the page's title, unless the body has an <h1> of its own. Pressing it opens the list of oceans.
 *  `to`: where another ocean leads, when it isn't the tool's first page. `picture`: for link previews. `head`: more for <head>. */
export interface Page { league: League; ocean: Ocean | ""; title: string; about: string; address: string; body: string; status?: number; card?: string | null; index?: boolean; to?: (o: Ocean) => string; picture?: string; head?: string }
export function leagueHtml(p: Page): Response {
  const name = p.ocean || "All oceans", tag = p.body.includes("<h1") ? "p" : "h1", words = p.ocean ? " Ocean" : "";
  const oceans = ([...(p.league === "bugle" ? [""] : []), ...OCEANS] as (Ocean | "")[]).map((o) => `<a href="${esc(o && p.to ? p.to(o) : leagueAddress(p.league, o))}"${o === p.ocean ? ' aria-current="page"' : ""}>${o || "All oceans"}</a>`).join("");
  const top = `<details class="pick ocean"><summary><${tag} class="o">${name}<span class="sr">${words}${tag === "h1" ? `: ${NAMES[p.league]}` : ""}. Pick another ocean</span></${tag}></summary><nav class="menu" aria-label="Oceans">${oceans}</nav></details>`;
  const fold = TABS.map(([l, t]) => `<a href="${leagueAddress(l, p.ocean)}"${l === p.league ? ' aria-current="page"' : ""}>${t}</a>`).join(""), low = (p.ocean || "Emerald").toLowerCase(), picture = p.picture ?? (p.league === "market" ? "/market/card.png" : "/bugle/battle.png");
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${p.index ? "" : '<meta name="robots" content="noindex">'}<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.about)}"><link rel="canonical" href="${SITE}${esc(p.address)}"><meta property="og:type" content="website"><meta property="og:site_name" content="${NAMES[p.league]}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.about)}"><meta property="og:image" content="${SITE}${esc(picture)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/league/league.css"><script src="/league/league.js" defer></script>${p.league === "market" ? '<link rel="stylesheet" href="/market/market.css"><script src="/market/market.js" defer></script>' : ""}${SITE_CSS}${p.head ?? ""}${p.card ? `<script type="application/json" id="discord:component-embed">${p.card}</script>` : ""}</head>
<body>${siteBar("tools", low)}<main>${top}<nav class="fold" aria-label="Ocean tools">${fold}</nav><div class="paper">${p.body}</div></main>
${siteFoot(`${FOOT[p.league]}${HOW[p.league] ? ` <a href="/${HOW[p.league]}">How it works</a>` : ""}`, low)}</body></html>`, { status: p.status ?? 200, headers: {
    "content-type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } });
}

/** A tool's first row: the dates on the left, and a search box or Weekend, Month and Year on the right. */
export const row = (left: string, right: string) => `<div class="top">${left}${right}</div>`;
/** The dates, with an arrow to the ones before and after. Null: there are none. */
export const dates = (now: string, before: string | null, after: string | null, note = "") => `<div class="when">${before ? `<a class="step" href="${esc(before)}" aria-label="Earlier"></a>` : '<span class="step"></span>'}<h2>${now}</h2>${after ? `<a class="step nx" href="${esc(after)}" aria-label="Later"></a>` : '<span class="step nx"></span>'}${note ? `<p>${note}</p>` : ""}</div>`;
export const finder = (action: string, field: "crew" | "flag", value = "") => `<form class="srch" action="${action}" method="get" role="search"><input name="${field}" maxlength="50" value="${esc(value)}" autocomplete="off" required aria-label="Find yer ${field}" placeholder="Find yer ${field}"><button aria-label="Find it"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M12.5 12.5l5.5 5.5"/></svg></button></form>`;
/** The link to share, with its copy button (league.js shows it). */
export const copyLink = (address: string) => `<label for="link">The link, for Discord or anywhere</label><div class="copy"><input id="link" readonly value="${esc(address)}"><button class="btn" id="copy" hidden>Copy the link</button></div>`;
