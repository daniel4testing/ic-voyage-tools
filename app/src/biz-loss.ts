// Barnacle for Business: what a shoppe gives away for less than it costs. The game lets you set any price, so a wage or a
// material that went up quietly turns a profit into a loss. Nothing is drawn here: the card is in biz-loss-card.ts.
import { optionsOf } from "./biz-colors";
import { orderPrice, productOf } from "./biz-products";
import { costs, state, tickets, usual } from "./biz-state";
import { taxesOf, type Taxes } from "./biz-tax";
import { paidAt } from "./biz-labor";
import { orderable } from "./biz-limited";
import { paidFor, type MadeCost } from "./biz-tree";
import { LABORS, type PerLabor, type Shoppe } from "./biz-types";

/** `dock`: your selling price. `order`: what one whole order brings in. `use`: Use/cost. `labor`: what you charge for an hour. */
export type LossKind = "dock" | "order" | "use" | "labor";
export interface Loss { /** What Ignore remembers. */ key: string; kind: LossKind; item: string; gets: number; costs: number }
/** Less than this isn't shown in a price, so it's no loss to warn about. */
const LEAST = 0.05;

/** `made`: what each product costs here. `pays`: what a material counts at, and why. Whatever isn't known isn't a loss. */
export function losses(s: Shoppe, made: MadeCost[], pays: (item: string) => ReturnType<typeof paidFor>, paid: PerLabor<number | null>, taxes: Taxes | null): Loss[] {
  const out: Loss[] = [], add = (kind: LossKind, item: string, gets: number, costs: number) => { if (costs - gets >= LEAST) out.push({ key: `${kind}:${item}`, kind, item, gets, costs }); };
  const byItem = new Map(made.map((c) => [c.recipe.item, c]));
  // What you really pay. Its Use/cost can't be compared with itself
  const bought = (item: string) => { const p = pays(item); return p.from === "use" ? null : p.price; };
  for (const l of s.stock) {
    if (l.sell === null) continue;
    const c = byItem.get(l.item), way = usual(l.item, s)?.way;
    // Something it can make but gets another way costs what you paid for it
    const cost = c && (!way || way === "make") ? (c.missing.length ? null : c.each) : bought(l.item);
    if (cost !== null) add("dock", l.item, l.sell, cost);
  }
  // What it takes orders for. Without the Products table that isn't known, and neither are its price adjustments
  const taken = made.filter((c) => (!s.products || productOf(s, c.recipe.item)?.on) && orderable(c.recipe.item) !== false);
  if (s.products) for (const c of taken) {
    if (!c.recipe.toOrder || c.missing.length) continue;
    const p = orderPrice(s, c.recipe, taxes);
    if (p && !p.missing.length) add("order", c.recipe.item, p.total, c.each * c.recipe.makes);
  }
  const used = new Set(taken.flatMap((c) => c.recipe.materials.flatMap(([m]) => optionsOf(m) ?? [m])));
  for (const l of s.stock) if (l.use !== null && used.has(l.item)) { const cost = bought(l.item); if (cost !== null) add("use", l.item, l.use, cost); }
  for (const l of LABORS) if (s.charged?.[l] != null && paid[l] !== null && taken.some((c) => c.recipe.hours[l])) add("labor", l, s.charged[l]!, paid[l]!);
  return out;
}

/** All of a shoppe's, by what's on screen and saved now. The records have to be there for what bid tickets cost. */
export const allLosses = (s: Shoppe): Loss[] => losses(s, costs(s), (item) => paidFor(s.stock.find((l) => l.item === item), usual(item, s), tickets(item, s)), paidAt(s, state.all.staff), taxesOf(s.ocean));
/** How many there are that you don't ignore. None while the records are still being read. */
export const lossCount = (s: Shoppe): number => (state.ledgers === null || (!s.stock.length && !s.charged) ? 0 : allLosses(s).filter((l) => !s.atLoss?.includes(l.key)).length);
