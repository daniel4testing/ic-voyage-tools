// The Supply run: distances on the maps, what's worth it, and where the ship has to go. Every shoppe is made up.
import { describe, expect, it } from "vitest";
import type { Offer } from "../src/biz-market";
import { hold, isle, isles, leagues, path, route } from "../src/biz-sea";
import { aboard, buyAt, capFor, ferry, supply, ways, type Market, type Setup, type Want } from "../src/biz-supply";
import { familyOf, needsOf, spareIn, suppliesOf } from "../src/biz-supply-need";
import { bidFor } from "../src/biz-tickets";
import { ISLANDS } from "../src/islands";
import { ITEMS } from "../src/biz-tree";
import type { Shoppe } from "../src/biz-types";

const HOME = "Scrimshaw Island", ADMIRAL = "Admiral Island", BOWDITCH = "Bowditch Island", FAR = "Armstrong Island";
const sell = (item: string, price: number, qty: number, store = "Half a Horseshoe"): Offer => ({ item, store, buy: 0, buyQty: 0, sell: price, sellQty: qty });
const buys = (item: string, price: number): Offer => ({ item, store: "Half a Horseshoe", buy: price, buyQty: 100, sell: 0, sellQty: 0 });
const market = (m: Record<string, Offer[]>): Market => (i) => m[i] ?? [];
const setup = (more: Partial<Setup> = {}): Setup => ({ ocean: "emerald", home: HOME, limit: 12, perLeague: 30, ship: "Sloop", both: false, choice: {}, now: [], bids: {}, ...more });
const want = (item: string, qty: number, more: Partial<Want> = {}): Want => ({ item, qty, for: ["Kelp and Colour"], ...more });
const plan = (r: ReturnType<typeof supply>, item: string) => r.lines.find((l) => l.item === item)!.plan;
const NOW = Date.UTC(2026, 11, 31);

describe("the maps", () => {
  it("has every island of every ocean, all of them reachable, with goods Barnacle knows", () => {
    for (const [ocean, names] of Object.entries(ISLANDS)) {
      expect(isles(ocean).map((i) => i.name).sort(), ocean).toEqual([...names].sort());
      for (const n of names) expect(leagues(ocean, names[0], n), `${ocean}: ${n}`).not.toBeNull();
      for (const i of isles(ocean)) for (const g of i.spawns) expect(ITEMS, `${i.name}: ${g}`).toContain(g);
    }
  });
  it("counts the leagues YPPedia gives", () => {
    expect([ADMIRAL, BOWDITCH, "Hinga Island", "Penobscot Island", "Amity Island", "Wensleydale", FAR].map((i) => leagues("emerald", HOME, i))).toEqual([6, 5, 5, 6, 8, 9, 49]);
    expect(leagues("emerald", FAR, HOME)).toBe(49);
    expect(path("emerald", HOME, BOWDITCH)).toHaveLength(6);
    expect(leagues("emerald", HOME, "Nowhere")).toBeNull();
  });
  it("finds the shortest way home past several islands", () => {
    expect(route("emerald", [], HOME)).toEqual({ stops: [], leagues: 0 });
    const r = route("emerald", [ADMIRAL, "Basset Island"], HOME)!;
    expect(r.stops).toEqual(["Basset Island", ADMIRAL]);
    expect(r.leagues).toBe(11);
  });
  it("knows a free ferry and a full hold", () => {
    expect(ferry("emerald", HOME, BOWDITCH)).toBe(true);
    expect(ferry("emerald", HOME, ADMIRAL)).toBe(false);
    expect(isle("emerald", BOWDITCH)!.spawns).toContain("Nettle");
    expect(hold("Sloop", [{ item: "Hemp", qty: 81 }])).toBeCloseTo(1, 5);
    expect(hold("Sloop", [{ item: "Iron", qty: 1730 }])).toBeLessThan(1);
    expect(hold("Sloop", [{ item: "Iron", qty: 1731 }])).toBeGreaterThan(1);
  });
});

describe("what to do", () => {
  it("takes the cheapest offers first, over several shoppes", () => {
    const m = market({ [ADMIRAL]: [sell("Nettle", 123, 500), sell("Nettle", 122, 73)] });
    expect(buyAt(m, [ADMIRAL], "Nettle", 200)).toEqual({ buys: [{ island: ADMIRAL, qty: 200, cost: 73 * 122 + 127 * 123, top: 123 }], cost: 73 * 122 + 127 * 123, short: 0 });
    expect(buyAt(m, [ADMIRAL], "Nettle", 600).short).toBe(27);
  });
  it("the most to bid keeps the ticket, its fee and the sailing under the dock", () => {
    const cap = capFor(200, 24_437, 275);
    expect(bidFor(200, cap).total + 275).toBeLessThanOrEqual(24_437);
    expect(bidFor(200, cap + 1).total + 275).toBeGreaterThan(24_437);
    expect(capFor(5, 100, 275)).toBe(0);
  });
  const m = market({ [HOME]: [sell("Nettle", 184, 1001), buys("Lobelia", 742)], [ADMIRAL]: [sell("Nettle", 122, 1001), sell("Madder", 265, 1001)], [BOWDITCH]: [sell("Nettle", 135, 1001)], [FAR]: [sell("Madder", 100, 1001)] });
  it("bids where it can wait, and only sails home once for the rest", () => {
    const r = supply([want("Nettle", 200), want("Madder", 400)], setup(), m, NOW);
    expect(plan(r, "Nettle")).toMatchObject({ way: "bid", island: BOWDITCH, leagues: 5, seen: null });
    expect(plan(r, "Madder")).toMatchObject({ way: "dock", cost: 106_000 });
    expect(r.trip).toEqual({ stops: [ADMIRAL], leagues: 6 });
    expect(r.fetch).toEqual([{ island: BOWDITCH, leagues: 5, items: ["Nettle"] }]);
    expect(aboard(r, HOME)).toEqual([{ item: "Madder", qty: 400 }]);
  });
  it("buys at the dock when it's needed now, when the high bid is too high, and when you say so", () => {
    const w = [want("Nettle", 200)], key = `Nettle|${BOWDITCH}`;
    for (const s of [setup({ now: ["Nettle"] }), setup({ bids: { [key]: { price: 120, at: NOW } } }), setup({ choice: { Nettle: "dock" } })]) expect(plan(supply(w, s, m, NOW), "Nettle")).toMatchObject({ way: "dock", cost: 24_400 });
    expect(plan(supply(w, setup({ bids: { [key]: { price: 105, at: NOW } } }), m, NOW), "Nettle")).toMatchObject({ way: "bid", seen: 105, cost: 22_060 });
    // What you saw long ago doesn't count any more
    expect(plan(supply(w, setup({ bids: { [key]: { price: 120, at: NOW - 8 * 86_400_000 } } }), m, NOW), "Nettle")).toMatchObject({ way: "bid", seen: null });
    expect(plan(supply(w, setup({ now: ["Nettle"], choice: { Nettle: `dock:${BOWDITCH}` } }), m, NOW), "Nettle")).toMatchObject({ way: "dock", cost: 27_000 });
  });
  it("takes the best bid you saw, on any island within the limit", () => {
    const spawn = isles("emerald").filter((i) => i.name !== BOWDITCH && i.spawns.includes("Nettle")).map((i) => ({ name: i.name, d: leagues("emerald", HOME, i.name)! })).sort((a, b) => a.d - b.d)[0], two: Market = (i) => (i === spawn.name ? [sell("Hemp", 5, 1)] : m(i)), w = [want("Nettle", 200)], limit = spawn.d;
    const go = (bids: Record<string, number>) => supply(w, setup({ limit, bids: Object.fromEntries(Object.entries(bids).map(([i, price]) => [`Nettle|${i}`, { price, at: NOW }])) }), two, NOW).lines[0];
    expect(go({}).plan).toMatchObject({ way: "bid", island: BOWDITCH, seen: null }); // the nearest, until you looked
    expect(go({ [BOWDITCH]: 110, [spawn.name]: 60 }).plan).toMatchObject({ way: "bid", island: spawn.name, seen: 60 });
    expect(go({ [BOWDITCH]: 100, [spawn.name]: 100 }).plan).toMatchObject({ island: BOWDITCH, seen: 100 }); // the same bid, but closer
    const high = go({ [BOWDITCH]: 130 });
    expect(high.plan.way).toBe("dock"); // what you saw decides
    expect(high.bid).toMatchObject({ island: BOWDITCH, seen: 130 });
    expect(supply(w, setup({ limit, choice: { Nettle: `bid:${spawn.name}` } }), two, NOW).lines[0].plan).toMatchObject({ way: "bid", island: spawn.name });
  });
  it("never goes past the limit, however cheap it is there", () => {
    const r = supply([want("Madder", 400)], setup({ limit: 5 }), m, NOW);
    expect(plan(r, "Madder").way).not.toBe("dock");
    expect(r.trip.stops).toEqual([]);
    expect(plan(supply([want("Madder", 400)], setup({ limit: 49 }), m, NOW), "Madder")).toMatchObject({ way: "dock", cost: 40_000 });
    const l = supply([want("Madder", 400)], setup(), m, NOW), far = ways(l.lines[0], l, setup(), m).find((o) => o.what === "Buy on Armstrong")!;
    expect(far.key).toBeNull();
    expect(far.sailing).toBe(49 * 55);
  });
  it("a few pieces aren't worth the trip: they're bought at home", () => {
    const r = supply([want("Nettle", 3)], setup(), m, NOW);
    expect(plan(r, "Nettle")).toMatchObject({ way: "dock", cost: 552 });
    expect(r.trip.leagues).toBe(0);
  });
  it("buys what fills the ship at home, unless it's nowhere else", () => {
    const hemp = market({ [HOME]: [sell("Hemp", 6, 1001)], [ADMIRAL]: [sell("Hemp", 5, 1001), sell("Madder", 265, 1001)] }), r = supply([want("Hemp", 1000), want("Madder", 400)], setup(), hemp, NOW);
    expect(plan(r, "Hemp")).toMatchObject({ way: "dock", buys: [{ island: HOME, qty: 1000 }] });
    expect(r.trip.stops).toEqual([ADMIRAL]); // madder has nobody at home, so it's fetched
  });
  it("uses the herbs that are in the hold already", () => {
    const make = { shoppe: "Kelp and Colour", makes: 5, materials: [["Madder", 20]] as [string, number][], work: 100, spare: { Madder: 150 } };
    expect(supply([want("Red dye", 100, { make })], setup({ choice: { "Red dye": "make" } }), m, NOW).lines.find((l) => l.item === "Madder")!.qty).toBe(250);
  });
  it("matches the top buy price for merchants, never one more", () => {
    const r = supply([want("Lobelia", 50)], setup(), m, NOW);
    expect(plan(r, "Lobelia")).toMatchObject({ way: "merchants", top: 742, cost: 37_100 });
  });
  it("makes a dye or buys it ready made, whichever is cheaper, and gets the herbs for it", () => {
    const make = { shoppe: "Kelp and Colour", makes: 5, materials: [["Madder", 20]] as [string, number][], work: 100 };
    const dock = (price: number) => market({ [HOME]: [sell("Red dye", 1300, 100)], [ADMIRAL]: [sell("Madder", 265, 1001), sell("Red dye", price, 100)] });
    const own = supply([want("Red dye", 100, { make })], setup(), dock(1200), NOW);
    expect(plan(own, "Red dye")).toEqual({ way: "make", shoppe: "Kelp and Colour", cost: 2000 });
    expect(own.lines.find((l) => l.item === "Madder")).toMatchObject({ qty: 400, for: ["Red dye"] });
    expect(own.lines[0].other).toBeCloseTo(1200, 0);
    const bought = supply([want("Red dye", 100, { make })], setup(), dock(900), NOW);
    expect(plan(bought, "Red dye")).toMatchObject({ way: "dock", cost: 90_000 });
    expect(bought.lines[0].other).toBeCloseTo(1080, 0);
    expect(bought.lines).toHaveLength(1);
    // Without a wage nobody can tell what it costs to make
    expect(plan(supply([want("Red dye", 100, { make: { ...make, work: null } })], setup(), dock(1200), NOW), "Red dye").way).toBe("dock");
    expect(plan(supply([want("Red dye", 100, { make })], setup({ choice: { "Red dye": "make" } }), dock(900), NOW), "Red dye").way).toBe("make");
  });
});

describe("what each shoppe needs", () => {
  const stock = (item: string, have: number, min: number, max: number) => ({ item, have, min, max, buy: null, sell: null, use: null });
  const shop = (id: string, trade: string, lines: object[], more: object = {}) => ({ id, name: id, trade, stock: lines, needs: [], ...more }) as unknown as Shoppe;
  const dyes = shop("dyes", "Apothecary", [stock("Nettle", 40, 50, 240), stock("Elderberries", 310, 50, 400), stock("Madder", 0, 0, 0)]), cloth = shop("cloth", "Weavery", [stock("Hemp", 500, 500, 1500)]);
  const of = (w: Partial<Parameters<typeof needsOf>[1]>, list = [dyes, cloth]) => needsOf(list, { want: {}, make: {}, ...w });
  const row = (n: ReturnType<typeof needsOf>[number], item: string) => n.rows.find((r) => r.item === item);

  it("starts with the maximum of what's low, and shows what isn't low yet", () => {
    const [a, b] = of({});
    expect(a.rows).toHaveLength(1);
    expect(row(a, "Nettle")).toMatchObject({ have: 40, want: 240, get: 200, mine: false });
    expect(a.full).toEqual([{ item: "Elderberries", have: 310, top: 400 }]);
    expect(row(b, "Hemp")).toMatchObject({ have: 500, want: 1500, get: 1000 });
  });
  it("shows what's empty first, and what it can make by itself, without putting it on the list", () => {
    const [a] = of({}, [shop("new", "Weavery", [stock("Iron", 0, 0, 50), stock("Hemp", 10, 0, 50), stock("Lorandite", 0, 0, 50), stock("Red cloth", 0, 0, 50)])]);
    expect(a.rows).toEqual([]);
    expect(a.full.map((x) => x.item)).toEqual(["Lorandite", "Hemp", "Iron"]); // no recipe there uses iron
    expect(a.fill).toEqual([{ item: "Red cloth", have: 0, top: 50 }]);
  });
  it("puts every color of a thing together", () => {
    expect(ITEMS.filter((i) => familyOf(i) === "Cloth")).toHaveLength(27);
    expect(["Fine navy blue cloth", "Sail cloth", "Red dye", "Hemp", "Lime paint"].map(familyOf)).toEqual(["Fine cloth", null, "Dye", null, "Paint"]);
    expect(suppliesOf("Iron monger")).toContain("Red enamel");
    expect(suppliesOf("Iron monger").some((i) => i.includes("color"))).toBe(false);
  });
  it("takes your own number, also under what's there, and 0 leaves it out", () => {
    expect(row(of({ want: { dyes: { Nettle: 100 } } })[0], "Nettle")).toMatchObject({ want: 100, get: 60, usual: 240, mine: true });
    expect(row(of({ want: { dyes: { Nettle: 30 } } })[0], "Nettle")).toMatchObject({ get: 0 });
    const a = of({ want: { dyes: { Nettle: 0, Weld: 0, Iron: 25 } } })[0];
    expect(a.out).toEqual(["Nettle"]);
    expect(a.rows.map((r) => [r.item, r.get])).toEqual([["Iron", 25]]);
  });
  it("adds what goes into what you want to make, in whole orders, and not what's there already", () => {
    const [a, b] = of({ make: { dyes: { "Red dye": 12 }, cloth: { "Blue cloth": 200 } } });
    expect(a.making[0]).toMatchObject({ gives: 15, materials: [["Madder", 60]] });
    expect(row(a, "Madder")).toMatchObject({ want: 60, get: 60, uses: ["Red dye"] });
    expect(row(b, "Hemp")).toMatchObject({ want: 1500, get: 1000, used: 200 }); // inside what it's filled up to
    expect(row(b, "Blue dye")).toMatchObject({ get: 20 });
  });
  it("doesn't get what another shoppe on the list makes, and only takes its own trade", () => {
    const [a, b] = of({ make: { dyes: { "Blue dye": 15, "Blue cloth": 10 }, cloth: { "Blue cloth": 200 } } });
    expect(a.making.map((m) => m.item)).toEqual(["Blue dye"]);
    expect(row(a, "Elderberries")).toMatchObject({ want: 60, get: 0 });
    expect(row(b, "Blue dye")).toMatchObject({ want: 20, covered: 15, get: 5 });
  });
  it("makes a thing with its colors picked, and not without", () => {
    const anvil = shop("anvil", "Iron monger", []), [a] = of({ make: { anvil: { Cutlass: 3, "Cutlass (red, black)": 10, "Cutlass (red)": 10 } } }, [anvil]);
    expect(a.making).toHaveLength(1);
    expect(a.rows.map((r) => r.item)).toContain("Red enamel");
    expect(a.rows.some((r) => r.item.includes("color"))).toBe(false);
  });
  it("leaves alone what you want to keep when something else is made from the hold", () => {
    expect(spareIn(of({ want: { dyes: { Elderberries: 100 } } })[0])).toMatchObject({ Elderberries: 210, Nettle: 0 });
    expect(spareIn(of({})[0]).Elderberries).toBe(0);
  });
});
