// What something costs to make: every material, and the materials of those, each with how it's got and what was paid.
import { ORDER_ROWS } from "./biz-order-data";
import { cheapest, colorsFor, goodsIn, openLine, optionsOf, picksIn, type Kind } from "./biz-colors";
import { RECIPE_ROWS } from "./biz-recipe-data";
import { LIMITED_ROWS, limitedKind, orderMakes, type LimitedRow } from "../../worker/src/limited-data";
import { newRecipes, orderable } from "./biz-limited";
import type { Tickets } from "./biz-ledger";
import { orderTax, type Taxes } from "./biz-tax";
import { LABORS, type PerLabor, type Shoppe, type StockLine, type Trade } from "./biz-types";

export interface Recipe { item: string; trade: Trade; /** How many one order gives. */ makes: number; materials: [string, number][]; hours: PerLabor<number>;
  /** The colors the buyer picks: the kind of thing, how many go in and which colors there are. */ colors?: { kind: Kind; qty: number; of: string[] }[];
  /** It's made for whoever orders it, and never sold on the dock. */ toOrder?: true; /** The buyer needs a design for it. */ design?: true }
export const isShip = (item: string) => /^(limited edition: )?(sloop|cutter|dhow|fanchuan|longship|baghlah|junk|xebec|(merchant|war) (brig|galleon)|(war|grand) frigate)\b/i.test(item);
const limitedRecipe = ([item, m, basic, skilled, expert]: LimitedRow): [string, Recipe] => { const kind = limitedKind(item)!; return [item, { item, trade: kind === "ship" ? "Shipyard" : "Apothecary", makes: orderMakes(kind), materials: Object.entries(m), hours: { basic, skilled, expert }, ...(kind === "ship" ? { toOrder: true } : {}) }]; };
/** Everything Barnacle knows how to make. Something with colors to pick is in here once, as its basic recipe. */
export const RECIPES = new Map<string, Recipe>([
  ...Object.entries(RECIPE_ROWS).flatMap(([trade, rows]) => rows.map(([item, makes, m, basic, skilled, expert]) =>
    [item, { item, trade: trade as Trade, makes, materials: Object.entries(m), hours: { basic, skilled, expert }, ...(isShip(item) ? { toOrder: true } : {}) }] as [string, Recipe])),
  ...Object.entries(ORDER_ROWS).flatMap(([trade, rows]) => rows.map(([item, m, colors, basic, skilled, expert, design]) => {
    const same = (k: Kind) => colors.filter(([x]) => x === k).length, nth = (i: number) => colors.slice(0, i).filter(([x]) => x === colors[i][0]).length;
    return [item, { item, trade: trade as Trade, makes: 1, materials: [...Object.entries(m), ...colors.map(([k, n], i): [string, number] => [openLine(trade, k, nth(i), same(k)), n])], hours: { basic, skilled, expert }, toOrder: true,
      ...(colors.length ? { colors: colors.map(([kind, qty]) => ({ kind, qty, of: colorsFor(trade, kind) })) } : {}), ...(design ? { design: true } : {}) }] as [string, Recipe];
  })),
  ...[...LIMITED_ROWS, ...newRecipes()].map(limitedRecipe),
]);
const inColor = new Map<string, Recipe | null>();
/** The recipe of a thing, also with its colors picked: "Cutlass (red, black)". */
export function recipeOf(item: string): Recipe | undefined {
  const basic = RECIPES.get(item);
  if (basic) return basic;
  let r = inColor.get(item);
  if (r === undefined) {
    const p = picksIn(item), base = p && RECIPES.get(p.base), colors = base?.colors;
    r = null;
    if (p && base && colors && p.picks.length === colors.length && p.picks.every((c, i) => c === null || colors[i].of.includes(c))) {
      const fixed = base.materials.length - colors.length, needs = new Map(base.materials.slice(0, fixed));
      colors.forEach((c, i) => { const m = p.picks[i] === null ? base.materials[fixed + i][0] : goodsIn(c.kind, p.picks[i]!); needs.set(m, (needs.get(m) ?? 0) + c.qty); });
      r = { ...base, item, materials: [...needs] };
    }
    inColor.set(item, r);
  }
  return r ?? undefined;
}
/** Some of its colors aren't picked yet, so what it costs is the least it can. */
export const isOpen = (r: Recipe) => r.materials.some(([m]) => optionsOf(m));
const everything = () => [...new Set([...RECIPES.values()].flatMap((r) => [r.item, ...r.materials.flatMap(([m]) => optionsOf(m) ?? [m])]))].sort();
/** Every material and product Barnacle knows. */
export const ITEMS = everything();
/** The recipes that came with a newer list of limited editions (biz-limited.ts). */
export function takeNewRecipes() {
  for (const r of newRecipes()) RECIPES.set(...limitedRecipe(r));
  ITEMS.splice(0, ITEMS.length, ...everything());
}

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
  orders: number; made: number; hours: PerLabor<number>; labor: number; /** Sales tax on those orders, when the ocean's tax values are known. */ tax: number; /** Doubloons to deliver those orders, and what they cost, when they're counted. */ doubloons: number; delivery: number; shoppe: Shoppe | null;
  materials: TreeNode[];
}
export interface TreeNode { path: string; item: string; need: number; /** The shoppe that makes something out of it. */ at: Shoppe | null; parts: Part[]; cost: number; missing: boolean }

/** What delivering one order takes. `qty` null: not known; `poe` null: you didn't say yet what a doubloon costs. */
export interface Doubs { qty: number | null; more: boolean; poe: number | null }
export interface Context {
  shoppes: Shoppe[];
  /** Your own way for an item at the shoppe it's for, when you've set one to use every time. No shoppe: it's for none of yours. */
  usual: (item: string, at: Shoppe | null) => Source | null;
  /** What it costs on the dock, if you know: what the shoppe it's for pays, when it says so. */
  price: (item: string, at?: Shoppe | null) => number | null;
  /** What bid tickets cost lately, from that shoppe's records. */
  tickets?: (item: string, at: Shoppe | null) => Tickets | null;
  taxes?: Taxes | null;
  /** The doubloons an order takes and what they cost you, when they're counted. */
  delivery?: (item: string) => Doubs | null;
  /** What an hour costs at a shoppe, when some staff have their own pay. */
  paid?: (s: Shoppe) => PerLabor<number | null>;
}

const NO_HOURS: PerLabor<number> = { basic: 0, skilled: 0, expert: 0 };
export const makersOf = (item: string, shoppes: Shoppe[]) => shoppes.filter((s) => s.trade === recipeOf(item)?.trade);

/** It comes from bid tickets and not from the dock. */
const onlyTickets = (t: Tickets | null | undefined) => !!t?.bid && !t.dock;
const ticketPrice = (t: Tickets | null | undefined) => (t?.bid ? t.bid.paid / t.bid.qty : null);
/** How an item is got when nothing was chosen here: your usual way, made if one of your shoppes can, or bought. */
function guess(item: string, root: boolean, c: Context, at: Shoppe | null): Source {
  const usual = c.usual(item, at);
  if (usual && !(root && usual.way !== "make" && !!recipeOf(item))) return { ...usual, qty: null };
  if (!recipeOf(item) && onlyTickets(c.tickets?.(item, at))) return { way: "bid", qty: null, price: null };
  return !!recipeOf(item) && (root || makersOf(item, c.shoppes).length) ? { way: "make", qty: null, price: null } : { way: "dock", qty: null, price: null };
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

export function tree(item: string, need: number, chosen: Record<string, Source[]>, c: Context, path = item, above: string[] = [], at: Shoppe | null = null): TreeNode {
  const recipe = recipeOf(item);
  const parts = shares(need, chosen[path] ?? [guess(item, !above.length, c, at)]).map(({ source, qty }): Part => {
    const part: Part = { source, qty, cost: 0, missing: false, orders: 0, made: 0, hours: NO_HOURS, labor: 0, tax: 0, doubloons: 0, delivery: 0, shoppe: null, materials: [] };
    if (source.way !== "make" || !recipe || above.includes(item)) {
      const price = source.price ?? (source.way === "plunder" ? 0 : source.way === "dock" ? (optionsOf(item) ? cheapest(item, (o) => c.usual(o, at)?.price ?? c.price(o, at))?.price ?? null : c.price(item, at)) : source.way === "bid" ? ticketPrice(c.tickets?.(item, at)) : null);
      return { ...part, cost: qty * (price ?? 0), missing: price === null && qty > 0 };
    }
    const makers = makersOf(item, c.shoppes), shoppe = makers.find((s) => s.id === source.shoppe) ?? makers[0] ?? null;
    const orders = Math.ceil(qty / recipe.makes), hours = { basic: orders * recipe.hours.basic, skilled: orders * recipe.hours.skilled, expert: orders * recipe.hours.expert };
    const materials = recipe.materials.map(([m, n]) => tree(m, n * orders, chosen, c, `${path}/${m}`, [...above, item], shoppe));
    const tax = c.taxes ? orders * orderTax(recipe, c.taxes) : 0;
    const d = c.delivery?.(item), doubloons = orders * (d?.qty ?? 0), delivery = orders * (d?.poe ?? 0);
    const wages = shoppe && (c.paid?.(shoppe) ?? shoppe.wages);
    let labor = 0, missing = materials.some((m) => m.missing);
    if (qty > 0) for (const l of LABORS) { const wage = wages?.[l] ?? null; if (hours[l] && wage === null) missing = true; labor += hours[l] * (wage ?? 0); }
    return { ...part, shoppe, orders, made: orders * recipe.makes, hours, labor, tax, doubloons, delivery, materials, missing, cost: labor + tax + delivery + materials.reduce((s, m) => s + m.cost, 0) };
  });
  return { path, item, need, at, parts, cost: parts.reduce((s, p) => s + p.cost, 0), missing: parts.some((p) => p.missing) };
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

/** A limited edition that's in the shoppe's own Products table, pasted this month: it can be ordered, whatever the list says. */
const hasNow = (s: Shoppe, item: string, now = new Date()) => { const at = new Date(s.productsAt ?? 0); return at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && !!s.products?.some((p) => p.name.toLowerCase() === item.toLowerCase()); };

export interface MadeCost { recipe: Recipe; /** Some colors aren't picked: this is with the cheapest ones. */ from: boolean; materials: number; labor: number; tax: number; /** The doubloons for one order, when they're counted. */ doubloons: Doubs | null;
  /** All of it for one. The doubloons are in here for what's sold on the dock: you deliver that yourself. Who ordered something pays them for the rest. */ each: number; sell: number | null; /** A price or a wage that isn't known yet. */ missing: string[] }
/** What each thing this shoppe can make costs it: materials at what it pays for them, and its wages. Use/Cost is what
 *  it charges others for a material in an order, so that only stands in when it doesn't buy the material. */
export function shoppeCosts(s: Shoppe, usual: (item: string) => Source | null = () => null, taxes: Taxes | null = null, wages: PerLabor<number | null> = s.wages, tickets: (item: string) => Tickets | null = () => null, delivery: (item: string) => Doubs | null = () => null): MadeCost[] {
  const line = new Map(s.stock.map((l) => [l.item, l])), pays = (m: string) => paidFor(line.get(m), usual(m), tickets(m)).price;
  // The same few open lines are in hundreds of recipes
  const known = new Map<string, number | null>(), priceOf = (m: string) => { let p = known.get(m); if (p === undefined) known.set(m, (p = optionsOf(m) ? cheapest(m, pays)?.price ?? null : pays(m))); return p; };
  return [...RECIPES.values()].filter((r) => r.trade === s.trade && (orderable(r.item) !== false || line.has(r.item) || hasNow(s, r.item))).map((recipe) => {
    const missing: string[] = [];
    const materials = recipe.materials.reduce((sum, [m, n]) => {
      const price = priceOf(m);
      if (price === null) missing.push(m);
      return sum + n * (price ?? 0);
    }, 0);
    const labor = LABORS.reduce((sum, l) => {
      if (recipe.hours[l] && wages[l] === null) missing.push(`${l} wage`);
      return sum + recipe.hours[l] * (wages[l] ?? 0);
    }, 0);
    const tax = taxes ? orderTax(recipe, taxes) : 0, doubloons = delivery(recipe.item), mine = recipe.toOrder ? 0 : doubloons?.poe ?? 0;
    return { recipe, from: isOpen(recipe), materials: materials / recipe.makes, labor: labor / recipe.makes, tax: tax / recipe.makes, doubloons, each: (materials + labor + tax + mine) / recipe.makes, sell: line.get(recipe.item)?.sell ?? null, missing };
  });
}
