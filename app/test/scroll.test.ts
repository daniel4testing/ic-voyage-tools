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
  it("twenty orders in a row that are exactly the same, with 21 in view", () => {
    const one = (last: string, ready: string, escrow: number): Order => ({ buyer: "Testmate", item: "Large cannon balls", qty: 1000, last, ready, escrow });
    for (const same of [20, 30, 43]) {
      const long = Array.from({ length: 43 }, (_, i) => (i >= 43 - same ? one("Not started", "A long time", 40400) : i === 42 - same ? one("Dec 27 8:31 PM", "A long time", 28832) : one(`Dec ${i + 1} 5:26 AM`, "Ready", 0)));
      for (const step of [1, 3, 8, 14, 21]) {
        const stops = [...Array.from({ length: Math.ceil(22 / step) }, (_, i) => i * step), 22];
        expect(allRows(go(stops.map((at) => view(long, at, 0, 0, 21)))), `${same}, ${step} at a time`).toEqual(long);
        // Up again, and from the middle
        expect(allRows(go([...stops].reverse().map((at) => view(long, at, 0, 0, 21))))).toEqual(long);
      }
      // The one you clicked is gold, and can be read a little differently
      const gold = view(long, 14, 0, 0, 21); gold.rows[13] = { ...gold.rows[13]!, item: "Large cannon bal" };
      expect(allRows(go([view(long, 0, 0, 0, 21), gold, view(long, 22, 0, 0, 21)])).filter(Boolean)).toHaveLength(43);
    }
  });
  it("a short table, and an empty one", () => {
    const few = list(4);
    expect(allRows(go([view(few, 0)]))).toEqual(few);
    expect(allRows(go([view(few, 0), { at: 0, rows: [], total: 0, top: true, end: true }]))).toEqual([]);
  });
});
