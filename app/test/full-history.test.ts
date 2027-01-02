// The full history (2.0): edits kept beside the run, the adding up, past runs from an old log, and the booty picture's number rule.
import { describe, expect, it } from "vitest";
import { agree, findBooty, type Word } from "../src/booty-read";
import { historyView, runTable, showAll, summary, type HistoryFilter } from "../src/history-calc";
import { ISLANDS, findIslands } from "../src/islands";
import { OldLog } from "../src/old-log";
import { editLabel, gameNumbers, mergeEdit, shown, type RunEdit, type ShownPillage } from "../src/run-edits";
import type { AtlantisRun, PillageRun, RunRecord } from "../src/run-details";

const NOW = new Date(2026, 11, 23, 23, 0, 0).getTime(), DAY = 86_400_000, WHO = "pengybr@emerald";
const base = { v: 1 as const, who: WHO, startedAt: NOW - 7_200_000, endedAt: NOW - 3_600_000, minutes: 60, vessel: "Hot Carp", ship: "sloop", runBy: "Pengybr", divided: true, aboard: ["Blinkbarrel", "Jackabilge"], jobbers: ["Jackabilge"], share: 500, chests: null, chestPoe: 0 };
const pillage = (id: string, over: Partial<PillageRun> = {}): PillageRun => ({ ...base, id, kind: "pillage", paid: 0, battles: [
  { at: "20:08:00", enemy: "Grim Eel", ship: "Xebec", result: "won", plunder: 12_000, cut: 600, greedies: { Blinkbarrel: 2 } },
  { at: "20:20:00", enemy: "Shy Tarpon", ship: "Dhow", result: "won", plunder: 20_000, cut: 1000, greedies: { Blinkbarrel: 1, Jackabilge: 1 } },
  { at: "20:30:00", enemy: "Dire Dorado", ship: null, result: "lost", plunder: null, cut: null, greedies: {} },
], ...over }) as PillageRun;
const all: HistoryFilter = { kind: "pillage", whose: "mine", days: null, route: null, ship: null, rows: 25 };

describe("edits", () => {
  it("keep the game's numbers, and one put back drops the label", () => {
    const run = pillage("a"), copy = structuredClone(run);
    const edit = mergeEdit(undefined, "a", WHO, { set: { "b.0.cut": 700 }, route: "Osprey" });
    const s = shown(run, edit) as ShownPillage;
    expect(s.battles[0].cut).toBe(700);
    expect(s.own).toBe(700 + 1000 + 500);
    expect(s.label).toBe("some");
    expect(run).toEqual(copy);
    expect((shown(run, mergeEdit(edit, "a", WHO, { set: undefined })) as ShownPillage).label).toBeNull();
  });
  it("say \"Manually edited\" only when every number was changed, and never for the route, Kraken's blood, notes or names", () => {
    const run = pillage("a"), every = Object.fromEntries(Object.keys(gameNumbers(run)).map((k) => [k, 1]));
    expect(editLabel(run, { id: "a", who: WHO, set: every })).toBe("all");
    expect(editLabel(run, { id: "a", who: WHO, route: "X", kb: { 0: true }, notes: { 0: "hi" }, set: { ship: "Dhow", "b.0.enemy": "Someone" } })).toBeNull();
  });
  it("undefined and empty take a field out again", () => {
    expect(mergeEdit({ id: "a", who: WHO, route: "X", from: "Y" }, "a", WHO, { route: "", from: undefined })).toEqual({ id: "a", who: WHO });
  });
  it("a battle changed to lost no longer counts its cut", () => {
    expect(shown(pillage("a"), { id: "a", who: WHO, set: { "b.1.result": "lost" } }).own).toBe(1100);
  });
});

describe("the totals", () => {
  const runs: RunRecord[] = [pillage("mine"), pillage("jobbed", { runBy: "Marrowind", endedAt: NOW - DAY }), pillage("unknown", { runBy: null, endedAt: NOW - 2 * DAY }), pillage("gone", { endedAt: NOW - 3 * DAY }), pillage("old", { endedAt: NOW - 40 * DAY })];
  const edits: RunEdit[] = [{ id: "gone", who: WHO, deletedAt: NOW - DAY }, { id: "mine", who: WHO, route: "Osprey", kb: { 0: true, 1: false, 2: true } }];
  const shownRuns = showAll(runs, edits);
  it("never count a run you jobbed on, one nobody named yet, or a deleted one", () => {
    const v = historyView(shownRuns, all, NOW);
    expect(v.rows.map((r) => r.id)).toEqual(["mine", "unknown", "old"]);
    expect(v.stats.runs).toBe(2);
    expect(v.deleted).toBe(1);
    expect(historyView(shownRuns, { ...all, whose: "jobbing" }, NOW).rows.map((r) => r.id)).toEqual(["jobbed"]);
    expect(historyView(shownRuns, { ...all, whose: "both" }, NOW).mine).toBe(2);
    expect(historyView(shownRuns, { ...all, deleted: true }, NOW).rows.map((r) => r.id)).toEqual(["gone"]);
  });
  it("count Kraken's blood over the won battles where it was recorded", () => {
    expect(historyView(shownRuns, all, NOW).stats.pillage).toMatchObject({ kb: 1, kbOf: 2, typical: 800, battles: 6, won: 4 });
  });
  it("go by days, route and ship", () => {
    expect(historyView(shownRuns, { ...all, days: 30 }, NOW).rows.map((r) => r.id)).toEqual(["mine", "unknown"]);
    expect(historyView(shownRuns, { ...all, route: "Osprey" }, NOW).rows.map((r) => r.id)).toEqual(["mine"]);
  });
  it("give the main window this week and who sailed with you", () => {
    const s = summary(shownRuns, NOW);
    expect(s.week).toMatchObject({ pillages: 1, battles: 3, won: 2, kb: 1, kbOf: 2 });
    expect(s.mates.Blinkbarrel).toEqual([4, 12]);
    expect(s.runs.find((r) => r.id === "jobbed")!.hidden).toBe(true);
    expect(s.runs.find((r) => r.id === "mine")).toMatchObject({ own: 2100, hidden: false, about: "Osprey, Sloop" });
  });
  it("copy as a table without letting a note become a formula", () => {
    const t = runTable("pillage", showAll([pillage("mine")], [{ id: "mine", who: WHO, notes: { 0: "=1+1\tx" } }]));
    expect(t.split("\n")).toHaveLength(5);
    expect(t).toContain("'=1+1 x");
  });
});

describe("past runs from an old chat log", () => {
  const LOG = `====== 2026/12/20 ======
[23:30:00] Going aboard the Hot Carp...
[23:31:00] This vessel is now Pillaging, Average Brigands.
[23:40:00] You have been intercepted by the Xebec 'Grim Eel'!
[23:50:00] The victors plundered 12,000 pieces of eight and 40 units of goods from the defeated vessel.
[23:50:00] Ye received 659 pieces of eight as your initial cut of the booty!
[00:10:00] You intercepted the Dhow 'Shy Tarpon'!
[00:20:00] The victors plundered 10,000 pieces of eight and 4 units of goods from the defeated vessel.
[00:20:00] Ye received 500 pieces of eight as your initial cut of the booty!
[00:30:00] Tangbarrel is dividing the booty.
[00:30:10] You received 900 pieces of eight as your cut of the booty!
[00:30:20] The booty has been divided!
[00:40:00] This vessel is now Pillaging, Average Brigands.
[00:45:00] You intercepted the Dhow 'Quiet Cod'!
[00:50:00] The victors plundered 10,000 pieces of eight and 4 units of goods from the defeated vessel.
`.split("\n");
  const found = (known: RunRecord[] = []) => { const o = new OldLog(WHO, {}); o.read(LOG.slice(0, 6)); o.read(LOG.slice(6)); return o.runs(known); };
  it("come back with their day, past midnight too, and whose they were; one never divided doesn't", () => {
    const [run, ...rest] = found() as PillageRun[];
    expect(rest).toEqual([]);
    expect(run).toMatchObject({ kind: "pillage", runBy: "Tangbarrel", vessel: "Hot Carp", share: 900 });
    expect(new Date(run.endedAt).getDate()).toBe(21);
    expect(run.battles.map((b) => [b.enemy, b.cut])).toEqual([["Grim Eel", 659], ["Shy Tarpon", 500]]);
    expect(run.minutes).toBeGreaterThan(45);
    expect(run.minutes).toBeLessThan(62);
  });
  it("aren't added twice", () => {
    const [run] = found();
    expect(found([run])).toEqual([]);
    expect(found([{ ...run, id: "saved-live", endedAt: run.endedAt + 60_000 }])).toEqual([]);
  });
  it("put right one saved with a later hunt's day and runner, under the same id", () => {
    const [run] = found() as PillageRun[], bad = { ...run, id: "old:wrong", endedAt: run.endedAt + 2 * DAY, minutes: null, runBy: "Pengybr", paid: 5000 };
    const o = new OldLog(WHO, {}); o.read(LOG);
    const fixed = o.corrections([bad]);
    expect(fixed).toEqual([{ ...run, id: "old:wrong", paid: 5000 }]);
    expect(o.runs(fixed)).toEqual([]);
    expect(o.corrections(fixed)).toEqual([]);
  });
});

describe("the booty's picture", () => {
  const w = (text: string, x: number, y: number): Word => ({ text, x0: x, x1: x + text.length * 10, y0: y, y1: y + 14 });
  const row = (y: number, a: string, b: string, c: string) => [w(a, 300, y), w(b, 500, y), w(c, 700, y)];
  const coffers = [w("3,436,469", 820, 40), w("114,443", 820, 110)];
  it("takes a count only when its weight and volume prove it", () => {
    expect(findBooty([...row(50, "5,452", "27,260", "10,904"), ...row(80, "2,879", "28,790", "11,516"), ...row(110, "2,025", "30,375", "12,150"), ...coffers])).toMatchObject({ sunken: 5452, ancient: 2879, antediluvian: 2025, poe: 3436469 });
    expect(findBooty([...row(50, "5,462", "27,260", "10,904"), ...coffers])).toMatchObject({ sunken: null, poe: null });
    expect(findBooty([...row(50, "45", "225", "90")])).toMatchObject({ sunken: 45 });
  });
  it("leaves the PoE blank unless both looks agree, and a count two looks disagree on", () => {
    const b = { sunken: 10, ancient: null, antediluvian: 5, poe: 100 };
    expect(agree(b, { ...b, ancient: 7, antediluvian: 6, poe: 101 })).toEqual({ sunken: 10, ancient: 7, antediluvian: null, poe: null });
  });
});

it("every ocean has its islands, found by any word of the name", () => {
  expect(Object.values(ISLANDS).map((l) => l.length)).toEqual([92, 109, 113, 35]);
  expect(findIslands("emerald", "wi").slice(0, 2)).toEqual(["Wissahickon Island", "Greenwich Island"]);
});
