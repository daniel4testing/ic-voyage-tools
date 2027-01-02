// 1.5.1: temporary blocklist entries, pirate names (never Discord names) as "listed by",
// warnings that close, and History's top greedier following the pay rules.
import { describe, expect, it } from "vitest";
import { combine, DAY_MS, DEFAULT_MY_LIST, ended, untilText, upsert, withoutEnded, type JoinedList, type ListEntry } from "../src/lists";
import { alertExpired, type Alert } from "../src/matcher";
import { summarize, type Pillage } from "../src/pillage";
import { topText, type HistoryEntry } from "../src/history";

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
const entry = (pirate: string, extra: Partial<ListEntry> = {}): ListEntry => ({ pirate, ocean: "Emerald", reason: "x", addedAt: 0, ...extra });
const joinedList = (name: string, entries: ListEntry[]): JoinedList => ({ id: name, name, owner: "o", role: "member", showReasons: true, enabled: true, entries, etag: null });

describe("temporary blocklist entries", () => {
  it("warn until their end, then stop", () => {
    const my = { ...DEFAULT_MY_LIST, entries: [entry("Shortstay", { expiresAt: NOW + DAY_MS }), entry("Forever")] };
    const list = combine(my, [], NOW);
    expect(list.find("Emerald", "Shortstay", NOW / 1000)).not.toBeNull();
    expect(list.find("Emerald", "Shortstay", (NOW + DAY_MS + 1000) / 1000)).toBeNull();
    expect(combine(my, [], NOW + 2 * DAY_MS).find("Emerald", "Shortstay")).toBeNull();
    expect(list.find("Emerald", "Forever", (NOW + 400 * DAY_MS) / 1000)).not.toBeNull();
  });

  it("on several lists, the longest one counts (a permanent entry wins)", () => {
    const my = { ...DEFAULT_MY_LIST, entries: [entry("Both", { expiresAt: NOW + DAY_MS })] };
    const list = combine(my, [joinedList("IC", [entry("Both")])], NOW);
    expect(list.find("Emerald", "Both", (NOW + 5 * DAY_MS) / 1000)?.list).toBe("My list, IC");
    // An ended entry on one list doesn't hide the same pirate on another
    const later = combine({ ...DEFAULT_MY_LIST, entries: [entry("Both", { expiresAt: NOW - 1 })] }, [joinedList("IC", [entry("Both")])], NOW);
    expect(later.find("Emerald", "Both", NOW / 1000)?.list).toBe("IC");
  });

  it("editing a reason keeps the end; adding again sets it", () => {
    let list = upsert([], entry("Tide", { expiresAt: NOW + DAY_MS, by: "Pengybr" }));
    list = upsert(list, { pirate: "Tide", ocean: "Emerald", reason: "new reason", addedAt: 1, by: "Someone" });
    expect(list[0]).toMatchObject({ reason: "new reason", expiresAt: NOW + DAY_MS, by: "Pengybr" });
    list = upsert(list, { pirate: "Tide", ocean: "Emerald", reason: "again", addedAt: 2, expiresAt: null });
    expect(list[0].expiresAt).toBeNull();
  });

  it("ended entries are dropped and described", () => {
    expect(withoutEnded([entry("A", { expiresAt: NOW - 1 }), entry("B")], NOW).map((e) => e.pirate)).toEqual(["B"]);
    expect(ended(entry("C", { expiresAt: null }), NOW)).toBe(false);
    expect(untilText(null, NOW)).toBe("");
    expect(untilText(NOW + 3 * DAY_MS, NOW)).toMatch(/^until /);
    expect(untilText(NOW + 3_600_000, NOW)).toMatch(/today$/);
    // 1.6.0: by the calendar, not by hours left. A 1-day entry added at 23:45 ends tomorrow.
    const lateEvening = new Date(2026, 11, 15, 23, 45).getTime();
    expect(untilText(lateEvening + 24 * 3_600_000 - 60_000, lateEvening)).toMatch(/tomorrow$/);
    expect(untilText(lateEvening + 10 * 60_000, lateEvening)).toMatch(/today$/); // 23:55, same day
    const morning = new Date(2026, 11, 15, 9, 0).getTime();
    expect(untilText(morning + 3 * 3_600_000, morning)).toMatch(/today$/);
    expect(untilText(morning + 3 * 24 * 3_600_000, morning)).toMatch(/^until \w{3}/); // a date, no "today"/"tomorrow"
    expect(untilText(morning + 3 * 24 * 3_600_000, morning)).not.toMatch(/today|tomorrow/);
  });
});

describe("listed by: pirate names only", () => {
  it("uses the pirate who added them, and never an old Discord name", () => {
    const my = { ...DEFAULT_MY_LIST, entries: [entry("Old", { addedBy: "Primer" }), entry("New", { addedBy: "Primer", by: "Pengybr" })] };
    const list = combine(my, [], NOW);
    expect(list.find("Emerald", "Old", NOW / 1000)?.addedBy).toBe("");
    expect(list.find("Emerald", "New", NOW / 1000)?.addedBy).toBe("Pengybr");
  });
});

describe("warnings close by themselves", () => {
  const alert = (extra: Partial<Alert> = {}): Alert => ({ id: 1, kind: "boarded", pirate: "Grim", ocean: "Emerald", reason: "", addedBy: "", time: "19:00:00", at: NOW, ...extra });
  it("after the chosen time, or never", () => {
    expect(alertExpired(alert(), NOW + 29 * 60_000, 30)).toBe(false);
    expect(alertExpired(alert(), NOW + 30 * 60_000, 30)).toBe(true);
    expect(alertExpired(alert(), NOW + 10 * 3_600_000, 0)).toBe(false);
  });
  it("1 minute after the game confirms the plank", () => {
    const planked = alert({ plank: { state: "done", note: "", at: NOW + 60_000 } });
    expect(alertExpired(planked, NOW + 119_000, 0)).toBe(false);
    expect(alertExpired(planked, NOW + 120_000, 0)).toBe(true);
  });
  it("never while a plank is being typed or waiting for the game", () => {
    for (const state of ["sending", "sent"] as const) expect(alertExpired(alert({ plank: { state, note: "", at: NOW } }), NOW + 5 * 3_600_000, 15)).toBe(false);
  });
});

describe("History's top greedier follows the pay rules", () => {
  // Starrybilge: 15 greedies in all, but 6 of them in the two lost battles. Mollybilge: 12, all in won battles.
  const battle = (result: "won" | "lost", greedies: Record<string, number>) => ({ enemy: "X", startedAt: "00:00:00", result, greedies, plunder: result === "won" ? 10_000 : null }) as never;
  const p = { battles: [battle("won", { Starrybilge: 5, Mollybilge: 7 }), battle("lost", { Starrybilge: 4 }), battle("won", { Starrybilge: 4, Mollybilge: 5 }), battle("lost", { Starrybilge: 2 })],
    crew: {}, startedAt: "00:00:00", endedAt: "01:00:00", ended: true } as unknown as Pillage;

  it("won battles only: Mollybilge (12), as in the pillage overview", () => {
    expect(summarize(p, {}, "won").top).toEqual({ pirate: "Mollybilge", greedies: 12 });
    expect(summarize(p, {}, "all").top).toEqual({ pirate: "Starrybilge", greedies: 15 });
  });

  it("History says when an entry counted all battles (entries from before 1.4.6 did)", () => {
    const base = { kind: "pillage", endedAt: NOW, minutes: 60, battles: 4, won: 2, lost: 2, plunder: 20_000, greedies: 12, paid: 0 } as const;
    expect(topText({ ...base, top: "Mollybilge", topGreedies: 12, counted: "won" } as Extract<HistoryEntry, { kind: "pillage" }>)).toBe("top greedy Mollybilge (12)");
    expect(topText({ ...base, top: "Starrybilge", topGreedies: 15 } as Extract<HistoryEntry, { kind: "pillage" }>)).toBe("top greedy Starrybilge (15, all battles)");
  });
});
