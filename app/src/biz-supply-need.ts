// The Supply run, step 1: how much each shoppe on the island needs. What it has, what you want, and so what to get. Nothing
// here reads or saves anything: biz-supply-state.ts hands it in.
import { shortOf } from "./biz-due";
import { colorsFor, optionsOf } from "./biz-colors";
import { isOpen, ITEMS, recipeOf, RECIPES } from "./biz-tree";
import type { Shoppe, Trade } from "./biz-types";

/** By shoppe, then by item. `want`: how many you want there in all, whatever its minimum and maximum say. 0: leave it out. `make`: what you want to make there. */
export interface Wishes { want: Record<string, Record<string, number>>; make: Record<string, Record<string, number>> }
export interface Need {
  item: string; have: number; want: number; /** What's left to get: what you're making yourself is taken off. */ get: number; /** Made in one of your shoppes on this list. */ covered: number;
  /** What it would be without your own number: its maximum, or what's being made needs. */ usual: number; /** You typed the number. */ mine: boolean; /** What you're making with it, and how much that takes. */ uses: string[]; used: number; /** A reminder's reason. */ why: string;
}
export interface Making { item: string; qty: number; /** Orders are for a fixed number, so you may get a few more. */ gives: number; materials: [string, number][] }
export interface Full { item: string; have: number; top: number }
export interface ShoppeNeeds { shoppe: Shoppe; rows: Need[]; making: Making[]; /** Supplies under their maximum, but not down to the minimum. What it has recipes for comes first, then what's empty. */ full: Full[]; /** The same, for what it can make itself. */ fill: Full[]; /** What you left out. */ out: string[] }

/** What one shoppe can make, without colors to pick: for those the materials aren't known. */
export const canMake = (item: string, s: Shoppe) => { const r = recipeOf(item); return !!r && !isOpen(r) && r.trade === s.trade; };
const known = new Set(ITEMS);
/** Everything a kind of shoppe has recipes for the use of, every color by itself. */
export const suppliesOf = (trade: Trade): string[] => [...new Set([...RECIPES.values()].filter((r) => r.trade === trade).flatMap((r) => r.materials.flatMap(([m]) => optionsOf(m) ?? [m])))].sort();
const COLORS = new Set(colorsFor("", "cloth"));
/** The things that come in every color go together: "Fine red cloth" is a fine cloth. Null: by itself. */
export function familyOf(item: string): string | null {
  if (/^limited edition: | class\)$/i.test(item)) return "Limited editions";
  const m = /^(fine )?(.+) (cloth|enamel|paint|dye)$/i.exec(item);
  return m && COLORS.has(m[2].toLowerCase().replace("navy blue", "navy")) ? ({ cloth: m[1] ? "Fine cloth" : "Cloth", enamel: "Enamel", paint: "Paint", dye: "Dye" } as Record<string, string>)[m[3].toLowerCase()] : null;
}

export function needsOf(list: Shoppe[], w: Wishes): ShoppeNeeds[] {
  const making = list.map((s) => Object.entries(w.make[s.id] ?? {}).filter(([item, qty]) => qty > 0 && canMake(item, s)).map(([item, qty]): Making => {
    const r = recipeOf(item)!, orders = Math.ceil(qty / r.makes);
    return { item, qty, gives: orders * r.makes, materials: r.materials.map(([m, n]) => [m, n * orders]) };
  }));
  const made = new Map<string, number>();
  for (const m of making.flat()) made.set(m.item, (made.get(m.item) ?? 0) + m.gives);
  return list.map((shoppe, i) => {
    const own = w.want[shoppe.id] ?? {}, short = new Map(shortOf(shoppe).map((x) => [x.item, x])), stock = new Map(shoppe.stock.map((l) => [l.item, l])), uses = new Map<string, { qty: number; for: string[] }>();
    for (const m of making[i]) for (const [item, n] of m.materials) { const u = uses.get(item) ?? { qty: 0, for: [] }; u.qty += n; u.for.push(m.item); uses.set(item, u); }
    const rows: Need[] = [], out: string[] = [];
    for (const item of new Set([...short.keys(), ...uses.keys(), ...Object.keys(own)])) {
      if (!known.has(item)) continue;
      const have = stock.get(item)?.have ?? 0, low = short.get(item), u = uses.get(item), usual = Math.max(low ? have + low.get : 0, u?.qty ?? 0), mine = own[item] !== undefined, want = own[item] ?? usual;
      if (!want) { if (usual) out.push(item); continue; }
      const lack = Math.max(0, want - have), covered = Math.min(made.get(item) ?? 0, lack);
      if (covered) made.set(item, made.get(item)! - covered);
      rows.push({ item, have, want, get: lack - covered, covered, usual, mine, uses: u?.for ?? [], used: u?.qty ?? 0, why: shoppe.needs.some((n) => n.item === item) ? low?.why ?? "" : "" });
    }
    const on = new Set([...rows.map((r) => r.item), ...out]);
    const full = shoppe.stock.map((l) => ({ item: l.item, have: l.have, top: Math.max(l.min, l.max) })).filter((l) => l.top > l.have && !on.has(l.item) && known.has(l.item) && !shoppe.ignored?.includes(l.item));
    const goesIn = new Set(suppliesOf(shoppe.trade)), rank = (x: Full) => (goesIn.has(x.item) ? 0 : 2) + (x.have ? 1 : 0);
    return { shoppe, rows, making: making[i], full: full.filter((x) => !canMake(x.item, shoppe)).sort((a, b) => rank(a) - rank(b)), fill: full.filter((x) => canMake(x.item, shoppe) && !making[i].some((m) => m.item === x.item)), out };
  });
}
/** What's in the hold and may go into something else: not what you want to keep there. */
export const spareIn = (n: ShoppeNeeds): Record<string, number> => {
  const want = new Map(n.rows.map((r) => [r.item, r.want]));
  return Object.fromEntries(n.shoppe.stock.map((l) => [l.item, Math.max(0, l.have - (want.get(l.item) ?? Math.max(l.min, l.max)))]));
};
