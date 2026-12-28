// Prices under what they cost, abandoned orders, and what a bid ticket costs. All names are made up.
import { expect, it } from "vitest";
import { bidFor } from "../src/biz-tickets";
import { optionsOf } from "../src/biz-colors";
import { dueNow } from "../src/biz-due";
import { losses } from "../src/biz-loss";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { RECIPES, paidFor, shoppeCosts } from "../src/biz-tree";
import { newShoppe, type Order, type Shoppe, type StockLine } from "../src/biz-types";

const line = (item: string, v: Partial<StockLine>): StockLine => ({ item, have: 100, buy: null, sell: null, use: null, min: 0, max: 0, ...v });
const forge = (v: Partial<Shoppe> = {}) => newShoppe({ ocean: "emerald", name: "Test Forge", trade: "Iron monger", wages: { basic: 10, skilled: 20, expert: 30 }, charged: { basic: 12, skilled: 22, expert: 32 }, ...v });
const look = (s: Shoppe) => losses(s, shoppeCosts(s), (m) => paidFor(s.stock.find((l) => l.item === m), s.own[m] ?? null), s.wages, null);
const keys = (s: Shoppe) => look(s).map((l) => l.key);

it("a price on the dock under what it costs to make, or to buy", () => {
  const stock = [line("Iron", { buy: 10, use: 11 }), line("Wood", { buy: 5, use: 6 })], each = shoppeCosts(forge({ stock })).find((c) => c.recipe.item === "Large cannon balls")!.each;
  expect(keys(forge({ stock: [...stock, line("Large cannon balls", { sell: Math.floor(each) - 1 })] }))).toEqual(["dock:Large cannon balls"]);
  expect(keys(forge({ stock: [...stock, line("Large cannon balls", { sell: Math.ceil(each) })] }))).toEqual([]);
  expect(keys(forge({ stock: [line("Iron", { buy: 10, sell: 9 })] }))).toEqual(["dock:Iron"]);
  // Nothing is said while part of the cost isn't known
  expect(keys(forge({ stock: [line("Large cannon balls", { sell: 1 })] }))).toEqual([]);
  // Plundered costs nothing
  expect(keys(forge({ stock: [line("Iron", { sell: 1 })], own: { Iron: { way: "plunder", qty: null, price: null } } }))).toEqual([]);
});

it("Use/cost and charged labor under what you pay", () => {
  const s = forge({ stock: [line("Iron", { buy: 10, use: 9 }), line("Wood", { use: 1 })], charged: { basic: 9, skilled: 20, expert: 32 } });
  expect(look(s)).toEqual([{ key: "use:Iron", kind: "use", item: "Iron", gets: 9, costs: 10 }, { key: "labor:basic", kind: "labor", item: "basic", gets: 9, costs: 10 }]);
  // It takes no orders for anything, so nobody pays those
  expect(keys({ ...s, products: [{ key: "x", name: "Large cannon balls", on: false, adjust: 0 }] })).toEqual([]);
});

it("an order counts with your adjustment, and only what you take orders for", () => {
  const recipe = [...RECIPES.values()].find((r) => r.trade === "Iron monger" && r.toOrder && r.materials.every(([m]) => !optionsOf(m)))!, made = recipe.item, stock = recipe.materials.map(([m]) => line(m, { buy: 10, use: 10 }));
  const shop = (adjust: number, on = true) => forge({ stock, charged: { basic: 10, skilled: 20, expert: 30 }, products: [{ key: "k", name: made, on, adjust }] });
  expect(keys(shop(0))).toEqual([]);
  expect(look(shop(-7))).toMatchObject([{ key: `order:${made}`, kind: "order" }]);
  expect(look(shop(-7))[0].costs - look(shop(-7))[0].gets).toBeCloseTo(7);
  expect(keys(shop(-7, false))).toEqual([]);
});

it("abandoned orders and losses are among what needs you", () => {
  const o = (ready: string): Order => ({ buyer: "Testmate", item: "Large cannon balls", qty: 10, last: "", ready, escrow: null });
  const said = (s: Shoppe, n = 0) => dueNow([s], [], Date.now(), [s], () => n).map((d) => d.text);
  expect(said(forge({ orders: [o("Abandoned"), o("8 hours")] }))).toEqual(["1 abandoned order you can deliver"]);
  expect(said(forge({ orders: [o("Abandoned"), o("Abandoned")] }), 1)).toEqual(["1 price is less than it costs you", "2 abandoned orders you can deliver"]);
  expect(said(forge(), 3)).toEqual(["3 prices are less than they cost you"]);
});

it("the fee of a bid ticket is the game's", () => {
  expect(bidFor(1000, 4)).toMatchObject({ fee: 210, total: 4210, each: 4.21 }); // as in the Building Records
  expect(bidFor(1, 20).fee).toBe(11); // the four examples on YPPedia
  expect(bidFor(1, 1000).fee).toBe(100);
  expect(bidFor(1, 300).fee).toBe(30);
  expect(bidFor(20, 300).fee).toBe(315);
  expect(bidFor(3, 7).fee).toBe(12); // 1.05 and 10, rounded up
});

it("an ignored loss is the same for the other managers, and an older Barnacle doesn't wipe it", () => {
  const s = forge({ atLoss: ["use:Iron"] }), all = { shoppes: [s], staff: [], usual: [], goals: [] } as never, mine = docOf(s, all, {}, []), { atLoss: _, ...about } = mine.about;
  expect(checkDoc({ ...mine, about: { ...mine.about, atLoss: [3] } })).toBeNull();
  expect(mergeDocs(mine, mine, { ...mine, about, at: mine.at + 5 }).about.atLoss).toEqual(["use:Iron"]);
  expect(putDoc(mergeDocs(mine, mine, { ...mine, about: { ...mine.about, atLoss: [] }, at: mine.at + 5 }), mine, s, all).shoppe.atLoss).toEqual([]);
});
