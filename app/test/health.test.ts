// The Barnacle Health score of a shoppe. Every shoppe here is made up.
import { describe, expect, it } from "vitest";
import { PARTS, bandOf, cantPay, fixes, mostOf, scoreOf, type Facts } from "../src/biz-health";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { newShoppe } from "../src/biz-types";

const good: Facts = { profit: { week: 9000, before: 8500, rent: 5000 }, coffers: { have: 40_000, rent: 5000, days: 4, flow: 2000, missed: false }, stock: { things: 10, short: 0, best: 3, bestShort: 0 }, prices: { things: 8, losses: 0, compared: 8, rivals: 1 }, work: { orders: 6, idle: 1, staff: 5, stopped: 0 } };
const but = (o: Partial<Facts>): Facts => ({ ...good, ...o });
const coffers = (o: Partial<NonNullable<Facts["coffers"]>>) => ({ ...good.coffers!, ...o });
const word = (f: Facts) => { const n = scoreOf(f); return n === null ? "none" : bandOf(n)[1]; };

describe("a shoppe's score", () => {
  it.each<[string, string, Facts]>([
    ["good", "everything in order", good],
    ["good", "a small stall with a small, steady profit", { profit: { week: 1500, before: 1500, rent: 1500 }, coffers: coffers({ have: 7000, rent: 1500 }), stock: { things: 4, short: 0, best: 2, bestShort: 0 }, prices: { things: 4, losses: 0, compared: 4, rivals: 1 }, work: { orders: 2, idle: 0, staff: 2, stopped: 0 } }],
    ["fair", "the profit was taken home, and the next rent will be earned in time", but({ coffers: coffers({ have: 500, days: 6 }) })],
    ["trouble", "too little for tomorrow's rent", but({ coffers: coffers({ have: 3800, days: 1 }) })],
    ["trouble", "six days to go, but too little comes in", but({ coffers: coffers({ have: 500, days: 6, flow: 300 }) })],
    ["trouble", "the rent was missed", but({ coffers: coffers({ have: 900, missed: true }) })],
    ["care", "costs more than it earns, the rest is perfect", but({ profit: { week: -2500, before: -2300, rent: 5000 } })],
    ["fair", "every best seller sold out", but({ stock: { things: 10, short: 6, best: 3, bestShort: 3 }, profit: { week: 5500, before: 8500, rent: 5000 } })],
    ["fair", "prices under cost, and the profit going down", but({ prices: { things: 8, losses: 3, compared: 8, rivals: 0 }, profit: { week: 3000, before: 7000, rent: 5000 } })],
    ["fair", "all the staff stopped", but({ work: { orders: 8, idle: 8, staff: 4, stopped: 4 } })],
    ["care", "a bit of everything wrong", { profit: { week: 800, before: 3000, rent: 5000 }, coffers: coffers({ have: 6500, flow: 800 }), stock: { things: 10, short: 6, best: 3, bestShort: 2 }, prices: { things: 8, losses: 2, compared: 8, rivals: 4 }, work: { orders: 6, idle: 4, staff: 5, stopped: 2 } }],
    ["fair", "the profit isn't known", but({ profit: null })],
    ["none", "only the stock and the orders are known", but({ profit: null, coffers: null, prices: null })],
    ["good", "it only supplies the others, so its loss doesn't count", but({ supplies: true, profit: { week: -5000, before: -5000, rent: 5000 } })],
    ["good", "it only supplies the others, without records", but({ supplies: true, profit: null })],
  ])("%s: %s", (want, _, f) => expect(word(f)).toBe(want));

  it("hardly any shoppe gets 99 or 100, however well it does", () => {
    const best = (rents: number) => scoreOf({ profit: { week: rents * 5000, before: rents * 5000, rent: 5000 }, coffers: coffers({ have: 600_000 }), stock: { things: 5, short: 0, best: 3, bestShort: 0 }, prices: { things: 8, losses: 0, compared: 8, rivals: 0 }, work: { orders: 4, idle: 0, staff: 5, stopped: 0 } })!;
    expect(best(1)).toBeGreaterThan(80); expect(best(1)).toBeLessThan(92);
    expect(best(10)).toBeLessThan(99); expect(best(10)).toBeGreaterThan(best(3)); expect(best(3)).toBeGreaterThan(best(1));
  });
  it("a small loss costs a little and a big one a lot, without a sudden drop", () => {
    const at = (week: number) => scoreOf(but({ profit: { week, before: null, rent: 5000 } }))!;
    for (let w = -6000; w < 6000; w += 100) { const up = at(w + 100) - at(w); expect(up).toBeGreaterThanOrEqual(0); expect(up).toBeLessThanOrEqual(2); }
    expect(at(-5000)).toBeLessThan(at(-500) - 25);
  });
  it("others changing their prices moves it by a few points at most, also with few things for sale", () => {
    const f = (rivals: number) => scoreOf({ profit: { week: 25_000, before: null, rent: 3500 }, coffers: coffers({ have: 500_000, rent: 3500 }), stock: null, prices: { things: 3, losses: 2, compared: 3, rivals }, work: { orders: 0, idle: 0, staff: 9, stopped: 0 } })!;
    expect(f(0) - f(3)).toBeLessThanOrEqual(4);
  });
  it("what isn't known brings a high score down, and never a low one up", () => {
    const rich = but({ prices: null }), poor: Facts = { profit: { week: -9000, before: null, rent: 13_500 }, coffers: coffers({ have: 200_000, rent: 13_500 }), stock: null, prices: null, work: null };
    expect(scoreOf(rich)!).toBeLessThan(scoreOf(good)!);
    expect(scoreOf(poor)!).toBeLessThan(50); expect(scoreOf(poor)!).toBeGreaterThanOrEqual(40);
  });
  it("a rent that can't be paid is said even when little else is known", () => {
    const f: Facts = { profit: null, coffers: coffers({ have: 0, days: 1, flow: null }), stock: null, prices: null, work: null };
    expect(scoreOf(f)).toBe(0);
    expect(cantPay(coffers({ have: 0, days: 5, flow: null }))).toBe(false); // nobody knows what comes in until then
    expect(cantPay(null)).toBe(false);
  });
  it("says what helps the most first, with what you'd really get", () => {
    const f = but({ stock: { things: 10, short: 5, best: 3, bestShort: 2 }, work: { orders: 6, idle: 1, staff: 5, stopped: 1 } }), all = fixes(f);
    expect(all[0].key).toBe("stock");
    expect(scoreOf({ ...f, stock: { ...f.stock!, short: 0, bestShort: 0 } })).toBe(scoreOf(f)! + all[0].gain);
    // Only what lifts the score out of trouble is worth saying first
    expect(fixes(but({ coffers: coffers({ have: 3800, days: 1 }), stock: f.stock })).map((x) => x.key)).toEqual(["coffers"]);
    expect(fixes(but({ profit: { week: -2500, before: null, rent: 5000 } }))[0].key).toBe("profit");
  });
  it("labor counts with the orders and staff: too little, enough, and more than anybody can use", () => {
    const labor = (have: number, over = 0) => but({ work: { ...good.work!, labor: { have, most: 20, over } } }), at = (have: number, over = 0) => scoreOf(labor(have, over))!;
    expect(at(4)).toBeLessThan(at(12)); expect(at(12)).toBeLessThan(at(18));
    expect(at(18)).toBe(at(20)); // nearly all of it is as good as all
    expect(at(28, 8)).toBeLessThan(at(20));
    expect(at(20)).toBeGreaterThanOrEqual(scoreOf(good)!);
    expect(scoreOf(but({ work: { ...good.work!, labor: null } }))).toBe(scoreOf(good));
    expect(fixes(labor(4)).find((x) => x.key === "labor")!.gain).toBe(at(20) - at(4));
    expect(fixes(labor(28, 8)).some((x) => x.key === "labor")).toBe(true);
    expect(fixes(labor(19)).some((x) => x.key === "labor")).toBe(false);
  });
  it("stays between 0 and 100, and nothing good ever lowers it", () => {
    let seed = 7;
    const R = (a: number, b: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + (Math.floor(seed / 65536) % (b - a + 1)); };
    for (let i = 0; i < 5000; i++) {
      const things = R(1, 20), best = R(0, Math.min(3, things)), short = R(0, things), bestShort = R(Math.max(0, short - things + best), Math.min(best, short)), rent = R(1000, 9000), orders = R(0, 20), staff = R(0, 9), n = R(1, 15), compared = R(0, n);
      const f: Facts = { supplies: R(0, 9) === 0, profit: R(0, 4) ? { week: R(-9000, 20_000), before: R(0, 2) ? R(-9000, 20_000) : null, rent } : null, coffers: R(0, 4) ? { have: R(0, 40_000), rent, days: R(0, 6), flow: R(0, 4) ? R(-500, 4000) : null, missed: false } : null, stock: { things, short, best, bestShort }, prices: { things: n, losses: R(0, n), compared, rivals: R(0, compared) }, work: { orders, idle: R(0, orders), staff, stopped: R(0, staff), labor: R(0, 2) ? { have: R(0, 60), most: R(1, 45), over: R(0, 3) ? 0 : R(1, 20) } : null } }, was = scoreOf(f);
      if (was === null) continue;
      expect(was).toBeGreaterThanOrEqual(0); expect(was).toBeLessThanOrEqual(mostOf(f).most);
      for (const x of fixes(f)) expect(was + x.gain).toBeLessThanOrEqual(100);
      if (f.profit) expect(scoreOf({ ...f, profit: { ...f.profit, week: f.profit.week + 500 } })).toBeGreaterThanOrEqual(was);
      if (f.coffers) expect(scoreOf({ ...f, coffers: { ...f.coffers, have: f.coffers.have + 500 } })).toBeGreaterThanOrEqual(was);
      if (short > bestShort) expect(scoreOf({ ...f, stock: { ...f.stock!, short: short - 1 } })).toBeGreaterThanOrEqual(was);
    }
    expect(PARTS).toHaveLength(5);
  });
});

it("the managers of a shared shoppe get the same choice about its profit, and an older Barnacle doesn't undo it", () => {
  const s = newShoppe({ ocean: "emerald", name: "Test Forge", trade: "Iron monger", supplies: true }), all = { shoppes: [s], staff: [], usual: [], goals: [] } as never, mine = docOf(s, all, {}, []), { supplies: _, ...about } = mine.about;
  expect(checkDoc(mine)).toEqual(mine);
  expect(checkDoc({ ...mine, about: { ...mine.about, supplies: "yes" } })).toBeNull();
  expect(mergeDocs(mine, mine, { ...mine, about, at: mine.at + 5 }).about.supplies).toBe(true);
  expect(putDoc(mergeDocs(mine, mine, { ...mine, about: { ...mine.about, supplies: false }, at: mine.at + 5 }), mine, s, all).shoppe.supplies).toBe(false);
});
