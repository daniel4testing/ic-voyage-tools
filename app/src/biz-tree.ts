// What something costs to make: every material, and the materials of those, each with how it's got and what was paid.
import { RECIPE_ROWS } from "./biz-recipe-data";
import type { Tickets } from "./biz-ledger";
import { orderTax, type Taxes } from "./biz-tax";
import { LABORS, type PerLabor, type Shoppe, type StockLine, type Trade } from "./biz-types";

export interface Recipe { item: string; trade: Trade; /** How many one order gives. */ makes: number; materials: [string, number][]; hours: PerLabor<number> }
export const RECIPES = new Map<string, Recipe>(Object.entries(RECIPE_ROWS).flatMap(([trade, rows]) => rows.map(([item, makes, m, basic, skilled, expert]) =>
  [item, { item, trade: trade as Trade, makes, materials: Object.entries(m), hours: { basic, skilled, expert } }] as [string, Recipe])));
/** Paints, and the limited edition ship, that can only be ordered in one month of the year (1 is January). */
const MONTHLY: Record<string, number> = { "Banana paint": 5, "Periwinkle paint": 6, "Plum paint": 7, "Sea green paint": 8, "Chocolate paint": 9, "Limited Edition: Sloop (Yuletide Class)": 12 };
/** The name of the only month it can be ordered in, and whether that's now. */
export const onlyIn = (item: string, now = new Date()) => (MONTHLY[item] ? { month: new Date(2026, MONTHLY[item] - 1, 1).toLocaleString("en-US", { month: "long" }), now: now.getMonth() + 1 === MONTHLY[item] } : null);
/** Every material and product Barnacle knows. */
export const ITEMS = [...new Set([...RECIPES.values()].flatMap((r) => [r.item, ...r.materials.map(([m]) => m)]))].sort();

export const WAYS = { make: "Made", dock: "Bought dockside", bid: "Bid ticket", plunder: "Plundered", trade: "Traded" } as const;
export type Way = keyof typeof WAYS;
/** One way something is got. `qty` null is "the rest"; `price` is what was paid for each. */
export interface Source { way: Way; qty: number | null; price: number | null; shoppe?: string }

export interface Part {
  source: Source;
  qty: number;
  cost: number;
  /** Something in here has no price yet, so the cost is too low. */
  missing: boolean;
  /** When it's made: orders, what they give, and the labor. */
  orders: number; made: number; hours: PerLabor<number>; labor: number; /** Sales tax on those orders, when the ocean's tax values are known. */ tax: number; shoppe: Shoppe | null;
  materials: TreeNode[];
}
export interface TreeNode { path: string; item: string; need: number; parts: Part[]; cost: number; missing: boolean }

export interface Context {
  shoppes: Shoppe[];
  /** Your own way for an item, when you've set one to use every time. */
  usual: (item: string) => Source | null;
  /** What it costs on the dock, if you know. */
  price: (item: string) => number | null;
  /** What bid tickets cost lately, from the records. */
  tickets?: (item: string) => Tickets | null;
  taxes?: Taxes | null;
  /** What an hour costs at a shoppe, when some staff have their own pay. */
  paid?: (s: Shoppe) => PerLabor<number | null>;
}

const NO_HOURS: PerLabor<number> = { basic: 0, skilled: 0, expert: 0 };
export const makersOf = (item: string, shoppes: Shoppe[]) => shoppes.filter((s) => s.trade === RECIPES.get(item)?.trade);

/** It comes from bid tickets and not from the dock. */
const onlyTickets = (t: Tickets | null | undefined) => !!t?.bid && !t.dock;
const ticketPrice = (t: Tickets | null | undefined) => (t?.bid ? t.bid.paid / t.bid.qty : null);
/** How an item is got when nothing was chosen here: your usual way, made if one of your shoppes can, or bought. */
function guess(item: string, root: boolean, c: Context): Source {
  const usual = c.usual(item);
  if (usual && !(root && usual.way !== "make" && RECIPES.has(item))) return { ...usual, qty: null };
  if (!RECIPES.has(item) && onlyTickets(c.tickets?.(item))) return { way: "bid", qty: null, price: null };
  return RECIPES.has(item) && (root || makersOf(item, c.shoppes).length) ? { way: "make", qty: null, price: null } : { way: "dock", qty: null, price: null };
}

/** The sources with a quantity each: the fixed ones first, as far as they're needed, and the rest from the last. */
export function shares(need: number, sources: Source[]): { source: Source; qty: number }[] {
  let left = need;
  const out = sources.filter((s) => s.qty !== null).map((source) => { const qty = Math.min(left, source.qty!); left -= qty; return { source, qty }; });
  const rest = sources.find((s) => s.qty === null);
  if (rest) out.push({ source: rest, qty: left });
  else if (left > 0) out.push({ source: { way: "dock", qty: null, price: null }, qty: left });
  return out;
}

export function tree(item: string, need: number, chosen: Record<string, Source[]>, c: Context, path = item, above: string[] = []): TreeNode {
  const recipe = RECIPES.get(item);
  const parts = shares(need, chosen[path] ?? [guess(item, !above.length, c)]).map(({ source, qty }): Part => {
    const part: Part = { source, qty, cost: 0, missing: false, orders: 0, made: 0, hours: NO_HOURS, labor: 0, tax: 0, shoppe: null, materials: [] };
    if (source.way !== "make" || !recipe || above.includes(item)) {
      const price = source.price ?? (source.way === "plunder" ? 0 : source.way === "dock" ? c.price(item) : source.way === "bid" ? ticketPrice(c.tickets?.(item)) : null);
      return { ...part, cost: qty * (price ?? 0), missing: price === null && qty > 0 };
    }
    const makers = makersOf(item, c.shoppes), shoppe = makers.find((s) => s.id === source.shoppe) ?? makers[0] ?? null;
    const orders = Math.ceil(qty / recipe.makes), hours = { basic: orders * recipe.hours.basic, skilled: orders * recipe.hours.skilled, expert: orders * recipe.hours.expert };
    const materials = recipe.materials.map(([m, n]) => tree(m, n * orders, chosen, c, `${path}/${m}`, [...above, item]));
    const tax = c.taxes ? orders * orderTax(recipe, c.taxes) : 0;
    const wages = shoppe && (c.paid?.(shoppe) ?? shoppe.wages);
    let labor = 0, missing = materials.some((m) => m.missing);
    if (qty > 0) for (const l of LABORS) { const wage = wages?.[l] ?? null; if (hours[l] && wage === null) missing = true; labor += hours[l] * (wage ?? 0); }
    return { ...part, shoppe, orders, made: orders * recipe.makes, hours, labor, tax, materials, missing, cost: labor + tax + materials.reduce((s, m) => s + m.cost, 0) };
  });
  return { path, item, need, parts, cost: parts.reduce((s, p) => s + p.cost, 0), missing: parts.some((p) => p.missing) };
}

/** What each one costs, counting everything the orders give (an order can give more than you need). */
export function eachCost(n: TreeNode): number { const got = n.parts.reduce((s, p) => s + (p.made || p.qty), 0); return got ? n.cost / got : 0; }

/** Everything in the tree, the deepest first: the order it has to be done in. */
export function steps(n: TreeNode): { node: TreeNode; part: Part; forShoppe: Shoppe | null }[] {
  const walk = (x: TreeNode, forShoppe: Shoppe | null): ReturnType<typeof steps> => x.parts.filter((p) => p.qty > 0).flatMap((part) => [...part.materials.flatMap((m) => walk(m, part.shoppe)), { node: x, part, forShoppe }]);
  return walk(n, null);
}

/** What goes to your shoppes: the orders to place, and what each hold still needs for them. */
export function toSend(n: TreeNode): { shoppe: Shoppe; orders: { item: string; qty: number }[]; needs: { item: string; qty: number }[] }[] {
  const out = new Map<string, { shoppe: Shoppe; orders: Map<string, number>; needs: Map<string, number> }>();
  const at = (s: Shoppe) => { const o = out.get(s.id) ?? { shoppe: s, orders: new Map(), needs: new Map() }; out.set(s.id, o); return o; };
  const add = (m: Map<string, number>, item: string, qty: number) => m.set(item, (m.get(item) ?? 0) + qty);
  for (const { node, part, forShoppe } of steps(n)) {
    if (part.source.way === "make" && part.shoppe) add(at(part.shoppe).orders, node.item, part.made);
    if (forShoppe) add(at(forShoppe).needs, node.item, part.qty);
  }
  return [...out.values()].map(({ shoppe, orders, needs }) => ({
    shoppe, orders: [...orders].map(([item, qty]) => ({ item, qty })),
    needs: [...needs].map(([item, qty]) => ({ item, qty: qty - (shoppe.stock.find((l) => l.item === item)?.have ?? 0) })).filter((x) => x.qty > 0),
  }));
}

/** What a material counts at in a shoppe's costs, and why: your own price first, then your bid tickets if that's how you get it, then what the shoppe buys it for. */
export function paidFor(l: StockLine | undefined, own: Source | null, t: Tickets | null = null): { price: number | null; from: "own" | "plunder" | "bid" | "buy" | "use" | null } {
  if (own?.price != null) return { price: own.price, from: "own" };
  if (own?.way === "plunder") return { price: 0, from: "plunder" };
  if (t?.bid && (own ? own.way === "bid" : onlyTickets(t) || l?.buy == null)) return { price: ticketPrice(t), from: "bid" };
  if (l?.buy != null) return { price: l.buy, from: "buy" };
  return l?.use != null ? { price: l.use, from: "use" } : { price: null, from: null };
}

export interface MadeCost { recipe: Recipe; materials: number; labor: number; tax: number; each: number; sell: number | null; /** A price or a wage that isn't known yet. */ missing: string[] }
/** What each thing this shoppe can make costs it: materials at what it pays for them, and its wages. Use/Cost is what
 *  it charges others for a material in an order, so that only stands in when it doesn't buy the material. */
export function shoppeCosts(s: Shoppe, usual: Context["usual"] = () => null, taxes: Taxes | null = null, wages: PerLabor<number | null> = s.wages, tickets: (item: string) => Tickets | null = () => null): MadeCost[] {
  const line = new Map(s.stock.map((l) => [l.item, l]));
  return [...RECIPES.values()].filter((r) => r.trade === s.trade).map((recipe) => {
    const missing: string[] = [];
    const materials = recipe.materials.reduce((sum, [m, n]) => {
      const { price } = paidFor(line.get(m), usual(m), tickets(m));
      if (price === null) missing.push(m);
      return sum + n * (price ?? 0);
    }, 0);
    const labor = LABORS.reduce((sum, l) => {
      if (recipe.hours[l] && wages[l] === null) missing.push(`${l} wage`);
      return sum + recipe.hours[l] * (wages[l] ?? 0);
    }, 0);
    const tax = taxes ? orderTax(recipe, taxes) : 0;
    return { recipe, materials: materials / recipe.makes, labor: labor / recipe.makes, tax: tax / recipe.makes, each: (materials + labor + tax) / recipe.makes, sell: line.get(recipe.item)?.sell ?? null, missing };
  });
}
