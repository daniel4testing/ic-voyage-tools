import { describe, expect, it } from "vitest";
import { trimmed, type HistoryEntry } from "../src/history";
import { OldLog } from "../src/old-log";

const DAY = 86_400_000, NEW_YEAR = new Date(2027, 0, 1, 12).getTime();
const pillage = (d: number): HistoryEntry => ({ kind: "pillage", endedAt: NEW_YEAR + d * DAY, minutes: 60, battles: 5, won: 4, lost: 1, plunder: 9000, greedies: 3, top: null, topGreedies: 0, paid: 0 });
const sink = (d: number): HistoryEntry => ({ kind: "sink", endedAt: NEW_YEAR + d * DAY, minutes: 20, ships: ["Hot Carp"], pirates: 17, price: 15_000, kept: 240_000, startedAt: NEW_YEAR + d * DAY });
const hunt = (d: number): HistoryEntry => ({ kind: "hunt", endedAt: NEW_YEAR + d * DAY, minutes: 60, segments: 4, treasure: 2000, gunnerPay: 0 });

describe("the short list of a whole year", () => {
  it("lets the oldest pillages go, never a sink run or a hunt", () => {
    let list: HistoryEntry[] = [];
    for (let d = 0; d < 365; d++) for (const e of [pillage(d), sink(d), hunt(d)]) list = trimmed([e, ...list]);
    const of = (kind: string) => list.filter((e) => e.kind === kind);
    expect([of("pillage").length, of("sink").length, of("hunt").length]).toEqual([200, 365, 365]);
    expect(of("pillage")[0].endedAt).toBe(NEW_YEAR + 364 * DAY);
    expect(of("sink").at(-1)!.endedAt).toBe(NEW_YEAR);
    expect(list.map((e) => e.endedAt)).toEqual([...list.map((e) => e.endedAt)].sort((a, b) => b - a));
  });
});

describe("a whole year from the chat log", () => {
  it("gives back every pillage on its own day", () => {
    const log = new OldLog("testmate@emerald", {}), two = (n: number) => String(n).padStart(2, "0");
    for (let d = 0; d < 365; d++) {
      const day = new Date(2027, 0, 1 + d);
      log.read([`====== ${day.getFullYear()}/${day.getMonth() + 1}/${day.getDate()} ======`, ...[2, 10, 18].flatMap((h) => [
        `[${two(h)}:00:00] Going aboard the Hot Carp...`,
        `[${two(h)}:01:00] This vessel is now Pillaging, Average Brigands.`,
        `[${two(h)}:10:00] You have been intercepted by the Xebec 'Grim Eel'!`,
        `[${two(h)}:20:00] The victors plundered 12,000 pieces of eight and 40 units of goods from the defeated vessel.`,
        `[${two(h)}:20:00] Ye received 659 pieces of eight as your initial cut of the booty!`,
        `[${two(h)}:30:00] Testmate is dividing the booty.`,
        `[${two(h)}:30:10] You received 900 pieces of eight as your cut of the booty!`,
        `[${two(h)}:30:20] The booty has been divided!`,
      ])]);
    }
    const runs = log.runs([]), days = new Set(runs.map((r) => new Date(r.endedAt).toDateString()));
    expect(runs).toHaveLength(1095);
    expect(days.size).toBe(365);
    expect(runs.every((r) => r.kind === "pillage" && r.share === 900 && r.battles[0].cut === 659)).toBe(true);
  });
});
