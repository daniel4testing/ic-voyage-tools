// What the Barnacle for Business window is showing, and how its pages save.
import { forgetUsual, loadAll, loadLedgers, loadLinks, saveAll, saveLedger, type Everything, type Usual } from "./biz-db";
import { boughtLately, type Choices, type Ledger, type Tickets } from "./biz-ledger";
import type { Goal, Helper, Shoppe } from "./biz-types";
import type { Link } from "./biz-share";
import { hint, row, small } from "./biz-look";
import { clock, day } from "./history-look";
import { load, save } from "./util";
import { freshTaxes, taxesOf } from "./biz-tax";
import { makersOf, shoppeCosts, type Context, type Source, type Doubs, type Way } from "./biz-tree";
import { counted, deliveryOf, doubloonPrice } from "./biz-doubloons";
import { keepPay, paidAt } from "./biz-labor";

export type Tab = "overview" | "orders" | "staff" | "restock" | "prices" | "costs" | "goals" | "ledger" | "sharing" | /** Behind its own button, not among the tabs. */ "settings";
export const state = {
  me: "", ocean: "emerald",
  page: "shoppes" as "shoppes" | "recipes" | "staff" | "goals" | "ledger" | "phone" | "supply",
  shoppe: null as string | null, tab: "overview" as Tab,
  /** A form that's open. The page isn't drawn again under it when something else changes. */
  form: null as string | null,
  all: { shoppes: [], staff: [], usual: [], goals: [] } as Everything,
  /** The shoppes that are shared, by their id. */
  links: new Map<string, Link>(),
  /** Every shoppe's records, once a page of the ledger asked for them. */
  ledgers: null as Map<string, Ledger> | null,
};
/** Only this ocean's: they have nothing to do with each other. */
export const shoppes = () => state.all.shoppes.filter((s) => s.ocean === state.ocean);
export const staff = () => state.all.staff.filter((h) => h.ocean === state.ocean);
export const goals = () => state.all.goals.filter((g) => g.ocean === state.ocean);
export const shoppeById = (id: string | null) => state.all.shoppes.find((s) => s.id === id) ?? null;

let draw: () => void = () => {}, tell: (text: string, undo?: () => void) => void = () => {};
export const wire = (d: typeof draw, t: typeof tell) => { draw = d; tell = t; };
export const render = () => draw();
export const say: typeof tell = (t, u) => tell(t, u);
export const open = (form: string | null) => { state.form = form; draw(); };
let edits = 0, saving = 0;
/** What's saved. While something else is being saved it's left alone: that one reads it again when it's done. */
export async function reload() { const at = edits, [all, links] = await Promise.all([loadAll(), loadLinks()]); if (!saving && at === edits) { state.all = all; state.links = links; } }
const over = <T extends object>(list: T[], put: T[] | undefined, key: keyof T) => (put ? [...list.map((x) => put.find((p) => p[key] === x[key]) ?? x), ...put.filter((p) => !list.some((x) => x[key] === p[key]))] : list);
export async function store(v: { shoppes?: Shoppe[]; staff?: Helper[]; usual?: Usual[]; goals?: Goal[] }) {
  // On screen right away, so the next change is made on top of this one and not on what was there before
  edits++; saving++;
  state.all = { shoppes: over(state.all.shoppes, v.shoppes, "id"), staff: over(state.all.staff, v.staff, "id"), usual: over(state.all.usual, v.usual, "item"), goals: over(state.all.goals, v.goals, "id") };
  try { await saveAll(v).finally(() => { saving--; }); await reload(); } catch (e) { say(`That couldn't be saved (${String(e)}).`); await reload().catch(() => undefined); }
  if (!state.form) draw(); // never under a form that's being filled in
}
/** Reads the records again, if they were wanted before. */
export async function reloadLedgers(first = false) { if (first || state.ledgers) state.ledgers = await loadLedgers(); }
export const ledgerOf = (id: string): Ledger => state.ledgers?.get(id) ?? { id, lines: [], spans: [] };
export async function storeLedger(l: Ledger, s: Shoppe) {
  try { await saveLedger(l, s); await reload(); await reloadLedgers(true); } catch (e) { say(`That couldn't be saved (${String(e)}).`); }
  if (!state.form) draw();
}
const CHOICES = "ivt_ledger_lines";
/** What you said about lines Barnacle didn't know. */
export const choices = (): Choices => load<Choices>(CHOICES, {});
export const choose = (kind: string, as: Choices[string]) => { save(CHOICES, { ...choices(), [kind]: as }); draw(); };
/** Changes a few things about a shoppe, on top of whatever was saved meanwhile. */
export const patch = (s: Shoppe, p: Partial<Shoppe>) => store({ shoppes: [{ ...(shoppeById(s.id) ?? s), ...p }] });

/** What a shoppe pays from now on. Staff who took the job before keep their pay, like in the game. */
export function setWages(s: Shoppe, wages: Shoppe["wages"]) {
  const now = shoppeById(s.id) ?? s, next = { ...now, wages }, kept = keepPay(now, next, state.all.staff), before = state.all.staff.filter((h) => kept.some((k) => k.id === h.id));
  void store({ shoppes: [next], staff: kept }).then(() => say(kept.length ? paySaid(now, kept.length) : `${now.name}'s wages are saved.`, () => void store({ shoppes: [now], staff: before })));
}
export const paySaid = (s: Shoppe, n: number) => `${s.name}'s wages are saved. ${n === 1 ? "One pirate" : `${n} pirates`} already there ${n === 1 ? "keeps" : "keep"} the pay they took the job for.`;

/** How you get an item at a shoppe, when you said so there. Without a shoppe: what counts where none of yours makes the thing it's for. */
export const usual = (item: string, s: Shoppe | null): Source | null => (s ? (shoppeById(s.id) ?? s).own[item] : state.all.usual.find((u) => u.item === item)) ?? null;
/** Says how you get an item at a shoppe, there and nowhere else. Null: Barnacle works it out. */
export async function setUsual(item: string, s: Shoppe | null, source: Source | null) {
  if (s) { const { [item]: _, ...own } = (shoppeById(s.id) ?? s).own; await patch(s, { own: source ? { ...own, [item]: source } : own }); }
  else if (source) await store({ usual: [{ ...source, item }] });
  else { await forgetUsual(item); await reload(); if (!state.form) draw(); }
}
/** What an item costs on the dock, as far as your own shoppes know: what they pay for it, or count it as. The one it's for goes first. */
export function dockPrice(item: string, at: Shoppe | null = null): number | null {
  const here = at?.stock.find((l) => l.item === item), own = here?.buy ?? here?.use ?? null;
  if (own !== null) return own;
  const lines = shoppes().flatMap((s) => s.stock.filter((l) => l.item === item));
  const buys = lines.map((l) => l.buy ?? l.use).filter((x): x is number => x !== null);
  return buys.length ? Math.min(...buys) : null;
}
/** The best price one of your shoppes sells it at, or what this one sells it at. */
export function sellPrice(item: string, at: Shoppe | null = null): number | null {
  const own = at?.stock.find((l) => l.item === item)?.sell ?? null;
  if (own !== null) return own;
  const sells = shoppes().flatMap((s) => s.stock.filter((l) => l.item === item && l.sell !== null).map((l) => l.sell!));
  return sells.length ? Math.max(...sells) : null;
}
/** Your own price for a material at this shoppe. Null: back to what the shoppe's prices page says. */
export async function setPrice(s: Shoppe, item: string, price: number | null) {
  const own = usual(item, s), way = own?.way ?? (makersOf(item, shoppes()).length ? "make" : "dock");
  if (price === null && (way === "dock" || way === "make")) return setUsual(item, s, null);
  await setUsual(item, s, { ...(own ?? { way, qty: null }), price });
}
/** How you get a material at this shoppe. Null: Barnacle works it out. */
export async function setWay(s: Shoppe, item: string, way: Way | null) {
  const own = usual(item, s);
  await setUsual(item, s, way === null && own?.price == null ? null : { qty: null, price: way === "plunder" ? null : own?.price ?? null, way: way ?? "dock" });
}
/** The bid tickets for a material in the last eight weeks of records: this shoppe's, or without one, those of all of them. */
export function tickets(item: string, s: Shoppe | null): Tickets | null {
  if (!state.ledgers) return null;
  const at = (x: Shoppe) => boughtLately(ledgerOf(x.id)).get(item.toLowerCase());
  if (s) return at(s) ?? null;
  const all = shoppes().map(at).filter((x): x is Tickets => !!x?.bid);
  if (!all.length) return null;
  const add = (k: "bid" | "dock") => all.reduce<Tickets["bid"]>((t, x) => (x[k] ? { qty: (t?.qty ?? 0) + x[k].qty, paid: (t?.paid ?? 0) + x[k].paid, last: Math.max(t?.last ?? 0, x[k].last) } : t), null);
  return { bid: add("bid"), dock: add("dock") };
}
let asked = false;
/** The records say what the tickets cost, so the pages with costs need them too. */
export function needRecords() { if (state.ledgers || asked) return; asked = true; void reloadLedgers(true).catch(() => { state.ledgers = new Map(); }).then(() => { if (!state.form) draw(); }); }
/** What the doubloons for one order cost on an ocean, when you count them. */
export const delivery = (ocean: string) => (item: string): Doubs | null => {
  if (!counted(ocean)) return null;
  const { qty, more } = deliveryOf(item, ocean), each = doubloonPrice(ocean);
  return { qty, more, poe: qty === null || each === null ? null : qty * each };
};
export const context = (): Context => ({ shoppes: shoppes(), usual, price: dockPrice, tickets, taxes: taxesOf(state.ocean), delivery: delivery(state.ocean), paid: (s) => paidAt(s, staff()) });
export const costs = (s: Shoppe) => shoppeCosts(s, (item) => usual(item, s), taxesOf(s.ocean), paidAt(s, state.all.staff), (item) => tickets(item, s), delivery(s.ocean));

/** Under the costs: from when the tax values are, and a way to read them again. */
export function taxNote(): HTMLElement {
  const at = taxesOf(state.ocean)?.at ?? null;
  const again = small("Check again", () => {
    again.disabled = true;
    void freshTaxes(state.ocean, true).then((news) => {
      if (!state.form) draw();
      say(news === "new" ? "The tax values changed, and your costs with them." : news === "failed" || !taxesOf(state.ocean) ? "Couldn't read the game's Tax Rates page. Try again in a while." : "Your tax values are up to date.");
    });
  }, "tax");
  return row(hint(at !== null ? `Sales tax is in the cost: you pay it on every order, also your own. The game can change it without notice. These are its values from ${day(at)}, ${clock(at)}.`
    : "The game's sales tax isn't counted, because its Tax Rates page couldn't be read yet. You pay it on every order, also your own, so what's left is less than this."), again);
}
