// The Supply run: what you set for it, kept on this PC, and what your shoppes on one island need.
import { namesOf } from "./biz-names";
import { shortOf } from "./biz-due";
import { marketAt, type Offer } from "./biz-market";
import { hasMap, HULLS } from "./biz-sea";
import { costs, shoppes, state } from "./biz-state";
import { supply, type Bids, type Result, type Setup, type Want } from "./biz-supply";
import { ITEMS, isOpen, makersOf, recipeOf } from "./biz-tree";
import type { Shoppe } from "./biz-types";
import { load, save } from "./util";

/** Said for the shoppes on one island. `qty`: how many you want of something, whatever Restock says. 0: leave it out. */
export interface Said { qty: Record<string, number>; choice: Record<string, string>; now: string[] }
export interface Kept { limit: number; perLeague: number; ship: string; both: boolean; bids: Bids; home: string | null; homes: Record<string, Said>; /** A plan was seen once. */ seen?: true }
const KEY = "ivt_supply";
const all = () => load<Record<string, Partial<Kept>>>(KEY, {});
export const MOST_LEAGUES = 40;
export function kept(ocean = state.ocean): Kept {
  const k = all()[ocean] ?? {}, whole = (v: unknown, most: number, or: number) => (typeof v === "number" && v >= 0 && v <= most ? Math.floor(v) : or);
  return { limit: whole(k.limit, MOST_LEAGUES, 12), perLeague: whole(k.perLeague, 9999, 30), ship: k.ship && HULLS[k.ship] ? k.ship : "Sloop", both: k.both === true, bids: k.bids ?? {}, home: k.home ?? null, homes: k.homes ?? {}, ...(k.seen ? { seen: true as const } : {}) };
}
export const keep = (p: Partial<Kept>, ocean = state.ocean) => save(KEY, { ...all(), [ocean]: { ...kept(ocean), ...p } });
export const said = (home: string): Said => { const h = kept().homes[home]; return { qty: h?.qty ?? {}, choice: h?.choice ?? {}, now: h?.now ?? [] }; };
export const keepSaid = (home: string, p: Partial<Said>) => keep({ homes: { ...kept().homes, [home]: { ...said(home), ...p } } });
export const everSeen = () => Object.values(all()).some((k) => k.seen);

/** The islands with your shoppes on them, that are on the ocean's map. */
export const homes = (): string[] => (hasMap(state.ocean) ? [...new Set(shoppes().map((s) => s.island).filter(Boolean))].sort() : []);
export const homeNow = (): string | null => { const list = homes(), h = kept().home; return h && list.includes(h) ? h : list[0] ?? null; };
export const shoppesAt = (home: string): Shoppe[] => shoppes().filter((s) => s.island === home);

/** One of your shoppes there can make it. Things with colors to pick are left alone: their materials aren't known. */
function making(item: string, here: Shoppe[]): Want["make"] {
  const r = recipeOf(item), s = r && !isOpen(r) ? makersOf(item, here)[0] : undefined;
  if (!r || !s) return undefined;
  const c = costs(s).find((x) => x.recipe.item === r.item);
  return { shoppe: s.name, makes: r.makes, materials: r.materials, work: !c || c.missing.some((m) => m.endsWith(" wage")) ? null : (c.labor + c.tax) * r.makes,
    spare: Object.fromEntries(s.stock.map((l) => [l.item, Math.max(0, l.have - Math.max(l.min, l.max))])) };
}
/** What Restock says these shoppes are short of, and what you added or changed. */
export function needs(home: string): Want[] {
  const here = shoppesAt(home), out = new Map<string, Want>(), mine = said(home);
  for (const s of here) for (const n of shortOf(s)) { const w = out.get(n.item) ?? { item: n.item, qty: 0, for: [] }; w.qty += n.get; w.for.push(s.name); out.set(n.item, w); }
  for (const [item, qty] of Object.entries(mine.qty)) { if (qty) out.set(item, { item, qty, for: out.get(item)?.for ?? [] }); else out.delete(item); }
  return [...out.values()].filter((w) => ITEMS.includes(w.item)).map((w) => ({ ...w, make: making(w.item, here) }));
}
/** What Restock alone says. */
export const restocks = (home: string, item: string) => shoppesAt(home).reduce((n, s) => n + (shortOf(s).find((x) => x.item === item)?.get ?? 0), 0);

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
