// 1.8: the pages of The Barnacle Bugle. No scripts (Discord's card is only data in the page's head) and no inline styles:
// the look is docs/site/bugle/bugle.css, and the pictures are made by scripts/build-help.mjs.
import { isRandom, whereOf } from "./bugle-market";
import { isNamed, named, type Issue, type Stop } from "./bugle-press";
import type { SectionId } from "./bugle-edition";
import type { Note } from "./bugle-leagues";
import type { MarketBoard } from "./bugle-market";
import { slugOf } from "./market";
import { OCEANS } from "./names";
import { awardBoxes, tables } from "./crew-league-table";
import { esc } from "./moderation";

const ic = (k: string) => `<span class="i i-${esc(k)}"></span>`;
const rope = '<div class="rope"></div>';

/** Every battle and expedition, in order, on a treasure map `w` wide with `most` in a row. */
export function map(stops: Stop[], w: number, most: number, cls: string, label: string): string {
  const c = Math.min(most, stops.length), row = 150, h = Math.ceil(stops.length / c) * row + 16, cw = w / c, n1 = (x: number) => Math.round(x * 10) / 10;
  const at = stops.map((_, i) => { const y = Math.floor(i / c), x = i % c; return [n1((y % 2 ? c - 1 - x : x) * cw + cw / 2), y * row + 48 + (x % 2 ? 16 : 0)] as const; });
  let d = `M${at[0]}`;
  for (let i = 1; i < at.length; i++) {
    const [a, b] = at[i - 1], [x, y] = at[i];
    d += Math.abs(y - b) > 60 ? `C${n1(a + (a > w / 2 ? 1 : -1) * cw * 0.42)} ${b + 20} ${n1(x + (x > w / 2 ? 1 : -1) * cw * 0.42)} ${y - 20} ${x} ${y}` : `Q${n1((a + x) / 2)} ${(b + y) / 2 - 26} ${x} ${y}`;
  }
  const marks = stops.map((s, i) => {
    const [x, y] = at[i];
    const m = s.k === "top" ? `<circle cx="${x}" cy="${y}" r="26" fill="#e9e8d4"/><path d="M${x - 17} ${y - 17}l34 34m0-34l-34 34" stroke="#9a2f1f" stroke-width="10" stroke-linecap="round"/>`
      : s.k === "lost" ? `<circle cx="${x}" cy="${y}" r="21" fill="#1b3d4f" stroke="#3a2f0c" stroke-width="2"/><image href="/bugle/i-skull.svg" x="${x - 16}" y="${y - 16}" width="32" height="32"/>`
      : s.k === "ex" ? `<path d="M${x} ${y - 25}l7 17h18l-14 12 6 19-17-11-17 11 6-19-14-12h18z" fill="#f0d64a" stroke="#3a2f0c" stroke-width="3" stroke-linejoin="round"/>`
      : `<circle cx="${x}" cy="${y}" r="9" fill="#d1b82a" stroke="#3a2f0c" stroke-width="2"/>`;
    return `${m}<text class="t" x="${x}" y="${y + 42}">${esc(s.a)}</text><text class="t" x="${x}" y="${y + 59}">${esc(s.b)}</text><text class="p${s.k === "top" ? " x" : ""}" x="${x}" y="${y + 79}">${esc(s.v)}</text>`;
  }).join("");
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><path d="M0 0h${n1(w * 0.3)}q-20 34-60 26-24 40-70 22-20 20-${n1(Math.max(0, w * 0.3 - 130))} 12z" fill="#c4c7ac"/><path d="${d}" fill="none" stroke="#9a2f1f" stroke-width="3" stroke-dasharray="9 8"/>${marks}</svg>`;
}

/** The issue's numbers, without those of a section that's left out. */
const numbers = (o: Issue) => o.edition?.special ? o.nums : o.nums.filter(([, l]) => !(o.edition?.skip?.includes("blockades") && /^(blockade|island)/.test(l)) && !(o.edition?.skip?.includes("league") && l === "battles in the league"));

const poe = (n: number) => n.toLocaleString("en-US");
/** What everyday goods cost. */
const board = (b: MarketBoard, good: (item: string) => string) => `<table class="board"><caption>What a ship needs, in PoE</caption><thead><tr><th>Goods</th><th>Usual price</th><th>${b.since ? `Since ${esc(b.since)}` : ""}</th><th>Cheapest at</th></tr></thead><tbody>${b.rows.map((r) => {
  const pct = r.was ? Math.round((r.price / r.was - 1) * 100) : 0;
  return `<tr><th scope="row">${good(r.item)}</th><td>${poe(r.price)}</td><td>${!r.was ? "" : pct ? `<span class="${pct > 0 ? "up" : "down"}">${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}%</span>` : "same"}</td><td>${r.at ? `${esc(r.at)}, ${poe(r.low)}` : ""}</td></tr>`;
}).join("")}</tbody></table>`;

/** Words as Discord shows them: no formatting, mentions or links of their own. */
export const discord = (s: string) => s.replace(/[\\`*_~|<>[\]()#@:-]/g, "\\$&");
/** Discord's limit for the card, counted as the bytes on the page. */
export const CARD_BYTES = 3000;
/** The card Discord shows under a link to the issue: https://docs.discord.com/developers/link-previews/component-embeds. One
 *  thing it doesn't know and there's no card at all. Null: too long, and then Discord uses the page's og: tags. */
export function discordCard(o: Issue, address: string, hidden: ReadonlySet<string>): string | null {
  const t = (s: string) => discord(named(s, hidden)), say = (content: string) => ({ type: 10, content }), line = { type: 14 };
  const link = (label: string, url: string) => ({ type: 2, style: 5, label, url });
  const nums = o.legend === "blank" ? [] : numbers(o).slice(0, 3).map(([v, l]) => `**${discord(v)}** ${discord(l.replace(/ that counted$/, ""))}`);
  const card = { component: { type: 17, accent_color: 0xd1b82a, components: [
    { type: 9, components: [say(`-# ${t(o.title)} · ${t(o.ocean)} ${o.edition ? "edition" : "Ocean"} · ${discord(o.date.replace(/^\w+day, /, ""))}`), say(`## ${t(o.head)}`), ...(o.sub ? [say(t(o.sub))] : [])], accessory: { type: 11, media: { url: "https://barnacle.here/img/barnacle-icon.png" } } },
    { type: 12, items: [{ media: { url: `https://barnacle.here/bugle/${o.scene}.png` } }] },
    ...(nums.length ? [say(nums.join("  ·  "))] : []),
    line,
    { type: 1, components: [link("Read the Bugle", address), link("Get Barnacle free", "https://barnacle.here/download")] },
  ] } };
  const text = JSON.stringify(card).replace(/</g, "\\u003c"); // nothing in it can end the page's script tag
  return new TextEncoder().encode(text).length > CARD_BYTES ? null : text;
}

export function issuePage(o: Issue, code: string, hidden: ReadonlySet<string>, captainPage: string | null): string {
  const t = (s: string) => esc(named(s, hidden)), few = o.legend === "blank" || o.legend === "thanks", wanted = o.wanted.filter(([, n]) => !isNamed(n, hidden));
  const ed = o.edition, on = (s: SectionId) => !ed?.skip?.includes(s), nums = numbers(o);
  const captains = ed?.captains.filter((c) => !isNamed(c.name, hidden)) ?? [], jobs = ed?.jobs.filter((j) => !isNamed(j.name, hidden)) ?? [];
  const maps = (label: string) => `<div class="map">${map(o.stops, 900, 5, "wide", label)}${map(o.stops, 340, 3, "tall", label)}</div>`;
  // The market page of this ocean, on the day of this paper's prices. Papers from before that page have no day
  const asked = ed?.market?.day && (OCEANS as readonly string[]).includes(o.ocean) ? `/market/${o.ocean.toLowerCase()}?at=${esc(ed.market.day)}` : "";
  const good = (item: string) => (asked ? `<a href="${asked.replace("?", `/${slugOf(item)}?`)}">${esc(item)}</a>` : esc(item));
  const goods = (ed?.market?.list ?? []).filter((m) => !isRandom(m.item)); // papers from before that rule still hold some
  const quote = `<blockquote>"${t(o.quote)}"<small>Barney, speaking from the hull</small></blockquote>`;
  const section = (icon: string, title: string, inside: string) => `${rope}<section><h3>${ic(icon)}${esc(title)}</h3>${inside}</section>`;
  const pieces = (list: Note[] | undefined) => list?.length ? `<ul class="exp isles">${list.map((n) => `<li><div><b>${esc(n.head)}</b><p class="fact">${esc(n.fact)}</p><p>${esc(n.text)}</p></div></li>`).join("")}</ul>` : "";
  const more = (words: string) => `<p class="small">${words}</p>`;
  const page = [
    `<header><h1>${esc(o.title)}</h1><p class="tag">${t(o.tag)}</p><p class="date"><span>${esc(o.ocean)} ${ed ? "edition" : "Ocean"}</span><span>${esc(o.date)}</span><span>Price: ${t(o.price)}</span></p></header>`,
    `<div class="lead">${o.legend ? '<b class="seal">Legendary issue</b>' : ""}<h2>${t(o.head)}</h2>${o.sub ? `<p>${t(o.sub)}</p>` : ""}</div>`,
    `<figure><img class="pic" src="/bugle/${esc(o.scene)}.svg" alt="" width="1000" height="480"><figcaption>${t(o.caption)}</figcaption></figure>`,
    `<dl class="nums n${nums.length}">${nums.map(([v, l]) => `<div><dd>${o.legend === "blank" ? "?" : esc(v)}</dd><dt>${esc(l)}</dt></div>`).join("")}</dl>`,
    ed?.league && on("league") && section("star", "The Crew League", `<p>${t(ed.league.intro)}</p>${tables(ed.league, 3)}${awardBoxes(ed.league.awards)}<p class="small"><a href="${esc(ed.league.address)}">See the whole league</a>, and find yer own crew. From the game's public battle records, Monday to Sunday.</p>`),
    !ed?.league && !!ed?.crewNotes?.length && on("league") && section("star", "More from the Crew League", `${pieces(ed.crewNotes)}${more(`From last week's battles, Monday to Sunday. <a href="/league${o.ocean === "Emerald" ? "" : `/${esc(o.ocean.toLowerCase())}`}">See the whole league</a>.`)}`),
    o.stop && `<aside class="stop${o.stop.rare ? " file" : ""}"><b>${esc(o.stop.label)}</b><h3>${t(o.stop.head)}</h3><p>${t(o.stop.text)}</p></aside>`,
    !on("story") ? !!ed?.note && section("scroll", "From the editor", `<p class="note">${esc(ed.note)}</p>`) : section("swords", o.legend ? "The whole story" : named(o.storyhead, hidden), `${ed?.note ? `<p class="note"><b>From the editor:</b> ${esc(ed.note)}</p>` : ""}<div class="story${o.legend ? " one" : ""}">${o.story.map((p, i) => `<p>${t(p)}</p>${i === Math.min(1, o.story.length - 1) && !o.legend ? quote : ""}`).join("")}</div>`),
    o.ex.length && !o.legend && section("compass", ed?.release ? "Also new aboard" : "Off the chart", `<ul class="exp">${o.ex.map((e) => `<li>${ic(e.icon)}<div><b>${esc(e.label)}</b><p>${t(e.story)}</p></div></li>`).join("")}</ul>`),
    !few && wanted.length && section("skull", "Most wanted aboard", `<ul class="wanted">${wanted.map(([i, n, s]) => `<li><h4>Wanted</h4><div class="pic">${ic(i)}</div><b>${t(n)}</b>${t(s)}</li>`).join("")}</ul>`),
    !few && o.haul.length && section("chest", "What came up from the deep", `<ul class="haul">${o.haul.map(([l, v]) => `<li>${ic("chest")}<strong>${esc(v)}</strong>${esc(l)}</li>`).join("")}</ul>`),
    !few && o.stops.length && (o.scene === "kraken"
      ? section("kraken", "Into the lair and back", `<p>What the crew brought back from each entry. X marks the best one.</p>${maps("Map of the entries into the kraken's lair")}`)
      : section("compass", "Where the booty came from", `<p>${o.stops.some((s) => s.k === "top") ? "PoE per pirate from each battle, in order. X marks the richest" : "Every battle, in order"}${o.ex.length ? ", stars mark expeditions" : ""}.</p>${maps("Treasure map of the battles and expeditions")}`)),
    o.blockades && on("blockades") && section("anchor", "The weekend's blockades", `<p>${t(o.blockades.intro)}</p><ul class="exp isles">${o.blockades.list.map(([i, x]) => `<li><div><b>${t(i)}</b><p>${t(x)}</p></div></li>`).join("")}</ul>${ed?.flagNotes?.length ? `<h4 class="sub">From the Blockade League</h4>${pieces(ed.flagNotes)}${more(`<a href="${esc(ed.flagAddress ?? "/league/blockades")}">See the whole league</a>, and find yer own flag.`)}` : ""}`),
    !o.blockades && !!ed?.flagNotes?.length && on("blockades") && section("anchor", "More from the Blockade League", `${pieces(ed.flagNotes)}${more(`<a href="${esc(ed.flagAddress ?? "/league/blockades")}">See the whole league</a>, and find yer own flag.`)}`),
    ...(ed ? [
      captains.length && on("captains") && section("pirate", "Captains in the news", `<p>${t(ed.captainIntro)}</p><ul class="exp isles">${captains.map((c) => `<li><div><b><a href="/${esc(c.address)}">${t(c.name)}</a></b><p>${t(c.text)}</p></div></li>`).join("")}</ul>`),
      (!!goods.length || !!ed.market?.board) && on("market") && section("chest", "At the market", `<p>${t(ed.market!.intro)}</p>${ed.market!.board ? board(ed.market!.board, good) : ""}${goods.length ? `<ul class="exp isles">${goods.map((m) => `<li><div><b>${m.way ? `<span class="${m.way}">${m.way === "up" ? "▲" : "▼"}</span> ` : ""}${good(m.item)}</b><p class="fact">${whereOf(m.fact)}: ${esc(m.fact[0].toLowerCase() + m.fact.slice(1))}</p><p>${t(m.text)}</p></div></li>`).join("")}</ul>` : ""}<p class="small">${esc(ed.market!.small)}${asked ? ` <a href="${asked}">See every price, day by day</a>, or press one of the goods.` : ""}</p>`),
      !!ed.world.length && on("world") && section("compass", "News from everywhere", `<ul class="exp">${ed.world.map(([h, x]) => `<li><div><b>${t(h)}</b><p>${t(x)}</p></div></li>`).join("")}</ul>`),
      jobs.length && on("jobs") && section("coin", "Help wanted", `<p>${t(ed.jobIntro)}</p><ul class="exp isles">${jobs.map((j) => `<li><div><b>${esc(j.shoppe)}</b><p>${esc(j.where)}${j.where ? ". " : ""}${t(j.text)}</p><p>Send a /tell to <a href="/${esc(j.address)}">${t(j.name)}</a>.</p></div></li>`).join("")}</ul>`),
      on("ads") && section("star", "Paid for with coffee", `<ul class="exp ads">${ed.ads.map(([h, x]) => `<li><div><b>${t(h)}</b><p>${t(x)}</p></div></li>`).join("")}</ul>`),
    ] : []),
    !few && !!o.notices.length && on("notices") && section("scroll", "Notices from the galley", `<ul class="scraps">${o.notices.filter(([, x]) => x).map(([h, x]) => `<li><b>${t(h)}</b>${t(x)}</li>`).join("")}</ul>`),
    `<section class="get"><img src="/img/pirate/coin.svg" alt="" width="120" height="112"><div><h3>${ed ? esc(ed.cta) : "Get yer own ship in the news"}</h3><p>${t(ed ? ed.how : o.closing)}</p><a class="btn" href="/download">Get Barnacle free</a></div></section>`,
  ].filter(Boolean).join("\n");
  return `<main class="w sheet"><span class="nail"></span><article class="paper${o.legend ? " legend" : ""}">${page}</article></main>
<footer class="foot">${ed ? `<p><a href="/bugle/papers">All the papers</a> · <a href="/bugle/get">Get each new one</a></p>` : ""}${captainPage ? `<p><a href="${esc(captainPage)}">${t(o.captain)}'s pirate page</a></p>` : ""}<p>Yer name's in it and ye'd rather it wasn't? <a href="/bugle/${esc(code)}/names">Take it off</a>. ${ed ? "This paper stays afloat for a year" : "Every issue sinks after 30 days"}.</p><p>Jokes by Barney, a barnacle who works for <a href="https://buymeacoffee.com/barnacledev" rel="noopener">coffee</a>. A fan-made page, not from the makers of Puzzle Pirates. <a href="/privacy">Privacy</a></p></footer>`;
}

/** The small pages: taking a name off, and no issue here. */
export const notePage = (title: string, inside: string) => `<main class="w sheet"><article class="paper small-paper"><h1>${esc(title)}</h1>${inside}</article></main>`;
export const namesForm = (code: string, note = "") => notePage("Take a name off this issue", `${note ? `<p><b>${esc(note)}</b></p>` : ""}<p>Write yer pirate's name. On this issue ye'll be "a shy pirate" from now on, and Barney won't ask why.</p>
<form method="post" action="/bugle/${esc(code)}/names"><label for="name">Pirate's name</label><input id="name" name="name" maxlength="40" autocomplete="off" required><button class="btn">Take it off</button></form>
<p>Want to stay out of every issue? <a href="/contact">Tell us</a>, and we'll never print that name again.</p><p><a href="/bugle/${esc(code)}">Back to the paper</a></p>`);
