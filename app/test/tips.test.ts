// Barney's pop-ups over the game (2.0): where he finds the tabs and the buttons, what he asks for next, and where he stands.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { findPanel, type Pixels } from "../src/biz-see";
import { findRecords, findTabs, pageOpen, spots } from "../src/biz-spots";
import { DONE, due, nextTip, placeTip, wasCopied, type TipStep } from "../src/biz-tips";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
beforeEach(() => kept.clear());

const HOUR = 3_600_000, NOW = new Date(2026, 11, 25, 12).getTime(), W = 1200, H = 900;
/** The game's window in its own colours: tabs of a page (or none), and the buttons under the panel. */
function game(tabs: number, buttons: number): Pixels {
  const p: Pixels = { width: W, height: H, data: new Uint8Array(W * H * 4) };
  const box = (x: number, y: number, w: number, h: number, c: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (j * W + i) * 4); };
  box(0, 0, W, H, 0x8a6a42);
  if (tabs) { box(0, 0, 940, H, 0x2c5f7a); box(3, 75, 930, 700, 0xc5c7ae); }
  for (let i = 0; i < tabs; i++) { box(12 + i * 100, 50, 95, 25, 0x475a5e); box(13 + i * 100, 51, 93, 24, i ? 0xb5b79e : 0xc5c7ae); }
  box(940, 0, 260, H, 0xc5c7ae); box(945, 354, 250, 71, 0x022158); box(946, 355, 248, 69, 0xb5b686);
  for (let i = 0; i < buttons; i++) { const y = 600 + i * 27; box(1000, y, 137, 23, 0x040000); box(1002, y + 2, 133, 18, 0x5b93bf); box(1008, y + 6, 120, 9, 0xd7c94f); }
  return p;
}
const BUTTONS = ["Help wanted", "Arrange furniture", "Building Records", "Set as home"];
const see = (tabs: string[], buttons = BUTTONS) => spots(game(tabs.length, buttons.length), async (b) => (b.length === tabs.length && b[0].y0 < 200 ? tabs : buttons));
const ALL: TipStep[] = ["inventory", "prices", "products", "records"];

describe("what he finds", () => {
  test("the tabs of a page, the buttons, and nothing where there are none", async () => {
    expect(findTabs(game(3, 0)).map((b) => [b.x0, b.x1, b.y0])).toEqual([[12, 107, 50], [112, 207, 50], [212, 307, 50]]);
    expect(findTabs(game(0, 4))).toEqual([]);
    expect([pageOpen(game(2, 0)), pageOpen(game(0, 4))]).toEqual([true, false]);
    const s = await see(["Inventory", "Buy/Sell Commodities", "Market Bidding"]);
    expect([s.page, s.inventory?.x0, s.prices, s.buttons.length, s.records]).toEqual(["inventory", 12, null, 4, null]); // the buttons are read only when they matter
    expect((await see([])).records?.y0).toBe(656);
    const q = await see(["Commodities", "Products", "Tax Rates"]);
    expect([q.page, q.prices?.x0, q.products?.x0, q.inventory]).toEqual(["prices", 12, 112, null]);
    expect((await see(["At This Shoppe", "For This Shoppe"])).page).toBe("other");
    expect((await see([], ["Help wanted"])).records).toBeNull(); // somebody who can't open them
  });
});

describe("what he asks for", () => {
  test("what's missing or old, in Daniel's order", () => {
    const s = { id: "1", productsAt: undefined, recordsAt: null };
    expect(due(s, NOW)).toEqual(ALL);
    wasCopied("1", "prices", NOW); wasCopied("2", "inventory", NOW);
    expect(due(s, NOW)).toEqual(["inventory", "products", "records"]);
    expect(due({ ...s, productsAt: NOW - 100 * HOUR, recordsAt: NOW - 2 * HOUR }, NOW)).toEqual(["inventory"]);
    expect(due({ ...s, seen: { inventory: { at: NOW - HOUR, who: "Testmate" } } }, NOW)).toEqual(["products", "records"]); // copied by somebody you share it with
    expect(due(s, NOW + 25 * HOUR)).toEqual(ALL);
    kept.set("ivt_business_copied", "not json");
    expect(due(s, NOW)).toEqual(ALL);
  });
  test("one thing at a time, on the page that's open", async () => {
    const inventory = await see(["Inventory", "Buy/Sell Commodities"]), prices = await see(["Commodities", "Products"]), other = await see(["At This Shoppe", "For This Shoppe"]), scene = await see([]);
    expect(nextTip(ALL, inventory)).toMatchObject({ mark: inventory.inventory, side: "right" });
    expect(nextTip(["prices", "products", "records"], inventory)).toMatchObject({ mark: null, text: expect.stringContaining("Next, your prices") });
    expect(nextTip(ALL, prices)!.mark).toEqual(prices.prices);
    expect(nextTip(["products", "records"], prices)!.mark).toEqual(prices.products);
    expect(nextTip(["records"], prices)).toMatchObject({ mark: null, side: "under" });
    expect(nextTip(ALL, other)).toBeNull(); // the orders, staff and wages are read without him
    expect(nextTip(ALL, scene)).toMatchObject({ mark: null, side: "scene", text: expect.stringContaining("Manage the Shoppe") });
    expect(nextTip(["records"], scene)).toMatchObject({ mark: scene.records, side: "left", text: expect.stringContaining("Click here") });
    expect(nextTip([], scene)).toBeNull();
    expect(nextTip([], scene, { finished: true })!.text).toBe(DONE);
    expect(nextTip(ALL, { ...scene, panel: null })).toBeNull();
  });
});

test("the Building Records are told by their frame and their striped lines", async () => {
  const p = game(0, 4), box = (x: number, y: number, w: number, h: number, c: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (j * W + i) * 4); };
  box(0, 0, 940, H, 0x2c5f7a); box(3, 70, 930, 700, 0xc5c7ae); box(15, 76, 905, 1, 0x475a5e); box(15, 76, 1, 600, 0x475a5e);
  expect(findRecords(p)).toBeNull(); // another page with a frame
  expect(findRecords(p, true)).not.toBeNull(); // they were open: every line is selected now
  box(24, 149, 880, 29, 0xb5b686);
  const s = await spots(p, async () => []), t = nextTip(["records"], s)!, at = placeTip(t, s, 1)!;
  expect([s.page, s.list]).toEqual(["records", { x0: 15, x1: 920, y0: 76, y1: 676 }]);
  expect(t.text).toBe("Select a bit of the list, press Ctrl+A, then Ctrl+C.");
  expect(nextTip(["records"], s, { older: true })!.text).toMatch(/^Click Download older entries until.*Ctrl\+A, then Ctrl\+C\.$/);
  expect(at.x + at.w).toBeLessThan(920);
  expect(nextTip([], s)).toBeNull();
  expect(nextTip([], s, { again: true })).toEqual(t); // opened again another time
  expect(nextTip([], s, { got: true })!.text).toMatch(/^Got them!/);
  expect(nextTip(["prices"], s, { got: true })!.text).toMatch(/^Got them! Next, your prices/);
  expect(nextTip(ALL, s)).toEqual(t); // the page that's open comes first
  expect(nextTip(["prices"], s)!.text).toContain("Next, your prices");
  // Every line selected, in whatever colour: the shoppe is still known by its panel
  for (const c of [0x022158, 0x2c5f7a, 0x3399ff]) { box(24, 100, 880, 500, c); box(24, 600, 880, 29, 0xb5b686); expect(findPanel(p)?.box.x0, c.toString(16)).toBe(947); }
  expect(findRecords(game(3, 4))).toBeNull();
});
test("the same page inside the window's title bar and its unseen border", async () => {
  // Windows gives the whole window: 8 pixels more on the left and 31 on top, which a player's own screenshot doesn't have
  for (const [dx, dy] of [[0, 0], [1, 31], [8, 31], [11, 45]]) {
    const p = game(0, 4), box = (x: number, y: number, w: number, h: number, c: number) => { for (let j = y + dy; j < y + dy + h; j++) for (let i = x + dx; i < Math.min(W, x + dx + w); i++) p.data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (j * W + i) * 4); };
    box(0, 0, 930, 780, 0x2c5f7a); box(3, 70, 925, 700, 0xc5c7ae); box(15, 76, 900, 1, 0x475a5e); box(15, 76, 1, 600, 0x475a5e); box(24, 149, 880, 29, 0xb5b686);
    expect(findRecords(p), `${dx},${dy}`).toMatchObject({ x0: 15 + dx, y0: 76 + dy });
  }
});

test("he stays inside the game's window, beside what he points at", async () => {
  const s = await see(["Inventory", "Buy/Sell Commodities"]);
  for (const scale of [1, 1.25, 1.5, 2]) for (const [d, page] of [[ALL, s], [["records"], await see([])], [["prices"], s]] as const) {
    const at = placeTip(nextTip([...d], page)!, page, scale);
    if (!at) continue; // no room: he leaves it out
    expect(at.x).toBeGreaterThanOrEqual(0); expect(at.y).toBeGreaterThanOrEqual(0); expect(at.x + at.w).toBeLessThanOrEqual(W); expect(at.y + at.h).toBeLessThanOrEqual(H);
  }
  const at = placeTip(nextTip(ALL, s)!, s, 1)!;
  expect([at.x + at.mark![0] + 4, at.y + at.mark![1] + 3]).toEqual([s.inventory!.x0, s.inventory!.y0]);
  expect(at.x + at.from).toBeGreaterThan(s.tabs!.x1); // he never covers a tab
  // With no page open he's beside the panel, over the shoppe
  const scene = placeTip(nextTip(ALL, await see([]))!, s, 1)!;
  expect([scene.side, scene.x + scene.w < 945, scene.y]).toEqual(["scene", true, 356]);
  // A small game window: no room under the buttons, so he stands left of the panel
  const small = placeTip(nextTip(["prices"], s)!, { width: W, height: 720 }, 1)!;
  expect(small.x + small.w).toBeLessThan(945); expect(small.y + small.h).toBeLessThanOrEqual(720);
});
