// Barnacle for Business: a shoppe's records with what's known about its costs. The ledger adds them up, and so do the highlights.
import { choices, costs, ledgerOf, shoppes, state, usual } from "./biz-state";
import { entries, type Entry, type Known, type Ledger } from "./biz-ledger";
import { materials } from "./biz-share";
import { WAYS, makersOf } from "./biz-tree";
import type { Shoppe } from "./biz-types";

/** What's known about costs apart from the records themselves: recipes at this shoppe's prices, your usual ways and its offers. */
export function knownFor(s: Shoppe): Known {
  const made = new Map<string, ReturnType<Known["make"]>>(), lists = new Map<string, ReturnType<typeof costs>>();
  const list = (x: Shoppe) => { let l = lists.get(x.id); if (!l) lists.set(x.id, (l = costs(x))); return l; };
  return {
    make: (item) => {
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
export function bookOf(s: Shoppe): Book {
  const ledger = ledgerOf(s.id), key = JSON.stringify([s.name, s.owner, s.managers, s.role === "owner" ? state.me : "", choices()]);
  let was = read.get(ledger);
  if (was?.key !== key) read.set(ledger, (was = { key, all: entries(ledger.lines, s.name, [s.owner, ...s.managers, state.me].filter(Boolean), choices()) }));
  return { s, ledger, all: was.all, known: knownFor(s) };
}
