// Setting up a shoppe (2.0.0-beta.4): walk into it with the game open, and tick off its pages one by one. The first three are
// read while Barnacle watches; the others the game copies for you. The same list is in the small window beside the game.
import { BUSINESS_SETUP } from "./biz-db";
import { cardWith, hint, link, main, row, small } from "./biz-look";
import { render, staff } from "./biz-state";
import { LABORS, type Helper, type Shoppe, type StepKey } from "./biz-types";
import { num, quiet } from "./history-look";
import { el } from "./util";

export type { StepKey };
export interface SetupStep { key: StepKey; name: string; done: boolean; /** When it was last brought up to date, if that's known. */ at: number | null; /** What Barnacle has of it. */ has: string; /** What to do in the game. */ how: string; paste?: true; optional?: true }

export function setupSteps(s: Shoppe, everybody: Helper[] = staff()): SetupStep[] {
  const people = everybody.filter((h) => h.jobs.some((j) => j.shoppe === s.id)).length, priced = s.stock.filter((l) => l.buy !== null || l.sell !== null || l.use !== null).length;
  const seen = (k: StepKey) => s.seen?.[k]?.at ?? null, last = (k: StepKey, at?: number | null) => Math.max(seen(k) ?? 0, at ?? 0) || null;
  return [
    { key: "orders", name: "Orders", done: s.ordersAt !== null, at: last("orders", s.ordersAt), has: s.orders.length < s.ordersTotal ? `${num(s.orders.length)} of ${num(s.ordersTotal)}` : `${num(s.orders.length)} ${s.orders.length === 1 ? "order" : "orders"}`, how: "Open Manage Orders" },
    { key: "wages", name: "Wages", done: LABORS.every((l) => s.wages[l] !== null), at: seen("wages"), has: LABORS.map((l) => s.wages[l] ?? "?").join(" / "), how: "Open Wages and Charged rates" },
    { key: "staff", name: "Staff", done: people > 0, at: seen("staff"), has: `${num(people)} ${people === 1 ? "pirate" : "pirates"}`, how: "Open Staff" },
    { key: "prices", name: "Prices", done: priced > 0, at: seen("prices") ?? (s.seen?.inventory ? null : s.stockAt), has: `${num(priced)} ${priced === 1 ? "thing" : "things"}`, how: "Open the prices page and double-click its tab", paste: true },
    { key: "inventory", name: "Inventory and coffers", done: s.coffers !== null, at: seen("inventory") ?? s.coffersAt ?? null, has: `${num(s.coffers ?? 0)} PoE in the coffers`, how: "Open the inventory and double-click its tab", paste: true },
    { key: "products", name: "Products", done: !!s.products?.length, at: last("products", s.productsAt), has: `${num(s.products?.length ?? 0)} things it can make`, how: "Open the prices page and double-click Products", paste: true, optional: true },
    { key: "records", name: "Building Records", done: s.recordsAt !== null, at: seen("records") ?? s.recordsAt, has: "In the ledger", how: "Open them, select a bit of the list, then press Ctrl+A and Ctrl+C", paste: true, optional: true },
  ];
}
/** How much of it is done, without what's optional. */
export const setupLeft = (s: Shoppe, everybody: Helper[] = staff()) => { const must = setupSteps(s, everybody).filter((x) => !x.optional); return { done: must.filter((x) => x.done).length, all: must.length }; };

const hidden = (): string[] => { try { const l = JSON.parse(localStorage.getItem(BUSINESS_SETUP) ?? "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
export const needsSetup = (s: Shoppe) => { const { done, all } = setupLeft(s); return done < all && !hidden().includes(s.id); };
/** Set by the window: starts watching for this shoppe, and reads the clipboard. */
export const setup = { start: (_s: Shoppe) => {}, paste: () => {} };

/** On a shoppe's own page, until it's done. */
export function setupCard(s: Shoppe): HTMLElement[] {
  if (!needsSetup(s)) return [];
  const list = setupSteps(s), { done, all } = setupLeft(s), next = list.find((x) => !x.done);
  return [cardWith("Set up this shoppe", quiet(`${done} of ${all} done`), hint("Go to it in the game. Barnacle gets small, sits beside the game and ticks these off as you open them. What you copy there comes in by itself."),
    el("ol", { className: "bz-start" }, ...list.map((x) => el("li", { className: x.done ? "done" : x === next ? "next" : "" }, el("span", { className: "tick", textContent: x.done ? "✓" : "○", ariaLabel: x.done ? "Done" : "Not done yet" }),
      el("div", {}, el("b", { textContent: x.optional ? `${x.name} (optional)` : x.name }), el("small", { className: "isl quiet", textContent: x.done ? x.has : `${x.how}.` })), ...(!x.done && x.paste ? [small("Paste", () => setup.paste(), `setup:${x.key}`)] : [])))),
    row(main("Set it up with the game open", () => setup.start(s), "setup:start"), link("Hide this", () => { localStorage.setItem(BUSINESS_SETUP, JSON.stringify([...hidden(), s.id].slice(-200))); render(); }, "setup:hide")))];
}
