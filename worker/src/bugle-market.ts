// 1.8: market news in the Bugle's ocean edition: what got dearer, what got cheaper, and other true things about prices. The
// game's public market list (every offer of every shoppe) is read once a day for each ocean, from the Worker's timer. Only
// sums are kept: for each commodity its usual low price, how many shoppes sell it, and the newest day's cheapest and dearest
// island. Never a shoppe's name. The admin's button that stops the market alerts (phone.ts) stops this too.
import type { Db } from "./db";
import { MARKET as M } from "./bugle-market-jokes";
import { n0, shuffled, type Desk } from "./bugle-press";
import { keepIsles } from "./market-isles";
import { OCEANS } from "./names";

/** `goods`: the usual low price, and how many shoppes sell it. `places`: cheapest island, its price, dearest island, its price. */
export interface MarketDay { day: string; goods: Record<string, [low: number, shops: number]>; places: Record<string, [string, number, string, number]> }
export interface MarketBlock { intro: string; list: { way: "up" | "down" | ""; item: string; fact: string; text: string }[]; small: string; day?: string; board?: MarketBoard }
/** What everyday goods cost, like the back page of a real paper. `was`: about a week ago. `at`: the cheapest island. */
export interface MarketBoard { since: string; rows: { item: string; price: number; was: number; at: string; low: number }[] }
/** What an earlier paper told about the market. `day`: the day of its prices. */
export interface Told { day: string; list: { way: string; item: string }[] }

const HEAD = "island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity";
const DAY = 86_400, KEPT_DAYS = 400, PATIENCE = 25_000, MOST_TRIES = 3, FROM_HOUR = 10;
const CHEAPEST = 9; // the usual low price is the middle one of these, so one shoppe's joke price moves nothing
const ENOUGH = 15; // shoppes selling it, before a price counts as news
/** Gems and fruit turn up at random, so their prices are never news (Daniel's rule, for every edition). Their dyes, cloths and paints are. */
export const isRandom = (item: string) => /( gems|^(diamonds|emeralds|moonstones|opals|pearls|rubies|sapphires|bananas|carambolas|coconuts|durians|limes|mangoe?s|passion fruit|pineapples|pomegranates|rambutans?))$/i.test(item);
/** What a ship uses up, in the order of the board. Never gems or fruit. */
const STAPLES = ["Swill", "Grog", "Fine rum", "Small cannon balls", "Medium cannon balls", "Large cannon balls", "Wood", "Iron", "Hemp", "Sugar cane", "Kraken's blood"];
/** What a line in the column is about: only the gap between two islands is about islands, all the others count every shoppe of the ocean. */
export const whereOf = (fact: string) => (/^From [\d,]+ PoE at /.test(fact) ? "Two islands" : "Whole ocean");
export const dayOf = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
const clean = (v: string) => v.replace(/[^A-Za-z' -]/g, "").trim().slice(0, 40);

/** The day's prices from the list. Null: this isn't the list. A name with a comma stands in quotes, and only the shoppe's can. */
export function marketDay(text: string, day: string): MarketDay | null {
  if (!text.startsWith(HEAD) || text.length < 5_000) return null;
  const all = new Map<string, { prices: number[]; isles: Map<string, [low: number, shops: number]> }>();
  for (let at = text.indexOf("\n") + 1, end = 0; at < text.length; at = end + 1) {
    end = text.indexOf("\n", at); if (end < 0) end = text.length;
    const a = text.indexOf(",", at), b = text.indexOf(",", a + 1), z = text.lastIndexOf(",", end - 1), y = text.lastIndexOf(",", z - 1);
    if (a < 0 || b < 0 || b > end || y <= b) continue;
    const item = text.slice(a + 1, b), price = +text.slice(y + 1, z), quantity = +text.slice(z + 1, end);
    let g = all.get(item);
    if (!g) all.set(item, (g = { prices: [], isles: new Map() })); // also what nobody sells today
    if (!(price > 0) || !(quantity > 0)) continue;
    g.prices.push(price);
    const island = text.slice(at, a), was = g.isles.get(island);
    if (was) { was[1]++; if (price < was[0]) was[0] = price; } else g.isles.set(island, [price, 1]);
  }
  const out: MarketDay = { day, goods: {}, places: {} };
  for (const [name, { prices, isles }] of all) {
    const item = clean(name);
    if (!item) continue;
    const low = prices.sort((p, q) => p - q).slice(0, CHEAPEST);
    out.goods[item] = [low[low.length >> 1] ?? 0, prices.length];
    const by = [...isles].filter(([, [, shops]]) => shops > 2).sort((p, q) => p[1][0] - q[1][0]);
    if (by.length > 1) out.places[item] = [clean(by[0][0]), by[0][1][0], clean(by[by.length - 1][0]), by[by.length - 1][1][0]];
  }
  return Object.keys(out.goods).length > 20 ? out : null;
}

/** From the Worker's timer, every five minutes: one ocean at a time, until each has today's prices. At most three tries a day, an hour apart. */
export async function marketLook(db: Db, now: number): Promise<void> {
  const at = new Date(now * 1000), minute = at.getUTCMinutes();
  if (at.getUTCHours() < FROM_HOUR || minute % 15 >= 5) return;
  const ocean = OCEANS[Math.floor(minute / 15)], day = dayOf(now);
  try {
    const had = await db.prepare("SELECT tries, goods FROM market_days WHERE ocean = ? AND day = ?").bind(ocean, day).first<{ tries: number; goods: string }>();
    if (had?.goods || (had?.tries ?? 0) >= MOST_TRIES || (await db.prepare("SELECT 1 AS x FROM phone_market WHERE ocean = '*'").first())) return;
    // Noted before asking, so a look that the server cuts off counts too
    await db.prepare("INSERT INTO market_days (ocean, day) VALUES (?, ?) ON CONFLICT (ocean, day) DO UPDATE SET tries = tries + 1").bind(ocean, day).run();
    const res = await fetch(`https://${ocean.toLowerCase()}.puzzlepirates.com/yoweb/econ/buysell.wm`, { headers: { "User-Agent": "Barnacle/1 (helper app for Puzzle Pirates; market news, one look a day)" }, signal: AbortSignal.timeout(PATIENCE) }).catch(() => null);
    const text = res?.ok ? await res.text() : "", got = marketDay(text, day);
    if (!got) return;
    await db.batch([
      db.prepare("UPDATE market_days SET goods = ?, places = ? WHERE ocean = ? AND day = ?").bind(JSON.stringify(got.goods), JSON.stringify(got.places), ocean, day),
      db.prepare("UPDATE market_days SET places = '' WHERE ocean = ? AND day < ?").bind(ocean, day),
      db.prepare("DELETE FROM market_days WHERE day < ?").bind(dayOf(now - KEPT_DAYS * DAY)),
    ]);
    await keepIsles(db, ocean, day, dayOf(now - KEPT_DAYS * DAY), text);
  } catch (err) { console.warn("Market look:", err instanceof Error ? err.message : err); } // migration 0019 not run yet
}

/** The days kept for an ocean, newest first. Empty if the newest is more than two days old: old prices aren't news. */
export async function marketDays(db: Db, ocean: string, now: number): Promise<MarketDay[]> {
  try {
    const rows = (await db.prepare("SELECT day, goods, places FROM market_days WHERE ocean = ? AND goods <> '' ORDER BY day DESC LIMIT 100").bind(ocean).all<{ day: string; goods: string; places: string }>()).results;
    if (!rows.length || rows[0].day < dayOf(now - 2 * DAY)) return [];
    return rows.map((r) => ({ day: r.day, goods: JSON.parse(r.goods), places: JSON.parse(r.places || "{}") }));
  } catch { return []; }
}

const daysApart = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / (DAY * 1000));
const short = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** The market column, and the biggest move for a headline. Null: no prices to go by. `past`: the papers of this ocean that are
 *  out. A rise or fall they told isn't news again: that thing's price is then compared with the day of that paper instead. */
export function marketReport(d: Desk, days: MarketDay[], past: Told[] = []): { block: MarketBlock; lead: { item: string; pct: number; up: boolean } | null } | null {
  const today = days[0];
  if (!today) return null;
  const list: MarketBlock["list"] = [], told = new Set<string>(), names = Object.keys(today.goods).filter((i) => !isRandom(i));
  const add = (way: "up" | "down" | "", item: string, fact: string, text: string) => { told.add(item); list.push({ way, item, fact, text }); };
  // About a week ago: the kept day nearest to seven days back
  const then = days.filter((x) => { const n = daysApart(today.day, x.day); return n > 3 && n < 11; }).sort((a, b) => Math.abs(daysApart(today.day, a.day) - 7) - Math.abs(daysApart(today.day, b.day) - 7))[0];
  const lastTold = new Map<string, string>(), old = new Set(past.flatMap((x) => x.list.map((m) => m.item)));
  for (const x of past) for (const m of x.list) if (m.way && x.day > (lastTold.get(m.item) ?? "")) lastTold.set(m.item, x.day);
  const moves = !then ? [] : names.flatMap((item) => {
    const printed = lastTold.get(item) ?? "", base = printed > then.day ? days.find((x) => x.day <= printed)! : then;
    const [p, shops] = today.goods[item], [was, before] = base.goods[item] ?? [0, 0];
    return was > 0 && p > 0 && Math.min(shops, before) >= ENOUGH && Math.abs(p - was) > 1 && Math.abs(p / was - 1) >= 0.04 ? [{ item, p, was, pct: Math.round(Math.abs(p / was - 1) * 100), up: p > was, since: base.day }] : [];
  }).sort((a, b) => b.pct - a.pct);
  // The biggest move is always in, first: the headline may be about it. Then others, two up and two down in all
  const top = moves[0], some = (up: boolean) => { const all = moves.filter((x) => x.up === up); return all[0] === top ? [...all.slice(0, 1), ...shuffled(d, all.slice(1, 5)).slice(0, 1)] : shuffled(d, all.slice(0, 5)).slice(0, 2); };
  const ways = top?.up === false ? [false, true] : [true, false];
  for (const up of ways) for (const m of some(up))
    add(up ? "up" : "down", m.item, `${n0(m.was)} to ${n0(m.p)} PoE, ${up ? "up" : "down"} ${m.pct}% since ${short(m.since)}`, d.pick(up ? M.up : M.down, { item: m.item.toLowerCase() }));
  // Everything below is about things that no earlier paper had
  const fresh = (item: string) => !told.has(item) && !old.has(item);
  // A month or more to look back on: the cheapest or the dearest of all that time
  const span = daysApart(today.day, days[days.length - 1].day);
  if (span >= 30 && days.length > 20) {
    const best = shuffled(d, names.filter((i) => fresh(i) && today.goods[i][0] > 9 && today.goods[i][1] >= ENOUGH)).flatMap((item) => {
      const was = days.slice(1).flatMap((x) => (x.goods[item]?.[1] >= ENOUGH ? [x.goods[item][0]] : [])), p = today.goods[item][0];
      return was.length < 20 ? [] : p < Math.min(...was) ? [{ item, low: true, p }] : p > Math.max(...was) ? [{ item, low: false, p }] : [];
    })[0];
    if (best) add(best.low ? "down" : "up", best.item, `${n0(best.p)} PoE, the ${best.low ? "lowest" : "highest"} in ${span} days`, d.pick(best.low ? M.lowest : M.highest, { item: best.item.toLowerCase() }));
  }
  // True on any day: the same thing on two islands, what it would buy in drink, what everybody sells, and what nobody does
  const gap = shuffled(d, names.filter((i) => { const p = today.places[i]; return fresh(i) && p && p[1] >= 5 && p[3] / p[1] >= 1.4 && p[3] / p[1] < 6; }))[0];
  const more: (() => void)[] = [
    () => { if (gap) { const [a, low, b, high] = today.places[gap]; add("", gap, `From ${n0(low)} PoE at ${a}, from ${n0(high)} at ${b}`, d.pick(M.gap, { item: gap.toLowerCase(), cheap: a, dear: b })); } },
    () => {
      const dear = shuffled(d, names.filter((i) => fresh(i) && today.goods[i][0] > 1000 && today.goods[i][1] >= ENOUGH))[0], drink = ["Swill", "Grog"].filter((i) => today.goods[i]?.[0] > 0)[Math.floor(d.R() * 2)];
      if (dear && drink) add("", dear, `One costs as much as ${n0(Math.floor(today.goods[dear][0] / today.goods[drink][0]))} mugs of ${drink.toLowerCase()}`, d.pick(M.swap, { item: dear.toLowerCase(), drink: drink.toLowerCase() }));
    },
    () => { const crowd = shuffled(d, names.filter((i) => fresh(i) && today.goods[i][1] > 200))[0]; if (crowd) add("", crowd, `${n0(today.goods[crowd][1])} shoppes sell some`, d.pick(M.crowd, { item: crowd.toLowerCase() })); },
    () => { const none = shuffled(d, names.filter((i) => fresh(i) && !today.goods[i][1]))[0]; if (none) add("", none, "Nobody is selling any", d.pick(M.none, { item: none.toLowerCase() })); },
  ];
  for (const f of shuffled(d, more)) if (list.length < 6) f();
  const rows = STAPLES.flatMap((item) => { const g = today.goods[item], p = today.places[item]; return g?.[0] > 0 && g[1] >= ENOUGH ? [{ item, price: g[0], was: then?.goods[item]?.[0] ?? 0, at: p?.[0] ?? "", low: p?.[1] ?? 0 }] : []; });
  if (!list.length && !rows.length) return null;
  const isles = list.some((m) => whereOf(m.fact) === "Two islands");
  return {
    block: { day: today.day, intro: d.pick(M.intro), list, ...(rows.length ? { board: { since: then ? short(then.day) : "", rows } } : {}), small: `"Whole ocean" counts every island of the ${d.f.ocean} Ocean together, and its price is the middle one of the ${CHEAPEST} cheapest offers.${isles ? ' "Two islands" is the cheapest offer on each.' : ""} From the game's public market list of ${short(today.day)}.` },
    lead: top && top.pct >= 10 && top.p >= 10 ? { item: top.item, pct: top.pct, up: top.up } : null,
  };
}

/** For the admin page: how far each ocean's price history goes. */
export async function marketNote(db: Db): Promise<string> {
  try {
    const rows = (await db.prepare("SELECT ocean, SUM(goods <> '') AS n, MIN(CASE WHEN goods <> '' THEN day END) AS first, MAX(CASE WHEN goods <> '' THEN day END) AS last, MAX(day) AS tried FROM market_days GROUP BY ocean ORDER BY ocean").all<{ ocean: string; n: number; first: string | null; last: string | null; tried: string }>()).results;
    if (!rows.length) return "No prices read yet. Each ocean's market list is read once a day.";
    return `Prices kept: ${rows.map((r) => (r.n ? `${r.ocean}, ${r.n} ${r.n === 1 ? "day" : "days"} since ${r.first}${r.tried !== r.last ? ` (no answer on ${r.tried})` : ""}` : `${r.ocean}, no answer yet`)).join("; ")}. Rises and falls need a day about a week back.`;
  } catch { return ""; }
}
