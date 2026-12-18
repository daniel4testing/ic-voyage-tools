// 1.6.5: blockade warnings, checked with the real JSON from Friday's declarations (Dec 18, 2026)
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dueGroups, gameClock, headline, nextCheckIn, parseBlockades, WARN_LEAD_MS } from "../src/blockades";

const fixture = (ocean: string) => readFileSync(new URL(`./fixtures/blockades-${ocean}-2026-12-18.json`, import.meta.url), "utf8");
const emerald = parseBlockades(fixture("emerald"));
const at = (iso: string) => Date.parse(iso);

describe("blockade warnings", () => {
  it("reads the upcoming blockades and leaves out event and finished ones", () => {
    expect(emerald.map((b) => b.island)).toEqual(["Blackthorpe Island", "Kakraphoon Island", "Bowditch Island", "Caravanserai Island", "Kasidim Island", "Kiwara Island", "Pukru Island"]);
    expect(emerald[0]).toMatchObject({ attacker: "No Strings Attached", defender: "No Bamboozles", start: at("2026-12-19T20:00:00Z") });
  });

  it("names the Brigand King's fleet, on either side", () => {
    const kiwara = emerald.find((b) => b.island === "Kiwara Island")!;
    expect(kiwara).toMatchObject({ attacker: "Brigand King", attackerKing: true, defender: "No Strings Attached" });
    const json = JSON.stringify({ blockades: [{ blockadeId: 1, island: "Bowditch Island", event: false, state: "pending", roundTime: 5e12,
      teams: [{ name: "The All-Consuming Flame", role: "brigand_king" }, { name: "Pandora Box", role: "attacker" }] }] });
    expect(parseBlockades(json)[0]).toMatchObject({ attacker: "Pandora Box", defender: "Brigand King", defenderKing: true });
  });

  it("works for Meridian, and Cerulean with none this weekend", () => {
    expect(parseBlockades(fixture("meridian"))).toHaveLength(5);
    expect(parseBlockades(fixture("cerulean"))).toEqual([]);
    expect(parseBlockades("not json")).toEqual([]);
    expect(parseBlockades('{"blockades":[{"island":"X","state":"pending","roundTime":"soon"}]}')).toEqual([]);
  });

  it("warns 35 minutes before the start, one card for blockades starting together", () => {
    const start = at("2026-12-19T21:30:00Z"); // Kasidim, Bowditch and Caravanserai
    expect(dueGroups(emerald, "Emerald", start - WARN_LEAD_MS - 60_000, new Set())).toEqual([]);
    const due = dueGroups(emerald, "Emerald", start - WARN_LEAD_MS, new Set());
    expect(due).toHaveLength(1);
    expect(due[0].blockades.map((b) => b.island)).toEqual(["Bowditch Island", "Caravanserai Island", "Kasidim Island"]);
    expect(headline(due[0], start - WARN_LEAD_MS)).toBe("3 blockades: jobbing opens in 5 minutes");
    expect(headline(due[0], start - 12 * 60_000)).toBe("3 blockades: jobbing is open, they start in 12 minutes");
    expect(dueGroups(emerald, "Emerald", start, new Set())).toEqual([]); // gone once they start
    expect(dueGroups(emerald, "Emerald", start - 60_000, new Set([due[0].key]))).toEqual([]); // closed with ✕
  });

  it("one blockade: singular wording; times in game time", () => {
    const g = dueGroups(emerald, "Emerald", at("2026-12-19T22:25:00Z"), new Set())[0];
    expect(g.blockades.map((b) => b.island)).toEqual(["Kiwara Island"]);
    expect(headline(g, at("2026-12-19T22:25:00Z"))).toBe("Blockade: jobbing opens in 5 minutes");
    expect(gameClock(g.start)).toBe("15:00"); // 23:00 UTC = 15:00 Pacific
  });

  it("checks more often on Friday evenings, around the declarations", () => {
    expect(nextCheckIn(at("2026-12-18T20:05:00Z"))).toBe(20 * 60_000);
    expect(nextCheckIn(at("2026-12-19T20:05:00Z"))).toBe(2 * 60 * 60_000);
  });
});
