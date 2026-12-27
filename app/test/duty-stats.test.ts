import { describe, expect, it } from "vitest";
import { dutyStats } from "../src/duty-stats";
import { pageContent } from "../src/page-stats";
import type { Shown } from "../src/run-edits";

const NOW = Date.UTC(2026, 11, 26, 15), DAY = 86_400_000; // a Saturday
const line = (daysAgo: number, source: string, stations: object) => JSON.stringify({ timestamp: NOW - daysAgo * DAY, source, stations });
const FILE = [
  line(12, "atlantis", { gunnery: { performance: 5, cannons_loaded: 40 } }),
  line(2, "atlantis", { gunnery: { performance: 4, cannons_loaded: 30 }, haul: { performance: 2, "m.treasure_hauled": [3, 1, 0] } }),
  line(1, "voyage", { gunnery: { performance: 4, cannons_loaded: 8 }, sail: { performance: 3, maneuver_tokens: [1, 2, 3, 4, 0, 0, 0] } }),
  line(1, "werewolf_isle", { navigation: { performance: 11, "m.werewolf_moons": [5, 0, 0] }, harvesting: { performance: 12, score: 9, "m.plundered_chests": [2, 2, 1] } }),
  line(1, "buried_treasure", { harvesting: { performance: 3, "m.plundered_chests": [9, 3, 0] } }),
  line(1, "labour", { weaving: { performance: 4 } }),
];

describe("duty reports", () => {
  it("adds up cannons, tokens and chests, and the usual rating of each station", () => {
    const d = dutyStats(FILE.join("\n"), [], "pc1", NOW, 1)!;
    expect(d).toMatchObject({ pc: "pc1", reports: 6, cannons: 78, haul: [3, 1, 0], isle: [2, 2, 1], other: 12 });
    expect(d.stations).toEqual([
      { id: "sail", n: 1, usual: 3, best: 3, bestN: 1, strong: 0, tokens: [1, 2, 3, 4] },
      { id: "gunnery", n: 3, usual: 4, best: 5, bestN: 1, strong: 3 },
      { id: "haul", n: 1, usual: 2, best: 2, bestN: 1, strong: 0 },
    ]); // the isle's navigation has a scale of its own, and labor isn't a station
    expect(d.weeks!.map((w) => w.n)).toEqual([40, 38]);
  });
  it("sends nothing of a station that's left out", () => {
    const d = dutyStats(FILE.join("\n"), ["gunnery", "haul", "forage"], "pc1", NOW, 1)!;
    expect(Object.keys(d).sort()).toEqual(["pc", "reports", "since", "stations"]);
    expect(d.stations.map((s) => s.id)).toEqual(["sail"]);
  });
  it("counts a line once, and skips what it can't read", () => {
    const d = dutyStats([...FILE, ...FILE, "{\"timestamp\": 17", "null", "[]", line(1, "voyage", { gunnery: { performance: 99, cannons_loaded: -5 } })].join("\r\n").replace(/\r/g, ""), [], "pc1", NOW, 1)!;
    expect(d.cannons).toBe(78);
    expect(d.stations.find((s) => s.id === "gunnery")!.n).toBe(3);
    expect(dutyStats("", [], "pc1", NOW, 1)).toBeNull();
    expect(dutyStats("nonsense\n", [], "pc1", NOW, 1)).toBeNull();
  });
  it("leaves out a station with too few reports, but keeps its cannons", () => {
    const d = dutyStats(FILE.join("\n"), [], "pc1", NOW)!;
    expect(d.stations).toEqual([]);
    expect(d.cannons).toBe(78);
  });
  it("takes the lower rating when two are as usual", () => {
    expect(dutyStats([1, 2, 3, 4].map((n) => line(n, "voyage", { bilge: { performance: n < 3 ? 2 : 4 } })).join("\n"), [], "pc1", NOW, 1)!.stations[0].usual).toBe(2);
  });
});

it("kraken: the crew's loot, the player's own part, and the best run, only on runs they led", () => {
  const c = (ink: number, eggs = 0) => ({ eggs, pods: 1, ink, other: 0 });
  const run = (id: string, day: number, loot: object, owner = "me") => ({ id, who: "pengybr@emerald", kind: "kraken", owner, deletedAt: null, hidden: false, endedAt: NOW - day * DAY, entryCount: 2, loot }) as unknown as Shown;
  const k = pageContent([run("a", 1, { Pengybr: c(5, 1), Marrowind: c(4) }), run("b", 2, { Pengybr: c(2), Marrowind: c(20) }), run("c", 3, { Pengybr: c(500) }, "other")], ["monsters"], NOW).monsters!.kraken!;
  expect(k).toMatchObject({ runs: 2, entries: 4, eggs: 1, pods: 4, ink: 31, mine: { eggs: 1, pods: 2, ink: 7 }, most: { ink: 22 } });
  expect(JSON.stringify(k)).not.toContain("Marrowind");
});
