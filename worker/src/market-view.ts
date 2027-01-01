// barnacle.here/market (Emerald), /market/<ocean>: what got dearer or cheaper in a week. /market/<ocean>/<good>: its price on each
// island and day by day. `?at=` is a day, `?side=sell` shows who pays most. Everything works without scripts; market.js lets ye drag
// along the line. The look is league.css plus docs/site/market/market.css. Nothing about a visitor is kept.
import { dayOf } from "./bugle-market";
import { n0 } from "./crew-league-table";
import type { Db } from "./db";
import { copyLink, leagueAddress, leagueHtml, oceanTop } from "./league-shell";
import { daysOf, goodsBetween, historyOf, islesOn, movesOf, near, slugOf, type IsleDay, type IslePrice, type Move } from "./market";
import { daysLine, harbor, seaChart, shortIsle, sparkLine } from "./market-art";
import { esc } from "./moderation";
import { OCEANS, isOcean, type Ocean } from "./names";

const SIDES = [["buy", "Where to buy"], ["sell", "Where to sell"]] as const;
type Side = (typeof SIDES)[number][0];
const TOP = 5, LISTED = 6;
const say = (day: string, how: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" }) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...how, timeZone: "UTC" });
const short = (day: string) => say(day, { month: "short", day: "numeric" });
const goodAddress = (o: Ocean, item: string) => `/market/${o.toLowerCase()}/${slugOf(item)}`;
const query = (o: Record<string, string | null>) => { const q = Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join("&"); return q ? `?${q}` : ""; };
const page = (ocean: Ocean, title: string, about: string, address: string, body: string, more: { status?: number; index?: boolean } = {}) => leagueHtml({ league: "market", ocean, title, about, address, body, ...more });

const finder = (o: Ocean, names: string[], value = "") => `<form class="srch" action="/market/${o.toLowerCase()}" method="get" role="search"><input name="good" maxlength="40" value="${esc(value)}" list="goods" autocomplete="off" required aria-label="Find a good" placeholder="Find a good"><button aria-label="Find it"><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M12.5 12.5l5.5 5.5"/></svg></button></form><datalist id="goods">${names.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>`;
const step = (to: string | null, words: string, next = false) => (to ? `<a class="step${next ? " nx" : ""}" href="${esc(to)}" aria-label="${words}"></a>` : `<span class="step${next ? " nx" : ""}"></span>`);

async function oceanPage(db: Db, o: Ocean, asked: string | null, looked: string): Promise<Response> {
  const days = await daysOf(db, o), base = leagueAddress("market", o), newest = days[days.length - 1];
  const title = `${o} Ocean market: what got dearer and cheaper`, about = "Prices from the game's public market list, kept day by day: what moved this week, and what each thing costs on every island.";
  if (!newest) return page(o, title, about, base, `${oceanTop("market", o, OCEANS)}<h2>The first prices come tomorrow</h2><p>We look at each ocean's market once a day.</p>`);
  const at = asked && days.includes(asked) ? asked : newest, from = near(days, at, -7), rows = await goodsBetween(db, o, from ?? at, at), names = Object.keys(rows[rows.length - 1].goods).sort();
  let said = "";
  if (looked) {
    const key = slugOf(looked), all = names.filter((n) => slugOf(n).includes(key) && key.replace(/-/g, "")), exact = all.find((n) => slugOf(n) === key) ?? (all.length === 1 ? all[0] : undefined);
    if (exact) return new Response(null, { status: 302, headers: { Location: goodAddress(o, exact) } });
    said = all.length ? `<ul class="found">${all.slice(0, 40).map((n) => `<li><a href="${goodAddress(o, n)}">${esc(n)}</a></li>`).join("")}</ul>` : `<p role="status">Nothing called "${esc(looked)}" on the market list. It has goods like wood, cloth and paint, not ships or swords.</p>`;
  }
  const top = `${oceanTop("market", o, OCEANS, finder(o, names, looked))}${said}`, link = (item: string) => `${goodAddress(o, item)}${query({ at: at === newest ? null : at })}`;
  if (!from) return page(o, title, about, base, `${top}<h2>${say(at)}</h2><p>This is the first day we have. What moved shows from tomorrow. <a href="${goodAddress(o, "Wood")}">Look at wood</a> in the meantime.</p>`);
  const { moves, others } = movesOf(o, rows), later = at === newest ? null : near(days, at, 7), week = (d: string | null) => (d ? `${base}${query({ at: d === newest ? null : d })}` : null);
  const box = (t: string, what: string, L: Move[]) => `<div><h3>${t}</h3><small>${what}</small>${L.length ? `<table><tbody>${L.slice(0, LISTED).map((m) => `<tr><td><a href="${esc(link(m.item))}">${esc(m.item)}</a><small>${n0(m.was)} to ${n0(m.now)} PoE</small></td><td class="c">${sparkLine(m.line)}</td><td class="n">${m.pct}%</td></tr>`).join("")}</tbody></table>` : "<p>Nothing this time.</p>"}</div>`;
  const ups = moves.filter((m) => m.up), downs = moves.filter((m) => !m.up), first = moves[0];
  return page(o, title, first ? `${say(from)} to ${say(at)}: ${first.item.toLowerCase()} went ${first.up ? "up" : "down"} ${first.pct}%. ${about}` : about, week(at)!, `${top}<div class="when">${step(near(days, from, -7) ? week(from) : null, "Earlier")}<h2>${say(from)} to ${say(at)}</h2>${step(week(later), "Later", true)}<p>${moves.length ? `The other ${n0(others)} goods barely moved` : `All ${n0(others)} goods stayed put`}</p></div>
<div class="sea scene">${harbor(moves, link, false)}${harbor(moves, link, true)}</div>
<div class="pair">${box("Up with the gulls", "What got dearer on the whole ocean", ups)}${box("Down with the anchors", "What got cheaper on the whole ocean", downs)}</div>`, { index: at === newest });
}

const change = (r: IslePrice, since: string | null) => { if (!since) return ""; if (r.was === null) return '<span class="eq">new</span>'; const p = Math.round((r.price / r.was - 1) * 100); return p ? `<span aria-hidden="true">${p > 0 ? "▲" : "▼"}</span><span class="sr">${p > 0 ? "up" : "down"}</span> ${n0(Math.abs(p))}%` : '<span class="eq">same</span>'; };
function list(title: string, what: string, L: IslePrice[], since: string | null, none: string): string {
  const row = (r: IslePrice) => `<tr><td>${esc(shortIsle(r.isle))}</td><td class="c">${change(r, since)}</td><td class="n">${n0(r.price)}</td></tr>`, rest = L.slice(TOP);
  return `<div><h3>${title}</h3><small>${what}${since && L.length ? `, and the change since ${say(since)}` : ""}</small>${L.length ? `<table><tbody>${L.slice(0, TOP).map(row).join("")}</tbody></table>${rest.length ? `<details><summary>${rest.length === 1 ? "One more island" : `${rest.length} more islands`}</summary><table><tbody>${rest.map(row).join("")}</tbody></table></details>` : ""}` : `<p>${none}</p>`}</div>`;
}
/** "Shoppes sell it from 19 PoE at Greenwich, and pay up to 28 PoE at Wissahickon." */
function inShort(d: IsleDay | null, today: boolean): string {
  if (!d) return "";
  const s = d.sells[0], b = d.pays[0], big = (r: IslePrice) => `<b>${n0(r.price)} PoE</b> at ${esc(shortIsle(r.isle))}`, when = today ? "" : `On ${say(d.day)}, `, cap = (t: string) => (today ? t.charAt(0).toUpperCase() + t.slice(1) : t);
  if (!s && !b) return `${when}${cap(`nobody ${today ? "sells it or wants" : "sold it or wanted"} it.`)}`;
  return `${when}${s ? cap(`shoppes ${today ? "sell" : "sold"} it from ${big(s)}`) : cap(`nobody ${today ? "sells" : "sold"} it`)}${b ? `${s ? ", and" : ", but shoppes"} ${today ? "pay" : "paid"} up to ${big(b)}` : `, and nobody ${today ? "is" : "was"} buying`}.`;
}

async function goodPage(db: Db, o: Ocean, item: string, names: string[], asked: string | null, side: Side): Promise<Response> {
  const points = await historyOf(db, o, item), newest = points[points.length - 1]?.day, base = goodAddress(o, item), days = points.map((p) => p.day);
  const menu = (now: string, L: [string, string][], words: string, cls = "") => `<details class="pick${cls}"><summary>${now}<span class="sr">. ${words}</span></summary><nav class="menu" aria-label="${words}">${L.map(([n, to]) => `<a href="${esc(to)}"${to.split("?")[0] === base ? ' aria-current="page"' : ""}>${esc(n)}</a>`).join("")}</nav></details>`;
  const head = `<p class="back"><a href="${leagueAddress("market", o)}">What moved on ${o}</a></p><div class="top"><div class="good">${menu(`<h1>${esc(item)}</h1>`, names.map((n) => [n, goodAddress(o, n)]), "Pick another good", " long")}${menu(`on ${o}`, OCEANS.map((x) => [x, goodAddress(x, item)]), "Pick another ocean")}</div>${finder(o, names)}</div>`;
  if (!newest) return page(o, `${item} on ${o}`, "Nobody has sold any since we started looking.", base, `${head}<p class="say">Nobody has sold any since we started looking.</p>`);
  const at = asked && days.includes(asked) ? asked : newest, d = await islesOn(db, o, item, at), i = days.indexOf(at), today = at === newest, now = points[i], first = points[0];
  const to = (day: string | undefined, s: Side = side) => (day ? `${base}${query({ at: day === newest ? null : day, side: s === "sell" ? s : null })}` : null), L = d ? (side === "sell" ? d.pays : d.sells) : [];
  const usual = points.length > 1 ? (first.price === points[points.length - 1].price ? `Its usual price is ${n0(first.price)}, the same as on ${say(first.day)}.` : `Its usual price went from ${n0(first.price)} to ${n0(points[points.length - 1].price)} since ${say(first.day)}.`) : "";
  const s = d?.sells[0], b = d?.pays[0], about = [s && `from ${n0(s.price)} PoE at ${shortIsle(s.isle)}`, b && `shoppes pay up to ${n0(b.price)} at ${shortIsle(b.isle)}`].filter(Boolean).join(", ");
  return page(o, `${item} on ${o}${s ? `: from ${n0(s.price)} PoE` : ""}`, `${about ? `${say(at)}: ${about}. ` : ""}See its price on every island, day by day.`, to(at)!, `${head}<p class="say" id="say">${inShort(d, today)} ${today ? usual : ""}</p>
<div class="sea"><div id="map"><div class="hd"><nav class="per" aria-label="Buy or sell">${SIDES.map(([k, t]) => `<a href="${esc(to(at, k)!)}"${k === side ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav><div class="day">${step(to(days[i - 1]), "The day before")}<h2>${say(at, { weekday: "long", month: "long", day: "numeric" })}</h2>${step(to(days[i + 1]), "The day after", true)}</div></div>${d ? (L.length ? `${seaChart(o, L, false)}${seaChart(o, L, true)}` : `<p class="none">${side === "sell" ? "Nobody was buying" : "Nobody was selling"} any that day.</p>`) : `<p class="none">We kept only the whole ocean's price that day, not each island's.</p>`}</div>
<p class="tip">The usual price on the whole ocean: <b id="usual">${n0(now.price)} PoE</b></p><div class="drag" data-days="${esc(JSON.stringify(points.map((p) => [p.day, `${n0(p.price)} PoE`, say(p.day)])))}" data-newest="${newest}">${daysLine(points, at, false, short)}${daysLine(points, at, true, short)}${points.length > 1 ? '<input type="range" id="days" hidden aria-label="The day">' : ""}</div>${points.length > 1 ? '<p class="tip" id="how" hidden>Drag along the line, and the map shows that day.</p>' : ""}</div>
<div class="pair" id="lists">${d ? `${list("Cheapest to buy", "What shoppes ask", d.sells, d.since, "Nobody was selling.")}${list("Best paid", "What shoppes pay ye", d.pays, d.since, "Nobody was buying.")}` : ""}</div>
<div class="look">${copyLink(`https://barnacle.here${base}`)}</div>`, { index: today && side === "buy" });
}

/** barnacle.here/market and everything under it, except its look and pictures. Null: not the market's address. */
export async function handleMarket(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), m = /^\/market(?:\/([a-z]+)(?:\/([a-z-]{2,40}))?)?\/?$/i.exec(url.pathname);
  if (!m) return null;
  const name = m[1] ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : "Emerald";
  if (!isOcean(name)) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const q = url.searchParams, asked = /^\d{4}-\d\d-\d\d$/.test(q.get("at") ?? "") && q.get("at")! <= dayOf(Date.now() / 1000) ? q.get("at") : null, back = leagueAddress("market", name);
  try {
    if (!m[2]) return await oceanPage(db, name, asked, (q.get("good") ?? "").replace(/\s+/g, " ").trim().slice(0, 40));
    const newest = (await daysOf(db, name)).pop(), names = newest ? Object.keys((await goodsBetween(db, name, newest, newest))[0].goods).sort() : [], item = names.find((n) => slugOf(n) === m[2].toLowerCase());
    return item ? await goodPage(db, name, item, names, asked, q.get("side") === "sell" ? "sell" : "buy") : page(name, "No such good · Market", "What things cost on every island.", back, `<h1>That isn't on the list</h1><p>Look for it by name, or <a href="${back}">see what moved on ${name}</a>.</p>${finder(name, names)}`, { status: 404 });
  } catch (err) {
    console.warn("Market page:", err instanceof Error ? err.message : err); // migration 0019 or 0024 not run yet
    return page(name, "Market", "What things cost on every island.", back, "<h1>The market is closed for a moment</h1><p>Try again in a few minutes.</p>", { status: 503 });
  }
}
