// Barnacle for Business: goods moved from one shoppe to another on a ship, by the records of both. Every name is made up.
import { describe, expect, it } from "vitest";
import { addLines, entries, parseRecords, sum, together, type Known } from "../src/biz-ledger";
import { follow } from "../src/biz-moves";
import { copied, type Record } from "../e2e/ledger-seed";

const at = (d: number, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime();
const EVER: [number, number] = [0, Infinity];
const place = (id: string, name: string, list: Record[]) => ({ id, name, all: entries(addLines({ id, lines: [], spans: [] }, parseRecords(copied([...list].sort((a, b) => b[0] - a[0])))!).ledger.lines, name, ["Testmate"]) });
const away = (d: number, h: number, qty: number, ship = "Proper Carp", item = "Mint cloth"): Record => [at(d, h), 0, `Testmate transferred away ${qty} units of ${item} to ${ship}`];
const into = (d: number, h: number, qty: number, ship = "Proper Carp", item = "Mint cloth"): Record => [at(d, h), 0, `Testmate transferred in ${qty} units of ${item} from ${ship}.`];
const sold = (d: number, h: number, qty: number, poe: number, item = "Mint cloth"): Record => [at(d, h), poe, `Sold ${qty} units of ${item} to Buyerbee at Buyerbee's Villa.`];
const RENT: Record = [at(22), -1000, "Weekly tax collected."];
const make = (item: string) => (item === "Mint cloth" ? { each: 40, materials: 30 } : null), plain: Known = { make, usual: () => null, offer: () => null };
const add = (places: ReturnType<typeof place>[]) => { const net = follow(places); return { net, sums: places.map((p) => sum(p.all, ...EVER, { ...plain, moves: net.of.get(p.id) })), alone: places.map((p) => sum(p.all, ...EVER, plain)) }; };

describe("goods moved between your shoppes", () => {
  it("the shoppe that sent them gets the profit, the one that sold them keeps the PoE, and together it counts once", () => {
    const { net, sums: [mill, stall], alone } = add([place("a", "Test Mill", [away(18, 13, 100), RENT]), place("b", "Test Stall", [into(18, 16, 100), sold(19, 9, 21, 2100), RENT])]);
    expect(net.trips).toEqual([{ item: "Mint cloth", qty: 100, from: "a", to: "b", ship: "Proper Carp", at: at(18, 16) }]);
    expect(mill.products).toEqual([{ item: "Mint cloth", at: "Test Stall", qty: 21, got: 2100, cost: { each: 40, how: "made" } }]); // your stall, not the buyer's villa
    expect([mill.profit, mill.totalIn, mill.taken]).toEqual([2100 - 21 * 40 - 1000, 0, []]);
    expect([stall.profit, stall.totalIn, stall.grew, stall.products, stall.forOthers, stall.unknown]).toEqual([-1000, 2100, 1100, [], 2100, []]);
    const all = together([mill, stall]);
    expect(all.profit).toBe(together(alone).profit);
    expect(all.products).toEqual([{ item: "Mint cloth", qty: 21, got: 2100, cost: { each: 40, how: "made" } }]);
    expect(together([mill]).products[0].at).toBe("Test Stall");
  });
  it("a part of a load, two ships, and what stays on board", () => {
    const { net, sums: [mill] } = add([place("a", "Test Mill", [away(18, 8, 100), away(18, 9, 50, "Merry Eel")]), place("b", "Test Stall", [into(18, 16, 60), into(18, 17, 80, "merry eel")])]);
    expect(net.trips.map((t) => [t.ship.toLowerCase(), t.qty])).toEqual([["proper carp", 60], ["merry eel", 50]]);
    expect(mill.taken).toMatchObject([{ item: "Mint cloth", qty: 40 }]);
  });
  it("another item, unloading before loading, or a month at sea don't match", () => {
    expect(follow([place("a", "Test Mill", [away(18, 13, 100)]), place("b", "Test Stall", [into(18, 12, 100), into(18, 14, 100, "Proper Carp", "Lime cloth")])]).trips).toEqual([]);
    expect(follow([place("a", "Test Mill", [[new Date(2026, 9, 1).getTime(), 0, "Testmate transferred away 9 units of Mint cloth to Proper Carp"]]), place("b", "Test Stall", [into(18, 12, 9)])]).trips).toEqual([]);
  });
  it("back into the same shoppe isn't a trip, and isn't taken out", () => {
    const { net, sums: [mill] } = add([place("a", "Test Mill", [away(18, 13, 100), into(18, 15, 100), sold(19, 9, 10, 1000)])]);
    expect([net.trips, net.credits, mill.taken]).toEqual([[], [], []]);
    expect(mill.products).toMatchObject([{ qty: 10, got: 1000 }]);
  });
  it("a stall's own goods stay its own: the first in is the first sold", () => {
    const { sums: [mill, stall] } = add([place("a", "Test Mill", [away(18, 13, 100)]), place("b", "Test Stall", [[at(17), -500, "Bought 10 units of Mint cloth from Sellersue at Closed Bullhead."], into(18, 16, 100), sold(19, 9, 30, 3000)])]);
    expect(mill.products).toMatchObject([{ qty: 20, got: 2000 }]);
    expect(stall.products).toEqual([{ item: "Mint cloth", qty: 10, got: 1000, cost: { each: 50, how: "bought" } }]);
  });
  it("two shoppes that send to one stall, and goods that go on to a third", () => {
    const { net } = add([place("a", "Test Mill", [away(17, 13, 10)]), place("c", "Other Mill", [away(18, 13, 10)]), place("b", "Test Stall", [into(17, 16, 10), into(18, 16, 10), sold(19, 9, 5, 500), away(19, 10, 10)]), place("d", "Far Stall", [into(20, 9, 10), sold(20, 10, 10, 2000)])]);
    expect(net.credits.map((c) => [c.from, c.by, c.qty, c.got])).toEqual([["a", "b", 5, 500], ["a", "d", 5, 1000], ["c", "d", 5, 1000]]);
  });
  it("without the other shoppe's records everything stays as it was", () => {
    const { sums: [stall], alone } = add([place("b", "Test Stall", [into(18, 16, 100), sold(19, 9, 21, 2100)])]);
    expect(stall).toEqual(alone[0]);
  });
});
