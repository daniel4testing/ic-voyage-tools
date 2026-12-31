import { describe, expect, it } from "vitest";
import { historyFile, readHistoryFile } from "../src/history-file";
import type { RunRecord } from "../src/run-details";

const WHO = "pengybr@emerald";
const run = (id: string, more: object = {}) => ({ id, v: 1, who: WHO, kind: "pillage", startedAt: 1, endedAt: 2, minutes: 30, vessel: null, ship: "sloop", runBy: "Pengybr", divided: true, aboard: ["Marrowind"], jobbers: [], share: 10, chests: null, chestPoe: 0, paid: 0, battles: [{ at: "21:00:00", enemy: "Shy Tarpon", ship: "Dhow", result: "won", plunder: 5, cut: 1, greedies: {} }], ...more }) as RunRecord;
const read = (f: object, runs: RunRecord[] = [], edits: any[] = []) => readHistoryFile(JSON.stringify(f), WHO, runs, edits) as any;

describe("a history file", () => {
  it("adds what's missing and leaves what's here alone", () => {
    const f = historyFile(WHO, [run("a"), run("b")], [{ id: "a", who: WHO, route: "File" }, { id: "b", who: WHO, route: "File" }], 1);
    const got = read(f, [run("a")], [{ id: "a", who: WHO, route: "Here" }]);
    expect(got.runs.map((r: RunRecord) => r.id)).toEqual(["b"]);
    expect(got.edits.map((e: any) => e.id)).toEqual(["b"]);
    expect(got).toMatchObject({ already: 1, bad: 0 });
  });
  it("leaves out runs that would break the history", () => {
    const f = { ...historyFile(WHO, [], [], 1), runs: [run("ok"), run("x", { battles: "none" }), run("y", { who: "tangbarrel@emerald" }), run("z", { kind: "other" }), run("n", { aboard: null }), null, 4], edits: [{ id: "ok", who: WHO, notes: { 0: { a: 1 } } }, { id: "gone", who: WHO }, null] };
    const got = read(f);
    expect(got.runs).toHaveLength(1);
    expect(got.edits).toEqual([]);
    expect(got.bad).toBe(6);
  });
  it("refuses other files, other pirates and newer versions", () => {
    expect(read([]).error).toContain("isn't a history file");
    expect(read({ ...historyFile("tangbarrel@emerald", [], [], 1) }).error).toContain("tangbarrel on emerald");
    expect(read({ ...historyFile(WHO, [], [], 1), v: 2 }).error).toContain("newer Barnacle");
  });
});
