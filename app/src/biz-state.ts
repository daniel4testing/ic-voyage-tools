// What the Barnacle for Business window is showing, and how its pages save.
import { loadAll, loadLedgers, saveAll, saveLedger, type Everything, type Usual } from "./biz-db";
import type { Choices, Ledger } from "./biz-ledger";
import type { Helper, Shoppe } from "./biz-types";
import { hint, row, small } from "./biz-look";
import { clock, day } from "./history-look";
import { load, save } from "./util";
import { freshTaxes, taxesOf } from "./biz-tax";
import { shoppeCosts, type Context } from "./biz-tree";

export type Tab = "overview" | "orders" | "staff" | "restock" | "costs" | "ledger";
export const state = {
  me: "", ocean: "emerald",
  page: "shoppes" as "shoppes" | "recipes" | "staff" | "ledger" | "phone",
  shoppe: null as string | null, tab: "overview" as Tab,
  /** A form that's open. The page isn't drawn again under it when something else changes. */
  form: null as string | null,
  all: { shoppes: [], staff: [], usual: [] } as Everything,
  /** Every shoppe's records, once a page of the ledger asked for them. */
  ledgers: null as Map<string, Ledger> | null,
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
export const context = (): Context => ({ shoppes: shoppes(), usual, price: dockPrice, taxes: taxesOf(state.ocean) });
export const costs = (s: Shoppe) => shoppeCosts(s, usual, taxesOf(s.ocean));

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
