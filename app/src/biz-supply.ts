// Barnacle for Business, Supply run: how to get what your shoppes on one island need. Every price comes from the ocean's
// public market list. How far you want to sail decides what's too far, and PoE decides between what's left. Nothing here
// reads or saves anything: the page (biz-supply-page.ts) hands it all in.
import { hold, isle, isles, leagues, route, swabbieFare } from "./biz-sea";
import { bidFor } from "./biz-tickets";
import type { Offer } from "./biz-market";

/** What a shoppe needs. `make`: one of your shoppes can make it, and what an order's labor and tax cost there (null: a wage isn't known). */
export interface Want { item: string; qty: number; for: string[]; make?: { shoppe: string; makes: number; materials: [string, number][]; work: number | null; /** What the hold has above its minimum already. */ spare?: Record<string, number> } }
/** The high bid you saw on an island, and when. */
export type Bids = Record<string, { price: number; at: number }>;
export interface Setup {
  ocean: string; home: string; /** The most leagues to sail with the goods, in one trip. */ limit: number; perLeague: number; ship: string; /** You sail there yourself too, instead of the swabbies. */ both: boolean;
  /** What you decided yourself, by item: "dock", "dock:Island", "bid", "bid:Island", "merchants", "make" or "buy" (ready made). */ choice: Record<string, string>;
  /** What can't wait for a ticket or a merchant. */ now: string[]; bids: Bids;
}
/** What other shoppes sell and buy on an island. Empty where nobody trades, which is also where nobody can bid. */
export type Market = (island: string) => Offer[];
export const BID_DAYS = 7;
export const bidKey = (item: string, island: string) => `${item}|${island}`;

export interface Buy { island: string; qty: number; cost: number; /** The dearest one in it: the most to pay. */ top: number }
export type Plan =
  | { way: "dock"; buys: Buy[]; cost: number; /** How many nobody sells within your limit. */ short: number }
  | { way: "bid"; island: string; leagues: number; /** The most to bid, with the sailing in it. Null: nobody sells it within your limit, so there's nothing to compare it with. */ cap: number | null; /** The high bid you saw. */ seen: number | null; cost: number | null }
  | { way: "merchants"; from: string | null; /** The highest price anybody else pays at home. */ top: number | null; cost: number | null }
  | { way: "make"; shoppe: string; cost: number | null }
  | { way: "none" };
export interface Line { item: string; qty: number; for: string[]; plan: Plan; /** Bought ready made, or made: what the other way costs for one. */ other: number | null; /** What it costs on the docks of this trip, to compare a ticket with. */ dock: number | null; /** Where to look at the bids for it: the best one you saw, or the nearest island. Null: nowhere within your limit. */ bid: Spot | null; chosen: boolean }
export interface Result { lines: Line[]; /** The trip you do now: where to call, in order, and the leagues with the goods aboard. */ trip: { stops: string[]; leagues: number }; /** Where to place tickets, and to fetch them once they're full. */ fetch: { island: string; leagues: number; items: string[] }[]; total: number; /** Some of it has no price. */ unknown: boolean }

const sellers = (offers: Offer[], item: string) => offers.filter((o) => o.sell > 0 && o.sellQty > 0 && o.item === item);
/** The cheapest of it on these islands together. `freight`: what bringing one home from there costs, so that something bulky is only fetched when that's worth it. */
export function buyAt(market: Market, islands: string[], item: string, qty: number, freight: (island: string) => number = () => 0): { buys: Buy[]; cost: number; short: number } {
  const all = islands.flatMap((island) => sellers(market(island), item).map((o) => ({ island, price: o.sell, qty: o.sellQty, real: o.sell + freight(island) }))).sort((a, b) => a.real - b.real), by = new Map<string, Buy>();
  let left = qty, cost = 0;
  for (const o of all) {
    if (left <= 0) break;
    const n = Math.min(left, o.qty), b = by.get(o.island) ?? { island: o.island, qty: 0, cost: 0, top: 0 };
    b.qty += n; b.cost += n * o.price; b.top = Math.max(b.top, o.price); by.set(o.island, b);
    cost += n * o.price; left -= n;
  }
  return { buys: [...by.values()].sort((a, b) => b.qty - a.qty), cost, short: left };
}
/** The way home with the goods, and the empty ship on its way there. */
export function sailCost(s: Pick<Setup, "ocean" | "home" | "perLeague" | "ship" | "both">, stops: string[], home: number): number {
  const there = stops.length ? leagues(s.ocean, s.home, stops[0]) ?? 0 : 0;
  return home * s.perLeague + there * (s.both ? s.perLeague : swabbieFare(s.ship));
}
/** How often the ship sails for this much of something. */
export const loads = (ship: string, item: string, qty: number) => Math.max(1, Math.ceil(hold(ship, [{ item, qty }]) - 1e-9));
/** The most to bid for one, so that the ticket with its fee and the sailing isn't dearer than the dock. 0: it can't be. */
export function capFor(qty: number, dock: number, sail: number): number {
  let b = Math.floor((dock - sail) / (qty * 1.05)) + 1;
  while (b > 0 && bidFor(qty, b).total + sail > dock) b--;
  return Math.max(0, b);
}
/** Where you can bid for something: islands where it spawns and somebody trades, the nearest first. */
export const bidIslands = (ocean: string, home: string, item: string, market: Market) => isles(ocean).filter((i) => i.spawns.includes(item) && market(i.name).length > 0)
  .map((i) => ({ island: i.name, leagues: leagues(ocean, home, i.name) ?? Infinity })).sort((a, b) => a.leagues - b.leagues);
/** One island to bid on. `cap`: the most worth bidding, null without a dock price to compare with. `total`: the ticket at the high bid you saw, with its fee. `sail`: bringing it home. */
export interface Spot { island: string; leagues: number; sail: number; cap: number | null; seen: number | null; total: number | null }
/** Every island within your limit where you can bid for it, the nearest first, with what you saw there. */
export const bidSpots = (item: string, qty: number, dock: number | null, s: Setup, market: Market, now: number): Spot[] => bidIslands(s.ocean, s.home, item, market).filter((i) => i.leagues <= s.limit).map((i) => {
  const sail = sailCost(s, [i.island], i.leagues) * loads(s.ship, item, qty), note = s.bids[bidKey(item, i.island)], seen = isFresh(note, now) ? note.price : null;
  return { ...i, sail, cap: dock === null ? null : capFor(qty, dock, sail), seen, total: seen === null ? null : bidFor(qty, seen).total };
});
/** Merchant brigands bring what spawns on islands where nobody trades. */
export const broughtFrom = (ocean: string, home: string, item: string, market: Market) => isles(ocean).filter((i) => i.spawns.includes(item) && !market(i.name).length)
  .map((i) => ({ island: i.name, leagues: leagues(ocean, home, i.name) ?? Infinity })).sort((a, b) => a.leagues - b.leagues)[0] ?? null;
export const topPay = (market: Market, home: string, item: string) => Math.max(0, ...market(home).filter((o) => o.item === item && o.buyQty > 0).map((o) => o.buy)) || null;
/** A free ferry goes between two islands of an archipelago when people trade on both. */
export const ferry = (ocean: string, a: string, b: string) => { const x = isle(ocean, a), y = isle(ocean, b); return !!x?.group && x.group === y?.group; };
export const isFresh = (b: { at: number } | undefined, now: number) => !!b && now - b.at < BID_DAYS * 86_400_000;

/** A ticket has to be able to beat the dock by a bid that isn't far under it, or nobody would ever fill it. */
const WORTH = 0.85;
const NEAR = 10, MOST_STOPS = 3;

export function supply(wants: Want[], s: Setup, market: Market, now: number): Result {
  const { ocean, home } = s;
  const near = isles(ocean).map((i) => ({ name: i.name, d: leagues(ocean, home, i.name) ?? Infinity })).filter((i) => i.d > 0 && i.d <= s.limit && market(i.name).length > 0);
  const pinned = (list: { item: string }[]) => [...new Set(list.map((w) => /^dock:(.+)$/.exec(s.choice[w.item] ?? "")?.[1]).filter((x): x is string => !!x && x !== home && near.some((i) => i.name === x)))];

  /** What's missing counts as dearer than anything there is, so an island that has it always wins. */
  const penalty = new Map<string, number>(), miss = (item: string) => { let p = penalty.get(item); if (p === undefined) penalty.set(item, (p = 3 * Math.max(1000, ...[home, ...near.map((i) => i.name)].flatMap((i) => sellers(market(i), item).map((o) => o.sell))))); return p; };
  const only = (item: string, at: string[]) => { const x = /^dock:(.+)$/.exec(s.choice[item] ?? "")?.[1]; return x && at.includes(x) ? [x] : at; };
  const cache = new Map<string, ReturnType<typeof buyAt>>();
  const buy = (item: string, qty: number, at: string[]) => { const from = only(item, at), k = `${item}|${qty}|${from.join()}`; let r = cache.get(k); if (!r) cache.set(k, (r = buyAt(market, from, item, qty, (i) => freight(item, i)))); return r; };
  const bulk = new Map<string, number>(), oneOf = (item: string) => { let x = bulk.get(item); if (x === undefined) bulk.set(item, (x = hold(s.ship, [{ item, qty: 1 }]))); return x; };
  const fares = new Map<string, number>([[home, 0]]), freight = (item: string, i: string) => { let x = fares.get(i); if (x === undefined) fares.set(i, (x = sailCost(s, [i], leagues(ocean, home, i) ?? 0))); return x * oneOf(item); };
  const heavy = (item: string, qty: number, at: string[]) => { const r = buy(item, qty, at); return r.cost + r.short * miss(item) + r.buys.reduce((t, b) => t + b.qty * freight(item, b.island), 0); };
  /** Made: the cheapest materials there, and the work. Null when it can't be told. */
  const orders = (w: Want) => Math.ceil(w.qty / w.make!.makes);
  const made = (w: Want, at: string[]) => (!w.make || w.make.work === null ? null : orders(w) * w.make.work + w.make.materials.reduce((sum, [m, n]) => sum + heavy(m, n * orders(w), at), 0));
  const least = (w: Want, at: string[]) => { const bought = heavy(w.item, w.qty, at), own = s.choice[w.item] === "buy" || s.choice[w.item]?.startsWith("dock") ? null : made(w, at); return own === null ? bought : s.choice[w.item] === "make" ? own : Math.min(own, bought); };

  /** The islands worth calling at on one trip: up to three, tried together, with the sailing counted. */
  const bestTrip = (list: Want[], cost: (w: Want, at: string[]) => number): { stops: string[]; leagues: number } => {
    const sum = (at: string[]) => list.reduce((t, w) => t + cost(w, at), 0), must = pinned(list), base = sum([home]);
    const some = near.filter((i) => !must.includes(i.name)).map((i) => ({ ...i, saves: base - sum([home, i.name]) })).filter((i) => i.saves > 0).sort((a, b) => b.saves - a.saves).slice(0, NEAR).map((i) => i.name);
    let best = { stops: [] as string[], leagues: 0 }, low = must.length ? Infinity : base;
    const go = (from: number, at: string[]) => {
      if (at.length) {
        const r = route(ocean, at, home);
        if (r && (r.leagues <= s.limit || at.length === must.length)) { const c = sum([home, ...at]) + sailCost(s, r.stops, r.leagues); if (c < low) { low = c; best = r; } } else return;
      }
      if (at.length < Math.max(MOST_STOPS, must.length)) for (let i = from; i < some.length; i++) go(i + 1, [...at, some[i]]);
    };
    go(0, must);
    return best;
  };

  // First: what's made and what's bought ready made. Then everything to get, with the materials in it
  const first = [home, ...bestTrip(wants, least).stops], flat = new Map<string, Want>(), products: Line[] = [], others = new Map<string, number>(), spare = new Map<string, number>();
  const add = (item: string, qty: number, why: string[], make?: Want["make"]) => { const x = flat.get(item) ?? { item, qty: 0, for: [], make }; x.qty += qty; x.for = [...new Set([...x.for, ...why])]; flat.set(item, x); };
  for (const w of wants) {
    const own = made(w, first), bought = heavy(w.item, w.qty, first), c = s.choice[w.item], short = buy(w.item, w.qty, first).short, make = !!w.make && (c === "make" || (c !== "buy" && !c?.startsWith("dock") && !c?.startsWith("bid") && (own === null ? short > 0 : own < bought)));
    if (!make) { if (own !== null && w.make && w.make.materials.every(([m, n]) => !buy(m, n * orders(w), first).short)) others.set(w.item, own / (orders(w) * w.make.makes)); add(w.item, w.qty, w.for, w.make); continue; }
    products.push({ item: w.item, qty: w.qty, for: w.for, plan: { way: "make", shoppe: w.make!.shoppe, cost: w.make!.work === null ? null : orders(w) * w.make!.work }, other: short ? null : bought / w.qty, dock: null, bid: null, chosen: c === "make" });
    for (const [m, n] of w.make!.materials) { const have = spare.get(m) ?? w.make!.spare?.[m] ?? 0, need = n * orders(w), use = Math.min(have, need); spare.set(m, have - use); if (need > use) add(m, need - use, [w.item]); }
  }

  // Then the tickets, against what the same thing costs on a trip that's done anyway
  const all = [...flat.values()], plans = new Map<string, Plan>(), docks = new Map<string, number>(), at = [home, ...bestTrip(all, (w, x) => heavy(w.item, w.qty, x)).stops];
  const spots = new Map<string, Spot>();
  for (const w of all) {
    const r = buy(w.item, w.qty, at), dock = r.short ? null : r.cost, c = s.choice[w.item];
    if (dock !== null) docks.set(w.item, dock);
    const list = bidSpots(w.item, w.qty, dock, s, market, now), mine = c?.startsWith("bid:") ? list.find((x) => `bid:${x.island}` === c) : undefined;
    // A bid you saw is known, so it goes before one nobody looked at: the cheapest of them, or without any, the nearest island
    const spot = mine ?? list.filter((x) => x.seen !== null).sort((x, y) => x.total! + x.sail - (y.total! + y.sail))[0] ?? list[0];
    if (!spot) continue;
    spots.set(w.item, spot);
    const { island, leagues, cap, seen } = spot, wins = cap === null || (seen !== null ? seen <= cap : cap * w.qty >= WORTH * dock!);
    if (c ? c.startsWith("bid") : wins && !s.now.includes(w.item)) plans.set(w.item, { way: "bid", island, leagues, cap, seen, cost: spot.total ?? (cap ? bidFor(w.qty, cap).total : null) });
  }
  for (const w of all) if (s.choice[w.item] === "merchants") plans.set(w.item, merchants(w));
  function merchants(w: Want): Plan { const top = topPay(market, home, w.item); return { way: "merchants", from: broughtFrom(ocean, home, w.item, market)?.island ?? null, top, cost: top === null ? null : top * w.qty }; }

  // What's left is bought, on the best trip for just that
  const left = all.filter((w) => !plans.has(w.item)), trip = bestTrip(left, (w, x) => heavy(w.item, w.qty, x)), stops = [home, ...trip.stops];
  for (const w of left) {
    const r = buy(w.item, w.qty, stops);
    plans.set(w.item, r.buys.length ? { way: "dock", ...r } : broughtFrom(ocean, home, w.item, market) && !s.now.includes(w.item) ? merchants(w) : { way: "none" });
  }
  // Stops where nothing is bought in the end are left out
  const used = trip.stops.filter((i) => [...plans.values()].some((p) => p.way === "dock" && p.buys.some((b) => b.island === i))), done = used.length === trip.stops.length ? trip : route(ocean, used, home) ?? trip;

  const lines = [...products, ...all.map((w): Line => ({ item: w.item, qty: w.qty, for: w.for, plan: plans.get(w.item)!, other: others.get(w.item) ?? null, dock: docks.get(w.item) ?? null, bid: spots.get(w.item) ?? null, chosen: !!s.choice[w.item] }))];
  const fetch = new Map<string, Result["fetch"][number]>();
  for (const l of lines) if (l.plan.way === "bid") { const f = fetch.get(l.plan.island) ?? { island: l.plan.island, leagues: l.plan.leagues, items: [] }; f.items.push(l.item); fetch.set(l.plan.island, f); }
  const cost = (p: Plan) => (p.way === "none" ? null : p.cost);
  return { lines, trip: done, fetch: [...fetch.values()].sort((a, b) => a.leagues - b.leagues), total: lines.reduce((t, l) => t + (cost(l.plan) ?? 0), 0), unknown: lines.some((l) => cost(l.plan) === null || (l.plan.way === "dock" && l.plan.short > 0)) };
}

/** Everything bought away from home on this trip, for the ship's hold. */
export const aboard = (r: Result, home: string) => r.lines.flatMap((l) => (l.plan.way === "dock" ? l.plan.buys.filter((b) => b.island !== home).map((b) => ({ item: l.item, qty: b.qty })) : []));
export const fills = (r: Result, s: Pick<Setup, "ship" | "home">) => hold(s.ship, aboard(r, s.home));

// ---------- One item ----------

/** One way to get an item. `key`: what to choose. Null: it's past your limit. */
export interface Option { key: string | null; what: string; about: string; each: number | null; sailing: number | null; total: number | null }
/** Every way worth knowing about, the one that's chosen among them. */
export function ways(l: Line, r: Result, s: Setup, market: Market): Option[] {
  const { ocean, home } = s, out: Option[] = [], short = (n: string) => n.replace(/ Island$/, ""), q = l.qty, trip = new Set([home, ...r.trip.stops]);
  const docks = isles(ocean).map((i) => ({ name: i.name, d: leagues(ocean, home, i.name) ?? Infinity })).filter((i) => market(i.name).length).map((i) => ({ ...i, ...buyAt(market, [i.name], l.item, q) })).filter((i) => !i.short && i.buys.length)
    .map((i) => { const more = loads(s.ship, l.item, q) - (trip.has(i.name) ? 1 : 0), sailing = sailCost(s, [i.name], i.d) * more; return { ...i, sailing, total: i.cost + sailing }; });
  const inside = docks.filter((i) => i.d <= s.limit), low = (list: typeof docks, by: (i: (typeof docks)[number]) => number) => [...list].sort((a, b) => by(a) - by(b))[0];
  const picks = [...new Set([low(inside, (i) => i.total), docks.find((i) => i.name === home), low(inside.filter((i) => i.name !== home), (i) => i.d), low(docks, (i) => i.cost)].filter((i) => !!i))];
  for (const i of picks) out.push({ key: i.d <= s.limit ? `dock:${i.name}` : null, what: `Buy on ${short(i.name)}`, about: i.name === home ? "At home" : trip.has(i.name) ? "On your way already" : `${i === low(docks, (x) => x.cost) && i.d > s.limit ? "The cheapest anywhere. " : ""}Sail ${i.d} ${i.d === 1 ? "league" : "leagues"} home`, each: i.cost / q, sailing: i.sailing, total: i.total });
  const close = bidSpots(l.item, q, l.dock, s, market, Date.now()), past = bidIslands(ocean, home, l.item, market)[0], to = (i: string, d: number) => (d === 0 ? "At home" : `${ferry(ocean, home, i) ? "Free ferry there, sail" : "Sail"} ${d} ${d === 1 ? "league" : "leagues"} home`);
  for (const x of close) { const b = x.seen ?? x.cap, t = b ? bidFor(q, b) : null; out.push({ key: `bid:${x.island}`, what: `Bid on ${short(x.island)}`, about: `${to(x.island, x.leagues)}. ${x.seen !== null ? `You saw ${x.seen.toLocaleString("en-US")}` : b ? "The most worth bidding" : "Not worth a ticket"}`, each: t?.each ?? null, sailing: x.sail, total: t ? t.total + x.sail : null }); }
  if (!close.length && past) out.push({ key: null, what: `Bid on ${short(past.island)}`, about: to(past.island, past.leagues), each: null, sailing: sailCost(s, [past.island], past.leagues) * loads(s.ship, l.item, q), total: null });
  const top = topPay(market, home, l.item), from = broughtFrom(ocean, home, l.item, market);
  if (from) out.push({ key: "merchants", what: "Let merchants bring it", about: top === null ? "Nobody else buys it at home" : "Match the top buy price at home", each: top, sailing: 0, total: top === null ? null : top * q });
  return out.sort((a, b) => Number(a.key === null) - Number(b.key === null) || (a.total ?? Infinity) - (b.total ?? Infinity));
}
