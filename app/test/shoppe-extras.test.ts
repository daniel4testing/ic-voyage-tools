// Kinds of products, what's new, highlights, and no phone notifications while a shoppe is set up (2.0).
import { describe, expect, test } from "vitest";
import { goalNews, highlights } from "../src/biz-highlights";
import { kindIn, kindsOf } from "../src/biz-kinds";
import { entries, type Known } from "../src/biz-ledger";
import { ordersNews, pasteNews, staffNews, wagesNews } from "../src/biz-news";
import { RECIPES } from "../src/biz-tree";
import { newShoppe, type Goal, type Order, type Shoppe, type Trade } from "../src/biz-types";
import { isQuiet, settingUp } from "../src/phone-data";

const DAY = 86_400_000, NOW = new Date(2026, 11, 24, 12).getTime(); // a Thursday
const shoppe = (more: Partial<Shoppe> = {}): Shoppe => ({ ...newShoppe({ ocean: "emerald", name: "Test Forge", trade: "Iron monger" }), id: "1", changedAt: NOW - 90 * DAY, ...more });

describe("kinds of products", () => {
  test("everything a shoppe makes has a kind, and every kind has something", () => {
    for (const t of new Set([...RECIPES.values()].map((r) => r.trade))) {
      const used = new Set([...RECIPES.values()].filter((r) => r.trade === t).map((r) => kindIn(t, r.item)));
      expect([...used].sort(), t).toEqual([...kindsOf(t)].sort());
    }
  });
  test("things are where a player looks for them", () => {
    expect(kindsOf("Shipyard")).toEqual(["Limited edition ships", "Ships", "Bludgeons"]);
    const is = (t: Trade, item: string) => kindIn(t, item);
    expect(["Limited Edition: Sloop (Yuletide Class)", "Sloop (Rogue Class)", "Lifeboats", "Gaff"].map((i) => is("Shipyard", i))).toEqual(["Limited edition ships", "Ships", "Ships", "Bludgeons"]);
    expect(["Cranberry paint", "Red paint", "Red enamel", "Red dye", "Universal hair dye", "Rum Spice", "Whisking potion", "Varnish"].map((i) => is("Apothecary", i))).toEqual(["Limited edition paints", "Paints", "Enamels", "Dyes", "Potions", "Rum spice", "Potions", "Lacquer and varnish"]);
    expect(["Tricorne (male)", "Boots (male)", "Conquistador (male)", "Conquistador armor (male)", "Short dress bottom (female)", "Gown (female)", "Eyepatch design kit"].map((i) => is("Tailor", i))).toEqual(["Hats and masks", "Shoes", "Hats and masks", "Jackets and armor", "Pants and skirts", "Shirts and dresses", "Extras"]);
    expect(["Dragon figurehead (broad)", "Fancy bed*".replace("*", ""), "Poker table", "Fancy bookcase", "Wall map", "Bonsai", "Stone lantern"].map((i) => is("Furnisher", i))).toEqual(["Ship parts", "Beds, pillows and carpets", "Tables and desks", "Chests, crates and shelves", "Banners and pictures", "Plants", "Lamps and candles"]);
  });
});

describe("what's new when a page is read again", () => {
  const o = (item: string, ready = "8 hours", buyer = "A"): Order => ({ buyer, item, qty: 1, last: "", ready, escrow: 1 });
  test("orders", () => {
    expect(ordersNews([o("Iron")], [o("Iron")])).toEqual([]);
    expect(ordersNews([o("Iron"), o("Wood")], [o("Iron", "Ready"), o("Stone"), o("Stone")])).toEqual(["2 new orders", "1 more ready", "1 gone"]);
    expect(ordersNews([o("Iron")], [])).toEqual(["1 gone"]);
  });
  test("wages, staff and what's pasted", () => {
    const a = shoppe({ wages: { basic: 10, skilled: 20, expert: 30 } });
    expect(wagesNews(a, a)).toEqual([]);
    expect(wagesNews(a, { ...a, wages: { basic: 12, skilled: 20, expert: 30 } })).toEqual(["basic pays 12"]);
    expect(staffNews(["A", "B"], ["B", "C", "D"])).toEqual(["C and D joined", "A left"]);
    expect(pasteNews("inventory", { ...a, coffers: 100 }, { ...a, coffers: 1600 })).toEqual(["1,500 PoE more in the coffers"]);
  });
});

describe("no phone notifications while a shoppe is set up", () => {
  const ready = { ordersAt: NOW, coffers: 1, wages: { basic: 1, skilled: 1, expert: 1 }, stock: [{ item: "Iron", have: 1, min: 0, max: 0, buy: 1, sell: null, use: null }] }, staff = [{ id: "h", ocean: "emerald", pirate: "A", jobs: [{ shoppe: "1" }] }] as never;
  test("a shoppe that was there before isn't new; one that comes is, and stays quiet for half an hour after", () => {
    const old = shoppe();
    expect(isQuiet(settingUp([old], [], null, NOW), "1", NOW)).toBe(false);
    const up = settingUp([old, shoppe({ id: "2" })], [], { "1": 0 }, NOW);
    expect([isQuiet(up, "1", NOW), isQuiet(up, "2", NOW)]).toEqual([false, true]);
    // Changed a moment ago, with pages still missing: being set up. With everything there it isn't, but the last pages may still come
    const busy = settingUp([shoppe({ changedAt: NOW })], [], up, NOW), done = settingUp([shoppe({ ...ready, changedAt: NOW + 60_000 })], staff, busy, NOW + 60_000);
    expect(isQuiet(busy, "1", NOW)).toBe(true);
    expect(isQuiet(done, "1", NOW + 60_000)).toBe(true);
    expect(isQuiet(settingUp([shoppe({ ...ready, changedAt: NOW + 60_000 })], staff, done, NOW + 40 * 60_000), "1", NOW + 40 * 60_000)).toBe(false);
  });
});

describe("highlights", () => {
  const known: Known = { make: (i) => (i === "Large cannon balls" ? { each: 20, materials: 15 } : null), usual: () => null, offer: () => null };
  const sold = (days: number, qty: number, each: number, item = "Large cannon balls") => ({ at: NOW - days * DAY, poe: qty * each, text: `Sold ${qty} units of ${item} to Testbuyer at Test Port.` });
  const book = (s: Shoppe, lines: ReturnType<typeof sold>[]) => ({ s, ledger: { id: s.id, lines, spans: [] }, known, all: entries([...lines].sort((a, b) => a.at - b.at), s.name, ["Pengybr"]) });
  test("nothing pasted, or only old records: nothing to say", () => {
    expect(highlights([book(shoppe(), [])], NOW)).toEqual([]);
    expect(highlights([book(shoppe(), [sold(20, 10, 50)])], NOW)).toEqual([]);
  });
  test("the best week, the profit, the biggest sale and the shoppe that leads", () => {
    const list = highlights([book(shoppe(), [sold(29, 10, 50), sold(22, 20, 50), sold(15, 10, 50), sold(9, 10, 50), sold(2, 100, 50), sold(1, 10, 50)]), book(shoppe({ id: "2", name: "Test Yard" }), [sold(1, 10, 40)])], NOW);
    expect(list.map((h) => h.key)).toEqual(["week", "profit", "sale", "shoppe"]);
    expect(list[0]).toMatchObject({ title: "This is your best week yet", words: "3,500 PoE profit, the most of the last 4 weeks." });
    expect(list[1]).toMatchObject({ title: "3,500 PoE profit in 7 days", words: "11.7 times the 7 days before." });
    expect(list[2]).toMatchObject({ title: "Biggest sale: 5,000 PoE", words: "100 Large cannon balls at Test Forge." });
    expect(list[3].title).toBe("Test Forge leads your shoppes");
  });
  test("a loss is no highlight", () => expect(highlights([book(shoppe(), [sold(2, 10, 5)])], NOW)).toEqual([]));
  test("goals, closest first", () => {
    const goal = (id: string, qty: number, more: Partial<Goal> = {}): Goal => ({ id, ocean: "emerald", name: id, by: null, items: [{ item: "Iron", qty }], poe: null, shoppes: ["1"], changedAt: 1, ...more });
    const s = shoppe({ stock: [{ item: "Iron", have: 80, min: 0, max: 0, buy: 1, sell: null, use: null }], coffers: 0 }), today = new Date(NOW).setHours(0, 0, 0, 0);
    expect(goalNews([goal("far", 800), goal("done", 50), goal("near", 100, { by: today + 3 * DAY }), goal("long ago", 10, { by: today - 30 * DAY })], [s], "Pengybr", NOW).map((g) => [g.goal.id, g.state, g.words])).toEqual([["done", "done", "All of it is there."], ["near", "near", "20 Iron to go, in 3 days"], ["far", "going", "720 Iron to go"]]);
  });
});
