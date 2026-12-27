// Prices of the other shoppes on an island: reading the ocean's market list, and what counts as a rival. Every shoppe is made up.
import { describe, expect, it } from "vitest";
import { compare, isList, offersOn } from "../src/biz-market";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { newShoppe, type Shoppe } from "../src/biz-types";
import { MARKET } from "../e2e/business-seed";

const line = (item: string, have: number, buy: number | null, sell: number | null, min = 0, max = 0) => ({ item, have, buy, sell, use: null, min, max });
const anvil = (more: Partial<Shoppe> = {}) => newShoppe({ ocean: "emerald", name: "The Stubborn Anvil", trade: "Iron monger", island: "Admiral Island", ...more });
const here = offersOn(MARKET, "Admiral Island");

describe("the market list", () => {
  it("only takes the island's lines, with names that have a comma or a space at the end", () => {
    expect(isList(MARKET)).toBe(true);
    expect(isList("<html>Down for maintenance</html>")).toBe(false);
    expect(here).toHaveLength(11);
    expect(here.map((o) => o.store)).toContain("Hammer, Tongs and Co");
    expect(here.map((o) => o.store)).toContain("Barnacle Bill's Forge");
    expect(offersOn(MARKET, "Admiral")).toHaveLength(11);
    expect(offersOn(MARKET, "Alpha Island")).toHaveLength(2);
    expect(offersOn(MARKET, "")).toEqual([]);
  });
});

describe("comparing", () => {
  it("works from the list alone, and one who's sold out isn't a rival", () => {
    const c = compare(anvil(), here, 1000, [anvil()]);
    expect(c.sells.map((m) => [m.item, m.mine, m.best?.store, m.gap])).toEqual([["Large cannon balls", 48, "Barnacle Bill's Forge", 7], ["Medium cannon balls", 31, "Hammer, Tongs and Co", 7], ["Small cannon balls", 19, "Half a Horseshoe", 0]]);
    expect(c.buys.map((m) => [m.item, m.best?.buy, m.gap])).toEqual([["Iron", 13, 2], ["Wood", 4, -1]]);
  });
  it("your other shoppes on the island aren't rivals, but one with that name elsewhere doesn't hide one here", () => {
    const other = anvil({ name: "Barnacle Bill's Forge" });
    expect(compare(anvil(), here, 1000, [anvil(), other]).sells.find((m) => m.item === "Large cannon balls")!.best).toBeNull();
    expect(compare(anvil(), here, 1000, [anvil(), { ...other, island: "Alpha Island" }]).sells[0].best!.store).toBe("Barnacle Bill's Forge");
  });
  it("prices copied after the list was read count instead of the list's", () => {
    const s = anvil({ stock: [line("Large cannon balls", 340, null, 41), line("Medium cannon balls", 20, null, 31, 20), line("Iron", 400, 13, null, 0, 400), line("Wood", 5, null, null)], stockAt: 2000 });
    const c = compare(s, here, 1000, [s]);
    expect(c.sells.map((m) => [m.item, m.gap])).toEqual([["Large cannon balls", 0]]);
    expect(c.out.map((m) => m.item)).toEqual(["Medium cannon balls"]); // at its minimum the game doesn't sell it
    expect(c.buys).toEqual([]); // at its maximum it doesn't buy it, and what has no price is kept
    expect(compare(s, here, 3000, [s]).sells[0].gap).toBe(7);
  });
  it("what's ignored is left out everywhere", () => {
    const c = compare(anvil({ uncompared: ["Large cannon balls", "Iron"] }), here, 1000, []);
    expect([...c.sells, ...c.buys, ...c.out].map((m) => m.item)).toEqual(["Medium cannon balls", "Small cannon balls", "Wood"]);
  });
});

it("what's ignored is the same for the other managers, and an older Barnacle doesn't wipe it", () => {
  const s = anvil({ uncompared: ["Iron"] }), all = { shoppes: [s], staff: [], usual: [], goals: [] } as never, mine = docOf(s, all, {}, []), { uncompared: _, ...about } = mine.about;
  expect(checkDoc({ ...mine, about: { ...mine.about, uncompared: [3] } })).toBeNull();
  expect(mergeDocs(mine, mine, { ...mine, about, at: mine.at + 5 }).about.uncompared).toEqual(["Iron"]);
  expect(putDoc(mergeDocs(mine, mine, { ...mine, about: { ...mine.about, uncompared: [] }, at: mine.at + 5 }), mine, s, all).shoppe.uncompared).toEqual([]);
});
