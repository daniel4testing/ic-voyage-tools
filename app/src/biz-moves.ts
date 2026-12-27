// Barnacle for Business: goods that went from one of your shoppes to another on a ship. The Building Records of the first say
// "transferred away 100 units of X to Ship", those of the second "transferred in 100 units of X from Ship". This file finds
// which belong together, and which sales of the second shoppe are really the first one's. Nothing is saved or drawn here.
import type { Entry, Moves } from "./biz-ledger";

/** What's known of one shoppe: its id and its records. */
export interface Place { id: string; name: string; all: Entry[] }
/** Goods that left one shoppe and came into another. */
export interface Trip { item: string; qty: number; from: string; to: string; ship: string; /** When they were unloaded. */ at: number }
/** Something one shoppe sold that another one had sent. `got`: what came in for it. */
export interface Credit { item: string; qty: number; got: number; from: string; by: string; at: number }
export interface Network { trips: Trip[]; credits: Credit[]; /** By shoppe: what its own sums need of it. */ of: Map<string, Moves> }

/** Longer than this in a ship's hold, it's more likely that it was used up there. */
const AT_SEA = 30 * 86_400_000;
/** Within a minute, whichever order the shoppes are in: first it's there, then it's loaded, unloaded and sold. */
const TURN: Partial<Record<Entry["kind"], number>> = { bought: 0, ownback: 0, away: 1, in: 2, sold: 3 };
interface Lot { from: string; qty: number }
interface Cargo { at: number; shoppe: string; lots: Lot[] }

const key = (...parts: string[]) => parts.map((p) => p.trim().toLowerCase()).join("|");
/** Takes up to `qty` out of the lots, the first ones first. What isn't there isn't in what comes back. */
function take(lots: Lot[], qty: number): Lot[] {
  const out: Lot[] = [];
  while (qty > 0 && lots.length) {
    const n = Math.min(qty, lots[0].qty);
    out.push({ from: lots[0].from, qty: n });
    qty -= n; lots[0].qty -= n;
    if (!lots[0].qty) lots.shift();
  }
  return out;
}
const total = (lots: Lot[]) => lots.reduce((n, l) => n + l.qty, 0);

/** Follows everything through the shoppes of one ocean, in the order it happened. The first in is the first sold; from a ship,
 *  the last loaded is the first unloaded. Goods that go on to a third shoppe still belong to the one they came from first. */
export function follow(places: Place[]): Network {
  const events = places.flatMap((p) => p.all.filter((e) => TURN[e.kind] !== undefined && e.item && e.qty! > 0 && (e.kind !== "ownback" || e.made)).map((e) => ({ p, e }))).sort((a, b) => a.e.at - b.e.at || TURN[a.e.kind]! - TURN[b.e.kind]!);
  const shelves = new Map<string, Lot[]>(), holds = new Map<string, Cargo[]>(), trips: Trip[] = [], credits: Credit[] = [];
  const of = new Map(places.map((p): [string, Moves] => [p.id, { sent: [], elsewhere: [], others: [] }])), names = new Map(places.map((p) => [p.id, p.name]));
  const at = <T>(m: Map<string, T[]>, k: string) => { const l = m.get(k) ?? []; m.set(k, l); return l; };
  for (const { p, e } of events) {
    const item = e.item!, qty = e.qty!, shelf = at(shelves, key(p.id, item));
    if (e.kind === "sold") {
      for (const l of take(shelf, qty)) if (l.from !== p.id) {
        const c = { at: e.at, item, qty: l.qty, got: (e.poe * l.qty) / qty };
        credits.push({ ...c, from: l.from, by: p.id });
        of.get(l.from)!.elsewhere.push({ ...c, where: names.get(p.id)! });
        of.get(p.id)!.others.push(c);
      }
    } else if (e.kind === "away") {
      const lots = take(shelf, qty), rest = qty - total(lots);
      if (rest) lots.push({ from: p.id, qty: rest }); // it was there before the records begin
      if (e.ship) at(holds, key(e.ship, item)).push({ at: e.at, shoppe: p.id, lots });
    } else if (e.kind === "in") {
      const hold = at(holds, key(e.ship!, item));
      let left = qty;
      while (left && hold.length && hold[hold.length - 1].at >= e.at - AT_SEA) {
        const c = hold[hold.length - 1], got = take(c.lots, left), n = total(got);
        if (!c.lots.length) hold.pop();
        left -= n;
        shelf.push(...got);
        of.get(c.shoppe)!.sent.push({ at: c.at, item, qty: n });
        if (c.shoppe !== p.id) trips.push({ item, qty: n, from: c.shoppe, to: p.id, ship: e.ship!, at: e.at });
      }
      if (left) shelf.push({ from: p.id, qty: left }); // from somewhere Barnacle knows nothing about
    } else shelf.push({ from: p.id, qty });
  }
  return { trips, credits, of };
}
