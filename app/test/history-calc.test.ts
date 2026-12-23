import { describe, expect, it } from "vitest";
import { historyView } from "../src/history-calc";
import type { PillageRecord } from "../src/history-db";

const NOW = new Date(2026, 11, 23, 12).getTime(), DAY = 86_400_000;
const pillage = (id: number, daysAgo: number, over: Partial<PillageRecord> = {}): PillageRecord => ({
  id, who: "a@b", endedAt: NOW - daysAgo * DAY, minutes: 60, vessel: null, ship: "Sloop", from: "Sirius", to: "Paollu", paid: 0, aboard: ["Marrowind", "Sicksf"],
  battles: [{ at: "20:00:00", enemy: "A", won: true, plunder: 100_000, kb: 1, greedies: { Marrowind: 3 } }, { at: "20:10:00", enemy: "B", won: false, plunder: 70_000, kb: 2, greedies: { Quillfin: 1 } }],
  ...over });
const all = { days: null, ship: null, route: null, rows: 50 };

describe("historyView", () => {
  it("adds pillages up; a lost battle gives no plunder or KB", () => {
    const v = historyView([pillage(2, 1), pillage(1, 2, { minutes: 120 })], all, NOW);
    expect(v.total).toMatchObject({ pillages: 2, battles: 4, won: 2, plunder: 200_000, kb: 2, avgMinutes: 90 });
    expect(Math.round(v.total.perHour!)).toBe(66_667);
    expect(v.mates.find((m) => m.pirate === "Marrowind")).toEqual({ pirate: "Marrowind", pillages: 2, greedies: 6, last: NOW - DAY });
    expect(v.mates.find((m) => m.pirate === "Quillfin")).toMatchObject({ pillages: 2, greedies: 2 }); // not in the crew list, still counted
  });
  it("a pillage of unknown length doesn't change PoE an hour", () => {
    const v = historyView([pillage(2, 1), pillage(1, 2, { minutes: null })], all, NOW);
    expect(v.total.perHour).toBe(100_000);
    expect(v.rows[1].perHour).toBeNull();
  });
  it("filters by days, ship and route, and still offers every ship and route", () => {
    const list = [pillage(3, 1), pillage(2, 3, { ship: "Dhow", to: "Gaea" }), pillage(1, 40)];
    expect(historyView(list, { ...all, days: 30 }, NOW).rows.map((r) => r.id)).toEqual([3, 2]);
    const v = historyView(list, { ...all, ship: "Dhow" }, NOW);
    expect(v.rows.map((r) => r.id)).toEqual([2]);
    expect(v.ships).toEqual(["Dhow", "Sloop"]);
    expect(historyView(list, { ...all, route: "Sirius → Paollu" }, NOW).matching).toBe(2);
  });
  it("sends only the rows asked for and at most 60 bars, however many pillages", () => {
    for (const [n, by] of [[60, "pillage"], [300, "week"], [3000, "month"]] as const) {
      const v = historyView(Array.from({ length: n }, (_, i) => pillage(n - i, i)), all, NOW);
      expect(v.chart.by).toBe(by);
      expect(v.chart.bars.length).toBeLessThanOrEqual(60);
      expect(v.rows).toHaveLength(50);
      expect(v.matching).toBe(n);
      expect(v.chart.bars.every((b, i, a) => i === 0 || a[i - 1].at < b.at)).toBe(true);
    }
  });
});
