// A long table of orders, put together from what's in view while you scroll. The scroll bar only says roughly how many
// orders there are and which ones are in view: with a hundred of them, one pixel is an order or two. So what's in view is
// laid over what was read before where the orders themselves are the same, and the bar is only used to know where to look.
import type { Order } from "./biz-types";

type Rows = (Order | null)[];
/** What's in view. `at` and `total` are by the scroll bar; `top` and `end`: scrolled all the way, so that side is exact. */
export interface View { at: number; rows: Rows; total: number; top: boolean; end: boolean }
/** Orders that follow each other, without one missing between them. */
interface Part { at: number; rows: Rows; top: boolean; end: boolean }
export interface Scrolled { parts: Part[]; total: number; /** How many the bar said there were, scrolled all the way up: another number there means the table changed. */ topTotal: number | null }

const FIELDS = ["buyer", "item", "qty", "last", "ready", "escrow"] as const;
/** From -1, nothing's the same, to 1. One or two parts read wrong still make it the same order. */
const alike = (a: Order, b: Order) => (2 * FIELDS.filter((k) => a[k] === b[k]).length) / FIELDS.length - 1;
const last = (p: Part) => p.at + p.rows.length;
/** Another date or number is another order, not the same one read wrong. */
const digits = (o: Order) => `${o.last}|${o.qty}|${o.escrow}|${o.ready}`.replace(/[^\d|]/g, "");
/** How many orders the scroll bar can be wrong by. */
const slack = (total: number) => 2 + Math.ceil(total * 0.05);

/** Where the view lies over a part: by how many orders the scroll bar was wrong. Null: they have nothing in common.
 *  A shoppe can have twenty orders in a row that are exactly the same. Those fit anywhere over each other, so they say next
 *  to nothing about where the view is: the more there are of one, the less each of them counts, and then the bar decides. */
function over(part: Part, v: View): number | null {
  const far = slack(v.total), count = new Map<string, number>(), key = (o: Order) => FIELDS.map((k) => o[k]).join("|");
  for (const o of part.rows) if (o) count.set(key(o), (count.get(key(o)) ?? 0) + 1);
  if (v.end && part.end && last(part) - v.rows.length !== v.at && Math.abs(last(part) - v.rows.length - v.at) <= far) return last(part) - v.rows.length - v.at; // both scrolled all the way down
  let best = 0, by: number | null = null;
  for (let n = 0; n <= far; n++) for (const move of n ? [-n, n] : [0]) {
    let score = 0, common = 0;
    v.rows.forEach((o, i) => { const was = part.rows[v.at + move + i - part.at]; if (o && was) { const same = alike(o, was); common += same; score += same === 1 ? 1 / (count.get(key(was)) ?? 1) : same > 0.3 && digits(o) === digits(was) ? same - 0.5 : -0.5; } });
    const held = score - Math.abs(move) * 0.15;
    // Moved only when something says so; where the bar has it, looking alike is enough
    if (common > 0 && (!move || (score > 0 && held > best + 1e-6))) { best = held; by = move; }
  }
  return by;
}


/** Adds what's in view now. Starts again when it's not the same table any more. */
export function scrolled(before: Scrolled | null, v: View): Scrolled {
  const fresh: Scrolled = { parts: [{ at: v.top ? 0 : v.at, rows: v.rows, top: v.top, end: v.end }], total: v.end ? (v.top ? 0 : v.at) + v.rows.length : v.total, topTotal: v.top ? v.total : null };
  if (!before || Math.abs(before.total - v.total) > slack(v.total)) return fresh;
  if (v.top && before.topTotal !== null && before.topTotal !== v.total) return fresh;
  const hits = before.parts.map((part) => ({ part, by: over(part, v) })).filter((h): h is { part: Part; by: number } => h.by !== null);
  // It should lie well over something that was read, and nothing's the same: sorted another way, or other orders
  if (!hits.length && before.parts.some((p) => Math.min(last(p), v.at + v.rows.length) - Math.max(p.at, v.at) > slack(v.total))) return fresh;
  const base = hits.find((h) => h.part.top) ?? hits.sort((a, b) => b.part.rows.length - a.part.rows.length)[0];
  const at = v.top ? 0 : base ? v.at + base.by : v.at;
  // Everything it lies over is one part from now on, each moved to where the view says it is
  const moved = hits.map(({ part, by }) => ({ ...part, at: at - (v.at + by - part.at) }));
  const from = v.top ? 0 : Math.min(at, ...moved.map((p) => p.at)), to = v.end ? at + v.rows.length : Math.max(at + v.rows.length, ...moved.map(last));
  const rows: Rows = new Array<Order | null>(to - from).fill(null);
  for (const p of [...moved, { at, rows: v.rows }]) p.rows.forEach((o, i) => { const n = p.at + i - from; if (o && n >= 0 && n < rows.length) rows[n] = o; });
  const one: Part = { at: Math.max(0, from), rows, top: v.top || moved.some((p) => p.top), end: v.end || moved.some((p) => p.end && last(p) === to) };
  const parts = [...(one.top && one.end ? [] : before.parts.filter((p) => !hits.some((h) => h.part === p))), one];
  const end = parts.find((p) => p.end);
  return { parts, total: end ? Math.max(...parts.map(last)) : Math.max(v.total, ...parts.map(last)), topTotal: v.top ? v.total : before.topTotal };
}

/** One place for each order; null where it wasn't in view yet. */
export function allRows(s: Scrolled): Rows {
  const out: Rows = new Array<Order | null>(s.total).fill(null);
  for (const p of s.parts) p.rows.forEach((o, i) => { if (o) out[p.at + i] = o; });
  return out;
}
