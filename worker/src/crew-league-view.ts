// The Crew League's pages: barnacle.here/league (Emerald), /league/<ocean>, and a crew's own page and card at
// /league/<ocean>/<the game's number for the crew>. The look is docs/site/league/league.css. One small script copies the link;
// everything works without it. Nothing about a visitor is kept.
import { FEWEST, awards, crewOf, crewYear, findCrews, gameDay, leagueWeek, leagueWeeks, percent, type Standing, type Week } from "./crew-league";
import { discord } from "./bugle-view";
import { awardBoxes, moved, n0, nth, plural, short, span, tables } from "./crew-league-table";
import type { Db } from "./db";
import { esc } from "./moderation";
import { OCEANS, isOcean, type Ocean } from "./names";

const SITE = "https://barnacle.here", TOP = 5, WEEKS = 12;
const html = (title: string, about: string, address: string, body: string, more: { status?: number; card?: string | null; index?: boolean } = {}) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${more.index ? "" : '<meta name="robots" content="noindex">'}<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><link rel="canonical" href="${SITE}${esc(address)}"><meta property="og:type" content="website"><meta property="og:site_name" content="The Crew League"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="${SITE}/bugle/battle.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/league/league.css"><script src="/league/league.js" defer></script>${more.card ? `<script type="application/json" id="discord:component-embed">${more.card}</script>` : ""}</head>
<body><header class="bar"><a class="brand" href="/"><img src="/img/barnacle-icon.png" alt="" width="34" height="34">Barnacle</a><a href="/crew-league">How it works</a></header><main>${body}</main>
<footer>From the game's own public battle records, read twice a week. Nothing here comes from Barnacle's players. Would yer crew rather not be here? <a href="/contact">Tell us</a>, and it's gone.<br>A fan-made page, not from the makers of Puzzle Pirates. <a href="/privacy">Privacy</a></footer></body></html>`, { status: more.status ?? 200, headers: {
  "content-type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" } });

const oceanAddress = (o: Ocean) => (o === "Emerald" ? "/league" : `/league/${o.toLowerCase()}`);
const tabs = (now: Ocean) => `<nav class="tabs" aria-label="Oceans">${OCEANS.map((o) => `<a href="${oceanAddress(o)}"${o === now ? ' aria-current="page"' : ""}>${o}</a>`).join("")}</nav>`;
const search = (o: Ocean, said = "", value = "") => `<form class="find" action="/league/${o.toLowerCase()}" method="get"><label for="crew">Find yer crew</label><div><input id="crew" name="crew" maxlength="50" value="${esc(value)}" autocomplete="off" required><button class="btn">Find it</button></div>${said}</form>`;

function leaguePage(o: Ocean, w: Week | null, weeks: string[], find: string): Response {
  const link = (c: Standing) => `/league/${o.toLowerCase()}/${c.id}${weeks[0] === w?.week ? "" : `?week=${w!.week}`}`, address = `${oceanAddress(o)}${w && weeks[0] !== w.week ? `?week=${w.week}` : ""}`;
  const ranked = w?.crews.filter((c) => c.division).length ?? 0;
  return html(`The Crew League, ${o} Ocean`, w ? `${span(w.week)}: ${plural(ranked, "crew")}, ${plural(w.crews.reduce((n, c) => n + c.battles, 0), "battle")}. Which Puzzle Pirates crew won the most of theirs?` : "Which Puzzle Pirates crew wins the most of its battles? A new table every Monday.", address,
    `<div class="paper"><h1>The Crew League</h1>${tabs(o)}${find}${w ? `<h2>${esc(o)}, ${span(w.week)}</h2><p>Who won the most of their battles from Monday to Sunday. Crews only meet crews that fought about as much as they did.</p>${tables(w, TOP, link)}${awardBoxes(awards(w).map((a) => [a.crew.name, a.text]))}` : `<h2>The first table comes on a Monday</h2><p>We need a whole week of ${esc(o)}'s battles first, from Monday to Sunday. Barney is counting. He's asked for more fingers.</p>`}
${weeks.length > 1 ? `<h2>Week by week</h2><ul class="weeks">${weeks.map((x, i) => `<li>${x === w?.week ? `<b>${span(x)}</b>` : `<a href="${oceanAddress(o)}${i ? `?week=${x}` : ""}">${span(x)}</a>`}</li>`).join("")}</ul>` : ""}</div>`, { index: !!w && weeks[0] === w.week });
}

/** What a card can be about. The first is what it's about unless somebody picks another. */
const BRAGS = { rate: ["Win rate", (c: Standing) => [`${percent(c)}%`, "of battles won"]], battles: ["Battles", (c: Standing) => [n0(c.battles), c.battles === 1 ? "battle" : "battles"]], days: ["Days at sea", (c: Standing) => [`${c.days} of 7`, "days at sea"]] } as const;
type Brag = keyof typeof BRAGS;

/** Discord's card under a link to a crew's week (see bugle-view.ts). */
export function crewCard(o: string, w: Week, c: Standing, brag: Brag, address: string): string {
  const say = (content: string) => ({ type: 10, content }), link = (label: string, url: string) => ({ type: 2, style: 5, label, url }), of = w.crews.filter((x) => x.division === c.division).length, [, words] = moved(c);
  const facts = [brag, ...(Object.keys(BRAGS) as Brag[]).filter((b) => b !== brag)].map((b) => { const [v, l] = BRAGS[b][1](c); return `**${v}** ${l}`; });
  return JSON.stringify({ component: { type: 17, accent_color: 0xd1b82a, components: [
    { type: 9, components: [say(`-# The Crew League · ${o} · ${span(w.week)}`), say(`## ${discord(c.name)}`), say(c.division ? `**${nth(c.place)} of ${of}** ${c.division}${words ? `, ${words}` : ""}` : `${plural(c.battles, "battle")} this week`)], accessory: { type: 11, media: { url: `${SITE}/img/barnacle-icon.png` } } },
    { type: 12, items: [{ media: { url: `${SITE}/bugle/battle.png` } }] }, say(facts.join("  ·  ")), { type: 14 },
    { type: 1, components: [link("See the week", address), link("Find yer crew", `${SITE}/league/${o.toLowerCase()}`)] },
  ] } }).replace(/</g, "\\u003c");
}

async function crewPage(db: Db, o: Ocean, crew: { id: number; name: string }, asked: string | null, brag: Brag, now: number): Promise<Response> {
  const weeks = await leagueWeeks(db, o, WEEKS), w = (asked ? weeks.find((x) => x.week === asked) ?? (await leagueWeek(db, o, asked)) : weeks[0]) ?? null, c = w?.crews.find((x) => x.id === crew.id);
  const base = `/league/${o.toLowerCase()}/${crew.id}`, at = (b: Brag, week = w?.week) => `${base}?week=${week}${b === "rate" ? "" : `&brag=${b}`}`, year = gameDay(now).slice(0, 4), so = await crewYear(db, o, crew.id, year), name = c?.name ?? crew.name;
  const of = w?.crews.filter((x) => x.division === c?.division).length ?? 0, [, words] = c ? moved(c) : ["", ""], address = `${SITE}${at(brag)}`;
  const facts = c ? `<ul class="facts">${(Object.keys(BRAGS) as Brag[]).map((b) => { const [v, l] = BRAGS[b][1](c); return `<li${b === brag ? ' class="on"' : ""}><b>${v}</b>${l}</li>`; }).join("")}</ul>` : "";
  const card = !w ? "" : !c ? `<p>No battles from ${span(w.week)}. Everybody needs a rest.</p>` : `<section class="card"><p class="k">The Crew League · ${esc(o)} · ${span(w.week)}</p><h2>${esc(c.name)}</h2>${c.division ? `<p class="pl"><b>${nth(c.place)}</b><span>of ${of} ${c.division}${words ? `<br><em>${words}</em>` : ""}</span></p>` : `<p class="few">${c.battles < FEWEST ? `${plural(FEWEST - c.battles, "more battle")} and it would've had a place in the table.` : "No battle won or lost, so no place in the table."}</p>`}${facts}<img src="/bugle/battle.svg" alt="" width="1000" height="480"><p class="f">barnacle.here/league</p></section>
<section class="share"><h3>Share the card</h3><p>Brag about</p><p class="sw">${(Object.keys(BRAGS) as Brag[]).map((b) => (b === brag ? `<b aria-current="true">${BRAGS[b][0]}</b>` : `<a href="${esc(at(b))}">${BRAGS[b][0]}</a>`)).join("")}</p><label for="link">The link, for Discord or anywhere</label><div class="copy"><input id="link" readonly value="${esc(address)}"><button class="btn" id="copy" hidden>Copy the link</button></div><p class="small">Bookmark <a href="${base}">this page</a>: it always opens on the newest week.</p></section>`;
  const past = weeks.flatMap((x) => { const s = x.crews.find((y) => y.id === crew.id); return s ? [`<tr><td><a href="${esc(at("rate", x.week))}">${span(x.week)}</a></td><td>${s.division ? `${nth(s.place)}, ${s.division}` : "too few battles"}</td><td>${n0(s.battles)}</td><td>${percent(s)}%</td></tr>`] : []; });
  return html(c ? `${name}: ${c.division ? `${nth(c.place)} of ${of} ${c.division}` : plural(c.battles, "battle")}` : `${name} in the Crew League`, c ? `${o} Ocean, ${span(w!.week)}. Won ${percent(c)}% of ${plural(c.battles, "battle")}, at sea ${c.days} of 7 days.` : "A new table every Monday.", w ? at(brag) : base,
    `<div class="paper"><p><a href="${oceanAddress(o)}">The whole league</a></p>${w ? "" : `<h1>${esc(name)}</h1><p>The first table comes on a Monday, once we have a whole week of battles.</p>`}<div class="two">${c ? card : `<div><h1>${esc(name)}</h1>${card}</div>`}</div>
${so?.battles ? `<h2>${year} so far</h2><p><b>${plural(so.battles, "battle")}</b> on ${plural(so.days, "day")}, ${percent(so)}% won${so.first ? `, counted from ${short(so.first)}` : ""}.</p>` : ""}${past.length ? `<h2>Week by week</h2><div class="scroll"><table class="past"><thead><tr><th>Week</th><th>Place</th><th>Battles</th><th>Won</th></tr></thead><tbody>${past.join("")}</tbody></table></div>` : ""}</div>`,
    { card: c && w ? crewCard(o, w, c, brag, address) : null });
}

/** barnacle.here/league and everything under it. Null: not the league's address. */
export async function handleLeague(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), m = /^\/league(?:\/([a-z]+)(?:\/(\d{1,12}))?)?\/?$/i.exec(url.pathname);
  if (!m) return null;
  const name = m[1] ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : "Emerald";
  if (!isOcean(name)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const q = url.searchParams, week = /^\d{4}-\d\d-\d\d$/.test(q.get("week") ?? "") ? q.get("week") : null, asked = q.get("brag"), brag: Brag = asked === "battles" || asked === "days" ? asked : "rate", now = Math.floor(Date.now() / 1000);
  try {
    if (m[2]) {
      const crew = await crewOf(db, name, +m[2]);
      return crew ? await crewPage(db, name, crew, week, brag, now) : html("No such crew · The Crew League", "A new table every Monday.", oceanAddress(name), `<div class="paper"><h1>That crew isn't here</h1><p>Look for it by name, or <a href="${oceanAddress(name)}">see the whole league</a>.</p>${search(name)}</div>`, { status: 404 });
    }
    const looked = (q.get("crew") ?? "").replace(/\s+/g, " ").trim().slice(0, 50), found = looked ? await findCrews(db, name, looked) : [];
    if (found.length && (found.length === 1 || found[0].name.toLowerCase() === looked.toLowerCase())) return Response.redirect(`${url.origin}/league/${name.toLowerCase()}/${found[0].id}`, 302);
    const said = !looked ? "" : found.length ? `<ul class="found">${found.map((c) => `<li><a href="/league/${name.toLowerCase()}/${c.id}">${esc(c.name)}</a></li>`).join("")}</ul>` : `<p role="status">No crew called "${esc(looked)}" on ${name}. We follow the crews on the game's own fame list, so a small or new crew may not be here yet.</p>`;
    const weeks = (await db.prepare("SELECT week FROM league_weeks WHERE ocean = ? ORDER BY week DESC LIMIT ?").bind(name, WEEKS).all<{ week: string }>()).results.map((r) => r.week);
    return leaguePage(name, weeks.length ? (week && (await leagueWeek(db, name, week))) || (await leagueWeek(db, name, weeks[0])) : null, weeks, search(name, said, looked));
  } catch (err) {
    console.warn("Crew League page:", err instanceof Error ? err.message : err); // migration 0021 not run yet
    return leaguePage(name, null, [], "");
  }
}
