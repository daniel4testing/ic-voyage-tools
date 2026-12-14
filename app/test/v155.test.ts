// 1.5.5: Purser Pete. The break's 1:00 starts at "Manifest checked.", and a Pete in the middle of
// a break doesn't touch the clock.
import { describe, expect, it } from "vitest";
import { BREAK_MS, huntView, peteAtSegmentEnd, peteEnd, peteStart, syncSegment, tick } from "../src/hunt";

const t0 = 1_000_000_000;
describe("Purser Pete", () => {
  it("starts the 1:00 break as soon as the manifest is checked", () => {
    let c = tick(syncSegment(t0, 0, 3), t0).clock; // segment 3 ends at t0
    c = peteStart(c, t0 - 1_000); // Pete shows up a second before the treasure line
    c = peteEnd(c, t0 + 15_000); // "Manifest checked." 15 s later
    expect(huntView(c, t0 + 15_000)).toEqual({ phase: "break", leftMs: BREAK_MS, segment: 3 });
    expect(huntView(c, t0 + 74_000).leftMs).toBe(1_000);
    // The next segment end stays where real logs put it: 12:00 after the end with Pete.
    expect(c.segEndAt - t0).toBe(720_000);
  });

  it("knows a segment-end Pete from one in the middle of a break", () => {
    const running = syncSegment(t0, 60_000, 2); // segment ends at t0 + 60 s
    expect(peteAtSegmentEnd(running, t0 + 59_000)).toBe(true); // right at the end
    expect(peteAtSegmentEnd(running, t0 + 10_000)).toBe(false); // mid-segment
    const inBreak = tick(running, t0 + 60_000).clock;
    expect(peteAtSegmentEnd(inBreak, t0 + 63_000)).toBe(true); // 3 s after the end
    expect(peteAtSegmentEnd(inBreak, t0 + 94_000)).toBe(false); // 34 s into the break: ignore
  });
});
