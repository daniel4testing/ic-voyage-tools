import { describe, expect, it } from "vitest";
import { pageContent } from "../src/page-stats";
import type { Shown } from "../src/run-edits";

const NOW = Date.UTC(2026, 11, 20, 12), DAY = 86_400_000;
const run = (i: number, more: object = {}) => ({ id: `r${i}`, kind: "pillage", owner: "me", deletedAt: null, hidden: false, label: null, endedAt: NOW - i * DAY, minutes: 60, own: 1000 * (i + 1), ship: "sloop", route: "Osprey", from: null, to: null, aboard: ["Marrowind"], battles: [{ won: true, kb: true }, { won: false, kb: null }], ...more }) as unknown as Shown;

describe("what a pirate page shows", () => {
  it("only counts your own runs that aren't deleted or hidden", () => {
    const c = pageContent([run(1), run(2, { owner: "Marrowind", own: 9e6 }), run(3, { deletedAt: 1, own: 9e6 }), run(4, { hidden: true, own: 9e6 }), run(40)], ["month", "proud"], NOW);
    expect(c.runs).toBe(2);
    expect(c.month).toEqual({ perHour: 2000, won: 1, battles: 2, kb: 1, pillages: 1 });
    expect(c.proud!.haul!.value).toBe(41_000);
  });
  it("counts nothing for a section that's off", () => {
    const c = pageContent([run(1)], ["latest"], NOW);
    expect(Object.keys(c).sort()).toEqual(["latest", "runs"]);
    expect(JSON.stringify(c)).not.toContain("Marrowind");
  });
  it("leaves a few minutes' pillage out of the best hour", () => {
    expect(pageContent([run(1, { minutes: 5, own: 50_000 }), run(2)], ["proud"], NOW).proud!.hour!.value).toBe(3000);
  });
  it("works with an empty history", () => {
    expect(pageContent([], ["month", "proud", "fav", "latest", "groups", "mates", "monsters"], NOW)).toMatchObject({ runs: 0, latest: [], mates: [], proud: { haul: null } });
  });
});
