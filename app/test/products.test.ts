// Things made to order: every product of the game's own lists has a recipe, colors are picked, and what an order costs others.
import { describe, expect, it } from "vitest";
import { applyPaste } from "../src/biz-apply";
import { cheapest, colored, optionsOf, picksIn } from "../src/biz-colors";
import { ORDER_ROWS } from "../src/biz-order-data";
import { parsePaste } from "../src/biz-parse";
import { orderPrice, productOf, unknownProducts } from "../src/biz-products";
import { RECIPE_ROWS } from "../src/biz-recipe-data";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { LIMITED_ROWS } from "../../worker/src/limited-data";
import { ITEMS, RECIPES, recipeOf, shoppeCosts, tree, type Context } from "../src/biz-tree";
import { newShoppe, type Shoppe, type Trade } from "../src/biz-types";
import NAMES from "./fixtures/game-products.json";

const WAGES = { basic: 10, skilled: 20, expert: 30 };
const shoppe = (trade: Trade, more: Partial<Shoppe> = {}) => newShoppe({ ocean: "emerald", name: "Test", trade, wages: WAGES, ...more });
const stock = (use: Record<string, number>) => Object.entries(use).map(([item, n]) => ({ item, have: 0, buy: n - 1, sell: null, use: n, min: 0, max: 0 }));
const context = (shoppes: Shoppe[], price: Context["price"]): Context => ({ shoppes, usual: () => null, price });
const PRODUCTS = `key,Product,Enabled,Price adjustment
product.sword.cutlass,Cutlass,true,-100
product.sword.new,Plasma cutter,true,0
product.attire.mask,"Calavera mask (male, unrackable)",false,250`;

describe("the game's lists of products", () => {
  for (const [trade, names] of Object.entries(NAMES)) it(`${trade}: all of them have a recipe there`, () => {
    expect(names.filter((n) => RECIPES.get(n)?.trade !== trade)).toEqual([]);
  });
  it("no name is used twice, so nothing hides another recipe", () => {
    const all = [...Object.values(RECIPE_ROWS), ...Object.values(ORDER_ROWS), LIMITED_ROWS].flatMap((rows) => rows.map((r) => r[0].toLowerCase()));
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
    expect(RECIPES.size).toBe(all.length);
  });
  it("every color is something a shoppe makes or an herb, and an open color isn't a thing of its own", () => {
    for (const r of RECIPES.values()) for (const [m] of r.materials) for (const o of optionsOf(m) ?? []) expect(RECIPES.has(o) || r.colors!.some((c) => c.kind === "herb"), o).toBe(true);
    expect(ITEMS.filter((i) => optionsOf(i))).toEqual([]);
  });
});

describe("colors", () => {
  it("picked: exactly those go in, the same color twice is added up, and one can stay open", () => {
    const of = (picks: (string | null)[]) => Object.fromEntries(recipeOf(colored("Cutlass", picks))!.materials);
    expect(of(["red", "black"])).toEqual({ Iron: 3, Masuyite: 2, "Red enamel": 2, "Black enamel": 2 });
    expect(of(["red", "red"])).toEqual({ Iron: 3, Masuyite: 2, "Red enamel": 4 });
    expect(of(["red", null])).toMatchObject({ "Red enamel": 2, "Sword enamel, second color": 2 });
    expect(colored("Cutlass", [null, null])).toBe("Cutlass");
    expect(Object.fromEntries(recipeOf("Plain shirt (male) (navy, light blue)")!.materials)).toEqual({ "Navy blue cloth": 2, "Light blue cloth": 1 });
    expect(picksIn("Boots (male)")).toEqual({ base: "Boots", picks: ["male"] });
    for (const no of ["Cutlass (pink, red)", "Cutlass (red)", "Iron (red)", "Boots (red)"]) expect(recipeOf(no), no).toBeUndefined(); // a cutlass isn't made in pink
  });
  it("not picked: the cheapest color with a price counts, and it says so", () => {
    const s = shoppe("Iron monger", { stock: stock({ Iron: 11, Masuyite: 101, "Red enamel": 21, "Blue enamel": 31 }) }), c = shoppeCosts(s).find((x) => x.recipe.item === "Cutlass")!;
    expect(c).toMatchObject({ from: true, missing: [], materials: 3 * 10 + 2 * 100 + 4 * 20, labor: 10 * 10 + 20 * 20 });
    const price = (i: string) => ({ Iron: 10, Masuyite: 100, "Red enamel": 20, "Blue enamel": 30 } as Record<string, number>)[i] ?? null;
    expect(cheapest("Sword enamel, first color", price)).toEqual({ item: "Red enamel", price: 20 });
    expect(tree("Cutlass", 1, {}, context([s], price)).cost).toBe(810);
    expect(tree("Cutlass (blue, blue)", 1, {}, context([s], price)).cost).toBe(850);
    expect(tree("Cutlass (green, blue)", 1, {}, context([s], price)).missing).toBe(true);
  });
});

describe("the Products table", () => {
  const p = parsePaste(PRODUCTS)!, s = applyPaste(p, shoppe("Iron monger", { stock: stock({ Iron: 11, Masuyite: 101, "Red enamel": 21 }), charged: { basic: 15, skilled: 25, expert: 40 } }), 5).shoppes[0];
  it("is read as the game copies it, and what Barnacle doesn't know is named", () => {
    expect(s.products).toEqual([{ key: "product.sword.cutlass", name: "Cutlass", on: true, adjust: -100 }, { key: "product.sword.new", name: "Plasma cutter", on: true, adjust: 0 }, { key: "product.attire.mask", name: "Calavera mask (male, unrackable)", on: false, adjust: 250 }]);
    expect([s.productsAt, s.stock.length]).toEqual([5, 3]);
    expect(unknownProducts(s).map((x) => x.name)).toEqual(["Plasma cutter"]);
    expect(productOf(s, "Cutlass (red, red)")?.adjust).toBe(-100);
    expect(parsePaste("key,Product,Enabled,Price adjustment")).toBeNull();
  });
  it("the order price: Use/cost, the labor that's charged, tax and the adjustment", () => {
    const tax = { at: 0, goods: { iron: 1, masuyite: 2, "red enamel": 3 }, labor: { basic: 1, skilled: 1, expert: 1 } };
    expect(orderPrice(s, "Cutlass (red, red)", tax)).toEqual({ materials: 33 + 202 + 84, labor: 150 + 500, tax: 3 + 4 + 12 + 30, adjust: -100, total: 319 + 650 + 49 - 100, missing: [] });
    expect(orderPrice(s, "Cutlass", tax)!.total).toBe(918);
    expect(orderPrice(s, "Cutlass (blue, red)", null)!.missing).toEqual(["Blue enamel"]);
    expect(orderPrice({ ...s, charged: undefined }, "Cutlass", null)!.missing).toEqual(["basic labor", "skilled labor"]);
    expect(orderPrice(s, "Sloop", null)).toBeNull();
  });
  it("goes to who shares the shoppe, and an older Barnacle that doesn't know it doesn't delete it", () => {
    const all = { staff: [], usual: [] }, mine = docOf(s, all, {}, []), plain = JSON.parse(JSON.stringify(mine));
    expect(checkDoc(plain)).toEqual(plain);
    expect(checkDoc({ ...plain, products: { at: 1, products: [{ key: 1 }] } })).toBeNull();
    const { products: _, ...rest } = plain, { charged: __, ...about } = rest.about, older = { ...rest, about, at: mine.at + 9 };
    expect(checkDoc(older)).toEqual(older);
    for (const base of [null, plain]) {
      const got = putDoc(mergeDocs(base, mine, older), mine, s, all).shoppe;
      expect([got.products, got.charged]).toEqual([s.products, s.charged]);
    }
  });
});
