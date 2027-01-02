// Barnacle for Business: a shoppe's records with what's known about its costs. The ledger adds them up, and so do the highlights.
import { choices, costs, ledgerOf, shoppes, state, usual } from "./biz-state";
import { entries, profitOf, sum, type Entry, type Known, type Ledger, type Sum } from "./biz-ledger";
import { follow, type Network } from "./biz-moves";
import { namesOf } from "./biz-names";
import { madeAs } from "./biz-products";
import { materials } from "./biz-share";
import { WAYS, makersOf } from "./biz-tree";
import type { Shoppe } from "./biz-types";
import { load, save } from "./util";

/** What's known about costs apart from the records themselves: recipes at this shoppe's prices, your usual ways and its offers. */
export function knownFor(s: Shoppe): Known {
  const made = new Map<string, ReturnType<Known["make"]>>(), lists = new Map<string, ReturnType<typeof costs>>();
  const list = (x: Shoppe) => { let l = lists.get(x.id); if (!l) lists.set(x.id, (l = costs(x))); return l; };
  return {
    make: (written) => {
      const item = madeAs({ name: written }) ?? written; // the records can write its capitals another way
      if (!made.has(item)) {
        const makers = makersOf(item, shoppes()), at = [s, ...makers.filter((m) => m.id !== s.id)].map((m) => list(m).find((c) => c.recipe.item === item && !c.missing.length)).find((c) => !!c);
        made.set(item, at ? { each: at.each, materials: at.materials } : null);
      }
      return made.get(item)!;
    },
    usual: (item) => { const u = usual(item, s) ?? (materials(s.trade).has(item) ? null : usual(item, null) ?? shoppes().map((x) => usual(item, x)).find((x) => x?.way === "plunder" && x.price === null) ?? null), each = u ? u.price ?? (u.way === "plunder" ? 0 : null) : null; return u && each !== null && u.way !== "make" ? { how: u.way === "dock" ? "bought" : WAYS[u.way].toLowerCase(), each } : null; },
    offer: (item) => s.stock.find((l) => l.item === item)?.buy ?? null,
  };
}
export interface Book { s: Shoppe; ledger: Ledger; all: Entry[]; known: Known }
const read = new WeakMap<Ledger, { key: string; all: Entry[] }>();
function entriesOf(s: Shoppe): Entry[] {
  const ledger = ledgerOf(s.id), names = namesOf(s, shoppes()), key = JSON.stringify([names, s.owner, s.managers, s.role === "owner" ? state.me : "", choices()]);
  let was = read.get(ledger);
  if (was?.key !== key) read.set(ledger, (was = { key, all: entries(ledger.lines, names, [s.owner, ...s.managers, state.me].filter(Boolean), choices()) }));
  return was.all;
}
export function bookOf(s: Shoppe): Book {
  const known = knownFor(s), moves = connected() ? network().of.get(s.id) : undefined;
  return { s, ledger: ledgerOf(s.id), all: entriesOf(s), known: moves ? { ...known, moves } : known };
}

// ---------- The last days and weeks ----------

const DAY = 86_400_000;
/** The records up to now. When they stop days ago, the days before that: the days since would only look like nothing was sold. */
export function upTo(s: Shoppe, now: number) {
  const book = bookOf(s), last = Math.max(book.all[book.all.length - 1]?.at ?? 0, book.ledger.spans[book.ledger.spans.length - 1]?.[1] ?? 0), old = last < now - 2 * DAY;
  // The game's clock can be ahead of this PC's
  return { book, old, end: old ? last : now, days: (from: number, to = 0): Sum => sum(book.all, (old ? last : now) - from * DAY, to ? (old ? last : now) - to * DAY : old ? last + 1 : now + 2 * DAY, book.known) };
}
/** The things that earned the most in four weeks, sold on the dock and ordered together. */
export function bestOf(s: Shoppe, now: number) {
  const { days } = upTo(s, now), four = days(28), made = new Map<string, { qty: number; left: number }>();
  const add = (item: string, qty: number, left: number) => { const x = made.get(item) ?? { qty: 0, left: 0 }; x.qty += qty; x.left += left; made.set(item, x); };
  for (const p of four.products) if (p.cost) add(p.item, p.qty, profitOf(p));
  for (const o of four.orders) if (o.cost !== null) add(o.item, o.qty, o.got - o.cost);
  return [...made].filter(([, x]) => x.left > 0).sort((a, b) => b[1].left - a[1].left);
}

// ---------- Goods moved between your shoppes ----------

const CONNECT = "ivt_business_moves";
/** Whether a sale counts for the shoppe that sent the goods. On, until you switch it off. Kept on this PC only. */
export const connected = () => load(CONNECT, true);
export const setConnected = (on: boolean) => save(CONNECT, on);
let found: { from: unknown[]; net: Network } | null = null;
/** What went from one of your shoppes to another, by the records of both. */
export function network(): Network {
  const places = shoppes().map((s) => ({ id: s.id, name: s.name, all: entriesOf(s) })), from = places.flatMap((p) => [p.name, p.all]);
  if (!found || found.from.length !== from.length || found.from.some((x, i) => x !== from[i])) found = { from, net: follow(places) };
  return found.net;
}
