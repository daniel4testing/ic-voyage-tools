// Limited edition ships and paints: which can be ordered now, and recipes newer than the app.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanList, cleanRow, LIMITED_ROWS, limitedKind, NO_RECIPE_YET, USUAL_MONTH } from "../../worker/src/limited-data";
import { ORDER_ROWS } from "../src/biz-order-data";
import { RECIPE_ROWS } from "../src/biz-recipe-data";
import { newShoppe } from "../src/biz-types";

const answer = vi.hoisted(() => ({ body: null as string | null }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => { if (answer.body === null) throw new Error("no internet"); return answer.body; } }));
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const app = async () => { vi.resetModules(); return { ...(await import("../src/biz-limited")), ...(await import("../src/biz-tree")) }; };
const YULE = "Limited Edition: Sloop (Yuletide Class)", ALICE = "Limited Edition: Sloop (Alice Class)";

beforeEach(() => { kept.clear(); answer.body = null; vi.useFakeTimers({ now: new Date(2026, 11, 20) }); });
afterEach(() => { vi.useRealTimers(); });

describe("the recipes", () => {
  it("are all whole, named like the game, and made of things that exist", () => {
    const goods = new Set([...Object.values(RECIPE_ROWS).flatMap((rows) => rows.flatMap((r) => [r[0], ...Object.keys(r[2])])), ...Object.values(ORDER_ROWS).flatMap((rows) => rows.flatMap((r) => Object.keys(r[1])))]);
    for (const r of LIMITED_ROWS) {
      expect(cleanRow(r), r[0]).toEqual(r);
      for (const m of Object.keys(r[1])) expect(goods.has(m), `${r[0]}: ${m}`).toBe(true);
    }
    expect(new Set(LIMITED_ROWS.map((r) => r[0])).size).toBe(LIMITED_ROWS.length);
    for (const i of [...NO_RECIPE_YET, ...Object.keys(USUAL_MONTH)]) expect(limitedKind(i), i).not.toBeNull();
  });
  it("nonsense from the server is left out", () => {
    expect(cleanList({ on: [YULE, 3, "<b>"], recipes: [["Wine paint", { Madder: 1 }, 1, 1, 1], ["Wine paint", { Madder: -1 }, 1, 1, 1], ["Wine paint", { "<img>": 1 }, 1, 1, 1], ["x", { Madder: 1 }, 1, 1, 1]] }))
      .toEqual({ on: [YULE], recipes: [["Wine paint", { Madder: 1 }, 1, 1, 1]] });
    expect(cleanList("no")).toBeNull();
  });
});

describe("what can be ordered now", () => {
  it("without the server, the month decides", async () => {
    const { orderable, freshLimited } = await app();
    expect(await freshLimited()).toBe(false);
    expect([YULE, "Cranberry paint", "Plum paint", ALICE, "Red paint"].map((i) => orderable(i))).toEqual([true, true, false, false, null]);
    expect(orderable("Plum paint", new Date(2027, 6, 1))).toBe(true);
  });
  it("the server's list beats the month, is kept for the month, and brings new recipes", async () => {
    answer.body = JSON.stringify({ on: [ALICE, "Wine paint"], recipes: [["Wine paint", { "Hemp oil": 12, Madder: 2 }, 1, 1, 1]] });
    const first = await app();
    expect(first.recipeOf("Wine paint")).toBeUndefined();
    expect(await first.freshLimited()).toBe(true);
    first.takeNewRecipes();
    expect([YULE, ALICE, "Wine paint"].map((i) => first.orderable(i))).toEqual([false, true, true]);
    expect(first.recipeOf("Wine paint")).toMatchObject({ trade: "Apothecary", makes: 12 });
    expect(first.ITEMS).toContain("Wine paint");
    expect(await first.freshLimited()).toBe(false); // the same again
    answer.body = null;
    const later = await app(); // opened again, without internet
    expect(later.recipeOf("Wine paint")).toBeDefined();
    expect(later.orderable(ALICE)).toBe(true);
    expect(later.orderable(ALICE, new Date(2027, 0, 2))).toBe(false); // another month
  });
  it("Costs shows those, what's in the hold, and what the shoppe's own Products say this month", async () => {
    const { shoppeCosts } = await app(), names = (more: object, trade: "Shipyard" | "Apothecary" = "Shipyard") => shoppeCosts(newShoppe({ ocean: "emerald", name: "Test", trade, ...more })).map((c) => c.recipe.item);
    expect(names({}).filter((n) => /limited/i.test(n) && limitedKind(n) && LIMITED_ROWS.some((r) => r[0] === n))).toEqual([YULE]);
    const products = [{ key: "product.vessel.sloop.alice", name: ALICE, on: true, adjust: 0 }];
    expect(names({ products, productsAt: Date.now() })).toContain(ALICE);
    expect(names({ products, productsAt: new Date(2026, 10, 5).getTime() })).not.toContain(ALICE);
    expect(names({}, "Apothecary")).not.toContain("Plum paint");
    expect(names({ stock: [{ item: "Plum paint", have: 4, buy: null, sell: 30, use: null, min: 0, max: 0 }] }, "Apothecary")).toContain("Plum paint");
  });
});
