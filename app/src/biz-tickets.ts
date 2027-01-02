// Barnacle for Business: bid tickets in the Building Records. There are two kinds of lines. "Testmate placed a bid for 1000
// units of Hemp at 4 pieces of eight at Test Island." has the PoE that was paid beside it, with the fee. "Testmate has taken
// a Ticket for 1000 units of Hemp, at Test Island for 4 pieces of eight. (100% filled)." moves no PoE, so its fee is worked
// out. One ticket can have both, and then it counts once. How full a ticket is was only true at that moment.
import type { Line } from "./biz-ledger";

export interface Bid { cost: number; fee: number; total: number; /** With the fee in it. */ each: number }
/** What a ticket costs. The fee is the game's (YPPedia, Market bidding): 5% of the cost, plus 5% of the price of one or 10 PoE,
 *  whichever is more, rounded up. In twentieths, so it's whole numbers all the way. */
export function bidFor(units: number, bid: number): Bid {
  const cost = units * bid, fee = Math.ceil((cost + Math.max(bid, 200)) / 20);
  return { cost, fee, total: cost + fee, each: (cost + fee) / units };
}

/** A ticket at the market is paid when it's placed. What comes in later ("delivered a bid") moves no PoE. */
export const BID = /^(\S+) placed a bid for ([\d,]+) units? of (.+?) at ([\d,]+) (?:PoE|pieces? of eight)(?: at (.+?)\.?$)?/i;
const HELD = /^\S+ has (.+?) an? (?:bid )?ticket for ([\d,]+) units? of (.+?),? at (.+?) for ([\d,]+) (?:PoE|pieces? of eight)(?: each)?\.?\s*(?:\((\d+(?:\.\d+)?)% filled\))?\.?$/i;

export interface Ticket { at: number; item: string; units: number; /** What was bid for one. */ bid: number; island: string | null; /** What one cost, with the fee. */ each: number; /** How many count as bought, and for how much in all. */ qty: number; paid: number }
const whole = (s: string) => Number(s.replace(/,/g, ""));

/** Every ticket in the records, each of them once, the oldest first. */
export function ticketsIn(lines: Line[]): Ticket[] {
  const same = new Map<string, Map<string, Ticket[]>>(), out: Ticket[] = [];
  const add = (kind: string, t: Ticket) => { const k = [t.item.toLowerCase(), t.units, t.bid, (t.island ?? "").toLowerCase()].join("|"), kinds = same.get(k) ?? new Map<string, Ticket[]>(); kinds.set(kind, [...(kinds.get(kind) ?? []), t]); same.set(k, kinds); };
  for (const l of [...lines].sort((a, b) => a.at - b.at)) {
    let m = BID.exec(l.text);
    if (m) {
      const units = whole(m[2]), paid = -l.poe;
      if (units && paid > 0) add("placed", { at: l.at, item: m[3], units, bid: whole(m[4]), island: m[5] ?? null, each: paid / units, qty: units, paid });
    } else if ((m = HELD.exec(l.text))) {
      const units = whole(m[2]), bid = whole(m[5]), full = m[6] === undefined ? 1 : Math.min(1, Number(m[6]) / 100);
      if (!units || !bid) continue;
      const each = bidFor(units, bid).each, qty = Math.round(units * full);
      add(m[1].toLowerCase(), { at: l.at, item: m[3], units, bid, island: m[4], each, qty, paid: qty * each });
    }
  }
  for (const kinds of same.values()) {
    // The same ticket, put in and taken out again: as many as there are of the kind of line there are most of
    const placed = kinds.get("placed") ?? [], held = [...kinds].filter(([k]) => k !== "placed").map(([, t]) => t).sort((a, b) => b.length - a.length)[0] ?? [];
    out.push(...placed, ...held.slice(placed.length));
  }
  return out.sort((a, b) => a.at - b.at);
}
