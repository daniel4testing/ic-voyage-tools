// Barnacle for Business (2.0): what's pasted and read, recipes and costs, and what needs you. Everything here is made up.
import { keepPay, ownPay, paidAt, wagesOf, withPay } from "../src/biz-labor";
import { paidFor } from "../src/biz-tree";
import { describe, expect, it } from "vitest";
import { levelOf, levelsFrom, withLevels } from "../src/biz-levels";
import { applyPage, applyPaste, stillToOrder, withOrders } from "../src/biz-apply";
import { dueNow, rentOf, shortOf } from "../src/biz-due";
import { closest, hoursLeft, parsePaste, readCount, readOrder, readPanel } from "../src/biz-parse";
import { addsUp } from "../src/biz-read";
import { RECIPES, eachCost, shoppeCosts, toSend, tree, type Context, type Source } from "../src/biz-tree";
import { SIZES, TRADES, dayStart, limitOf, newShoppe, sizeWith, type Helper, type Order, type Shoppe, type Size } from "../src/biz-types";
import { dayOf, tooMuch, useOf } from "../src/biz-labor";
import { shoppesFrom } from "../src/biz-mine";
import { orderTax, parseTaxes } from "../src/biz-tax";
import { INVENTORY, MY_SHOPPES, PRICES, TAXES } from "../e2e/business-seed";

const NOW = new Date(2026, 11, 23, 15).getTime();
const WAGES = { basic: 10, skilled: 20, expert: 30 };
const shoppe = (name: string, trade: Shoppe["trade"], more: Partial<Shoppe> = {}) => newShoppe({ ocean: "emerald", name, trade, wages: WAGES, ...more });
const order = (item: string, qty: number, more: Partial<Order> = {}): Order => ({ buyer: "Testmate", item, qty, last: "", ready: "8 hours", escrow: 100, ...more });
const context = (shoppes: Shoppe[], usual: Context["usual"] = () => null): Context => ({ shoppes, usual, price: () => null });

describe("what the game copies", () => {
  it("reads the prices table: switched-off prices don't count", () => {
    const p = parsePaste(PRICES);
    if (p?.kind !== "prices") throw new Error("not prices");
    expect(p.lines.find((l) => l.item === "Iron")).toMatchObject({ have: 400, buy: 10, sell: null, use: 12, min: 500, max: 1000 });
    expect(p.lines.find((l) => l.item === "Large cannon balls")).toMatchObject({ buy: null, sell: 60 });
  });
  it("reads the inventory, and turns away anything else", () => {
    const p = parsePaste(INVENTORY);
    if (p?.kind !== "inventory") throw new Error("not inventory");
    expect(p.coffers).toBe(120500);
    expect(p.have.get("Kraken's blood")).toBe(2);
    for (const no of ["", "hello", "{", "[]", '{"a":1}', "a,b\n1,2"]) expect(parsePaste(no), no).toBeNull();
  });
  it("an inventory keeps the prices, and what's not in it is gone from the hold", () => {
    let s = applyPaste(parsePaste(PRICES)!, shoppe("Forge", "Iron monger"), NOW).shoppes[0];
    s = applyPaste(parsePaste(INVENTORY)!, s, NOW).shoppes[0];
    expect(s.stock.find((l) => l.item === "Iron")).toMatchObject({ have: 650, use: 12 });
    expect(s.stock.find((l) => l.item === "Large cannon balls")).toMatchObject({ have: 0, sell: 60 });
    expect(s.coffers).toBe(120500);
  });
});

describe("what's read off the game", () => {
  it("numbers: a comma can be missed, other things aren't numbers", () => {
    expect([readCount("25,810"), readCount("25810"), readCount("1.000"), readCount("O"), readCount("l,000")]).toEqual([25810, 25810, 1000, 0, 1000]);
    for (const no of ["", "1,00", "abc", "-5", "12,34,567"]) expect(readCount(no), no).toBeNull();
  });
  it("names are put right only when one name is close", () => {
    expect(closest("Large cannon ba1ls", RECIPES.keys())).toBe("Large cannon balls");
    expect(closest("Test", ["Tess", "Text"])).toBeNull();
  });
  it("an order line, with the doubtful ones marked", () => {
    const o = readOrder({ buyer: "TESTMATE", item: "Smal cannon balls", qty: "1,000", last: "Dec 23", ready: "Along time", escrow: "40,400" }, RECIPES.keys(), []);
    expect(o).toEqual({ buyer: "Testmate", item: "Small cannon balls", qty: 1000, last: "Dec 23", ready: "A long time", escrow: 40400 });
    // A narrow table: the game cuts names off
    const cut = (item: string, last = "") => readOrder({ buyer: "The Testsm...", item, qty: "1,000", last, ready: "Ready", escrow: "0" }, ["Large cannon balls", "Small cannon balls", "Large mug", "Fine rum", "Fine rug"], ["The Testsmiths", "Quillfin"])!;
    expect(cut("Large cannon bal...")).toMatchObject({ item: "Large cannon balls", buyer: "The Testsmiths" });
    expect(cut("Large ca...").item).toBe("Large cannon balls");
    expect(cut("Fine ru...").item).toBe("Fine ru...");
    expect(["Dec 255.11 AM", "Dec23 512 AM", "Dec27 8:31PM", "Dec 2 11:05 AM", "Dec 111:20 AM", "Not started"].map((l) => cut("Fine rum", l).last)).toEqual(["Dec 25 5:11 AM", "Dec 23 5:12 AM", "Dec 27 8:31 PM", "Dec 2 11:05 AM", "Dec 111:20 AM", "Not started"]);
    expect(readOrder({ buyer: "Testmate", item: "Iron", qty: "5", last: "", ready: "S hou", escrow: "x" }, [], [])).toMatchObject({ unsure: true });
    expect(readOrder({ buyer: "Testmate", item: "Iron", qty: "", last: "", ready: "Ready", escrow: "0" }, [], [])).toBeNull();
    expect([hoursLeft("Ready"), hoursLeft("8 hours"), hoursLeft("2 days"), hoursLeft("A long time")]).toEqual([0, 8, 48, null]);
  });
  it("the panel names the shoppe, and nothing else is taken for one", () => {
    expect(readPanel(["Test Forge", "Iron Monger", "Since April 2023"], ["Owner: Testmate", "Managers:", "Pengybr", "Weekly tax:", "7,250", "Due in 5 days."], NOW)).toMatchObject({ name: "Test Forge", trade: "Iron monger", owner: "Testmate", managers: ["Pengybr"], rent: 7250, rentDue: dayStart(NOW, 5) });
    expect(readPanel(["Nice Sloop", "Moored"], [], NOW)).toBeNull();
    // A long name on two lines, and one that's called what it is
    expect(readPanel(["The Very Long", "Test Forge", "Iron Monger", "Since April 2023"], [], NOW)).toMatchObject({ name: "The Very Long Test Forge", trade: "Iron monger" });
    expect(readPanel(["Weavery", "Weavery", "Since April 2023"], [], NOW)).toMatchObject({ name: "Weavery", trade: "Weavery" });
  });
  it("a table adds up to the game's own total, or it can't be told", () => {
    const a = order("Iron", 1), b = order("Wood", 2);
    expect([addsUp([a, b], 200), addsUp([a, b], 300), addsUp([a, null], 100), addsUp([a], null)]).toEqual([true, false, null, null]);
  });
});

describe("reminders", () => {
  const r = (item: string, qty: number) => ({ id: `${item}${qty}`, item, qty, why: "", at: 0 });
  it("go when the orders have that much more than before", () => {
    expect(stillToOrder([r("Iron", 5)], [order("Iron", 3)], [order("Iron", 3)])).toHaveLength(1);
    expect(stillToOrder([r("Iron", 5)], [order("Iron", 3)], [order("Iron", 3), order("Iron", 5)])).toHaveLength(0);
    expect(stillToOrder([r("Iron", 5), r("Iron", 5)].map((x, i) => ({ ...x, id: String(i) })), [], [order("Iron", 5)])).toHaveLength(1);
  });
  it("stay on the first look, and while only a part of the table was read", () => {
    const s = shoppe("Forge", "Iron monger", { reminders: [r("Iron", 5)] });
    expect(withOrders(s, [order("Iron", 5)], NOW).reminders).toHaveLength(1);
    const seen = withOrders(s, [], NOW);
    expect(withOrders(seen, [order("Iron", 5), null], NOW).reminders).toHaveLength(1);
    expect(withOrders(seen, [order("Iron", 5)], NOW).reminders).toHaveLength(0);
  });
});

describe("costs", () => {
  it("every recipe has sane numbers, and nothing goes round in circles", () => {
    expect(RECIPES.size).toBeGreaterThan(100);
    for (const r of RECIPES.values()) {
      expect(r.makes, r.item).toBeGreaterThan(0);
      expect(r.materials.length, r.item).toBeGreaterThan(0);
      for (const [m, n] of r.materials) { expect(n, `${r.item}: ${m}`).toBeGreaterThan(0); expect(m).not.toBe(r.item); }
      expect(r.hours.basic + r.hours.skilled + r.hours.expert, r.item).toBeGreaterThan(0);
      expect(tree(r.item, 1, {}, context([])).item).toBe(r.item);
    }
  });
  it("made here: materials at what the shoppe pays, not at what it charges for them, and its wages", () => {
    const s = applyPaste(parsePaste(PRICES)!, shoppe("Forge", "Iron monger"), NOW).shoppes[0];
    const large = shoppeCosts(s).find((c) => c.recipe.item === "Large cannon balls")!;
    expect(large.each).toBeCloseTo(26);
    const own = { ...s, stock: s.stock.map((l) => (l.item === "Iron" ? { ...l, buy: null } : l)) }; // not bought: only then the Use/cost price
    expect(shoppeCosts(own).find((c) => c.recipe.item === "Large cannon balls")!.each).toBeCloseTo(28.4);
    expect(large.missing).toEqual([]);
    expect(shoppeCosts(shoppe("Forge", "Iron monger", { wages: { basic: null, skilled: null, expert: null } }))[0].missing.length).toBeGreaterThan(0);
  });
  it("sales tax: what goes in and the labor, on every order in the tree", () => {
    const t = parseTaxes(TAXES, NOW)!;
    expect(t.labor).toEqual({ basic: 3, skilled: 4, expert: 5 });
    expect([t.goods["kraken's ink"], t.goods.iron, t.goods.commodity]).toEqual([1058.1, 1.5, undefined]);
    for (const no of ["", "<table><tr><td>Iron</td><td>1.5</td></tr></table>", "<h1>Down for a nap</h1>"]) expect(parseTaxes(no, NOW), no).toBeNull();
    expect(orderTax(RECIPES.get("Tan cloth")!, t)).toBe(29); // YPPedia's own example: 10 hemp, 4 h basic, 3 h skilled
    const c = { ...context([shoppe("Weave", "Weavery"), shoppe("Potions", "Apothecary")]), taxes: t };
    const blood = orderTax(RECIPES.get("Kraken's blood")!, t), cloth = orderTax(RECIPES.get("Black cloth")!, t);
    const chosen: Record<string, Source[]> = { "Black cloth/Kraken's blood": [{ way: "make", qty: null, price: null }] };
    const [taxed, plain] = [c, { ...c, taxes: null }].map((x) => tree("Black cloth", 10, chosen, x));
    const pots = taxed.parts[0].materials.find((m) => m.item === "Kraken's blood")!;
    expect(taxed.cost - plain.cost).toBeCloseTo(pots.parts[0].orders * blood + taxed.parts[0].orders * cloth);
  });
  it("a part can come from several places, and only what's made is sent to a shoppe", () => {
    const weavery = shoppe("Weave", "Weavery"), apothecary = shoppe("Potions", "Apothecary");
    const chosen: Record<string, Source[]> = {
      "Black cloth/Hemp": [{ way: "bid", qty: null, price: 7 }],
      "Black cloth/Kraken's blood": [{ way: "make", qty: 15, price: null, shoppe: apothecary.id }, { way: "plunder", qty: 5, price: 0 }],
      "Black cloth/Kraken's blood/Kraken's ink": [{ way: "dock", qty: null, price: 650 }],
    };
    const t = tree("Black cloth", 100, chosen, context([weavery, apothecary]));
    expect(t.missing).toBe(false);
    expect(t.cost).toBe(199_900);
    expect(eachCost(t)).toBeCloseTo(1999);
    const sent = toSend(t);
    expect(sent.find((x) => x.shoppe.id === apothecary.id)).toMatchObject({ orders: [{ item: "Kraken's blood", qty: 15 }], needs: [{ item: "Kraken's ink", qty: 300 }] });
    expect(sent.find((x) => x.shoppe.id === weavery.id)!.orders).toEqual([{ item: "Black cloth", qty: 100 }]);
  });
  it("a price you set counts at the shoppe you set it for, and at no other", () => {
    const one = shoppe("One", "Iron monger"), two = shoppe("Two", "Iron monger"), prices = new Map([[one.id, 11], [two.id, 4]]);
    const c = context([one, two], (item, at) => (item === "Iron" && at ? { way: "bid", qty: null, price: prices.get(at.id)! } : null));
    const iron = (id?: string) => tree("Large cannon balls", 10, id ? { "Large cannon balls": [{ way: "make", qty: null, price: null, shoppe: id }] } : {}, c).parts[0].materials.find((m) => m.item === "Iron")!;
    expect([iron(one.id), iron(two.id)].map((n) => [n.at?.name, n.cost / n.need])).toEqual([["One", 11], ["Two", 4]]);
  });
});

describe("what needs you", () => {
  const job = (s: Shoppe) => ({ shoppe: s.id });
  const mate = (more: Partial<Helper>): Helper => ({ id: "h", ocean: "emerald", pirate: "Testmate", badge: null, jobs: [], crafts: {}, changedAt: 0, ...more });
  const said = (s: Shoppe, staff: Helper[] = []) => dueNow([s], staff, NOW).map((d) => d.text);
  it("the game takes the rent from the coffers, so it's only news when they can't cover it", () => {
    const at = (coffers: number | null, n: number | null, read: number | null = NOW) => said(shoppe("Forge", "Iron monger", { rent: 5000, coffers, coffersAt: read, rentDue: n === null ? null : dayStart(NOW, n) }));
    expect([at(5000, 0), at(9000, 1), at(null, 1), at(3800, null), at(3800, 4), at(5000, -2), at(null, -1)]).toEqual([[], [], [], [], [], [], []]);
    expect([at(3800, 0), at(3800, 3), at(3800, 3, null)]).toEqual([["Rent due today, coffers 1,200 short when read today"], ["Rent due in 3 days, coffers 1,200 short when read today"], ["Rent due in 3 days, coffers 1,200 short"]]);
  });
  it("a rent day that passed: missed when the coffers were too low before it, and otherwise the next one counts", () => {
    const s = (coffers: number, n: number, read: number) => shoppe("Forge", "Iron monger", { rent: 5000, coffers, coffersAt: dayStart(NOW, read), rentDue: dayStart(NOW, n) });
    expect(said(s(3800, -2, -4))[0]).toMatch(/^Rent was due 2 days ago, coffers 1,200 short when read /);
    expect(rentOf(s(3800, -2, -1), NOW)).toMatchObject({ day: dayStart(NOW, 5), missed: false, short: 1200 });
    expect(rentOf(s(9000, -9, -12), NOW)).toMatchObject({ day: dayStart(NOW, 5), missed: false, short: 0 });
    expect(said(s(3800, -5, -1))[0]).toMatch(/^Rent due in 2 days/);
  });
  it("no badges on Cerulean, which has subscriptions", () => {
    const s = shoppe("Forge", "Iron monger", { ocean: "cerulean" });
    expect(said(s, [mate({ ocean: "cerulean", badge: { dusts: dayStart(NOW, -1) }, jobs: [job(s)] })])).toEqual([]);
  });
  it("badges and labor of who works there, and nobody else's", () => {
    const s = shoppe("Forge", "Iron monger");
    expect(said(s, [mate({ badge: { dusts: dayStart(NOW, 1) }, jobs: [job(s)] })])[0]).toContain("Testmate");
    expect(said(s, [mate({ jobs: [job(s)], crafts: { "Iron monger": { level: null, renewBy: dayStart(NOW, 1) } } })])[0]).toContain("renew labor by tomorrow");
    expect(said(s, [mate({ jobs: [job(s)], crafts: { Weavery: { level: null, renewBy: dayStart(NOW, 1) } } })])).toEqual([]); // another puzzle
    expect(said(s, [mate({ badge: "yes", jobs: [job(s)] })])).toEqual([]);
    expect(said(s, [mate({ badge: { dusts: dayStart(NOW, -1) } })])).toEqual([]);
  });
  it("what's down to its minimum isn't sold on the dock any more, so it's short too", () => {
    const l = { item: "Fine rum", have: 100, buy: null, sell: 90, use: null, min: 100, max: 400 };
    expect(shortOf(shoppe("Still", "Distillery", { stock: [l] }))).toEqual([{ item: "Fine rum", have: 100, get: 300, why: "Down to your minimum of 100, so the game stopped selling it" }]);
    expect(shortOf(shoppe("Still", "Distillery", { stock: [{ ...l, have: 101 }, { ...l, have: 0, min: 0 }, { ...l, max: 100 }] }))).toEqual([]);
  });
  it("what to restock, up to the maximum", () => {
    const s = applyPaste(parsePaste(PRICES)!, shoppe("Forge", "Iron monger"), NOW).shoppes[0];
    expect(shortOf(s)).toEqual([expect.objectContaining({ item: "Iron", have: 400, get: 600 })]);
  });
});

it("labor an hour by type and size, and the size from the labor", () => {
  expect(limitOf("Iron monger", "deluxe")).toEqual({ basic: 8, skilled: 4, expert: 3 });
  for (const t of TRADES) for (const z of Object.keys(SIZES) as Size[]) if (limitOf(t, z).basic) expect(sizeWith(t, limitOf(t, z).basic), `${t} ${z}`).toBe(z);
  expect(sizeWith("Iron monger", 7)).toBeNull();
});

it("a ship's recipe", () => {
  const junk = RECIPES.get("Junk")!;
  expect(junk).toMatchObject({ trade: "Shipyard", makes: 1, hours: { basic: 300, skilled: 175, expert: 70 } });
  expect(new Map(junk.materials)).toEqual(new Map([["Iron", 200], ["Sail cloth", 200], ["Wood", 400]]));
});

it("reading the staff page: labor is only set for the pirate whose page is open, and who left loses the job", () => {
  const s = shoppe("Forge", "Iron monger");
  const old: Helper = { id: "h", ocean: "emerald", pirate: "Oldmate", badge: "yes", jobs: [{ shoppe: s.id }], crafts: {}, changedAt: 0 };
  const read = { panel: null, orders: null, staff: { names: ["Testmate", "Marrowind"], open: { pirate: "Marrowind", labor: { basic: { wage: 30, can: true }, skilled: { wage: 40, can: true }, expert: { wage: 60, can: false } } }, throughput: 15, count: 2, unread: 0 } };
  const c = applyPage(read as any, s, [old], NOW);
  expect(c.shoppes[0].wages).toEqual(WAGES); // the page says what one pirate earns, not what the shoppe pays
  expect(c.staff.find((h) => h.pirate === "Marrowind")!.crafts).toEqual({ "Iron monger": { level: "skilled", renewBy: null } });
  expect(c.staff.find((h) => h.pirate === "Marrowind")!.jobs).toEqual([{ shoppe: s.id, pay: { basic: 30, skilled: 40, expert: 60 } }]);
  expect(c.staff.find((h) => h.pirate === "Testmate")!.jobs).toEqual([{ shoppe: s.id }]);
  expect(c.staff.find((h) => h.id === "h")).toMatchObject({ badge: "yes", jobs: [] });
});

describe("hours of labor, shared between jobs", () => {
  const low = shoppe("Low", "Weavery", { wages: { basic: 10, skilled: 20, expert: 30 }, size: "small" }), high = shoppe("High", "Weavery", { wages: { basic: 12, skilled: 18, expert: 40 } }), blank = shoppe("Blank", "Tailor", { wages: { basic: null, skilled: null, expert: null } });
  const mate = (level: "basic" | "skilled" | "expert", more: Partial<Helper> = {}): Helper => ({ id: "h", ocean: "emerald", pirate: "Testmate", badge: "yes", jobs: [{ shoppe: low.id }, { shoppe: high.id }], crafts: { Weavery: { level, renewBy: null } }, changedAt: 0, ...more });
  const day = (s: Shoppe, h: Helper) => dayOf(s, [h], [low, high, blank], NOW);
  it("the best pay for what they can do goes first, and the rest gets what's left", () => {
    expect(day(high, mate("expert"))).toMatchObject({ sure: 24, perhaps: 0, most: 360 });
    expect(day(low, mate("expert"))).toMatchObject({ sure: 0, perhaps: 24, most: 96 });
    expect(day(low, mate("skilled"))).toMatchObject({ sure: 24 }); // 20 there against 18
  });
  it("more labor than a shoppe can use: only what no other shoppe takes, and from a whole badge's day", () => {
    const many = (n: number, more: Partial<Helper> = {}) => Array.from({ length: n }, (_, i) => mate("basic", { id: `${i}`, pirate: `Mate${i}`, jobs: [{ shoppe: low.id }], ...more }));
    const over = (staff: Helper[]) => tooMuch([low, high], staff, NOW).get(low.id);
    expect(over(many(4))).toBeUndefined(); // 96, just what a small weavery stall can use
    expect(over(many(5))).toMatchObject({ hours: 24, room: [{ shoppe: high, hours: 360 }] });
    expect(over(many(2, { deluxe: true }))).toMatchObject({ hours: 48, who: [{ pirate: "Mate1", hours: 48 }] });
    const both = Array.from({ length: 5 }, (_, i) => mate("skilled", { id: `${i}` }));
    expect(over(both)).toBeUndefined(); // paid best there, but the other shoppe takes the rest
    expect(over([...many(4), mate("basic", { id: "x", jobs: [{ shoppe: low.id }, { shoppe: "elsewhere" }] })])).toBeUndefined();
    expect(dueNow([low], many(6), NOW, [low, high]).map((d) => d.text)).toEqual(["48 hours of labor a day more than it can use"]);
  });
  it("the labor bar: an hour's labor by level, of the most a shoppe can use", () => {
    const crew = (n: number, level: "basic" | "skilled" | "expert", jobs = [{ shoppe: low.id }]) => Array.from({ length: n }, (_, i) => mate(level, { id: `${level}${i}`, pirate: `${level}${i}`, jobs }));
    const use = (staff: Helper[], s = low) => useOf(s, staff, [low, high], NOW);
    expect(use([])).toBeNull();
    expect(use([...crew(2, "basic"), ...crew(1, "expert")])).toEqual({ by: { basic: 2, skilled: 0, expert: 1 }, has: 3, perhaps: 0, most: 4, over: 0, unset: 0 });
    expect(use(crew(6, "basic"))).toMatchObject({ has: 6, most: 4, over: 2 });
    expect(use(crew(5, "expert", [{ shoppe: low.id }, { shoppe: high.id }]))).toMatchObject({ has: 0, perhaps: 5, over: 0 }); // the other one pays more
    // The same pay at both: what doesn't fit here is used there, and isn't too much
    const twin = shoppe("Twin", "Weavery", { wages: low.wages }), both = crew(12, "basic", [{ shoppe: low.id }, { shoppe: twin.id }]);
    expect(useOf(low, both, [low, twin], NOW)).toMatchObject({ has: 4, most: 4, over: 0 });
    expect(use([mate("basic", { badge: null, jobs: [{ shoppe: low.id }] })])).toMatchObject({ has: 0, unset: 1 });
    expect(useOf({ ...low, ocean: "cerulean" }, crew(2, "basic"), [low], NOW)).toBeNull(); // an account's pirates share their hours there
  });
  it("72 with a deluxe badge, none once it dusted or labor stopped, and no guess without one", () => {
    expect(day(high, mate("expert", { deluxe: true })).sure).toBe(72);
    expect(day(high, mate("expert", { badge: { dusts: dayStart(NOW, -1) } }))).toMatchObject({ sure: 0, perhaps: 0, unset: 0 });
    expect(day(high, mate("expert", { crafts: { Weavery: { level: "expert", renewBy: dayStart(NOW, -1) } } })).sure).toBe(0);
    expect(day(high, mate("expert", { badge: null }))).toMatchObject({ sure: 0, unset: 1 });
    expect(day(low, mate("basic", { jobs: [{ shoppe: low.id }, { shoppe: blank.id }] }))).toMatchObject({ sure: 0, perhaps: 24 }); // its wages aren't known
  });
});

it("the shoppes and stalls on a pirate's page, and nothing else that's there", () => {
  expect(shoppesFrom(MY_SHOPPES)).toEqual([
    { name: "Test Potions", trade: "Apothecary", island: "Admiral Island", role: "owner", stall: false },
    { name: "Test Forge", trade: "Iron monger", island: "Barbary Island", role: "manager", stall: false },
    { name: "Fire on Ice & Steel", trade: "Iron monger", island: "Sayers Rock", role: "manager", stall: false },
    { name: "Test's Tailoring Stall", trade: "Tailor", island: "Admiral Island", role: "manager", stall: true },
  ]);
  expect(shoppesFrom("<p>No such pirate</p>")).toEqual([]);
});

describe("labor levels from a pirate's page", () => {
  const line = (name: string, says: string) => `<tr><td><img src="x.png" alt="${name}"></td><td><font>${says}</font></td></tr>`;
  it("Distinguished is skilled and Renowned is expert, by the ocean-wide standing", () => {
    expect(["Able", "Proficient", "Distinguished", "Master", "Renowned", "Ultimate"].map(levelOf)).toEqual(["basic", "basic", "skilled", "skilled", "expert", "expert"]);
    expect(levelsFrom(`<table>${line("Distilling", "Broad/<b>Distinguished</b> (archipelago: Renowned)")}${line("Weaving", "Solid/<b>Renowned</b>")}${line("Sailing", "Solid/<b>Ultimate</b>")}</table>`)).toEqual({ Distillery: "skilled", Weavery: "expert" });
  });
  it("a new level keeps the renew day, and a puzzle that isn't on the page keeps its level", () => {
    const next = withLevels({ Distillery: { level: "basic", renewBy: 5 }, Shipyard: { level: "expert", renewBy: null } }, { Distillery: "skilled" });
    expect(next).toMatchObject({ Distillery: { level: "skilled", renewBy: 5 }, Shipyard: { level: "expert" } });
  });
});

describe("staff keep the pay they took the job for", () => {
  const s = shoppe("Forge", "Iron monger"), at = (l: "basic" | "skilled" | "expert", pirate = "Testmate"): Helper => ({ id: pirate, ocean: "emerald", pirate, badge: "yes", jobs: [{ shoppe: s.id }], crafts: { "Iron monger": { level: l, renewBy: null } }, changedAt: 0 });

  it("when the shoppe's wages change, only what changed is kept, and a pay that's the shoppe's again is let go", () => {
    const dearer = { ...s, wages: { ...s.wages, skilled: 25 } }, [kept] = keepPay(s, dearer, [at("skilled")]);
    expect(ownPay(s, kept)).toEqual({ basic: null, skilled: 20, expert: null });
    expect(wagesOf(dearer, kept)).toEqual({ basic: 10, skilled: 20, expert: 30 });
    // A third wage: still what they took the job for. And back to the first one: nothing of their own left
    expect(keepPay(dearer, { ...s, wages: { ...s.wages, skilled: 28 } }, [kept])).toEqual([]);
    expect(ownPay(s, keepPay(dearer, s, [kept])[0])).toBeNull();
  });
  it("filling in wages that weren't set changes nobody's pay", () => {
    const blank = { ...s, wages: { basic: null, skilled: null, expert: null } };
    expect(keepPay(blank, s, [at("expert")])).toEqual([]);
  });
  it("labor costs what the staff who can do it are paid, on average", () => {
    const own = withPay(at("skilled", "Oldmate"), s, { ...s.wages, skilled: 14 });
    expect(paidAt(s, [at("skilled"), own])).toEqual({ basic: 10, skilled: 17, expert: 30 });
    const made = (w?: ReturnType<typeof paidAt>) => shoppeCosts(s, undefined, null, w).find((c) => c.recipe.hours.skilled)!;
    expect(made(paidAt(s, [own])).labor).toBeLessThan(made().labor);
  });
  it("a price of your own counts before the shoppe's", () => {
    const l = { item: "Iron", have: 0, buy: 10, sell: null, use: 12, min: 0, max: 0 };
    expect([paidFor(l, null), paidFor({ ...l, buy: null }, null), paidFor(undefined, null), paidFor(l, { way: "dock", qty: null, price: 7 }), paidFor(l, { way: "plunder", qty: null, price: null })].map((x) => x.price)).toEqual([10, 12, null, 7, 0]);
  });
});
