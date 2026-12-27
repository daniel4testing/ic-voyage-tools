// Barnacle for Business: the ledger, from the game's Building Records. Every name and number here is made up.
import { RECIPES } from "../src/biz-tree";
import { describe, expect, it } from "vitest";
import { applyRecords } from "../src/biz-apply";
import { addLines, coffersNow, costOf, entries, guessOf, kindOf, parseRecords, withoutScraps, shoppeIn, sum, strangers, together, weeksOf, type Known, type Ledger, type Line, foreign, without, shared, twoRents } from "../src/biz-ledger";
import { dayStart, newShoppe } from "../src/biz-types";
import { copied, ownOrder, type Record } from "../e2e/ledger-seed";

const at = (d: number, h = 12, m = 0) => new Date(2026, 11, d, h, m).getTime();
const empty: Ledger = { id: "1", lines: [], spans: [] };
const book = (list: Record[]) => addLines(empty, parseRecords(copied(list))!).ledger;
const known = (more: Partial<Known> = {}): Known => ({ make: () => null, usual: () => null, offer: () => null, ...more });
const all = (l: Ledger, choices = {}) => entries(l.lines, "Test Still", ["Testmate"], choices);
const EVER: [number, number] = [0, Infinity];

const WEEK: Record[] = [
  [at(22, 9, 10), -5000, "Weekly tax collected."],
  [at(21, 12, 18), 0, "Testmate modified Rum Spice offer: Buying at 65, Selling at 136, cost (disabled), min stock: 0, max stock: 2500."],
  [at(20, 13), -900, "Paid for labor in reserve or not covered by escrow."],
  [at(20, 12, 55), 4000, "Sold 40 units of Rum Spice to Buyerbee at Proper Carp."],
  [at(20, 12, 54), 0, "Testmate transferred away 10 units of Red dye to Proper Carp"],
  ...ownOrder(at(20, 12, 53), "Testmate", "Test Still", 50, "Rum Spice", 3000, 2600, 150),
  [at(19, 8), 1100, "Work completed on Buyerbee's order for 5 units of Grog."],
  [at(19, 7), 0, "Buyerbee placed an order for 5 units of Grog."],
  [at(18, 10), -600, "Bought 6 units of Allspice from Sellersue at Closed Bullhead."],
];

describe("reading the records", () => {
  it("dates, amounts and lines without PoE, oldest first", () => {
    const l = parseRecords(copied(WEEK))!;
    expect(l).toHaveLength(WEEK.length);
    expect(l[0]).toEqual({ at: at(18, 10), poe: -600, text: "Bought 6 units of Allspice from Sellersue at Closed Bullhead." });
    expect(l[l.length - 1]).toMatchObject({ at: at(22, 9, 10), poe: -5000 });
    expect(l.find((x) => /modified/.test(x.text))!.poe).toBe(0);
    // Within a minute the order was placed before it was finished
    const minute = l.filter((x) => x.at === at(20, 12, 53)).map((x) => x.text);
    expect([minute[0], minute[3]]).toEqual(["Testmate placed an order for 50 units of Rum Spice.", "Work completed on Testmate's order for 50 units of Rum Spice."]);
  });
  it("midnight, noon, big amounts, and a narrow space before AM", () => {
    expect(parseRecords("December 20, 2026, 12:05\u202fAM\t-1,073,160\tBought 1 units of X from Y at Z.")![0]).toMatchObject({ at: at(20, 0, 5), poe: -1_073_160 });
    expect(parseRecords("December 20, 2026, 12:05 PM\t\tX accepted delivery of 1 units of Y from Z.")![0]).toMatchObject({ at: at(20, 12, 5), poe: 0 });
  });
  it("whatever is between the lines, and dates written a little differently", () => {
    const l = parseRecords(copied(WEEK));
    for (const between of ["\r", "\r\n", "\u2028", "\n\n", "\0", " ", "\t"]) expect(parseRecords(copied(WEEK).replaceAll("\n", between)), JSON.stringify(between)).toEqual(l);
    for (const date of ["December 20, 2026, 12:05 PM", "Dec 20, 2026, 12:05:33 PM", "December 20, 2026 at 12:05 PM", "Dec 20, 2026 12:05", "December 20, 2026, 12:05 p.m."]) expect(parseRecords(`1. ${date}\t-50\tWeekly tax collected.`), date).toEqual([{ at: at(20, 12, 5), poe: -50, text: "Weekly tax collected." }]);
  });
  it("a record's time, PoE and message on lines of their own", () => {
    const l = parseRecords(copied(WEEK));
    for (const between of ["\n", "\r\n", "\r", "\0", "\v", " \n "]) {
      expect(parseRecords(copied(WEEK).replaceAll("\t", between)), JSON.stringify(between)).toEqual(l);
      expect(parseRecords(copied(WEEK).replaceAll("\t", between).replace(/ (?=[AP]M)/g, "\u202f")), JSON.stringify(between)).toEqual(l);
    }
    // Without the empty line where the PoE would be, and with only the PoE beside the time
    expect(parseRecords(copied(WEEK).replace(/\t+/g, "\n"))).toEqual(l);
    expect(parseRecords(copied(WEEK).replace(/\t(?=[^\t\n]*$)/gm, "\n"))).toEqual(l);
    expect(parseRecords("December 20, 2026, 12:05 PM\n\nDecember 20, 2026, 12:04 PM\t-50")).toBeNull();
    expect(parseRecords("December 20, 2026, 12:05 PM\t-50\tWeekly tax collected.\nsomething else")![0].text).toBe("Weekly tax collected.");
  });
  it("what beta 2 kept of those is taken out", () => {
    const good = { at: at(20, 5), poe: 5, text: "Weekly tax collected." }, scrap = { at: at(19, 5), poe: 0, text: "AM" };
    expect(withoutScraps({ id: "1", lines: [scrap, good], spans: [[scrap.at, good.at]] })).toEqual({ id: "1", lines: [good], spans: [[good.at, good.at]] });
    expect(withoutScraps({ id: "1", lines: [scrap], spans: [[scrap.at, scrap.at]] })).toEqual({ id: "1", lines: [], spans: [] });
  });
  it("tickets, rent paid early, somebody at the coffers, and selling by hand", () => {
    const e = all(book([[at(20, 5), 99_500, "Testmate accessed the coffers."], [at(20, 4), -4684, "Testmate pre-paid the weekly tax."], [at(20, 3), 792, "Testmate Sold 132 units of Hemp to Threads of Test."],
      [at(20, 2), 0, "Testmate delivered a bid: 500 units of Hemp."], [at(20, 1), -4210, "Testmate placed a bid for 1000 units of Hemp at 4 pieces of eight at Arakoua Island."]]));
    expect(e.map((x) => [x.kind, x.item, x.qty])).toEqual([["bought", "Hemp", 1000], ["note", undefined, undefined], ["sold", "Hemp", 132], ["rent", undefined, undefined], ["moved", undefined, undefined]]);
    expect(strangers(e)).toEqual([]);
    expect(sum(e, ...EVER, known())).toMatchObject({ moved: 99_500, rent: 4684, grew: 99_500 - 4684 + 792 - 4210 });
  });
  it("anything else isn't the records", () => {
    for (const no of ["", "hello", "key,Commodity,On hand", "[12:00:01] Testmate says, \"hi\"", "Smarch 20, 2026, 1:00 PM\t5\tSold"]) expect(parseRecords(no), no).toBeNull();
  });
});

describe("pasting again", () => {
  it("nothing counts twice, whatever part is pasted", () => {
    const l = book(WEEK);
    for (const part of [WEEK, WEEK.slice(0, 4), WEEK.slice(3), WEEK.slice(2, 7)]) {
      const again = addLines(l, parseRecords(copied(part))!);
      expect(again.added).toBe(0);
      expect(again.ledger.lines).toEqual(l.lines);
    }
    // In two pieces, in either order, it's the same as at once
    const [a, b] = [WEEK.slice(0, 7), WEEK.slice(5)];
    expect(addLines(book(a), parseRecords(copied(b))!).ledger.lines).toEqual(l.lines);
    expect(addLines(book(b), parseRecords(copied(a))!).ledger.lines).toEqual(l.lines);
  });
  it("two equal purchases in one minute are two, and stay two", () => {
    const twice: Record[] = [[at(20), -26, "Bought 1 units of Weld from A at B."], [at(20), -26, "Bought 1 units of Weld from A at B."]];
    expect(book(twice).lines).toHaveLength(2);
    expect(addLines(book(twice), parseRecords(copied(twice))!).added).toBe(0);
    expect(addLines(book(twice.slice(1)), parseRecords(copied(twice))!).added).toBe(1);
  });
  it("a line that was cut off is made whole, not added", () => {
    const cut = parseRecords(copied([[at(20), 4000, "Sold 40 units of Rum Spice to Buy"]]))!, whole = parseRecords(copied([[at(20), 4000, "Sold 40 units of Rum Spice to Buyerbee at Proper Carp."]]))!;
    const l = addLines(addLines(empty, cut).ledger, whole);
    expect(l.added).toBe(0);
    expect(l.ledger.lines).toEqual(whole);
    expect(addLines(l.ledger, cut).ledger.lines).toEqual(whole);
  });
  it("knows which days it has nothing about", () => {
    expect(addLines(book(WEEK.slice(-1)), parseRecords(copied(WEEK.slice(0, 2)))!).ledger.spans).toEqual([[at(18, 10), at(18, 10)], [at(21, 12, 18), at(22, 9, 10)]]);
    expect(addLines(book(WEEK.slice(3)), parseRecords(copied(WEEK.slice(0, 4)))!).ledger.spans).toHaveLength(1);
  });
});

describe("adding up", () => {
  const adds = (s: ReturnType<typeof sum>) => expect(s.totalIn - s.totalOut + s.moved).toBe(s.grew);
  it("your own orders aren't income: only their tax and labor is spent", () => {
    const s = sum(all(book(WEEK)), ...EVER, known());
    expect(Object.fromEntries(s.in.map((r) => [r.label, r.poe]))).toEqual({ "Sold on the dock": 4000, "Orders for other pirates": 1100 });
    expect(Object.fromEntries(s.out.map((r) => [r.label, r.poe]))).toEqual({ Rent: 5000, "Labor the orders didn't cover": 900, "Goods and materials": 600, "Tax and labor on your own orders": 250 });
    expect(s.grew).toBe(WEEK.reduce((x, [, poe]) => x + poe, 0));
    adds(s);
  });
  it("an order that isn't finished is held, and comes back when it is, also in another week", () => {
    const l = book([[at(20), 2600, "Work completed on Testmate's order for 50 units of Rum Spice."], [at(10), -3000, "Testmate placed a shoppe order at Test Still for 50 units of Rum Spice."], [at(10), 0, "Testmate placed an order for 50 units of Rum Spice."]]);
    const first = sum(all(l), at(9), at(12), known()), then = sum(all(l), at(12), at(30), known());
    expect(first.out).toEqual([{ label: "Held for your own orders", poe: 3000, sub: "1 order" }]);
    expect(then.in).toEqual([{ label: "Back from your own orders", poe: 2600, sub: "1 order" }]);
    adds(first); adds(then);
  });
  it("the same pirate's own order, paid from their own pocket, is a customer's", () => {
    const l = book([[at(20), 1100, "Work completed on Testmate's order for 5 units of Grog."], [at(19), 0, "Testmate placed an order for 5 units of Grog."]]);
    expect(sum(all(l), ...EVER, known()).in[0].label).toBe("Orders for other pirates");
    // With no beginning in the records, an owner's order counts as the shoppe's
    expect(sum(all(book([[at(20), 1100, "Work completed on Testmate's order for 5 units of Grog."]])), ...EVER, known()).in[0].label).toBe("Back from your own orders");
  });
  it("one of a thing is written with \"a\" or \"an\", and it's the same thing", () => {
    const make = (item: string) => ({ "Skintone elixir": { each: 900, materials: 800 }, "Anvil": { each: 50, materials: 40 } })[item] ?? null;
    const l = book([[at(22), 70, "Sold 1 units of Anvil to A at B."], [at(21), 30, "Work completed on Testmate's order for an Anvil."], [at(20), 1000, "Work completed on Buyerbee's order for a Skintone elixir."],
      [at(19), -60, "Testmate placed a shoppe order at Test Still for an Anvil."], [at(19), 0, "Testmate placed an order for an Anvil."], [at(18), 0, "Buyerbee placed an order for a Skintone elixir."], [at(17), -90, "Testmate placed a shoppe order at Other Forge for a Hammer."]]);
    const s = sum(all(l), ...EVER, known({ make }));
    expect(s.orders).toEqual([{ item: "Skintone elixir", qty: 1, got: 1000, cost: 800 }]);
    expect(s.products).toEqual([{ item: "Anvil", qty: 1, got: 70, cost: { each: 50, how: "made" } }]);
    expect([s.unknown, s.profit]).toEqual([[], 200 + 20]);
    expect(all(l).find((e) => e.kind === "bought")).toMatchObject({ item: "Hammer", qty: 1 });
    adds(s);
  });
  it("nothing made to order has a name that starts with that word", () => {
    expect([...RECIPES.keys()].filter((k) => /^an? /i.test(k))).toEqual([]);
  });
  it("an order placed at another shoppe is a purchase", () => {
    const s = sum(all(book([[at(20), -500, "Testmate placed a shoppe order at Other Forge for 10 units of Iron."]])), ...EVER, known());
    expect(s.out).toEqual([{ label: "Goods and materials", poe: 500, sub: "1 purchase" }]);
  });
  it("profit uses what it cost to make, or what was paid", () => {
    const make = (item: string) => (item === "Rum Spice" ? { each: 60, materials: 40 } : item === "Grog" ? { each: 200, materials: 100 } : null);
    const s = sum(all(book(WEEK)), ...EVER, known({ make }));
    // 40 sold for 4,000 that cost 60 each, Grog for 1,100 with 500 of materials, and the rent
    expect(s.products[0].cost).toEqual({ each: 60, how: "made" });
    expect(s.profit).toBe(4000 - 40 * 60 + (1100 - 500) - 5000);
    expect(s.unknown).toEqual([]);
    expect(s.taken).toEqual([{ item: "Red dye", qty: 10, each: null }]);
  });
  it("made and bought are averaged; sold without a known cost isn't in the profit", () => {
    const e = all(book([[at(22), 1000, "Sold 10 units of Grog to A at B."], [at(21), -300, "Bought 10 units of Grog from A at B."], [at(20), 50, "Work completed on Testmate's order for 30 units of Grog."]]));
    expect(costOf("Grog", e, known({ make: () => ({ each: 10, materials: 5 }) }))).toEqual({ each: (300 + 300) / 40, how: "made and bought" });
    const s = sum(e, ...EVER, known());
    expect([s.profit, s.unknown]).toEqual([0, ["Grog"]]);
  });
  it("what the records don't show coming in counts your usual way: plundered is free", () => {
    const e = all(book([[at(22), 1000, "Sold 100 units of Allspice to A at B."], [at(21), -300, "Bought 25 units of Allspice from A at B."]]));
    expect(costOf("Allspice", e, known({ usual: () => ({ how: "plundered", each: 0 }) }))).toEqual({ each: 3, how: "bought and plundered" });
    expect(costOf("Allspice", e, known())!.each).toBe(12);
  });
  it("several shoppes together", () => {
    const one = sum(all(book(WEEK)), ...EVER, known({ make: () => ({ each: 10, materials: 5 }) })), two = together([one, one]);
    expect([two.totalIn, two.profit, two.products[0].qty]).toEqual([one.totalIn * 2, one.profit * 2, 80]);
    expect(two.in.find((r) => r.label === "Sold on the dock")!.sub).toBe("2 sales");
    adds(two);
  });
});

describe("lines Barnacle doesn't know", () => {
  const l = book([[at(22), 100, "Something new happened to Testmate."], [at(21), -20_000, "Testmate withdrew 20,000 pieces of eight."], [at(20), -500, "Otherpirate withdrew 500 pieces of eight."]]);
  it("the same words with other names and numbers are one kind; your own PoE isn't spent", () => {
    const s = strangers(all(l));
    expect(s.map((x) => [x.n, x.poe, x.as])).toEqual([[2, -20_500, "moved"], [1, 100, "earned"]]);
    const t = sum(all(l), ...EVER, known());
    expect([t.totalIn, t.totalOut, t.moved, t.grew, t.profit]).toEqual([100, 0, -20_500, -20_400, 100]);
  });
  it("what you say it is wins", () => {
    const line: Line = l.lines[2];
    expect(guessOf(line)).toBe("earned");
    expect(sum(all(l, { [kindOf(line.text)]: "moved" }), ...EVER, known()).totalIn).toBe(0);
  });
});

describe("the shoppe", () => {
  const s = newShoppe({ ocean: "emerald", name: "Test Still", trade: "Distillery", rentDue: dayStart(at(22)), rent: 4000 });
  it("the last rent says when the next one is due", () => {
    const c = applyRecords(parseRecords(copied(WEEK))!, empty, s);
    expect(c.shoppe).toMatchObject({ rent: 5000, rentDue: dayStart(at(29)), recordsAt: at(22, 9, 10) });
    expect(c.said).toBe(`${WEEK.length} new records`);
    expect(applyRecords(parseRecords(copied(WEEK))!, c.ledger, { ...c.shoppe, rentDue: dayStart(at(30)) }).shoppe.rentDue).toBe(dayStart(at(30)));
  });
  it("an order at itself names it", () => {
    expect(shoppeIn(parseRecords(copied(WEEK))!)).toBe("Test Still");
    expect(shoppeIn(parseRecords(copied([[at(20), -500, "Testmate placed a shoppe order at Other Forge for 10 units of Iron."]]))!)).toBeNull();
  });
  it("coffers go on from when they were read, only if nothing's missing since", () => {
    const l = book(WEEK);
    expect(coffersNow(l, 10_000, at(20, 12, 54) + 30_000)).toBe(10_000 + 4000 - 900 - 5000);
    expect(coffersNow(l, 10_000, at(17))).toBeNull();
    expect(coffersNow(l, 10_000, at(23))).toBeNull();
  });
  it("pasting records brings the coffers up to date too, so the rent isn't called short when sales covered it", () => {
    const read = { coffers: 10_000, coffersAt: at(20, 12, 54) + 30_000 }, c = applyRecords(parseRecords(copied(WEEK))!, empty, { ...s, ...read });
    expect(c.shoppe).toMatchObject({ coffers: 10_000 + 4000 - 900 - 5000, coffersAt: c.ledger.spans[0][1] });
    expect(applyRecords(parseRecords(copied(WEEK))!, c.ledger, c.shoppe).shoppe.coffers).toBe(c.shoppe.coffers); // the same lines again don't count twice
    expect(applyRecords(parseRecords(copied(WEEK))!, empty, { ...s, coffers: 7, coffersAt: at(23) }).shoppe.coffers).toBe(7);
  });
  it("weeks start on Monday", () => {
    const w = weeksOf(at(24), 4); // a Thursday
    expect(w).toHaveLength(5);
    expect(w[3]).toBe(new Date(2026, 11, 21).getTime());
    expect(w.every((t) => new Date(t).getDay() === 1)).toBe(true);
  });
});

describe("two shoppes of the same type", () => {
  const weeks: Record[] = [1, 8, 15, 22].map((d) => [at(d, 3), -7250, "Weekly tax collected."]);
  const sold = (item: string, days: number[], hour: number): Record[] => days.map((d) => [at(d, hour), 500, `Sold 5 units of ${item} to Buyerbee at Test Harbor.`]);
  const one = book([...weeks, ...sold("Red cloth", [2, 9, 16, 21], 10)]), two = book([...weeks, ...sold("Blue cloth", [3, 10, 17, 20], 11)]);
  it("the same rent on the same day doesn't make the records the other one's", () => {
    expect(shared(one, two.lines)).toBe(0);
    expect(shared(one, one.lines)).toBe(4);
  });
  it("records from days a shoppe already has, and none of them known: not that one's", () => {
    expect([foreign(one, two.lines), foreign(one, one.lines), foreign(two, one.lines)]).toEqual([true, false, true]);
    expect(foreign({ id: "", lines: [], spans: [] }, two.lines)).toBe(false);
  });
  it("mixed ones are taken apart, and each keeps its own rent", () => {
    const mixed = book([...weeks, ...sold("Red cloth", [2, 9, 16, 21], 10), ...sold("Blue cloth", [3, 10, 17, 20], 11)]);
    const clean = without(mixed, two);
    expect(clean.lines.map((l) => l.text).sort()).toEqual(one.lines.map((l) => l.text).sort());
    expect(clean.spans).toEqual([[at(1, 3), at(22, 3)]]);
    // The other one's rent, on other days: it goes with the rest
    const late: Record[] = [2, 9, 16].map((d) => [at(d, 5), -3000, "Weekly tax collected."]), other = book([...late, ...sold("Blue cloth", [3, 10, 17], 11)]);
    expect(without(book([...weeks, ...late, ...sold("Blue cloth", [3, 10, 17], 11)]), other).lines).toHaveLength(4);
  });
  it("two rents within a week give away that two shoppes are in one", () => {
    expect(twoRents(one.lines)).toBeNull();
    expect(twoRents(book([...weeks, [at(18), -3000, "Weekly tax collected."]]).lines)).toEqual([at(18), at(22, 3)]);
  });
  it("the shoppe most of its own orders name", () => {
    const own = (d: number, where: string): Record[] => [[at(d), -90, `Testmate placed a shoppe order at ${where} for 5 units of Shirt.`], [at(d), 0, "Testmate placed an order for 5 units of Shirt."]];
    expect(shoppeIn(book([...own(3, "Other Loom"), ...own(4, "Test Loom"), ...own(5, "Test Loom")]).lines)).toBe("Test Loom");
  });
});
