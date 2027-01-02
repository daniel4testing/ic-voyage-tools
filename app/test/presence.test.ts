import { describe, expect, it } from "vitest";
import { huntPart, peteStart, syncSegment } from "../src/hunt";
import { lastTimeAt, pictureStamp, presenceFor, presenceLevel, type PresenceNow } from "../src/presence";

const at = new Date(2026, 11, 21, 20, 47, 27).getTime();
const quiet: PresenceNow = { ocean: "Emerald", pillage: null, hunt: null, kraken: null, shoppes: null, blockade: null };
const stamp = "2026-12-21-2045", usual = { end: null, slot: "usual", stamp } as const;
const pillage = { startedAt: "20:05:10", won: 3, lost: 1 };

describe("Barnacle on Discord", () => {
  it("starts on showing the least", () => {
    expect(presenceLevel(null)).toBe("name");
    expect(presenceLevel("junk")).toBe("name");
    expect(presenceLevel("all")).toBe("all");
  });

  it("only the name: nothing about what you're doing, not even through the picture", () => {
    const busy = { ...quiet, pillage, hunt: { startedAt: at, segment: 2, onBreak: false, endsAt: at + 5_000 }, blockade: { start: at, count: 1 }, kraken: { startedAt: at, endsAt: at + 5_000, sunk: 3 }, shoppes: { since: at, count: 6 } };
    expect(presenceFor("name", busy, at)).toEqual({ details: null, state: null, start: null, ...usual });
  });

  it("what I'm doing: no ocean, count or time", () => {
    expect(presenceFor("doing", { ...quiet, pillage }, at)).toEqual({ details: "Pillaging", state: null, start: null, ...usual });
    expect(presenceFor("doing", { ...quiet, hunt: { startedAt: at, segment: 4, onBreak: false, endsAt: at + 5_000 } }, at)).toMatchObject({ details: "SMH", state: null, start: null, end: null });
    expect(presenceFor("doing", { ...quiet, blockade: { start: at, count: 1 } }, at)).toEqual({ details: "Watching a blockade", state: null, start: null, end: null, slot: "blockade", stamp });
  });

  it("everything: the ocean, battles and time", () => {
    expect(presenceFor("all", { ...quiet, pillage }, at)).toEqual({
      details: "Pillaging on Emerald", state: "3 battles won, 1 lost", start: new Date(2026, 11, 21, 20, 5, 10).getTime() / 1000, ...usual });
    expect(presenceFor("all", { ...quiet, pillage: { startedAt: null, won: 1, lost: 0 } }, at)).toMatchObject({ state: "1 battle won", start: null });
    expect(presenceFor("all", { ...quiet, pillage: { startedAt: null, won: 0, lost: 0 } }, at).state).toBeNull();
    expect(presenceFor("all", { ...quiet, hunt: { startedAt: at - 60_000, segment: 4, onBreak: false, endsAt: null } }, at)).toMatchObject({ details: "SMH on Emerald", state: "Segment 4", start: Math.floor((at - 60_000) / 1000) });
    expect(presenceFor("all", { ...quiet, blockade: { start: 0, count: 2 } }, at)).toEqual({ details: "Watching blockades", state: "Emerald", start: null, end: null, slot: "blockade", stamp });
  });

  it("a pillage you're on comes before a blockade", () => {
    expect(presenceFor("doing", { ...quiet, pillage, blockade: { start: at, count: 1 } }, at)).toMatchObject({ details: "Pillaging", ...usual });
  });

  it("a Kraken Hunt: how often it was sunk only with everything, and it comes before the rest", () => {
    const kraken = { startedAt: at - 60_000, endsAt: at + 1_740_000, sunk: 17 }, slot = "kraken" as const;
    expect(presenceFor("doing", { ...quiet, kraken }, at)).toEqual({ details: "Kraken Hunt", state: null, start: null, end: null, slot, stamp });
    expect(presenceFor("all", { ...quiet, kraken, hunt: { startedAt: at, segment: 2, onBreak: false, endsAt: at + 5_000 }, shoppes: { since: at, count: 6 } }, at))
      .toEqual({ details: "Kraken Hunt: 17 sunk", state: "Emerald", start: null, end: Math.floor((at + 1_740_000) / 1000), slot, stamp });
    // Between entries there is nothing to count down to
    expect(presenceFor("all", { ...quiet, kraken: { ...kraken, endsAt: null } }, at)).toMatchObject({ state: "Emerald, between entries", start: Math.floor((at - 60_000) / 1000), end: null });
    expect(presenceFor("all", { ...quiet, ocean: null, kraken: { ...kraken, endsAt: null } }, at).state).toBe("Between entries");
    expect(presenceFor("all", { ...quiet, kraken: { ...kraken, sunk: 0 } }, at).details).toBe("Kraken Hunt");
  });

  it("an SMH counts down the segment, then the break", () => {
    const c = syncSegment(at, 100_000, 3), on = (t: number) => presenceFor("all", { ...quiet, hunt: { startedAt: at - 60_000, ...huntPart(c, t) } }, t);
    expect(on(at)).toMatchObject({ details: "SMH on Emerald", state: "Segment 3", start: null, end: Math.floor((at + 100_000) / 1000) });
    // The clock itself hasn't been moved on yet: the break shows all the same, until the next segment begins
    expect(on(at + 100_000)).toMatchObject({ state: "Break after segment 3", start: null, end: Math.floor((at + 174_000) / 1000) });
    // Pete stops the clock: nothing to count down to once the time is up
    const pete = peteStart(c, at + 99_000);
    expect(huntPart(pete, at + 105_000)).toEqual({ segment: 3, onBreak: true, endsAt: null });
  });

  it("shoppes: how many only with everything; after a pillage, before a blockade", () => {
    const shoppes = { since: at - 60_000, count: 6 }, blockade = { start: at, count: 1 }, slot = "shoppe" as const;
    expect(presenceFor("doing", { ...quiet, shoppes, blockade }, at)).toEqual({ details: "Minding shoppes", state: null, start: null, end: null, slot, stamp });
    expect(presenceFor("all", { ...quiet, shoppes }, at)).toEqual({ details: "Minding 6 shoppes", state: "Emerald", start: Math.floor((at - 60_000) / 1000), end: null, slot, stamp });
    expect(presenceFor("all", { ...quiet, shoppes: { ...shoppes, count: 1 } }, at).details).toBe("Minding 1 shoppe");
    expect(presenceFor("all", { ...quiet, shoppes, pillage }, at)).toMatchObject({ details: "Pillaging on Emerald", ...usual });
    expect(presenceFor("all", { ...quiet, shoppes: { ...shoppes, count: 0 } }, at)).toEqual({ details: null, state: null, start: null, ...usual });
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
