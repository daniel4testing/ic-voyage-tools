// 2.0: goals, corrected records and what bid tickets cost. All made up.
import { describe, expect, it } from "vitest";
import { aDay, progress } from "../src/biz-goals";
import { addLines, boughtLately, seen, type Ledger, type Line } from "../src/biz-ledger";
import { docOf, mergeDocs, mergeRecords, type Doc } from "../src/biz-share";
import { paidFor } from "../src/biz-tree";
import { newShoppe, type Goal, type Order, type Shoppe } from "../src/biz-types";

const NOW = new Date(2026, 11, 20, 12).getTime(), DAY = 86_400_000;
const shoppe = (more: Partial<Shoppe> = {}) => newShoppe({ id: "a", ocean: "emerald", name: "Test Forge", trade: "Iron monger", island: "Admiral Island", owner: "Testmate", changedAt: 1, ...more });
const goal = (more: Partial<Goal> = {}): Goal => ({ id: "g", ocean: "emerald", name: "Blockade", by: null, items: [{ item: "Iron", qty: 100 }], poe: null, shoppes: ["a"], changedAt: 1, ...more });
const stock = (have: number) => [{ item: "Iron", have, buy: null, sell: null, use: null, min: 0, max: 0 }];
const book = (lines: Line[]): Ledger => addLines({ id: "a", lines: [], spans: [] }, lines).ledger;

describe("goals", () => {
  const order = (buyer: string, qty: number): Order => ({ item: "Iron", buyer, qty, last: "", ready: "in 5 hours", escrow: null });
  it("count the hold and your own orders at the shoppes that help, up to what's needed", () => {
    const a = shoppe({ stock: stock(30), orders: [order("testmate", 20), order("Stranger", 50)] }), other = shoppe({ id: "b", stock: stock(500) });
    expect(progress(goal(), [a, other], "Me").aims[0]).toMatchObject({ hold: 30, making: 20, left: 50 });
    const full = progress(goal({ shoppes: ["a", "b"] }), [a, other], "Me");
    expect(full.aims[0]).toMatchObject({ hold: 100, making: 0, left: 0 });
    expect(full.done).toBe(true);
  });
  it("PoE to save is in the coffers, and one nobody read is said", () => {
    const p = progress(goal({ items: [], poe: 1000, shoppes: ["a", "b"] }), [shoppe({ coffers: 250 }), shoppe({ id: "b" })], "Me");
    expect(p).toMatchObject({ part: 0.25, done: false, poe: { want: 1000, have: 250 } });
    expect(p.poe!.unknown.map((s) => s.id)).toEqual(["b"]);
  });
  it("how many a day needs a day that's still to come", () => {
    expect(aDay(100, NOW + 10 * DAY, NOW)).toBe(10);
    expect([aDay(100, null, NOW), aDay(100, NOW - DAY, NOW), aDay(0, NOW + DAY, NOW)]).toEqual([null, null, null]);
  });
});

describe("goals in a shared shoppe", () => {
  const doc = (goals: Goal[]) => docOf(shoppe(), { staff: [], goals }, {}, []);
  it("only the ones for that shoppe alone go along", () => expect(Object.keys(doc([goal(), goal({ id: "two", shoppes: ["a", "b"] })]).goals!)).toEqual(["g"]));
  it("two people's goals both stay, and a deleted one stays gone", () => {
    const base = doc([goal()]);
    expect(Object.keys(mergeDocs(base, doc([goal(), goal({ id: "mine" })]), doc([goal(), goal({ id: "theirs" })])).goals!).sort()).toEqual(["g", "mine", "theirs"]);
    expect(mergeDocs(base, doc([]), base).goals).toEqual({});
  });
  it("somebody whose Barnacle doesn't know goals takes none away", () => {
    const { goals: _, ...old } = doc([]);
    expect(Object.keys(mergeDocs(doc([goal()]), doc([goal()]), { ...old, v: 1 } as Doc).goals!)).toEqual(["g"]);
  });
});

describe("records you corrected", () => {
  const one: Line = { at: NOW - DAY, poe: 5, text: "Sold 1 units of Iron to X at Y." }, two: Line = { at: NOW, poe: 7, text: "Sold 2 units of Iron to X at Y." };
  const with1 = (by: Line["by"]): Ledger => ({ ...book([one, two]), lines: [{ ...one, by }, two] });
  it("count as corrected, and pasting them again changes nothing", () => {
    const again = addLines(with1({ ...one, poe: 50 }), [one, two]);
    expect(again.added).toBe(0);
    expect(seen(again.ledger.lines).map((l) => l.poe)).toEqual([50, 7]);
    expect(seen(addLines(with1(null), [one, two]).ledger.lines).map((l) => l.poe)).toEqual([7]);
  });
  it("one person's correction reaches the other", () => {
    const { lines, spans } = book([one, two]), base = { lines, spans }, fixed = { lines: with1({ ...one, poe: 50 }).lines, spans };
    for (const m of [mergeRecords(base, fixed, base), mergeRecords(base, base, fixed), mergeRecords(base, fixed, { ...book([one, two, { ...two, at: NOW + 60_000 }]) })]) {
      expect(m.lines.filter((l) => l.at === one.at)).toHaveLength(1);
      expect(seen(m.lines)[0].poe).toBe(50);
    }
  });
});

describe("bid tickets", () => {
  const bid = (days: number, qty: number, poe: number): Line => ({ at: NOW - days * DAY, poe: -poe, text: `Testmate placed a bid for ${qty} units of Iron at 4 pieces of eight at Admiral Island.` });
  const tickets = boughtLately(book([bid(80, 100, 900), bid(10, 100, 400), bid(5, 300, 1600)]), NOW).get("iron")!;
  it("count at the average of the last eight weeks", () => expect(tickets.bid).toMatchObject({ qty: 400, paid: 2000 }));
  const held = (days: number, what: string, full = " (100% filled)."): Line => ({ at: NOW - days * DAY, poe: 0, text: `Testmate has ${what}${full}` });
  it("only in the records as taken: the fee is worked out", () => {
    const t = boughtLately(book([held(3, "taken a Ticket for 1000 units of Hemp, at Test Island for 4 pieces of eight.")]), NOW).get("hemp")!;
    expect(t.newest).toMatchObject({ units: 1000, bid: 4, island: "Test Island", each: 4.21 });
    expect(t.bid).toMatchObject({ qty: 1000, paid: 4210 });
    expect(boughtLately(book([held(3, "taken a Ticket for 1,000 units of Rum Spice, at Test Island for 1 piece of eight.", "")]), NOW).get("rum spice")!.newest).toMatchObject({ units: 1000, each: 1.06 });
  });
  it("placed, put in and taken is one ticket; two of the same are two", () => {
    const placed = (days: number): Line => ({ at: NOW - days * DAY, poe: -4210, text: "Testmate placed a bid for 1000 units of Hemp at 4 pieces of eight at Test Island." });
    const added = (days: number) => held(days, "added a Ticket for 1000 units of Hemp, at Test Island for 4 pieces of eight.", " (0% filled)."), taken = (days: number) => held(days, "taken a Ticket for 1000 units of Hemp, at Test Island for 4 pieces of eight.");
    const got = (...l: Line[]) => boughtLately(book(l), NOW).get("hemp");
    expect(got(placed(5), added(4), taken(2))!.bid).toMatchObject({ qty: 1000, paid: 4210 });
    expect(got(placed(5), taken(2), taken(1))!.bid).toMatchObject({ qty: 2000, paid: 8420 });
    // Placed more than eight weeks ago, so it isn't a new one now
    expect(got(placed(70), taken(2))).toBeUndefined();
  });
  it("half full counts half; still empty, only its price is known", () => {
    const get = (full: string) => boughtLately(book([held(1, "taken a Ticket for 1000 units of Hemp, at Test Island for 4 pieces of eight.", ` (${full}% filled).`)]), NOW).get("hemp")!;
    expect(get("50").bid).toMatchObject({ qty: 500, paid: 2105 });
    expect(get("0")).toMatchObject({ bid: null, newest: { each: 4.21 } });
  });
  it("count when you get it that way; your own price goes first", () => {
    const line = { ...stock(0)[0], buy: 9 }, own = (way: "bid" | "dock", price: number | null) => ({ way, qty: null, price });
    expect(paidFor(line, own("bid", null), tickets)).toEqual({ price: 5, from: "bid" });
    expect(paidFor(line, own("dock", null), tickets)).toEqual({ price: 9, from: "buy" });
    expect(paidFor(line, own("bid", 3), tickets)).toEqual({ price: 3, from: "own" });
  });
});
