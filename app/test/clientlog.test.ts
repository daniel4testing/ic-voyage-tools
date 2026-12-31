import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clientStateFromLines, ownerFromLines, parseClientLine } from "../src/clientlog";

describe("client log lines", () => {
  it("reads battle turns, puzzles and vessel changes in both old and new formats", () => {
    expect(parseClientLine("2026/12/09 18:42:44:789 INFO hn.doLog: Skirmish did start.\r")).toEqual({ kind: "skirmishStart", time: "18:42:44" });
    expect(parseClientLine("2026/12/09 18:43:26:824 INFO hn.doLog: Executing skirmish hands...")).toMatchObject({ kind: "turnStart" });
    expect(parseClientLine("2026/12/09 18:43:34:271 INFO hn.doLog: Hand execution finished.")).toMatchObject({ kind: "turnEnd" });
    expect(parseClientLine("2026/10/26 02:47:29:066 INFO Vessel change [ovid=5399611, nvid=-1]")).toMatchObject({ kind: "vesselChange", from: 5399611, to: -1 });
    expect(parseClientLine("2026/10/26 04:09:13:055 INFO Entering game gunnery.GunneryObject:799343(Pengybr):0.")).toMatchObject({ kind: "puzzleStart", game: "gunnery", players: ["Pengybr"] });
    expect(parseClientLine("2026/12/09 21:22:28:240 INFO hn.doLog: Entering game data.SwordObject:194050(Pengybr, Breadbarrel, Rob Fightin'):0.")).toMatchObject({ kind: "puzzleStart", game: "sword", players: ["Pengybr", "Breadbarrel", "Rob Fightin'"] });
    expect(parseClientLine("2026/12/09 21:31:00:000 INFO hn.doLog: Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]")).toMatchObject({ kind: "puzzleEnd" });
    expect(parseClientLine("2026/12/09 18:42:25:822 INFO hn.doLog: Unable to compute path from +416+528 to -104+258; warping.")).toBeNull();
  });

  it("follows battles, turns and puzzles", () => {
    const s = clientStateFromLines([
      "2026/12/09 18:42:44:789 INFO hn.doLog: Skirmish did start.",
      "2026/12/09 18:43:26:824 INFO hn.doLog: Executing skirmish hands...",
      "2026/12/09 18:43:34:271 INFO hn.doLog: Hand execution finished.",
      "2026/12/09 18:44:02:853 INFO hn.doLog: Executing skirmish hands...",
      "2026/12/09 18:44:10:000 INFO hn.doLog: Entering game navi.NaviObject:1(Pengybr):0.",
    ]);
    expect(s).toMatchObject({ inBattle: true, turn: 1, turnRunning: true, puzzle: "navi" });
  });

  const dir = "/mnt/user-data/uploads/";
  const files = ["yohoho-o.log", "yohoho_1796852243486.log", "yohoho_1796869765374.log", "yohoho_1796872222434.log"];
  it.skipIf(!existsSync(dir + files[0]))("matches what's in your real client logs", () => {
    const summary = files.map((f) => {
      const lines = readFileSync(dir + f, "utf8").split("\n");
      let turns = 0, battles = 0, puzzles = 0, ends = 0, changes = 0;
      for (const l of lines) {
        const e = parseClientLine(l);
        if (e?.kind === "turnEnd") turns++;
        if (e?.kind === "skirmishStart") battles++;
        if (e?.kind === "puzzleStart") puzzles++;
        if (e?.kind === "puzzleEnd") ends++;
        if (e?.kind === "vesselChange") changes++;
      }
      const raw = (re: RegExp) => lines.filter((l) => re.test(l)).length;
      expect(turns).toBe(raw(/Hand execution finished\./));
      expect(battles).toBe(raw(/Skirmish did start\./));
      expect(puzzles).toBe(raw(/Entering game /));
      expect(changes).toBe(raw(/Vessel change \[/));
      return { f, battles, turns, puzzles, ends, changes, owner: ownerFromLines(lines) };
    });
    console.log(summary);
    expect(summary.some((s) => s.owner === "Pengybr")).toBe(true);
  });
});
