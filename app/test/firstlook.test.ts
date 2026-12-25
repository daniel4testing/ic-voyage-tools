// What a new person sees from their own log, and the pretend pillage's script (1.8).
import { describe, expect, it } from "vitest";
import { candidates, dayText, firstLook, whoseLog } from "../src/firstlook";
import { parseLine } from "../src/logparse";
import { CAPTAIN, JOBBERS, PracticeRun, SCENES, TROUBLE } from "../src/practice";

const battle = (enemy: string, won: boolean) => `[21:05:00] You intercepted the Sloop '${enemy}'!
[21:06:00] Hot Carp has grappled ${enemy}. A melee breaks out between the crews!
[21:06:30] Seaspray swings a devious blow against Lazy Jack, jarring some treasure loose!
[21:07:00] The victors plundered 6,480 pieces of eight from the defeated vessel.
${won ? "[21:07:01] Ye received 1,215 pieces of eight as your initial cut of the booty!" : "[21:07:01] a\n[21:07:02] b\n[21:07:03] c\n[21:07:04] d"}
`;

describe("the last pillage in a log", () => {
  it("is the newest one with a battle, with its own day", () => {
    const seen = firstLook(`====== 2026/12/9 ======\n[21:00:00] This vessel is now Pillaging.\n${battle("Old One", true)}[22:00:00] The booty has been divided!
====== 2026/12/11 ======\n[21:00:00] Going aboard the Hot Carp...\n[21:01:00] This vessel is now Pillaging.\n${battle("A", true)}${battle("B", false)}[22:00:00] The booty has been divided!
====== 2026/12/12 ======\n[20:00:00] Going aboard the Hot Carp...\n[20:01:00] This vessel is now Pillaging.\n`);
    expect(seen.pillage).toEqual({ day: "2026-12-11", vessel: "Hot Carp", battles: 2, won: 1, lost: 1, greedies: 2, top: [{ pirate: "Seaspray", greedies: 2 }] });
    expect(seen.lastDay).toBe("2026-12-12");
  });
  it("leaves a sea monster hunt's fights out", () => {
    const seen = firstLook(`[21:01:00] This vessel is now Exploring the Tarnished Depths.\n${battle("A", true)}`);
    expect(seen.pillage).toBeNull();
    expect(seen.lines).toBe(6);
  });
  it("copes with an empty log", () => expect(firstLook("")).toEqual({ lines: 0, lastDay: null, pillage: null }));
});

describe("whose log it is", () => {
  it("reads the pirate and ocean from the name", () => {
    expect(whoseLog("C:\\a\\Pengybr_emerald_my_log.txt")).toEqual({ pirate: "Pengybr", ocean: "Emerald" });
    expect(whoseLog("C:/a/some-east_CERULEAN_x")).toEqual({ pirate: "Some-East", ocean: "Cerulean" });
    for (const bad of ["C:\\a\\notes_for_work", "C:\\a\\Pengybr_emerald", "C:\\a\\Peng1_emerald_x", "C:\\a\\"]) expect(whoseLog(bad), bad).toBeNull();
  });
  it("offers each pirate once, with the newest log", () => {
    const f = (path: string) => ({ path, place: "Documents", modified_ms: 1 });
    expect(candidates([f("C:\\Pengybr_emerald_new"), f("C:\\Pengybr_emerald_old"), f("C:\\Pengybr_meridian_x"), f("C:\\x_y_z")]).map((c) => c.path))
      .toEqual(["C:\\Pengybr_emerald_new", "C:\\Pengybr_meridian_x"]);
  });
  it("says the day in words", () => {
    const now = new Date(2026, 11, 25, 9);
    expect(dayText(new Date(2026, 11, 25, 1), now)).toBe("today");
    expect(dayText(new Date(2026, 11, 24, 23), now)).toBe("yesterday");
    expect(dayText(new Date(2025, 11, 24), now)).toContain("2025");
  });
});

describe("the pretend pillage", () => {
  it("has only names too long to be a real pirate's", () => {
    for (const name of [CAPTAIN, TROUBLE, ...JOBBERS]) expect(name.length, name).toBeGreaterThan(12);
  });
  it("is made of lines the app really reads", () => {
    for (const line of SCENES.flatMap((s) => s.lines)) expect(parseLine(`[20:00:00] ${line}`), line).not.toBeNull();
  });
  it("ends with a won battle and the greedies to pay", () => {
    const run = new PracticeRun();
    for (const line of SCENES.flatMap((s) => s.lines)) run.line(line);
    expect(run.warning?.pirate).toBe(TROUBLE);
    expect(run.planked).toBe(true);
    expect(run.pillage.battles.map((b) => b.result)).toEqual(["won"]);
    expect(run.payouts.map((r) => [r.pirate, r.pay])).toEqual([[JOBBERS[0], 10_000], [JOBBERS[1], 5_000]]);
  });
});
