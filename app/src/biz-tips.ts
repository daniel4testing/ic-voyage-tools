// Barney's pop-ups over the game (2.0), while it's watched: he points at the next thing to copy, one at a time. The inventory
// first, then the prices, the products and the Building Records. This says what he points at and where; the pop-up is a
// window of our own (tip.html) that the app keeps over the game, and clicks go through it to the game.
import { BUSINESS_COPIED } from "./biz-db";
import type { Box } from "./biz-see";
import type { Spots } from "./biz-spots";
import type { Shoppe } from "./biz-types";

const DAY = 86_400_000;
export type TipStep = "inventory" | "prices" | "products" | "records";
type Marks = Partial<Record<TipStep, number>>;
const marks = (): Record<string, Marks> => { try { const m = JSON.parse(localStorage.getItem(BUSINESS_COPIED) ?? "{}"); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch { return {}; } };
/** Remembers when something of a shoppe was last copied: the shoppe itself has one date for its stock and its prices together. */
export function wasCopied(shoppe: string, what: TipStep, now = Date.now()) {
  const { [shoppe]: had, ...rest } = marks(); // the last one used goes to the end
  localStorage.setItem(BUSINESS_COPIED, JSON.stringify(Object.fromEntries([...Object.entries(rest), [shoppe, { ...had, [what]: now }]].slice(-100))));
}
/** What Barnacle doesn't have yet or has from too long ago, in the order he asks for it. What somebody you share the shoppe with copied counts too. What a shoppe can make rarely changes. */
export function due(s: Pick<Shoppe, "id" | "productsAt" | "recordsAt" | "seen">, now = Date.now()): TipStep[] {
  const m = marks()[s.id] ?? {}, days = { inventory: 1, prices: 1, products: 7, records: 1 }, at = { inventory: 0, prices: 0, products: s.productsAt ?? 0, records: s.recordsAt ?? 0 };
  return (Object.keys(days) as TipStep[]).filter((k) => now - Math.max(m[k] ?? 0, at[k], s.seen?.[k]?.at ?? 0) > days[k] * DAY);
}

/** Everything in pixels of the game's window. */
export interface Tip { text: string; /** What he points at. */ mark: Box | null; /** Where he stands. */ side: "right" | "left" | "under" | "in" | "scene"; at: Box }
const GO: Record<TipStep, string> = {
  inventory: "Click Manage the Shoppe and open your inventory. I'll show you what to copy there.",
  prices: "Next, your prices. Open Manage prices, and I'll show you the tab.",
  products: "Next, your products. Open Manage prices, and I'll show you the tab.",
  records: "Last one: click Building Records, on the right.",
};
export const DONE = "That's everything. Thank you, Cap!";

/** What Barney shows. `finished`: the last thing was copied a moment ago. `older`: the records were never copied, or long ago, so the first page of them isn't enough. `again`: the records were just opened, so he helps even if they aren't due. `got`: something came in a moment ago. */
export function nextTip(due: TipStep[], s: Spots, { finished = false, older = false, again = false, got = false } = {}): Tip | null {
  if (!s.panel) return null;
  const panel = s.panel;
  const last = s.buttons[s.buttons.length - 1], free = last ? { x0: s.panel.x0, x1: s.panel.x1, y0: last.y1, y1: s.height } : null;
  // With no page open he stands over the shoppe, beside the panel, where he's easy to see
  const say = (text: string): Tip | null => (!s.page ? { text, mark: null, side: "scene", at: panel } : free ? { text, mark: null, side: "under", at: free } : null);
  const point = (text: string, tab: Box): Tip => ({ text, mark: tab, side: "right", at: s.tabs ?? tab });
  if (s.page === "records" && s.list) {
    const say = (text: string): Tip => ({ text, mark: null, side: "in", at: s.list! });
    if (got && !due.includes("records")) return say(due.length ? `Got them! ${GO[due[0]]}` : `Got them! ${DONE}`);
    if (due.includes("records") || again) return say(`${older ? "Click Download older entries until there are no more. Then select" : "Select"} a bit of the list, press Ctrl+A, then Ctrl+C.`);
  }
  if (!due.length) return finished ? say(DONE) : null;
  if (s.page === "inventory" && s.inventory && due.includes("inventory")) return point("Double-click “Inventory” to copy it.", s.inventory);
  if (s.page === "prices") {
    if (s.prices && due.includes("prices")) return point("Double-click “Commodities” to copy your prices.", s.prices);
    if (s.products && due.includes("products")) return point("Double-click “Products” to copy those.", s.products);
  }
  const next = due[0];
  // Orders, staff and wages are read without him
  if (s.page === "other") return null;
  if (next === "records" && !s.page && s.records) return { text: "Click here, and I'll show you how to copy them.", mark: s.records, side: "left", at: s.records };
  return say(GO[next]);
}

/** The pop-up's own window in the game's pixels, and where things are inside it. `scale`: how large Windows shows things. */
export interface Placed { x: number; y: number; w: number; h: number; text: string; mark: [number, number, number, number] | null; side: Tip["side"]; /** The room he has: from the left, and how wide. */ from: number; wide: number }
export function placeTip(t: Tip, game: { width: number; height: number }, scale: number): Placed | null {
  const px = (n: number) => Math.round(n * scale), tall = px(84), edge = 6;
  if (t.side === "under") {
    const w = t.at.x1 - t.at.x0, y = t.at.y0 + px(12), h = Math.min(px(104), game.height - y - 4);
    // No room under the buttons: just left of them, over the shoppe
    if (h < px(70)) return t.at.x0 < px(260) ? null : { x: t.at.x0 - px(256), y: Math.max(0, t.at.y0 - px(100)), w: px(248), h: px(100), text: t.text, mark: null, side: t.side, from: 0, wide: px(248) };
    return { x: t.at.x0, y, w, h, text: t.text, mark: null, side: t.side, from: 0, wide: w };
  }
  if (t.side === "scene") {
    const w = px(370), x = t.at.x0 - px(24) - w;
    return x < 0 ? null : { x, y: t.at.y0, w, h: px(130), text: t.text, mark: null, side: t.side, from: 0, wide: w };
  }
  // In the list's own first line, where the game leaves room on the right
  if (t.side === "in") {
    const w = px(t.text.length > 70 ? 400 : 310), y = Math.max(0, t.at.y0 + 22 - (tall >> 1));
    return t.at.x1 - t.at.x0 < w * 1.5 ? null : { x: t.at.x1 - w - px(14), y, w, h: tall, text: t.text, mark: null, side: t.side, from: 0, wide: w };
  }
  const m = t.mark ?? t.at, wide = px(270), mid = (m.y0 + m.y1) >> 1;
  const left = t.side === "left" ? m.x0 - edge - wide : m.x0 - edge, right = t.side === "left" ? m.x1 + edge : t.at.x1 + edge + wide;
  const x = Math.max(0, left), w = Math.min(game.width, right) - x, y = Math.max(0, mid - (tall >> 1));
  const from = t.side === "left" ? 0 : t.at.x1 + edge - x, room = t.side === "left" ? m.x0 - edge - x : w - from;
  if (room < px(150)) return null;
  return { x, y, w, h: tall, text: t.text, mark: [m.x0 - 4 - x, m.y0 - 3 - y, m.x1 - m.x0 + 8, m.y1 - m.y0 + 6], side: t.side, from, wide: room };
}
