import { beforeEach, describe, expect, it, vi } from "vitest";
import { shortOf } from "../src/biz-due";
import { counted, deliveryOf, doubloonPrice, inWords, listed, setDoubloons, setOwn } from "../src/biz-doubloons";
import { DOUBLOONS, NOT_KNOWN, SWORD_COLORS } from "../src/biz-doubloon-data";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { RECIPES, shoppeCosts, tree, type Context } from "../src/biz-tree";
import { newShoppe } from "../src/biz-types";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
beforeEach(() => kept.clear());

describe("how many doubloons an order takes", () => {
  it("has every single thing that's made to order, once, and nothing Barnacle can't make", () => {
    const all = [...Object.values(DOUBLOONS).flat(), ...NOT_KNOWN];
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((i) => !RECIPES.has(i))).toEqual([]);
    const has = new Set(all);
    expect([...RECIPES.values()].filter((r) => r.toOrder && !has.has(r.item)).map((r) => r.item)).toEqual([]);
    expect([...RECIPES.keys()].filter((i) => / paint$/.test(i) && !has.has(i))).toEqual([]);
    expect(Object.keys(SWORD_COLORS).filter((i) => !has.has(i))).toEqual([]);
  });
  it("says what the wiki says", () => {
    const n = (item: string, ocean = "emerald") => inWords(listed(item, ocean));
    expect(["Red paint", "Black paint", "Tan paint", "Cranberry paint", "Red dye", "Large cannon balls", "Sloop", "Chalice", "Goblet", "Hammer", "Apron (female)"].map((i) => n(i))).toEqual(["1", "2", "0", "1", "0", "0", "20", "5", "0", "10", "3"]);
    expect([n("Sloop", "obsidian"), n("Cutlass", "obsidian"), n("Eyepatch design kit"), n("Limited Edition: Sloop (Brandnew Class)")]).toEqual(["15", "3", "?", "?"]);
  });
  it("adds what a sword's colors cost, and says when a color costs more but not how much", () => {
    const n = (item: string) => inWords(listed(item, "emerald"));
    expect(["Cutlass (red, blue)", "Cutlass (red, black)", "Cutlass (black, black)", "Cutlass (purple, red)", "Cutlass (purple, purple)", "Cutlass (purple, black)", "Cutlass (any, any)"].map(n)).toEqual(["3", "4", "6", "4", "5", "5", "3"]);
    expect([n("Apron (female) (black, red)"), n("Apron (female) (red, red)"), n("Goblet (gold)")]).toEqual(["3+", "3", "0"]);
  });
  it("takes your own number, for that ocean, and forgets it again", () => {
    setOwn("Sloop", "emerald", 22);
    expect([deliveryOf("Sloop", "emerald").qty, deliveryOf("Sloop", "meridian").qty]).toEqual([22, 20]);
    setOwn("Sloop", "emerald", null);
    expect(deliveryOf("Sloop", "emerald")).toEqual({ qty: 20, more: false, own: false });
  });
  it("is off until you switch it on, for each ocean, and never on Cerulean", () => {
    expect(counted("emerald")).toBe(false);
    for (const o of ["emerald", "cerulean"]) setDoubloons(o, { on: true, price: 1200 });
    expect([doubloonPrice("emerald"), doubloonPrice("meridian"), doubloonPrice("cerulean")]).toEqual([1200, null, null]);
  });
});

describe("what things cost with doubloons", () => {
  const at = (trade: "Apothecary" | "Shipyard") => newShoppe({ ocean: "emerald", name: "A", trade, wages: { basic: 0, skilled: 0, expert: 0 } });
  const own = () => ({ way: "dock", qty: null, price: 1 }) as const, two = (item: string) => { const { qty, more } = listed(item, "emerald"); return { qty, more, poe: (qty ?? 0) * 600 }; };
  it("counts them for what you deliver to your own dock, and not in what others order", () => {
    const cost = (trade: "Apothecary" | "Shipyard", item: string, d?: typeof two) => shoppeCosts(at(trade), own, null, undefined, undefined, d).find((c) => c.recipe.item === item)!;
    expect(cost("Apothecary", "Black paint", two).each - cost("Apothecary", "Black paint").each).toBeCloseTo(100); // 2 for 12
    expect(cost("Shipyard", "Sloop", two).each).toBe(cost("Shipyard", "Sloop").each);
    expect(cost("Shipyard", "Sloop", two).doubloons).toEqual({ qty: 20, more: false, poe: 12_000 });
    expect(cost("Shipyard", "Sloop").doubloons).toBeNull();
  });
  it("counts them for every order in a recipe, also the ones for its parts", () => {
    const c: Context = { shoppes: [at("Apothecary"), at("Shipyard")], usual: () => null, price: () => 1, delivery: two }, off = { ...c, delivery: undefined };
    const with_ = tree("Belaying pin (red, red)", 13, {}, c), without = tree("Belaying pin (red, red)", 13, {}, off);
    // 13 pins at 1 each, and 26 red paint from 3 orders of 1
    expect(with_.cost - without.cost).toBe((13 + 3) * 600);
    expect(with_.parts[0].doubloons).toBe(13);
  });
});

describe("what isn't kept in stock on purpose", () => {
  const line = (item: string) => ({ item, have: 0, buy: 1, sell: null, use: null, min: 10, max: 50 });
  const s = newShoppe({ ocean: "emerald", name: "A", trade: "Weavery", stock: [line("Hemp"), line("Wood")], ignored: ["Hemp"] });
  it("isn't asked for, unless it's needed for something you planned", () => {
    expect(shortOf(s).map((x) => x.item)).toEqual(["Wood"]);
    expect(shortOf({ ...s, needs: [{ id: "1", item: "Hemp", qty: 5, why: "For 10 cloth", at: 1 }] }).find((x) => x.item === "Hemp")).toMatchObject({ get: 5, why: "For 10 cloth" });
  });
  it("is shared with the managers, and a Barnacle without it doesn't undo it", () => {
    const all = { shoppes: [s], staff: [], usual: [], goals: [] } as never, mine = docOf(s, all, {}, []), { ignored: _, ...about } = mine.about, old = { ...mine, about, at: mine.at + 5 };
    expect(checkDoc(JSON.parse(JSON.stringify(mine)))).not.toBeNull();
    expect(checkDoc({ ...mine, about: { ...mine.about, ignored: [3] } })).toBeNull();
    expect(mergeDocs(mine, mine, old).about.ignored).toEqual(["Hemp"]);
    const none = { ...mine, about: { ...mine.about, ignored: [] }, at: mine.at + 5 };
    expect(putDoc(mergeDocs(mine, mine, none), mine, s, all).shoppe.ignored).toEqual([]);
  });
});
