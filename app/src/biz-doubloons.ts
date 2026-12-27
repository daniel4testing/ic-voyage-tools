// Barnacle for Business: the doubloons an order takes to deliver. Whoever delivers it pays them, on top of the PoE. Counting
// them is up to you: a switch, with what a doubloon costs you, for each ocean. Kept on this PC only.
import { picksIn } from "./biz-colors";
import { DARK_SEAS, DOUBLOONS, NOT_KNOWN, SWORD_COLORS } from "./biz-doubloon-data";
import { limitedKind } from "../../worker/src/limited-data";
import { load, save } from "./util";

export interface Delivery { /** Doubloons for one order. Null: not known. */ qty: number | null; /** Some of its colors usually take more, and it isn't known how many. */ more: boolean; /** You typed it. */ own: boolean }
interface Setting { on: boolean; price: number | null; /** Your own number for a thing, where the list is wrong or has none. */ own: Record<string, number> }

const KEY = "ivt_business_doubloons", NONE: Setting = { on: false, price: null, own: {} };
const LIST = new Map(Object.entries(DOUBLOONS).flatMap(([n, items]) => items.map((i): [string, number] => [i, Number(n)]))), UNKNOWN = new Set(NOT_KNOWN);

/** Cerulean is played with a subscription: nothing costs doubloons there. */
export const hasDoubloons = (ocean: string) => ocean !== "cerulean";
export const doubloonsOf = (ocean: string): Setting => ({ ...NONE, ...load<Record<string, Partial<Setting>>>(KEY, {})[ocean] });
export const setDoubloons = (ocean: string, v: Partial<Setting>) => save(KEY, { ...load<Record<string, Setting>>(KEY, {}), [ocean]: { ...doubloonsOf(ocean), ...v } });
export const counted = (ocean: string) => hasDoubloons(ocean) && doubloonsOf(ocean).on;
/** What a doubloon counts at, when they're counted and you said what one costs. */
export const doubloonPrice = (ocean: string): number | null => (counted(ocean) ? doubloonsOf(ocean).price : null);

/** What an order of it takes there, by the wiki's list and the colors picked. */
export function listed(item: string, ocean: string): Omit<Delivery, "own"> {
  const picks = LIST.has(item) || UNKNOWN.has(item) || limitedKind(item) ? null : picksIn(item), base = picks?.base ?? item, plain = (ocean === "obsidian" ? DARK_SEAS[base] : undefined) ?? LIST.get(base);
  if (plain === undefined) {
    const kind = limitedKind(base); // one that came with a newer list of limited editions: paints take 1
    return { qty: UNKNOWN.has(base) || kind === "ship" ? null : kind === "paint" ? 1 : 0, more: false };
  }
  const colors = picks?.picks ?? [], black = colors.filter((c) => c === "black").length, purple = colors.filter((c) => c === "purple").length, sword = SWORD_COLORS[base];
  if (sword) return { qty: plain + (black && purple ? sword[4] : black ? sword[black - 1] : purple ? sword[1 + purple] : 0), more: false };
  return { qty: plain, more: plain > 0 && (black > 0 || purple > 0 || colors.includes("gold")) };
}
export function deliveryOf(item: string, ocean: string): Delivery {
  const own = doubloonsOf(ocean).own[item];
  return own !== undefined ? { qty: own, more: false, own: true } : { ...listed(item, ocean), own: false };
}
/** Your own number for a thing. Null: back to the list's. */
export function setOwn(item: string, ocean: string, qty: number | null) {
  const { [item]: _, ...own } = doubloonsOf(ocean).own;
  setDoubloons(ocean, { own: qty === null ? own : { ...own, [item]: qty } });
}
/** "3", "3+" when it's more in that color, "?" when it isn't known. */
export const inWords = (d: Pick<Delivery, "qty" | "more">) => (d.qty === null ? "?" : `${d.qty.toLocaleString("en-US")}${d.more ? "+" : ""}`);
