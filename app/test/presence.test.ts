import { describe, expect, it } from "vitest";
import { lastTimeAt, pictureStamp, presenceFor, presenceLevel, type PresenceNow } from "../src/presence";

const at = new Date(2026, 11, 21, 20, 47, 27).getTime();
const quiet: PresenceNow = { ocean: "Emerald", pillage: null, hunt: null, blockade: null };
const stamp = "2026-12-21-2045", usual = { slot: "usual", stamp } as const;
const pillage = { startedAt: "20:05:10", won: 3, lost: 1 };

describe("Barnacle on Discord", () => {
  it("starts on showing the least", () => {
    expect(presenceLevel(null)).toBe("name");
    expect(presenceLevel("junk")).toBe("name");
    expect(presenceLevel("all")).toBe("all");
  });

  it("only the name: nothing about what you're doing, not even through the picture", () => {
    const busy = { ...quiet, pillage, hunt: { startedAt: at, segment: 2 }, blockade: { start: at, count: 1 } };
    expect(presenceFor("name", busy, at)).toEqual({ details: null, state: null, start: null, ...usual });
  });

  it("what I'm doing: no ocean, count or time", () => {
    expect(presenceFor("doing", { ...quiet, pillage }, at)).toEqual({ details: "Pillaging", state: null, start: null, ...usual });
    expect(presenceFor("doing", { ...quiet, hunt: { startedAt: at, segment: 4 } }, at)).toMatchObject({ details: "SMH", state: null, start: null });
    expect(presenceFor("doing", { ...quiet, blockade: { start: at, count: 1 } }, at)).toEqual({ details: "Watching a blockade", state: null, start: null, slot: "blockade", stamp });
  });

  it("everything: the ocean, battles and time", () => {
    expect(presenceFor("all", { ...quiet, pillage }, at)).toEqual({
      details: "Pillaging on Emerald", state: "3 battles won, 1 lost", start: new Date(2026, 11, 21, 20, 5, 10).getTime() / 1000, ...usual });
    expect(presenceFor("all", { ...quiet, pillage: { startedAt: null, won: 1, lost: 0 } }, at)).toMatchObject({ state: "1 battle won", start: null });
    expect(presenceFor("all", { ...quiet, pillage: { startedAt: null, won: 0, lost: 0 } }, at).state).toBeNull();
    expect(presenceFor("all", { ...quiet, hunt: { startedAt: at - 60_000, segment: 4 } }, at)).toMatchObject({ details: "SMH on Emerald", state: "Segment 4", start: Math.floor((at - 60_000) / 1000) });
    expect(presenceFor("all", { ...quiet, blockade: { start: 0, count: 2 } }, at)).toEqual({ details: "Watching blockades", state: "Emerald", start: null, slot: "blockade", stamp });
  });

  it("a pillage you're on comes before a blockade", () => {
    expect(presenceFor("doing", { ...quiet, pillage, blockade: { start: at, count: 1 } }, at)).toMatchObject({ details: "Pillaging", ...usual });
  });

  it("the picture's address follows this PC's clock, every 5 minutes", () => {
    expect(pictureStamp(new Date(2027, 0, 6, 9, 4, 59).getTime())).toBe("2027-01-06-0900");
  });

  it("a pillage from before midnight began yesterday", () => {
    const night = new Date(2026, 11, 22, 0, 10, 0).getTime();
    expect(lastTimeAt("23:50:00", night)).toBe(new Date(2026, 11, 21, 23, 50, 0).getTime());
    expect(lastTimeAt("nonsense", night)).toBeNull();
  });
});
