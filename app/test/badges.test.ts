import { existsSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BADGES, EVERY, badge, badgeName, cardFile, inOrder, levelOf, medalFile } from "../../worker/src/badges";
import { newBadges } from "../src/badge-card";
import { countBadges } from "../src/badge-count";
import { gameBadges } from "../src/game-badges";
import type { RunRecord } from "../src/run-details";
import type { RunEdit } from "../src/run-edits";

const DAY = 86_400_000, AT = new Date(2026, 11, 14, 12).getTime(); // a Monday
const loot = (ink: number) => ({ eggs: 0, pods: 0, ink, other: 0 });
const run = (id: string, kind: string, at: number, more: object = {}) => ({ id, v: 1, who: "pengybr@emerald", kind, endedAt: AT + at * DAY, runBy: "Pengybr", aboard: [], share: 0, battles: [], loot: {}, bombs: 0, ...more }) as unknown as RunRecord;
const b = (...results: string[]) => results.map((result) => ({ result, cut: result === "won" ? 1000 : null }));

describe("counting for badges", () => {
  it("counts the runs you led, a winning streak over several pillages, and your best ones", () => {
    const n = countBadges([
      run("b", "pillage", 1, { battles: b("won", "won", "lost", "won"), share: 500, aboard: ["Marrowind", "Sickbilge"] }),
      run("a", "pillage", 0, { battles: b("lost", "won", "won"), aboard: ["marrowind", "Pengybr"] }), // earlier, though it's listed later
      run("empty", "pillage", 2),
      run("job", "pillage", 3, { runBy: "Tangbarrel", battles: b(...Array(30).fill("won")), share: 9e6, aboard: ["Other"] }),
      run("left", "pillage", 3, { runBy: null, battles: b("won") }),
    ], []);
    expect(n).toMatchObject({ helm: 2, more: 3, dry: 4, pockets: 3500, company: 2, old: 2, help: 1, deep: 0, ink: 0 });
  });
  it("counts weeks in a row by the player's own weeks", () => {
    const at = (...days: number[]) => countBadges(days.map((d, i) => run(String(i), "atlantis", d)), []).watch;
    expect(at(0, 6)).toBe(1); // Monday and Sunday
    expect(at(6, 7)).toBe(2); // Sunday and Monday
    expect(at(0, 7, 14, 28, 35)).toBe(3);
    expect(at()).toBe(0);
  });
  it("counts the crew's ink in a run you led, and the heads you bombed on anybody's", () => {
    const n = countBadges([run("k", "kraken", 0, { loot: { Pengybr: loot(40), Sickbilge: loot(70) }, bombs: 2 }), run("j", "kraken", 1, { runBy: "Tangbarrel", loot: { Tangbarrel: loot(900) }, bombs: 3 }), run("d", "atlantis", 2)], []);
    expect(n).toMatchObject({ ink: 110, lights: 5, deep: 1, help: 1 });
  });
  it("leaves out hidden and deleted runs, and takes no notice of corrections by hand", () => {
    const runs = ["a", "b", "c", "d"].map((id, i) => run(id, "pillage", i, { battles: b("won") }));
    const edit = (id: string, more: object) => ({ id, who: "pengybr@emerald", ...more }) as RunEdit;
    const n = countBadges([...runs, run("x", "pillage", 5, { runBy: null, battles: b("won") })], [edit("a", { hidden: true }), edit("b", { deletedAt: 1 }), edit("c", { set: { share: 9e6, "b.0.cut": 9e6 } }), edit("x", { runBy: "Pengybr" })]);
    expect(n).toMatchObject({ helm: 2, pockets: 1000 });
  });
});

describe("the badges", () => {
  it("have rising levels, a medal and a picture for links each", () => {
    expect(BADGES).toHaveLength(17);
    for (const { steps, id } of BADGES) { expect([1, 3], id).toContain(steps.length); expect([...steps].sort((x, y) => x - y)).toEqual(steps); }
    for (const e of EVERY) for (const f of [`img/pirate/${medalFile(e.badge, e.level)}`, `img/badge/${cardFile(e.badge, e.level)}`]) expect(existsSync(new URL(`../../worker/help-site/${f}`, import.meta.url)), f).toBe(true);
  });
  it("say their level, and show the highest first", () => {
    const ink = badge("ink")!;
    expect([49, 50, 199, 200].map((n) => levelOf(ink, n))).toEqual([0, 1, 2, 3]);
    expect(badgeName(ink, 2)).toBe("Inky Fingers, silver");
    expect(badgeName(badge("first")!, 1)).toBe("First Barnacles");
    expect(inOrder([{ id: "helm", n: 10 }, { id: "ink", n: 200 }, { id: "dry", n: 9 }, { id: "x", n: 9 }, { id: "first", n: 1 }]).map((e) => e.badge.id)).toEqual(["first", "ink", "helm"]);
  });
  it("Barney keeps his own drawing in the medal", () => {
    const site = (f: string) => readFileSync(new URL(`../../worker/help-site/img/pirate/${f}`, import.meta.url), "utf8"), cheer = site("cheer.svg");
    expect(site("badge-first-1.svg")).toContain(cheer.slice(cheer.indexOf(">") + 1));
  });
  it("only a level that wasn't seen yet is news", () => {
    expect(newBadges({ ink: 120, helm: 12, dry: 3 }, {}).map((e) => e.id)).toEqual(["helm", "ink"]);
    expect(newBadges({ ink: 120, helm: 12 }, { ink: 1, helm: 1 })).toEqual([{ id: "ink", n: 120 }]);
    expect(newBadges({ ink: 60 }, { ink: 2 })).toEqual([]);
  });
});

describe("Barney's waiting game", () => {
  const with_ = (o: Record<string, string>) => vi.stubGlobal("localStorage", { getItem: (k: string) => o[k] ?? null });
  afterEach(() => vi.unstubAllGlobals());
  it("counts the best score and each ending found", () => {
    with_({ "barney-wait-best": "1623", "barney-wait-found": '["atlantis","haunted","elsewhere","toString"]' });
    expect(gameBadges()).toEqual({ wait: 1623, glitter: 1, keep: 0, boo: 1, shh: 0 });
  });
  it("counts nothing for somebody who never played, or when it can't be read", () => {
    const none = { wait: 0, glitter: 0, keep: 0, boo: 0, shh: 0 };
    with_({}); expect(gameBadges()).toEqual(none);
    with_({ "barney-wait-best": "-5", "barney-wait-found": "{" }); expect(gameBadges()).toEqual(none);
  });
  it("knows every ending the game has", () => {
    const game = readFileSync(new URL("../../docs/site/wait/game.js", import.meta.url), "utf8"), ends = [...game.slice(game.indexOf("const ENDS"), game.indexOf("const STRETCH")).matchAll(/^    (\w+): \{ name/gm)].map((m) => m[1]);
    with_({ "barney-wait-found": JSON.stringify(ends) });
    expect(ends).toHaveLength(4);
    expect(gameBadges()).toMatchObject({ glitter: 1, keep: 1, boo: 1, shh: 1 });
  });
});
