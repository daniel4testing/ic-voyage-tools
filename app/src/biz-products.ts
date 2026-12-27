// Barnacle for Business: what a shoppe takes orders for, and what an order costs the buyer. The game adds it up like this
// (YPPedia, Shoppe management): the Use/cost of the materials, the labor at what the shoppe charges, the sales tax, and the
// shoppe's own adjustment from its Products table.
import { cheapest, optionsOf, picksIn } from "./biz-colors";
import { orderTax, type Taxes } from "./biz-tax";
import { RECIPES, recipeOf, type Recipe } from "./biz-tree";
import { LABORS, type Product, type Shoppe } from "./biz-types";

/** Something in the Products table that isn't a thing to make. */
const NOT_MADE = new Set(["product.vessel.salvage"]);
let low = new Map<string, string>(); // made again when new recipes arrive
/** The recipe's name for a line of that table. Null: there's no recipe for it yet. */
export const madeAs = (p: Pick<Product, "name">): string | null => {
  if (low.size !== RECIPES.size) low = new Map([...RECIPES.keys()].map((k) => [k.toLowerCase(), k]));
  return low.get(p.name.toLowerCase()) ?? null;
};
/** What the shoppe can make and Barnacle has no recipe for: often something new in the game. */
export const unknownProducts = (s: Shoppe): Product[] => (s.products ?? []).filter((p) => !NOT_MADE.has(p.key) && !madeAs(p));
/** The line of the table for a recipe, whatever its colors. */
export function productOf(s: Shoppe, item: string): Product | null {
  const base = RECIPES.has(item) ? item : picksIn(item)?.base ?? item;
  return s.products?.find((p) => madeAs(p) === base) ?? null;
}

export interface OrderPrice { /** For one whole order. */ total: number; materials: number; labor: number; tax: number; adjust: number; /** What isn't known yet, so there's no price. */ missing: string[] }
export function orderPrice(s: Shoppe, item: string | Recipe, taxes: Taxes | null): OrderPrice | null {
  const r = typeof item === "string" ? recipeOf(item) : item;
  if (!r || r.trade !== s.trade) return null;
  const use = new Map(s.stock.map((l) => [l.item, l.use])), missing: string[] = [], cost = (m: string) => use.get(m) ?? null;
  const materials = r.materials.reduce((sum, [m, n]) => {
    const p = optionsOf(m) ? cheapest(m, cost)?.price ?? null : cost(m);
    if (p === null) missing.push(m);
    return sum + n * (p ?? 0);
  }, 0);
  const labor = LABORS.reduce((sum, l) => { const h = r.hours[l], c = s.charged?.[l] ?? null; if (h && c === null) missing.push(`${l} labor`); return sum + h * (c ?? 0); }, 0);
  const tax = taxes ? orderTax(r, taxes) : 0, adjust = productOf(s, r.item)?.adjust ?? 0;
  return { total: Math.max(0, materials + labor + tax + adjust), materials, labor, tax, adjust, missing };
}
