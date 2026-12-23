// What the Barnacle for Business window is showing, and how its pages save.
import { loadAll, saveAll, type Everything, type Usual } from "./biz-db";
import type { Helper, Shoppe } from "./biz-types";
import { shoppeCosts, type Context } from "./biz-tree";

export type Tab = "overview" | "orders" | "staff" | "restock" | "costs";
export const state = {
  me: "", ocean: "emerald",
  page: "shoppes" as "shoppes" | "recipes" | "staff",
  shoppe: null as string | null, tab: "overview" as Tab,
  /** A form that's open. The page isn't drawn again under it when something else changes. */
  form: null as string | null,
  all: { shoppes: [], staff: [], usual: [] } as Everything,
};
/** Only this ocean's: they have nothing to do with each other. */
export const shoppes = () => state.all.shoppes.filter((s) => s.ocean === state.ocean);
export const staff = () => state.all.staff.filter((h) => h.ocean === state.ocean);
export const shoppeById = (id: string | null) => state.all.shoppes.find((s) => s.id === id) ?? null;

let draw: () => void = () => {}, tell: (text: string, undo?: () => void) => void = () => {};
export const wire = (d: typeof draw, t: typeof tell) => { draw = d; tell = t; };
export const render = () => draw();
export const say: typeof tell = (t, u) => tell(t, u);
export const open = (form: string | null) => { state.form = form; draw(); };
export async function reload() { state.all = await loadAll(); }
export async function store(v: { shoppes?: Shoppe[]; staff?: Helper[]; usual?: Usual[] }) {
  try { await saveAll(v); await reload(); } catch (e) { say(`That couldn't be saved (${String(e)}).`); }
  if (!state.form) draw(); // never under a form that's being filled in
}
/** Changes a few things about a shoppe, on top of whatever was saved meanwhile. */
export const patch = (s: Shoppe, p: Partial<Shoppe>) => store({ shoppes: [{ ...(shoppeById(s.id) ?? s), ...p }] });

export const usual = (item: string) => state.all.usual.find((u) => u.item === item) ?? null;
/** What an item costs on the dock, as far as your own shoppes know: what they pay for it, or count it as. */
export function dockPrice(item: string): number | null {
  const lines = shoppes().flatMap((s) => s.stock.filter((l) => l.item === item));
  const buys = lines.map((l) => l.buy ?? l.use).filter((x): x is number => x !== null);
  return buys.length ? Math.min(...buys) : null;
}
export function sellPrice(item: string): number | null {
  const sells = shoppes().flatMap((s) => s.stock.filter((l) => l.item === item && l.sell !== null).map((l) => l.sell!));
  return sells.length ? Math.max(...sells) : null;
}
export const context = (): Context => ({ shoppes: shoppes(), usual, price: dockPrice });
export const costs = (s: Shoppe) => shoppeCosts(s, usual);
