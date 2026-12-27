import { describe, expect, it } from "vitest";
import { allRows, scrolled, type Scrolled, type View } from "../src/biz-scroll";
import type { Order } from "../src/biz-types";

const list = (n: number, from = 0): Order[] => Array.from({ length: n }, (_, i) => ({ buyer: `Buyer ${(i + from) % 7}`, item: ["Iron", "Rum Spice", "Hemp"][(i + from) % 3], qty: 100 + ((i + from) % 5), last: `Dec ${i + from}`, ready: "Ready", escrow: 0 }));
/** What's in view with `at` on top, as the scroll bar tells it: `off` orders wrong, `more` in all. */
const view = (all: Order[], at: number, off = 0, more = 0, high = 35): View => ({ at: Math.max(0, at + off), rows: all.slice(at, at + high), total: all.length + more, top: at === 0, end: at + high >= all.length });
const go = (views: View[]) => views.reduce<Scrolled | null>((s, v) => scrolled(s, v), null)!;

describe("a long table of orders, scrolled", () => {
  const all = list(122);
  it("122 orders, with a scroll bar that's a little wrong each time", () => {
    const s = go([view(all, 0), view(all, 20, 1, 1), view(all, 45, -1, -2), view(all, 70, 2, 2), view(all, 87, -2, 1)]);
    expect(allRows(s)).toEqual(all);
  });
  it("never starts again on the way down, or when one is read wrong", () => {
    let s: Scrolled | null = null, had = 0;
    for (let at = 0; at <= 87; at += 3) {
      const v = view(all, at, (at % 5) - 2, (at % 4) - 1);
      if (at) v.rows[5] = { ...v.rows[5]!, buyer: "Bvyer", qty: 7 };
      s = scrolled(s, v);
      const n = allRows(s).filter(Boolean).length;
      expect(n).toBeGreaterThanOrEqual(had);
      had = n;
    }
    expect(had).toBe(122);
    expect(allRows(s!)).toHaveLength(122);
  });
  it("started in the middle, or jumped over a part: it fits once that part is seen", () => {
    expect(allRows(go([view(all, 50, 2), view(all, 30, -1), view(all, 10, 1), view(all, 0), view(all, 70, 2), view(all, 87)]))).toEqual(all);
    const jumped = go([view(all, 0), view(all, 87, 2, 1)]);
    expect(allRows(jumped).filter(Boolean)).toHaveLength(70);
    expect(allRows([view(all, 30, 1), view(all, 60, -2)].reduce(scrolled, jumped))).toEqual(all);
  });
  it("one that couldn't be read stays empty until it is", () => {
    const v = view(all, 0); v.rows[3] = null;
    expect(allRows(go([v, view(all, 20)]))[3]).toBeNull();
    expect(allRows(go([v, view(all, 2)]))[3]).toEqual(all[3]);
  });
  it("starts again when the table changed: sorted another way, or fewer orders", () => {
    const back = [...all].reverse();
    expect(allRows(scrolled(go([view(all, 0), view(all, 20)]), view(back, 0))).filter(Boolean)).toEqual(back.slice(0, 35));
    const fewer = all.filter((_, i) => i !== 60), whole = go([0, 30, 60, 87].map((at) => view(all, at)));
    expect(allRows(whole)).toEqual(all);
    expect(allRows(scrolled(whole, view(fewer, 0))).filter(Boolean)).toHaveLength(35);
  });
  it("a short table, and an empty one", () => {
    const few = list(4);
    expect(allRows(go([view(few, 0)]))).toEqual(few);
    expect(allRows(go([view(few, 0), { at: 0, rows: [], total: 0, top: true, end: true }]))).toEqual([]);
  });
});
