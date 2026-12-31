import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { historyTable, weekStats, type HistoryEntry } from "../src/history";
import { SEGMENT_MS, huntView, parseCounter, peteEnd, peteStart, snapToEnd, syncBreak, syncSegment, tick } from "../src/hunt";
import { parseLine } from "../src/logparse";
import { parseSkills } from "../src/skills";

describe("hunt lines in the chat log", () => {
  it("reads monster hunts, treasure, Purser Pete and tells", () => {
    expect(parseLine("[21:35:00] This vessel is now Exploring the Ink-spewing Fiend of the Salty Abyss.")).toMatchObject({ kind: "huntStart" });
    expect(parseLine("[21:54:36] Ye received 970 pieces of eight from treasure recently hauled aboard!")).toMatchObject({ kind: "treasure", amount: 970 });
    expect(parseLine("[21:54:36] The purser is checking a manifest. Stand by.")).toMatchObject({ kind: "peteStart" });
    expect(parseLine("[21:54:52] Manifest checked.")).toMatchObject({ kind: "peteEnd" });
    expect(parseLine('[12:00:00] Tangbarrel tells ye, "are you coming?"')).toEqual({ kind: "tell", pirate: "Tangbarrel", text: "are you coming?", time: "12:00:00" });
  });
});

describe("hunt clock", () => {
  const t0 = 1_000_000;
  it("counts a segment, the report, the break and the next segment", () => {
    let c = syncSegment(t0, 5 * 60_000, 1);
    let r = tick(c, t0 + 5 * 60_000);
    expect(r.ended).toBe(1);
    c = r.clock;
    expect(huntView(c, t0 + 5 * 60_000 + 5_000)).toMatchObject({ phase: "report", segment: 1 });
    expect(huntView(c, t0 + 5 * 60_000 + 20_000)).toMatchObject({ phase: "break", leftMs: 54_000 });
    r = tick(c, t0 + 5 * 60_000 + 74_000);
    expect(huntView(r.clock, t0 + 5 * 60_000 + 74_000)).toMatchObject({ phase: "segment", segment: 2, leftMs: SEGMENT_MS });
  });

  it("a full cycle is 11:44, like in the logs", () => {
    let c = syncSegment(t0, 0, 1);
    c = tick(c, t0).clock;
    expect(c.segEndAt - t0).toBe(704_000);
  });

  it("pauses for Purser Pete and adds his time to the break", () => {
    let c = tick(syncSegment(t0, 0), t0).clock;
    c = peteStart(c, t0);
    expect(huntView(c, t0 + 8_000).phase).toBe("pete");
    expect(tick(c, t0 + 999_999).ended).toBeUndefined(); // paused
    c = peteEnd(c, t0 + 16_000);
    expect(c.segEndAt - t0).toBe(720_000); // 12:00 with Pete, as measured
  });

  it("snaps to the game's segment end, and ignores lines that don't fit", () => {
    const c = syncSegment(t0, 300_000);
    const early = snapToEnd(c, t0 + 290_000); // 10 s early: snap and end now
    expect(early.ended).toBe(1);
    expect(early.clock.lastEndAt).toBe(t0 + 290_000);
    expect(snapToEnd(c, t0 + 100_000).ended).toBeUndefined(); // 3+ minutes off: ignored
    const after = tick(c, t0 + 300_000).clock;
    expect(snapToEnd(after, t0 + 306_000).clock.segEndAt).toBe(after.segEndAt + 6_000); // nudged later
  });

  it("can be synced during the break", () => {
    const c = syncBreak(t0, 40_000, 3);
    expect(huntView(c, t0)).toMatchObject({ phase: "break", leftMs: 40_000, segment: 3 });
    expect(c.segEndAt - t0).toBe(40_000 + SEGMENT_MS);
  });

  it("reads the counter as typed", () => {
    expect(parseCounter("5:12")).toBe(312_000);
    expect(parseCounter("0:40")).toBe(40_000);
    expect(parseCounter("512")).toBe(312_000);
    expect(parseCounter("10:31")).toBeNull();
    expect(parseCounter("abc")).toBeNull();
    // 1.6.0-beta.5: seconds alone
    expect(parseCounter("40")).toBe(40_000);
    expect(parseCounter("5")).toBe(5_000);
    expect(parseCounter(":40")).toBe(40_000);
    expect(parseCounter("75")).toBeNull();
  });
});

describe("Yoweb skills", () => {
  it("reads a real Yoweb page: skill names are icon labels, and the ocean-wide standing comes first", () => {
    const html = readFileSync(new URL("./fixtures/yoweb-piracy-skills.html", import.meta.url), "utf8");
    const s = parseSkills(html);
    expect(Object.keys(s).sort()).toEqual(["Bilging", "Carpentry", "Duty Navigation", "Gunning", "Patching", "Rigging", "Rumble", "Sailing", "Swordfighting"]);
    expect(s.Sailing).toEqual({ experience: "Paragon", standing: "Ultimate", rank: 8, archipelago: "Legendary" });
    expect(s.Gunning).toEqual({ experience: "Paragon", standing: "Grand-Master", rank: 6 });
    expect(s["Duty Navigation"]).toMatchObject({ experience: "Illustrious", standing: "Renowned" }); // "Navigating" on Yoweb
    expect(s.Swordfighting).toMatchObject({ standing: "Respected", archipelago: "Master" }); // not the archipelago one
    expect(s.Rigging).toMatchObject({ experience: "Narrow", standing: "Able" }); // plain text, no bold
    expect(s.Rumble).toMatchObject({ experience: "Novice", standing: "Able" });
  });

  // Several plausible layouts: the parser shouldn't depend on exact markup.
  const tableRow = (n: string, v: string) => `<tr><td><img src="x.png"><a href="#">${n}</a></td><td><font>${v}</font></td></tr>`;
  it("reads standings and experience from table layouts", () => {
    const html = `<html><body><b>Piracy Skills</b><table>${tableRow("Sailing", "Broad/<b>Master</b>")}${tableRow("Gunning", "Expert/<i><b>Grand-Master</b></i>")}
      ${tableRow("Battle Navigation", "Narrow/Legendary")}${tableRow("Duty Navigation", "Solid/Respected")}${tableRow("Swordfighting", "Weighty/Renowned")}
      ${tableRow("Rumbling", "Broad/Able")}${tableRow("Treasure Haul", "Narrow/Ultimate")}</table></body></html>`;
    const s = parseSkills(html);
    expect(s.Sailing).toMatchObject({ standing: "Master", experience: "Broad" });
    expect(s.Gunning).toMatchObject({ standing: "Grand-Master", experience: "Expert" });
    expect(s["Duty Navigation"]).toMatchObject({ standing: "Respected" }); // not Battle Navigation's
    expect(s.Rumble).toMatchObject({ standing: "Able" });
    expect(s.Bilging).toBeUndefined(); // not on the page
  });
  it("reads a plain-text layout too", () => {
    const s = parseSkills("Bilging: Paragon / Legendary\nCarpentry\nSublime/Ultimate\nPatching - Novice/Proficient");
    expect(s.Bilging?.standing).toBe("Legendary");
    expect(s.Carpentry?.standing).toBe("Ultimate");
    expect(s.Patching?.standing).toBe("Proficient");
  });
});

describe("history", () => {
  const now = Date.UTC(2026, 11, 10);
  const e: HistoryEntry[] = [
    { kind: "pillage", endedAt: now - 3_600_000, minutes: 100, battles: 5, won: 4, lost: 1, plunder: 300_000, greedies: 12, top: "Marrowind", topGreedies: 5, paid: 60_000 },
    { kind: "pillage", endedAt: now - 2 * 86_400_000, minutes: 60, battles: 3, won: 3, lost: 0, plunder: 100_000, greedies: 4, top: "Sickbilge", topGreedies: 2, paid: 20_000 },
    { kind: "hunt", endedAt: now - 86_400_000, minutes: 80, segments: 7, treasure: 9_000, gunnerPay: 140_000 },
    { kind: "pillage", endedAt: now - 9 * 86_400_000, minutes: 30, battles: 1, won: 1, lost: 0, plunder: 1, greedies: 0, top: null, topGreedies: 0, paid: 0 },
  ];
  it("sums the last seven days", () => {
    expect(weekStats(e, now)).toMatchObject({ pillages: 2, hunts: 1, battles: 8, won: 7, plunder: 409_000, avgMinutes: 80 });
    expect(weekStats(e, now).best?.plunder).toBe(300_000);
  });
  it("copies as a table", () => {
    expect(historyTable(e).split("\n")).toHaveLength(5);
  });
});
