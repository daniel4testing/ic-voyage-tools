// 1.5.4: the hunt clock follows the time written on each line, mercenary lines end a segment,
// "Segment started now", and gunners seen leaving a gun.
import { describe, expect, it } from "vitest";
import { BREAK_MS, REPORT_MS, SEGMENT_MS, huntView, lineTime, snapToEnd, startedNow, syncSegment, tick } from "../src/hunt";
import { parseLine } from "../src/logparse";

const at = (hms: string) => { const d = new Date(2026, 11, 13); const [h, m, s] = hms.split(":").map(Number); d.setHours(h, m, s, 0); return d.getTime(); };

describe("line times", () => {
  it("uses the time written on the line", () => {
    expect(lineTime("20:17:46", at("20:18:06"))).toBe(at("20:17:46"));
  });
  it("handles a line from just before midnight read just after it", () => {
    const now = at("00:00:10");
    expect(lineTime("23:59:50", now)).toBe(now - 20_000);
  });
  it("falls back to now when the line's time is far off (another day, a wrong clock)", () => {
    expect(lineTime("12:00:00", at("20:00:00"))).toBe(at("20:00:00"));
    expect(lineTime("", at("20:00:00"))).toBe(at("20:00:00"));
  });
});

describe("hunt clock read late", () => {
  it("a segment end read 20 s late still ends the break on time", () => {
    // Synced: segment ends at 20:29:49 (the app expects it 5 s later)
    let c = syncSegment(at("20:20:00"), at("20:29:54") - at("20:20:00"), 3);
    // The app is slowed down and only reads the treasure line 20 s after the game wrote it.
    const readAt = at("20:30:09");
    c = tick(c, at("20:29:54")).clock; // the app's own timer ended it at 20:29:54
    c = snapToEnd(c, lineTime("20:29:49", readAt)).clock;
    const v = huntView(c, readAt);
    expect(v.phase).toBe("break"); // 20 s after the end: past the 14 s duty report
    // The break ends REPORT + BREAK after the game's line, not after the read.
    expect(c.breakEndAt).toBe(at("20:29:49") + REPORT_MS + BREAK_MS);
    expect(c.segEndAt).toBe(at("20:29:49") + REPORT_MS + BREAK_MS + SEGMENT_MS);
  });
});

describe("segment started now", () => {
  it("during the break, starts the next segment", () => {
    let c = syncSegment(0, 1000, 4);
    c = tick(c, 1000).clock; // segment 4 ended
    const n = startedNow(c, 50_000);
    expect(n.segment).toBe(5);
    expect(huntView(n, 50_000)).toEqual({ phase: "segment", leftMs: SEGMENT_MS, segment: 5 });
  });
  it("while a segment is running, restarts that segment's clock", () => {
    const c = syncSegment(0, 300_000, 2);
    const n = startedNow(c, 10_000);
    expect(n.segment).toBe(2);
    expect(n.segEndAt).toBe(10_000 + SEGMENT_MS);
  });
});

describe("new log lines", () => {
  it("mercenary lines mark a segment end", () => {
    expect(parseLine("[20:17:46] The mercenaries have taken 2 Sunken box as their share last round.")).toEqual({ kind: "segmentEnd", time: "20:17:46", took: { sunken: 2 } });
    expect(parseLine("[20:17:46] Yer mercenaries contributed 196 PoE towards restocking.")).toEqual({ kind: "segmentEnd", time: "20:17:46" });
  });
  it("leaving a station names the pirate and the station", () => {
    expect(parseLine("[20:17:02] Gravykeel abandoned a Gunning station.")).toEqual({ kind: "stationLeft", pirate: "Gravykeel", station: "Gunning", time: "20:17:02" });
    expect(parseLine("[20:17:02] Gravykeel abandoned a Carpentry station.")).toMatchObject({ station: "Carpentry" });
  });
});
