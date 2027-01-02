// A shoppe that got another name in the game. Everything here is made up.
import { describe, expect, it } from "vitest";
import { shoppeCalled, shoppeSeen } from "../src/biz-apply";
import { progress } from "../src/biz-goals";
import { entries, sum } from "../src/biz-ledger";
import { compare } from "../src/biz-market";
import { couldBe, nameNow, namesOf, renamed } from "../src/biz-names";
import { checkDoc, docOf, mergeDocs, putDoc } from "../src/biz-share";
import { newShoppe, type Shoppe } from "../src/biz-types";
import { underNewNames } from "../src/page-api";

const shoppe = (name: string, more: Partial<Shoppe> = {}) => newShoppe({ ocean: "emerald", name, trade: "Distillery", owner: "Testmate", ...more });
const panel = (name: string, more = {}) => ({ name, trade: "Distillery" as const, owner: "Testmate", managers: [] as string[], rent: null, rentDue: null, ...more });
const still = shoppe("Golden Barrel", { was: ["Old Still"] });

describe("a renamed shoppe", () => {
  it("remembers its old names once each, and not the one it has", () => {
    expect(renamed(shoppe("Old Still"), "Golden Barrel")).toEqual({ name: "Golden Barrel", was: ["Old Still"] });
    expect(renamed(still, "Old Still")).toEqual({ name: "Old Still", was: ["Golden Barrel"] });
    expect(renamed(still, "golden barrel").was).toEqual(["Old Still"]);
    expect(renamed(shoppe("Old Still"), "Old Still").was).toBeUndefined();
    expect(renamed(still, "Golden Barrel", [""]).was).toEqual([]);
  });
  it("is found by both names, but an old name somebody else has now isn't yours", () => {
    expect(shoppeCalled("Golden Barrel", "Distillery", [still])).toBe(still);
    expect(shoppeSeen(panel("Old Still"), [still])).toBe(still);
    expect(shoppeSeen(panel("Old Stil"), [still])).toBe(still); // read with a letter missing
    expect(shoppeSeen(panel("Old Still", { owner: "Stranger" }), [still])).toBeNull();
    expect(shoppeCalled("Old Still", "Weavery", [still])).toBeNull();
    const other = shoppe("Old Still");
    expect(shoppeSeen(panel("Old Still"), [still, other])).toBe(other);
    expect(namesOf(still, [still, other])).toEqual(["Golden Barrel"]);
  });
  it("is asked about only with the same type and people, the same rent first", () => {
    const a = shoppe("A Tun", { rent: 100 }), b = shoppe("B Tun", { rent: 300 }), c = shoppe("C Tun", { owner: "Stranger", role: "manager", managers: ["Quillfin"] }), d = shoppe("D Tun", { trade: "Weavery" }), e = shoppe("E Tun", { owner: "" });
    expect(couldBe(panel("New", { rent: 300 }), [a, b, c, d, e], "testmate").map((s) => s.name)).toEqual(["B Tun", "A Tun", "E Tun"]);
    const due = (d: number) => new Date(2026, 11, d).getTime(), f = shoppe("F Tun", { rentDue: due(2) });
    expect([due(23), due(24), due(26)].map((rentDue) => couldBe(panel("New", { rentDue }), [f], "").length)).toEqual([1, 1, 0]);
    expect(couldBe(panel("New", { owner: null, managers: ["Quillfin"] }), [a, c], "Testmate")).toEqual([c]);
  });
  it("counts its own orders under either name in the ledger", () => {
    const at = 1_000_000, order = (n: string, t: number) => [{ at: t, poe: 0, text: "Testmate placed an order for 50 units of Grog." }, { at: t, poe: -3000, text: `Testmate placed a shoppe order at ${n} for 50 units of Grog.` }, { at: t + 60_000, poe: 2600, text: "Work completed on Testmate's order for 50 units of Grog." }];
    const lines = [...order("Old Still", at), ...order("Golden Barrel", at + 600_000)], known = { make: () => ({ each: 60, materials: 40 }), usual: () => null, offer: () => null };
    const all = entries(lines, namesOf(still), ["Testmate"]);
    expect(all.map((e) => e.kind)).toEqual(["note", "own", "ownback", "note", "own", "ownback"]);
    expect(sum(all, 0, 1e12, known).profit).toBe(0);
    expect(entries(lines, "Golden Barrel", ["Testmate"])[1].kind).toBe("bought");
  });
  it("isn't its own rival while the market list has the old name", () => {
    const s = shoppe("Golden Barrel", { was: ["Old Still"], island: "Admiral Island" }), offer = (store: string, sell: number) => ({ item: "Grog", store, buy: 0, buyQty: 0, sell, sellQty: 5 });
    const c = compare(s, [offer("Old Still", 9), offer("Rival Tun", 12)], 10, [s]);
    expect(c.listed).toBe(true);
    expect(c.sells[0]).toMatchObject({ mine: 9, best: { store: "Rival Tun" } });
  });
  it("its orders under the old name are still its own", () => {
    expect(nameNow("old still", [still])).toBe("Golden Barrel");
    expect(nameNow("Marrowind", [still])).toBe("Marrowind");
    const s = { ...still, orders: ["Old Still", "Golden Barrel", "Marrowind"].map((buyer) => ({ buyer, item: "Grog", qty: 10, last: "", ready: "Ready", escrow: 0 })) };
    expect(progress({ id: "g", ocean: "emerald", name: "", by: null, items: [{ item: "Grog", qty: 100 }], poe: null, shoppes: [s.id], changedAt: 1 }, [s], "").aims[0].ready).toBe(20);
  });
  it("keeps the old names for everybody it's shared with, also when an older Barnacle renames it", () => {
    const all = { staff: [], goals: [] }, old = shoppe("Old Still"), base = docOf(old, all, {}, []), next = docOf({ ...old, ...renamed(old, "Golden Barrel"), changedAt: old.changedAt + 1 }, all, {}, []);
    expect(checkDoc(JSON.parse(JSON.stringify(next)))).not.toBeNull();
    expect(checkDoc({ ...next, about: { ...next.about, was: [3] } })).toBeNull();
    expect(putDoc(mergeDocs(base, base, next), base, old, all).shoppe).toMatchObject({ id: old.id, name: "Golden Barrel", was: ["Old Still"] });
    const { was: _, ...about } = next.about;
    expect(putDoc(mergeDocs(base, base, { ...next, about }), base, old, all).shoppe).toMatchObject({ name: "Golden Barrel", was: ["Old Still"] });
  });
  it("stays on the pirate page when it was renamed on another PC", () => {
    const shown = { about: "Rum!", hiring: false, sells: [], prices: true };
    expect(underNewNames({ "Old Still|Distillery": shown, "Elsewhere|Weavery": shown }, [still])).toEqual({ "Golden Barrel|Distillery": shown, "Elsewhere|Weavery": shown });
  });
});
