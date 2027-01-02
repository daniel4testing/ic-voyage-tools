// The Supply run: what you set for it, kept on this PC, and what your shoppes on one island need.
import { namesOf } from "./biz-names";
import { marketAt, type Offer } from "./biz-market";
import { hasMap, HULLS } from "./biz-sea";
import { needsOf, spareIn, type ShoppeNeeds, type Wishes } from "./biz-supply-need";
import { costs, shoppes, state } from "./biz-state";
import { supply, type Bids, type Result, type Setup, type Want } from "./biz-supply";
import { isOpen, makersOf, recipeOf, RECIPES } from "./biz-tree";
import type { Shoppe } from "./biz-types";
import { load, save } from "./util";

/** Said for the shoppes on one island. `qty`: from before you could say it for each shoppe (moveOld). */
export interface Said extends Wishes { choice: Record<string, string>; now: string[]; qty?: Record<string, number> }
export interface Kept { limit: number; perLeague: number; ship: string; both: boolean; bids: Bids; home: string | null; homes: Record<string, Partial<Said>>; /** A plan was seen once. */ seen?: true }
const KEY = "ivt_supply";
const all = () => load<Record<string, Partial<Kept>>>(KEY, {});
export const MOST_LEAGUES = 40;
export function kept(ocean = state.ocean): Kept {
  const k = all()[ocean] ?? {}, whole = (v: unknown, most: number, or: number) => (typeof v === "number" && v >= 0 && v <= most ? Math.floor(v) : or);
  return { limit: whole(k.limit, MOST_LEAGUES, 12), perLeague: whole(k.perLeague, 9999, 30), ship: k.ship && HULLS[k.ship] ? k.ship : "Sloop", both: k.both === true, bids: k.bids ?? {}, home: k.home ?? null, homes: k.homes ?? {}, ...(k.seen ? { seen: true as const } : {}) };
}
export const keep = (p: Partial<Kept>, ocean = state.ocean) => save(KEY, { ...all(), [ocean]: { ...kept(ocean), ...p } });
export const said = (home: string): Said => { const h = kept().homes[home]; return { want: h?.want ?? {}, make: h?.make ?? {}, choice: h?.choice ?? {}, now: h?.now ?? [] }; };
export const keepSaid = (home: string, p: Partial<Said>) => keep({ homes: { ...kept().homes, [home]: { ...said(home), ...p } } });
export const everSeen = () => Object.values(all()).some((k) => k.seen);

/** The islands with your shoppes on them, that are on the ocean's map. */
export const homes = (): string[] => (hasMap(state.ocean) ? [...new Set(shoppes().map((s) => s.island).filter(Boolean))].sort() : []);
export const homeNow = (): string | null => { const list = homes(), h = kept().home; return h && list.includes(h) ? h : list[0] ?? null; };
export const shoppesAt = (home: string): Shoppe[] => shoppes().filter((s) => s.island === home);

/** One of your shoppes there can make it. Things with colors to pick are left alone: their materials aren't known. */
function making(item: string, here: ShoppeNeeds[]): Want["make"] {
  const r = recipeOf(item), s = r && !isOpen(r) ? makersOf(item, here.map((n) => n.shoppe))[0] : undefined;
  if (!r || !s) return undefined;
  const c = costs(s).find((x) => x.recipe.item === r.item);
  return { shoppe: s.name, makes: r.makes, materials: r.materials, work: !c || c.missing.some((m) => m.endsWith(" wage")) ? null : (c.labor + c.tax) * r.makes, spare: spareIn(here.find((n) => n.shoppe === s)!) };
}
export const eachNeeds = (home: string): ShoppeNeeds[] => needsOf(shoppesAt(home), said(home));
/** What to get for all of these shoppes together. */
export function needs(home: string): Want[] {
  const here = eachNeeds(home), out = new Map<string, Want>();
  for (const n of here) for (const r of n.rows) if (r.get) { const w = out.get(r.item) ?? { item: r.item, qty: 0, for: [] }; w.qty += r.get; w.for.push(n.shoppe.name); out.set(r.item, w); }
  return [...out.values()].map((w) => ({ ...w, make: making(w.item, here) }));
}
/** How many you want of something in a shoppe. Null: what its maximum says again. */
export function setWish(kind: "want" | "make", home: string, shoppe: string, item: string, n: number | null) {
  const was = said(home)[kind], { [item]: _, ...rest } = was[shoppe] ?? {};
  keepSaid(home, { [kind]: { ...was, [shoppe]: n === null ? rest : { ...rest, [item]: n } } });
  return () => keepSaid(home, { [kind]: was });
}
export interface Change { home: string; shoppe: string; items: Record<string, number | null> }
/** Many at once, for more than one shoppe, also on other islands. */
export function setWishes(kind: "want" | "make", changes: Change[]) {
  const was = kept().homes;
  for (const { home, shoppe, items } of changes) {
    const all = said(home)[kind], mine = { ...all[shoppe], ...items };
    keepSaid(home, { [kind]: { ...all, [shoppe]: Object.fromEntries(Object.entries(mine).filter((e): e is [string, number] => e[1] !== null)) } });
  }
  return () => keep({ homes: was });
}
/** Until Jan 2027 an amount to get was for the whole island. It goes to the shoppe that's short of it, or the first that could use it. */
export function moveOld(home: string) {
  const { qty, ...rest } = kept().homes[home] ?? {}, here = shoppesAt(home);
  if (!qty || !here.length) return;
  const want: Wishes["want"] = { ...said(home).want };
  for (const [item, n] of Object.entries(qty)) {
    const short = here.filter((s) => needsOf([s], { want: {}, make: {} })[0].rows.some((r) => r.item === item)), at = short[0] ?? here.find((s) => s.stock.some((l) => l.item === item)) ?? here.find((s) => [...RECIPES.values()].some((r) => r.trade === s.trade && r.materials.some(([m]) => m === item))) ?? here[0];
    for (const s of n ? [at] : short) want[s.id] = { ...want[s.id], [item]: n ? (s.stock.find((l) => l.item === item)?.have ?? 0) + n : 0 };
    if (n) for (const s of short.slice(1)) want[s.id] = { ...want[s.id], [item]: 0 }; // the old number was for all of them
  }
  keep({ homes: { ...kept().homes, [home]: { ...rest, want } } });
}

let kind = "", offers = new Map<string, Offer[]>();
/** Everybody else's prices on an island: your own shoppes don't count. */
export function market(island: string): Offer[] {
  const mine = shoppes(), own = new Set(mine.flatMap((s) => namesOf(s, mine)).map((n) => n.trim().toLowerCase())), id = `${state.ocean}|${marketAt(state.ocean, island)?.at}|${[...own].join("|")}`;
  if (id !== kind) { kind = id; offers = new Map(); }
  let o = offers.get(island);
  if (!o) offers.set(island, (o = (marketAt(state.ocean, island)?.offers ?? []).filter((x) => !own.has(x.store.trim().toLowerCase()))));
  return o;
}
export const setup = (home: string): Setup => { const k = kept(), s = said(home); return { ocean: state.ocean, home, limit: k.limit, perLeague: k.perLeague, ship: k.ship, both: k.both, choice: s.choice, now: s.now, bids: k.bids }; };

let last: { id: string; r: Result } | null = null;
/** The plan. Worked out again only when something it's made from changed. */
export function plan(home: string): Result {
  const wants = needs(home), s = setup(home), id = JSON.stringify([wants, s, marketAt(state.ocean, home)?.at]);
  if (last?.id !== id) last = { id, r: supply(wants, s, market, Date.now()) };
  return last.r;
}
