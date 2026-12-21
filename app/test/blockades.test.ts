// 1.6.5: blockade warnings, checked with the real JSON from Friday's declarations (Dec 18, 2026)
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cardGroup, dueGroups, headline, localClock, nextCheckIn, parseBlockades, rememberStarts, shortStatus, winnerOf, WARN_LEAD_MS } from "../src/blockades";

const fixture = (ocean: string) => readFileSync(new URL(`./fixtures/blockades-${ocean}-2026-12-18.json`, import.meta.url), "utf8");
const emerald = parseBlockades(fixture("emerald"));
const at = (iso: string) => Date.parse(iso);

describe("blockade warnings", () => {
  it("reads the upcoming blockades and leaves out event and finished ones", () => {
    expect(emerald.map((b) => b.island)).toEqual(["Blackthorpe Island", "Kakraphoon Island", "Bowditch Island", "Caravanserai Island", "Kasidim Island", "Kiwara Island", "Pukru Island"]);
    expect(emerald[0]).toMatchObject({ attacker: "No Strings Attached", defender: "No Bamboozles", start: at("2026-12-19T20:00:00Z") });
  });

  it("names the Brigand King's fleet, on either side", () => {
    const kiwara = emerald.find((b) => b.island === "Kiwara Island")!;
    expect(kiwara).toMatchObject({ attacker: "Brigand King", attackerKing: true, defender: "No Strings Attached" });
    const json = JSON.stringify({ blockades: [{ blockadeId: 1, island: "Bowditch Island", event: false, state: "pending", roundTime: 5e12,
      teams: [{ name: "The All-Consuming Flame", role: "brigand_king" }, { name: "Pandora Box", role: "attacker" }] }] });
    expect(parseBlockades(json)[0]).toMatchObject({ attacker: "Pandora Box", defender: "Brigand King", defenderKing: true });
  });

  it("works for Meridian, and Cerulean with none this weekend", () => {
    expect(parseBlockades(fixture("meridian"))).toHaveLength(5);
    expect(parseBlockades(fixture("cerulean"))).toEqual([]);
    expect(parseBlockades("not json")).toEqual([]);
    expect(parseBlockades('{"blockades":[{"island":"X","state":"pending","roundTime":"soon"}]}')).toEqual([]);
  });

  it("warns 35 minutes before the start, one card for blockades starting together", () => {
    const start = at("2026-12-19T21:30:00Z"); // Kasidim, Bowditch and Caravanserai
    expect(dueGroups(emerald, "Emerald", start - WARN_LEAD_MS - 60_000, new Set())).toEqual([]);
    const due = dueGroups(emerald, "Emerald", start - WARN_LEAD_MS, new Set());
    expect(due).toHaveLength(1);
    expect(due[0].blockades.map((b) => b.island)).toEqual(["Bowditch Island", "Caravanserai Island", "Kasidim Island"]);
    expect(headline(due[0], start - WARN_LEAD_MS)).toBe("3 blockades: jobbing opens in 5 minutes");
    expect(headline(due[0], start - 12 * 60_000)).toBe("3 blockades: jobbing is open, they start in 12 minutes");
    expect(headline(dueGroups(emerald, "Emerald", start, new Set())[0], start)).toBe("3 blockades: starting now"); // kept while the list catches up
    expect(dueGroups(emerald, "Emerald", start + 16 * 60_000, new Set())).toEqual([]); // the list never showed them live
    expect(dueGroups(emerald, "Emerald", start - 60_000, new Set([due[0].key]))).toEqual([]); // closed with ✕
  });

  it("one blockade: singular wording; times on the computer's own clock", () => {
    const g = dueGroups(emerald, "Emerald", at("2026-12-19T22:25:00Z"), new Set())[0];
    expect(g.blockades.map((b) => b.island)).toEqual(["Kiwara Island"]);
    expect(headline(g, at("2026-12-19T22:25:00Z"))).toBe("Blockade: jobbing opens in 5 minutes");
    expect(localClock(g.start, "America/Sao_Paulo")).toMatch(/^20:00$|^8:00\s?PM$/); // 23:00 UTC = 20:00 in Brazil
    expect(localClock(g.start, "Europe/London")).toMatch(/^23:00$|^11:00\s?PM$/);
  });

  it("checks more often on Friday evenings, around the declarations", () => {
    expect(nextCheckIn(at("2026-12-18T20:05:00Z"), [])).toBe(20 * 60_000);
    expect(nextCheckIn(at("2026-12-18T20:05:00Z"))).toBe(20 * 60_000);
    expect(nextCheckIn(at("2026-12-19T20:05:00Z"))).toBe(2 * 60 * 60_000);
  });
});

// Live: the real Emerald list taken mid-blockade (Dec 19, 2026, 21:48 UTC). The game counts rounds from 0: Kasidim,
// Bowditch and Caravanserai (started 21:30) are in round "0", Blackthorpe and Kakraphoon (started 20:00) in round "1".
const LIVE_AT = at("2026-12-19T21:48:02Z");
const liveJson = readFileSync(new URL("./fixtures/blockades-emerald-2026-12-19-live.json", import.meta.url), "utf8");
// Shaped like it, for the break and the end (not seen live yet)
const team = (name: string, role: string, roundsWon = 0, points = 0) => ({ teamId: role === "defender" ? 0 : 1, name, role, roundsWon, points });
const kasidim = (extra: object, att = [0, 0], def = [0, 0]) => JSON.stringify({ blockades: [{ blockadeId: 9145, island: "Kasidim Island", event: false,
  state: "active", round: 0, roundStarted: true, roundTime: at("2026-12-19T21:30:00Z"), winner: -1, ...extra,
  teams: [team("United Armada", "defender", def[0], def[1]), team("Just Good Business", "attacker", att[0], att[1])] }] });

describe("blockade warnings: while the blockade is on", () => {
  const start = at("2026-12-19T21:30:00Z");
  const starts = rememberStarts(emerald, new Map());
  const live = parseBlockades(liveJson, starts);

  it("reads the real live list: rounds counted from 1, rounds won and this round's points", () => {
    const by = (isle: string) => live.find((b) => b.island === isle)!;
    expect(by("Kasidim Island")).toMatchObject({ phase: "round", round: 1, start, attackerPoints: 106, defenderPoints: 0, attackerRounds: 0 });
    expect(by("Blackthorpe Island")).toMatchObject({ phase: "round", round: 2, start: at("2026-12-19T20:00:00Z"), attackerRounds: 0, defenderRounds: 1, attackerPoints: 95, defenderPoints: 157 });
    expect(shortStatus(by("Kakraphoon Island"))).toBe("Round 2 · 1–0");
    expect(by("Kiwara Island").phase).toBe("pending");
  });

  it("keeps the cards up after the start: the same card as the warning, so ✕ keeps it closed", () => {
    const due = dueGroups(live, "Emerald", LIVE_AT, new Set());
    expect(due.map((g) => g.key)).toEqual([`Emerald:${at("2026-12-19T20:00:00Z")}`, `Emerald:${start}`]);
    expect(due[1].blockades.map((b) => b.island)).toEqual(["Bowditch Island", "Caravanserai Island", "Kasidim Island"]);
    expect(headline(due[1], LIVE_AT)).toBe("3 blockades under way");
    expect(dueGroups(live, "Emerald", LIVE_AT, new Set([`Emerald:${start}`])).map((g) => g.key)).toEqual([`Emerald:${at("2026-12-19T20:00:00Z")}`]);
  });

  it("one card: a warning for blockades about to start first, otherwise every blockade being played", () => {
    const g = cardGroup(dueGroups(live, "Emerald", LIVE_AT, new Set()))!;
    expect(g.blockades).toHaveLength(5);
    expect(g.keys).toHaveLength(2);
    expect(headline(g, LIVE_AT)).toBe("5 blockades under way");
    const kiwaraSoon = cardGroup(dueGroups(live, "Emerald", at("2026-12-19T22:26:00Z"), new Set()))!;
    expect(kiwaraSoon.blockades.map((b) => b.island)).toEqual(["Kiwara Island"]);
  });

  it("a warning for blockades about to start keeps the one being played listed under it (Meridian, Dec 20)", () => {
    // The real list Pengybr saved: Stormy Fell in its second round, three more starting together 36 minutes later, one over
    const meridian = parseBlockades(readFileSync(new URL("./fixtures/blockades-meridian-2026-12-20-live-and-soon.json", import.meta.url), "utf8"));
    const now = 1797796800000 - 34 * 60_000; // 1 minute after the warning
    const g = cardGroup(dueGroups(meridian, "Meridian", now, new Set()))!;
    expect(g.blockades.map((b) => b.island)).toEqual(["Drogeo Island", "Lilac Island", "Swampfen Island"]);
    expect(headline(g, now)).toBe("3 blockades: jobbing opens in 4 minutes");
    expect(g.alsoLive!.map((b) => b.island)).toEqual(["Stormy Fell"]);
    expect(shortStatus(g.alsoLive![0])).toBe("Round 2 · 1–0"); // round counted from 0 in the JSON; 1 round won so far
    expect(g.keys).toHaveLength(2); // ✕ closes both
    expect(cardGroup(dueGroups(meridian, "Meridian", now, new Set([g.keys[1]])))!.alsoLive).toBeUndefined();
  });

  it("opened mid-blockade (no warning seen): a first round still finds its start; later ones get their own card", () => {
    const cold = parseBlockades(liveJson, new Map());
    expect(cold.find((b) => b.island === "Kasidim Island")!.start).toBe(start);
    const black = cold.find((b) => b.island === "Blackthorpe Island")!;
    expect(black.start).toBe(0);
    expect(dueGroups(cold, "Emerald", LIVE_AT, new Set()).map((g) => g.key)).toContain("Emerald:live:9146");
    expect(parseBlockades(kasidim({ state: "completed", round: -1 }), new Map())).toEqual([]); // finished ones it never saw
  });

  it("a break keeps the card, with the next round's time", () => {
    const brk = parseBlockades(kasidim({ roundStarted: false, roundTime: start + 95 * 60_000 }, [1, 0], [0, 0]), starts);
    expect(brk[0]).toMatchObject({ phase: "break", start, next: start + 95 * 60_000 });
    expect(shortStatus(brk[0])).toBe("Break · 1–0");
    expect(dueGroups(brk, "Emerald", start + 90 * 60_000, new Set())).toHaveLength(1);
  });

  it("goes away when it's over, showing the winner next to blockades still on", () => {
    const over = parseBlockades(kasidim({ state: "completed", round: -1, roundStarted: false }, [2, 0], [1, 0]), starts);
    expect(over[0]).toMatchObject({ phase: "over" });
    expect(winnerOf(over[0])).toBe("Just Good Business");
    expect(dueGroups(over, "Emerald", start + 3 * 60 * 60_000, new Set())).toEqual([]);
    // two rounds won ends a best-of-3, even before the state changes
    expect(parseBlockades(kasidim({ roundStarted: false }, [2, 0], [0, 0]), starts)[0].phase).toBe("over");
    const both = [...over, { ...over[0], id: 2, island: "Bowditch Island", phase: "round" as const }];
    expect(headline(dueGroups(both, "Emerald", start + 90 * 60_000, new Set())[0], 0)).toBe("1 of 2 blockades still under way");
  });

  it("never stays more than 4 hours after the start", () => {
    expect(dueGroups(parseBlockades(kasidim({}), starts), "Emerald", start + 4 * 60 * 60_000, new Set())).toEqual([]);
  });

  it("reads the list every minute during a round, every 5 in a break (every minute just before the next round)", () => {
    expect(nextCheckIn(LIVE_AT, live)).toBe(60_000);
    const brk = parseBlockades(kasidim({ roundStarted: false, roundTime: start + 95 * 60_000 }), starts);
    expect(nextCheckIn(start + 85 * 60_000, brk)).toBe(5 * 60_000);
    expect(nextCheckIn(start + 93 * 60_000, brk)).toBe(60_000);
    // before the start: wakes up a minute before, then every minute until the list shows it live
    expect(nextCheckIn(start - 20 * 60_000, emerald.filter((b) => b.start === start))).toBe(19 * 60_000);
    expect(nextCheckIn(start - 30_000, emerald)).toBe(60_000);
    expect(nextCheckIn(start + 5 * 60_000, emerald)).toBe(60_000);
  });

  it("never sleeps past a start (beta.2: read 1h40 before Pukru, it waited 2 hours and stayed on 'starting now')", () => {
    const pukru = emerald.filter((b) => b.island === "Pukru Island"); // starts 03:00 UTC
    expect(nextCheckIn(at("2026-12-20T01:20:00Z"), pukru)).toBe(99 * 60_000);
  });

  it("reads the real list from 6 minutes into Pukru: live, and the others over with the winners", () => {
    const later = parseBlockades(readFileSync(new URL("./fixtures/blockades-emerald-2026-12-20-pukru-live.json", import.meta.url), "utf8"), starts);
    const pukru = later.find((b) => b.island === "Pukru Island")!;
    expect(pukru).toMatchObject({ phase: "round", round: 1, attackerPoints: 82, defenderPoints: 9 });
    const kiwara = later.find((b) => b.island === "Kiwara Island")!;
    expect(kiwara.phase).toBe("over");
    expect(winnerOf(kiwara)).toBe("No Strings Attached");
    expect(winnerOf(later.find((b) => b.island === "Kasidim Island")!)).toBe("Just Good Business");
    const at0309 = at("2026-12-20T03:09:39Z");
    const g = cardGroup(dueGroups(later, "Emerald", at0309, new Set()))!;
    expect(g.blockades.map((b) => b.island)).toEqual(["Pukru Island"]);
    expect(headline(g, at0309)).toBe("Blockade under way");
  });
});
