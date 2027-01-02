import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addHit, damageMessage, newDamage, sideView, undoHit } from "../src/damage";
import { SHIPS, shipById, shipFromLogType, shipImageUrl } from "../src/ships";
import { parseLine } from "../src/logparse";
import { DEFAULT_RULES, PillageTracker, computePayouts, greedyBattleLines, greedyTotalLines, type Pillage } from "../src/pillage";
import { fixedPayout, gunnerAmount, segmentsGunned } from "../src/hunt";

const feed = (t: PillageTracker, lines: string[]) => lines.forEach((l) => t.line(parseLine(l)));

describe("pillage tracking", () => {
  it("counts greedies per battle and tells wins from losses", () => {
    const t = new PillageTracker();
    feed(t, [
      "[06:35:11] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.",
      "[16:07:00] You intercepted the Xebec 'Cowardly Lamprey'!",
      "[15:58:35] Hot Carp has grappled Cowardly Lamprey. A melee breaks out between the crews!",
      "[15:59:33] Kelpbarrel executes a masterful strike against Cracked Jude, who drops some treasure in surprise!",
      "[15:59:48] Huggabarrel performs a powerful attack against Fiery Sawyer, and steals some loot in the process!",
      "[16:00:27] Kelpbarrel swings a devious blow against Wild Dagger, jarring some treasure loose!",
      "[16:02:45] The victors plundered 86,727 pieces of eight and 28 units of goods from the defeated vessel.",
      "[16:02:45] Ye received 2065 pieces of eight as your initial cut of the booty!",
      "[18:25:48] You have been intercepted by the Grand Frigate 'Bright Halibut'!",
      "[18:28:53] Bright Halibut has grappled Hot Carp. A melee breaks out between the crews!",
      "[18:30:00] Sonarbilge delivers an overwhelming barrage against Brassy Holly, causing some treasure to fall from their grip!",
      "[18:38:38] The victors plundered 20,849 pieces of eight and 252 units of goods from the defeated vessel.",
      "[18:38:38] The victors reclaim 27 Lavish Lockers that had been stolen during the fight.",
      "[18:43:15] The booty has been divided!",
    ]);
    const [won, lost] = t.pillage.battles;
    expect(won).toMatchObject({ enemy: "Cowardly Lamprey", result: "won", greedies: { Kelpbarrel: 2, Huggabarrel: 1 } });
    expect(lost).toMatchObject({ enemy: "Bright Halibut", result: "lost", greedies: { Sonarbilge: 1 } });
    expect(t.pillage.ended).toBe(true);
  });

  it("calls a plunder without an initial cut a loss even with no reclaim line", () => {
    const t = new PillageTracker();
    feed(t, [
      "[10:00:00] You intercepted the Xebec 'Foo Bar'!",
      "[10:05:00] The victors plundered 100 pieces of eight and no goods from the defeated vessel.",
      "[10:05:01] Someone says, \"oops\"",
      "[10:05:02] x", "[10:05:03] y", "[10:05:04] z",
    ]);
    expect(t.pillage.battles[0].result).toBe("lost");
  });

  it("starts a fresh pillage after the booty is divided", () => {
    const t = new PillageTracker();
    feed(t, [
      "[10:00:00] You intercepted the Xebec 'Foo Bar'!",
      "[10:10:00] The booty has been divided!",
      "[11:00:00] You intercepted the Cutter 'Next One'!",
    ]);
    expect(t.pillage.battles.map((b) => b.enemy)).toEqual(["Next One"]);
    expect(t.pillage.ended).toBe(false);
  });

  it("set to Pillaging, then the booty divided with no battle: back to no pillage (1.6.5)", () => {
    const t = new PillageTracker();
    feed(t, [
      "[00:00:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.",
      "[00:02:00] The booty has been divided!",
    ]);
    expect(t.pillage.startedAt).toBeNull();
    expect(t.pillage.ended).toBe(false);
    expect(t.pillage.battles).toHaveLength(0);
  });

  it("an empty divided pillage saved by an older version shows as no pillage; a real one is kept (1.6.5)", () => {
    const t = new PillageTracker();
    t.loadPillage({ startedAt: "00:00:00", ended: true, endedAt: "00:02:00", battles: [], crew: {} } as never);
    expect(t.pillage.startedAt).toBeNull();
    expect(t.pillage.ended).toBe(false);
    const kept = { startedAt: "19:00:00", ended: true, battles: [{ id: 1, enemy: "Foo Bar", startedAt: "19:05:00", result: "won" as const, melee: true, greedies: { Seaspray: 1 } }], crew: {} };
    t.loadPillage(kept);
    expect(t.pillage).toBe(kept);
  });

  // Uses a real chat log when one is available locally (not stored in the repo).
  const realLog = "/mnt/user-data/uploads/Pengybr_emerald_peng";
  it.skipIf(!existsSync(realLog))("finds every greedy in a real log", () => {
    const t = new PillageTracker();
    let lines = 0;
    let counted = 0;
    for (const l of readFileSync(realLog, "utf8").split("\n")) {
      const e = parseLine(l);
      if (e?.kind === "greedy") lines++;
      const before = t.pillage;
      t.line(e);
      if (t.pillage !== before) counted += Object.values(before.battles).reduce((s, b) => s + Object.values(b.greedies).reduce((a, n) => a + n, 0), 0);
    }
    counted += t.pillage.battles.reduce((s, b) => s + Object.values(b.greedies).reduce((a, n) => a + n, 0), 0);
    expect(lines).toBe(120);
    expect(counted).toBe(120);
  });
});

describe("greedy pay", () => {
  const pillage: Pillage = {
    startedAt: "10:00:00",
    ended: true,
    crew: { Planky: "planked", Gone: "left" },
    battles: [
      { id: 1, enemy: "A", startedAt: "", result: "won", melee: true, greedies: { Alice: 4, Bob: 1, Planky: 3, Gone: 2, Me: 5 } },
      { id: 2, enemy: "B", startedAt: "", result: "lost", melee: true, greedies: { Bob: 3 } },
    ],
  };

  it("pays per greedy in won battles and skips you and planked pirates", () => {
    const rows = computePayouts(pillage, DEFAULT_RULES, "me");
    const by = Object.fromEntries(rows.map((r) => [r.pirate, r]));
    expect(by.Alice.pay).toBe(20000);
    expect(by.Bob).toMatchObject({ greedies: 1, pay: 5000 });
    expect(by.Planky).toMatchObject({ pay: 0, note: "Planked" });
    expect(by.Me).toMatchObject({ pay: 0, note: "You" });
    expect(by.Gone.pay).toBe(10000);
  });

  it("can count all battles, exclude leavers, apply a minimum and a cap", () => {
    const rows = computePayouts(pillage, { ...DEFAULT_RULES, battles: "all", excludeLeft: true, minGreedies: 2, cap: 15000 }, null);
    const by = Object.fromEntries(rows.map((r) => [r.pirate, r]));
    expect(by.Bob).toMatchObject({ greedies: 4, pay: 15000 });
    expect(by.Alice.pay).toBe(15000);
    expect(by.Gone.note).toBe("Left the ship");
  });

  it("never pays above the highest allowed rate or bonus, whatever the saved rules say", () => {
    const rows = computePayouts(pillage, { ...DEFAULT_RULES, rate: 50_000_000, excludePlanked: true, excludeLeft: true }, "Me");
    const by = Object.fromEntries(rows.map((r) => [r.pirate, r]));
    expect(by.Bob.pay).toBe(by.Bob.greedies * 15_000);
    expect(by.Bob.greedies).toBeGreaterThan(0);
  });
});

describe("greedy count posts", () => {
  const p: Pillage = {
    startedAt: "10:00:00", ended: false, crew: {},
    battles: [
      { id: 1, enemy: "A", startedAt: "", result: "won", melee: true, greedies: { Marrowind: 2, Seaspray: 1 } },
      { id: 2, enemy: "B", startedAt: "", result: "won", melee: true, greedies: { Seaspray: 1, Brinehart: 1 } },
    ],
  };

  it("after a battle: only that battle's greedies (1.6.0: the total is a separate button)", () => {
    expect(greedyBattleLines(p.battles[1])).toEqual(["Greedies this battle: Brinehart 1, Seaspray 1"]);
    expect(greedyBattleLines({ ...p.battles[1], greedies: {} })).toEqual(["Greedies this battle: none"]);
  });

  it("the pillage total, on its own, when the officer asks", () => {
    expect(greedyTotalLines(p, "won")).toEqual(["Greedy total: Marrowind 2, Seaspray 2, Brinehart 1"]);
    expect(greedyTotalLines({ ...p, battles: [] }, "won")).toEqual([]);
  });

  it("splits long lists so every line fits in chat", () => {
    const many: Pillage = { ...p, battles: [{ id: 1, enemy: "A", startedAt: "", result: "won", melee: true,
      greedies: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Pirate${"abcdefghijklmnopqrst"[i]}name`, i + 1])) }] };
    const lines = greedyBattleLines(many.battles[0]);
    expect(lines.length).toBeGreaterThan(1);
    // Only the first line has the label; the next ones just carry on with the list, no "(cont.)"
    expect(lines[0].startsWith("Greedies this battle: ")).toBe(true);
    for (const l of lines.slice(1)) { expect(l).toMatch(/^Pirate[a-t]name \d+/); expect(l).not.toContain("cont"); }
    expect(greedyTotalLines(many, "won").slice(1).every((l) => !l.includes("Greedy total") && !l.includes("cont"))).toBe(true);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(120);
      expect(/^[A-Za-z0-9 :,.\-()/%]+$/.test(l)).toBe(true);
    }
    expect(lines.join(" ")).toContain("Pirateaname 1");
  });
});

describe("ship pictures", () => {
  it("has a picture stored in the app for every ship", () => {
    for (const s of SHIPS) expect(shipImageUrl(s), s.name).toContain(`ship-pics/${s.id}.png`);
  });
});

describe("damage counter", () => {
  const battle = (us: string, them: string) => ({ ...newDamage(), ourShip: us, enemyShip: them });

  it("counts max in the other ship's cannonballs", () => {
    const wfVsWf = battle("war-frigate", "war-frigate");
    expect(sideView(wfVsWf, "us").maxAt).toBe(15);
    const sloopVsSloop = battle("sloop", "sloop");
    expect(sideView(sloopVsSloop, "them").maxAt).toBe(6);
    // A war frigate under a xebec's medium guns: 30 / 1.5 = 20 to max.
    expect(sideView(battle("war-frigate", "xebec"), "us").maxAt).toBe(20);
  });

  it("adds shots, two-shot clicks, rocks and rams", () => {
    const d = battle("war-frigate", "war-frigate");
    addHit(d, "them", "shot", 2);
    addHit(d, "them", "shot", 1);
    expect(sideView(d, "them")).toMatchObject({ shotsTaken: 3, percent: 20, maxed: false });
    addHit(d, "them", "ram");   // our ram: 3 small = 1.5 large balls
    addHit(d, "them", "rock");  // war frigate on rocks: 2.5 small = 1.25 large balls
    expect(sideView(d, "them").shotsTaken).toBe(5.75);
  });

  it("marks maxed at the line", () => {
    const d = battle("sloop", "sloop");
    for (let i = 0; i < 3; i++) addHit(d, "us", "shot", 2);
    expect(sideView(d, "us")).toMatchObject({ shotsTaken: 6, maxAt: 6, percent: 100, maxed: true });
  });

  it("undoes the last click of that button only", () => {
    const d = battle("sloop", "sloop");
    addHit(d, "us", "shot", 2); addHit(d, "us", "shot", 1); addHit(d, "us", "rock");
    expect(undoHit(d, "us", "shot", 2)).toBe(true);
    expect(d.events).toEqual([{ side: "us", kind: "shot", count: 1 }, { side: "us", kind: "rock", count: 1 }]);
    expect(undoHit(d, "them", "shot", 1)).toBe(false);
  });

  it("writes a plain score line", () => {
    const d = battle("war-frigate", "xebec");
    addHit(d, "them", "shot", 2); addHit(d, "us", "shot", 1);
    expect(damageMessage(d)).toBe("Damage - us: 1/20 (5%), them: 2/10.5 (19%)");
    expect(/^[A-Za-z0-9 :,.\-()/%]+$/.test(damageMessage(d))).toBe(true);
  });

  it("the short form says only the score, enemy first: damage on them, then on us; max once maxed (1.6.0)", () => {
    const d = battle("sloop", "sloop");
    expect(damageMessage(d, "score")).toBe("0-0");
    addHit(d, "them", "shot", 1); addHit(d, "them", "shot", 1);
    expect(damageMessage(d, "score")).toBe("2-0"); // two hits on the enemy, none on us
    addHit(d, "us", "shot", 2); addHit(d, "us", "shot", 2); addHit(d, "us", "shot", 1);
    expect(damageMessage(d, "score")).toBe("2-5");
    for (let i = 0; i < 3; i++) addHit(d, "them", "shot", 2);
    expect(damageMessage(d, "score")).toBe("max-5");
    addHit(d, "us", "shot", 2);
    expect(damageMessage(d, "score")).toBe("max-max");
  });

  it("recognises ship types from battle lines", () => {
    expect(shipFromLogType("Grand Frigate")?.id).toBe("grand-frigate");
    expect(shipFromLogType("Merchant Brig")?.id).toBe("merchant-brig");
    expect(shipFromLogType("Mystery Boat")).toBeNull();
  });
});

import { applyAction, undoLast } from "../src/damage";
import { defaultShortcutMap, duplicates, fromKeyEvent, normalise, prettyKeys, SHORTCUTS } from "../src/shortcuts";

describe("damage actions shared by both windows and shortcuts", () => {
  it("applies hits, picks and undo-last", () => {
    const d = newDamage();
    applyAction(d, { type: "pick", side: "us", ship: "sloop" });
    applyAction(d, { type: "pick", side: "them", ship: "sloop" });
    applyAction(d, { type: "hit", side: "them", kind: "shot", count: 2 });
    applyAction(d, { type: "hit", side: "us", kind: "rock", count: 1 });
    expect(d.ourShip).toBe("sloop");
    expect(undoLast(d, "them")).toBe(true);
    expect(d.events).toEqual([{ side: "us", kind: "rock", count: 1 }]);
    expect(applyAction(d, { type: "undoLast" })).toBe(true);
    expect(applyAction(d, { type: "undoLast" })).toBe(false);
  });
});

describe("shortcuts", () => {
  const press = (code: string, mods: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) =>
    fromKeyEvent({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

  it("records presses in the library's format", () => {
    expect(press("Digit1", { ctrlKey: true, altKey: true })).toEqual({ ok: true, keys: "Ctrl+Alt+Digit1" });
    expect(press("KeyZ", { altKey: true, shiftKey: true })).toEqual({ ok: true, keys: "Alt+Shift+KeyZ" });
    expect(press("F7")).toEqual({ ok: true, keys: "F7" });
    expect(press("Numpad3")).toEqual({ ok: true, keys: "Numpad3" });
  });

  it("refuses shortcuts that would block normal typing", () => {
    expect(press("KeyA")).toMatchObject({ ok: false });
    expect(press("Digit1", { shiftKey: true })).toMatchObject({ ok: false });
    expect(press("KeyA", { ctrlKey: true, metaKey: true })).toMatchObject({ ok: false });
    expect(press("ControlLeft", { ctrlKey: true })).toEqual({ ok: false, reason: null });
  });

  it("only uses key names the shortcut library knows", () => {
    for (const s of SHORTCUTS) {
      const key = s.defaultKeys.split("+").pop()!;
      expect(/^(Digit[0-9]|Key[A-Z])$/.test(key)).toBe(true);
    }
  });

  it("start with keys of their own, and none that would close the game or type a character on a Brazilian keyboard", () => {
    expect([...duplicates(defaultShortcutMap())]).toEqual([]);
    for (const s of SHORTCUTS) expect(s.defaultKeys).not.toMatch(/F4$|^Ctrl\+Alt\+Key[QWE]$/);
  });

  it("shows keys readably and spots clashes", () => {
    expect(prettyKeys("Ctrl+Alt+Shift+Digit2")).toBe("Ctrl + Alt + Shift + 2");
    expect(normalise("Shift+Ctrl+KeyQ")).toBe("Ctrl+Shift+KeyQ");
    expect([...duplicates({ a: "Ctrl+Alt+Digit1", b: "Alt+Ctrl+Digit1", c: "F5" })].sort()).toEqual(["a", "b"]);
  });
});

import { summarize, summaryLines } from "../src/pillage";

describe("pillage summary", () => {
  it("adds up battles, plunder from wins, greedies and time", () => {
    const t = new PillageTracker();
    feed(t, [
      "[23:30:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.",
      "[23:40:00] You intercepted the Xebec 'Foo Bar'!",
      "[23:45:00] Marrowind swings a devious blow against Wild Dagger, jarring some treasure loose!",
      "[23:45:10] Marrowind swings a devious blow against Wild Dagger, jarring some treasure loose!",
      "[23:46:00] Seaspray swings a devious blow against Wild Dagger, jarring some treasure loose!",
      "[23:50:00] The victors plundered 86,727 pieces of eight and 28 units of goods from the defeated vessel.",
      "[23:50:00] Ye received 2065 pieces of eight as your initial cut of the booty!",
      "[00:10:00] You have been intercepted by the Grand Frigate 'Bright Halibut'!",
      "[00:20:00] The victors plundered 20,849 pieces of eight and 252 units of goods from the defeated vessel.",
      "[00:20:00] The victors reclaim 27 Lavish Lockers that had been stolen during the fight.",
      "[01:12:00] The booty has been divided!",
    ]);
    const s = summarize(t.pillage, { Marrowind: 10000 });
    expect(s).toMatchObject({ battles: 2, won: 1, lost: 1, plunder: 86727, greedies: 3, top: { pirate: "Marrowind", greedies: 2 }, minutes: 102, paid: 10000 });
    const lines = summaryLines(s);
    expect(lines).toEqual([
      "Pillage summary: 2 battles, 1 won, 1 lost in 1h 42m.",
      "Plunder 86,727 PoE, 3 greedies, top greedy: Marrowind (2).",
    ]);
    for (const l of lines) expect(/^[A-Za-z0-9 :,.\-()/%]+$/.test(l) && l.length <= 120).toBe(true);
  });
});

import { aboardNow, crewFromLines, gone } from "../src/crew";

describe("crew panel", () => {
  it("tracks crew and jobbers, leavers and planks, and starts fresh on a new ship", () => {
    const crew = crewFromLines([
      "[19:00:00] Going aboard the Hot Carp...",
      "[19:01:00] Marrowind has come aboard.",
      "[19:02:00] Sickbilge has taken a job with 'Midnight Aurora'.",
      "[19:02:05] Sickbilge has come aboard.",
      "[19:03:00] Tarrybilge has come aboard.",
      "[19:03:30] Tarrybilge has taken a job with 'Midnight Aurora'.",
      "[19:04:00] Grimbilge has come aboard.",
      "[19:04:10] Pengybr forced Grimbilge to walk the plank.",
      "[19:05:00] Marrowind has left the vessel.",
    ]);
    expect(aboardNow(crew).map((m) => `${m.pirate}:${m.role}`)).toEqual(["Sickbilge:jobber", "Tarrybilge:jobber"]);
    expect(gone(crew).map((m) => `${m.pirate}:${m.status}`)).toEqual(["Marrowind:left", "Grimbilge:planked"]);
    expect(crewFromLines(["[19:01:00] Marrowind has come aboard.", "[20:00:00] Going aboard the Misty Roach..."]).members).toEqual({});
  });
});

import { battleGreedies, currentBattle } from "../src/pillage";

describe("top basher bonus and live greedies", () => {
  const battle = (id: number, result: "won" | "lost" | "ongoing", greedies: Record<string, number>) =>
    ({ id, enemy: `E${id}`, startedAt: "", result, melee: true, greedies });
  const pillage = (battles: ReturnType<typeof battle>[]): Pillage => ({ startedAt: "19:00:00", ended: false, crew: {}, battles });
  const rules = { ...DEFAULT_RULES, rate: 1000 };
  const pay = (p: Pillage, r: Partial<typeof DEFAULT_RULES>) =>
    Object.fromEntries(computePayouts(p, { ...rules, ...r }, "Pengybr").map((x) => [x.pirate, x.pay]));

  it("whole pillage: the top greedier gets the bonus on top of greedy pay", () => {
    const p = pillage([battle(1, "won", { Marrowind: 3, Seaspray: 1 }), battle(2, "won", { Seaspray: 1, Marrowind: 1 })]);
    expect(pay(p, { bonusOn: true, bonusAmount: 10000, bonusWhen: "pillage" })).toEqual({ Marrowind: 14000, Seaspray: 2000 });
  });

  it("each battle: the top greedier of every finished, counted battle gets it", () => {
    const p = pillage([battle(1, "won", { Marrowind: 3, Seaspray: 1 }), battle(2, "won", { Seaspray: 2, Marrowind: 1 }), battle(3, "lost", { Seaspray: 5 })]);
    const rows = computePayouts(p, { ...rules, bonusOn: true, bonusAmount: 5000, bonusWhen: "battle" }, null);
    expect(Object.fromEntries(rows.map((r) => [r.pirate, r.pay]))).toEqual({ Marrowind: 9000, Seaspray: 8000 }); // lost battle not counted
    expect(rows.find((r) => r.pirate === "Marrowind")?.bonusFor).toBe("top basher in 1 battle");
  });

  it("ties: everyone tied gets the full bonus, or they share it", () => {
    const p = pillage([battle(1, "won", { Marrowind: 2, Seaspray: 2 })]);
    expect(pay(p, { bonusOn: true, bonusAmount: 10000, bonusTies: "each" })).toEqual({ Marrowind: 12000, Seaspray: 12000 });
    expect(pay(p, { bonusOn: true, bonusAmount: 10000, bonusTies: "split" })).toEqual({ Marrowind: 7000, Seaspray: 7000 });
  });

  it("you (and excluded pirates) never get the bonus; the cap doesn't limit it", () => {
    const p = pillage([battle(1, "won", { Pengybr: 9, Marrowind: 2, Grimbilge: 3 })]);
    p.crew = { Grimbilge: "planked" };
    expect(pay(p, { bonusOn: true, bonusAmount: 10000, cap: 1000 })).toEqual({ Pengybr: 0, Grimbilge: 0, Marrowind: 11000 });
  });

  it("the battle being fought shows live, but only counts once it's won", () => {
    const p = pillage([battle(1, "won", { Marrowind: 1 }), battle(2, "ongoing", { Marrowind: 2, Quillfin: 1 })]);
    const rows = computePayouts(p, rules, null);
    expect(rows.map((r) => [r.pirate, r.greedies, r.live ?? 0, r.pay])).toEqual([["Marrowind", 1, 2, 1000], ["Quillfin", 0, 1, 0]]);
    expect(rows[1].note).toBe("This battle isn't over yet");
    expect(currentBattle(p)?.id).toBe(2);
    expect(battleGreedies(currentBattle(p))).toEqual([{ pirate: "Marrowind", greedies: 2 }, { pirate: "Quillfin", greedies: 1 }]);
    // With "all battles", the battle in progress still waits until it's over
    expect(computePayouts(p, { ...rules, battles: "all" }, null).map((r) => [r.pirate, r.greedies, r.live ?? 0])).toEqual([["Marrowind", 1, 2], ["Quillfin", 0, 1]]);
  });
});

import { DEFAULT_FORWARD, forwardLine, forwardingOn, mentions, parseWords, takeBatch } from "../src/forward";
import { parseLine as parse2 } from "../src/logparse";

describe("forwarding chat to Discord", () => {
  const s = (over: Partial<typeof DEFAULT_FORWARD>) => ({ ...DEFAULT_FORWARD, consent: 1, ...over });
  const line = (l: string, over: Partial<typeof DEFAULT_FORWARD>, self = "Pengybr") => forwardLine(parse2(l)!, s(over), self);

  it("reads chat channels and who attacked whom", () => {
    expect(parse2('[21:00:00] Omnibilge trade chats, "selling 17 pete trinkets 90k"')).toMatchObject({ kind: "chat", channel: "trade", pirate: "Omnibilge", text: "selling 17 pete trinkets 90k" });
    expect(parse2('[21:00:00] Elderbilge officer chats, "spoon"')).toMatchObject({ kind: "chat", channel: "officer" });
    expect(parse2("[22:35:00] You have been intercepted by the Grand Frigate 'Tall Mullet'!")).toMatchObject({ kind: "battleStart", attacked: true });
    expect(parse2("[22:35:00] You intercepted the Xebec 'Greedy Shiner'!")).toMatchObject({ kind: "battleStart", attacked: false });
  });

  it("follows the 'what to send' setting", () => {
    const tell = '[12:00:00] Tangbarrel tells ye, "are you running the 8pm pilly?"';
    const job = "[12:01:00] Quillfin has applied for the posted job.";
    expect(line(tell, { what: "off" })).toBeNull();
    expect(line(tell, { what: "tells" })).toBe('💬 **Tangbarrel** tells ye: are you running the 8pm pilly?');
    expect(line(job, { what: "tells" })).toBeNull();
    expect(line(job, { what: "alerts" })).toBe("📝 **Quillfin** applied for the posted job");
    expect(line("[22:35:00] You have been intercepted by the Grand Frigate 'Tall Mullet'!", { what: "alerts" })).toContain("attacked");
    expect(line("[22:35:00] You intercepted the Xebec 'Greedy Shiner'!", { what: "alerts" })).toBeNull(); // you started it
  });

  it("trade and global chat when ticked; watched words from any channel; never your own lines", () => {
    const trade = '[21:00:00] Omnibilge trade chats, "selling 17 pete trinkets"';
    const glob = '[21:00:00] Napkeel global chats, "anyone up for SMH tonight?"';
    const officer = '[21:00:00] Elderbilge officer chats, "Pengybr can you nav?"';
    expect(line(trade, {})).toBeNull();
    expect(line(trade, { channels: ["trade"] })).toBe("🛒 [trade] **Omnibilge**: selling 17 pete trinkets");
    expect(line(glob, { channels: ["trade"] })).toBeNull();
    expect(line(glob, { words: ["smh"] })).toContain("[global]");
    expect(line(officer, { words: ["pengybr"] })).toContain("[officer]");
    expect(line('[21:00:00] Pengybr global chats, "smh tonight"', { channels: ["global"], words: ["smh"] })).toBeNull();
  });

  it("matches whole words only, any case", () => {
    expect(mentions("Running SMH at 8!", ["smh"])).toBe(true);
    expect(mentions("smhs everywhere", ["smh"])).toBe(false);
    expect(mentions("need a nav (DNav)", ["dnav"])).toBe(true);
    expect(parseWords("SMH, jobbing ;Pengybr, a, smh")).toEqual(["smh", "jobbing", "pengybr"]);
  });

  it("is off until something is chosen, and cuts floods short", () => {
    expect(forwardingOn(DEFAULT_FORWARD)).toBe(false);
    expect(forwardingOn({ ...DEFAULT_FORWARD, words: ["smh"] })).toBe(true);
    const q = Array.from({ length: 50 }, (_, i) => `line ${i}`);
    const batch = takeBatch(q, 20);
    expect(batch).toHaveLength(20);
    expect(batch[19]).toBe("…and 31 more lines (too many to send at once)");
    expect(q).toHaveLength(0);
  });
});

import { migrateForward } from "../src/forward";
describe("all chat channels", () => {
  const f = (l: string, channels: string[]) => forwardLine(parse2(l)!, { ...DEFAULT_FORWARD, consent: 1, channels: channels as never }, "Pengybr");
  it("reads every channel format from real chat logs", () => {
    expect(parse2('[21:00:00] Omnibilge says, "ahoy"')).toMatchObject({ kind: "chat", channel: "say" });
    expect(parse2('[21:00:00] Omnibilge shouts, "selling"')).toMatchObject({ kind: "chat", channel: "shout" });
    expect(parse2('[21:00:00] Omnibilge flag officer chats, "meeting at 9"')).toMatchObject({ kind: "chat", channel: "flagofficer" });
    expect(parse2('[21:00:00] Omnibilge officer chats, "x"')).toMatchObject({ kind: "chat", channel: "officer" });
    expect(parse2('[21:00:00] Omnibilge flag broadcasts, "blockade tonight"')).toMatchObject({ kind: "chat", channel: "flagbroadcast" });
    expect(parse2('[21:00:00] Omnibilge crew chats, "x"')).toMatchObject({ kind: "chat", channel: "crew" });
    expect(parse2('[21:00:00] Omnibilge flag chats, "x"')).toMatchObject({ kind: "chat", channel: "flag" });
  });
  it("sends the channels picked, and only those", () => {
    expect(f('[21:00:00] Omnibilge flag officer chats, "meeting at 9"', ["flagofficer"])).toBe("🏴 [flag officer] **Omnibilge**: meeting at 9");
    expect(f('[21:00:00] Omnibilge officer chats, "x"', ["flagofficer"])).toBeNull(); // officer isn't flag officer
    expect(f('[21:00:00] Omnibilge says, "ahoy"', ["say"])).toBe("🗨️ [says] **Omnibilge**: ahoy");
    expect(f('[21:00:00] Omnibilge flag broadcasts, "blockade tonight"', ["flagbroadcast"])).toContain("[flag broadcast]");
  });
  it("keeps 1.3's trade and global ticks", () => {
    expect(migrateForward({ ...DEFAULT_FORWARD, consent: 5, trade: true, global: true } as never)).toMatchObject({ consent: 5, channels: ["trade", "global"] });
    expect(migrateForward({ consent: null, what: "off", trade: false, global: false, words: [], whenIdle: true, whenPuzzle: false } as never).channels).toEqual([]);
  });
});

import { describeHandoff, makeHandoffCode, mergePaid, readHandoffCode } from "../src/handoff";
import { crewSnapshot, mergeCrew } from "../src/crew";
import type { Pillage as PillageT } from "../src/pillage";
describe("officer hand-off codes", () => {
  const pillage: PillageT = {
    startedAt: "19:05:00", ended: false, crew: { Grimbilge: "planked" },
    battles: [
      { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 3, Seaspray: 1 }, plunder: 86727 },
      { id: 2, enemy: "Thick Bass", startedAt: "19:30:00", result: "ongoing", melee: true, greedies: { Seaspray: 2 } },
    ],
  };
  const handoff = { from: "Pengybr", at: 1797000000000, pillage, paid: { Marrowind: 15000 }, rules: { ...DEFAULT_RULES, bonusOn: true } };

  it("round-trips a pillage, mid-battle included, as a short code", async () => {
    const code = await makeHandoffCode(handoff);
    expect(code.startsWith("IVT1-")).toBe(true);
    expect(code.length).toBeLessThan(600);
    const back = await readHandoffCode(`  ${code.slice(0, 40)}\n${code.slice(40)}  `); // pasted with a line break
    expect(back.pillage).toEqual(pillage);
    expect(back.paid).toEqual({ Marrowind: 15000 });
    expect(back.rules?.bonusOn).toBe(true);
    expect(describeHandoff(back)).toBe("Pengybr's pillage since 19:05: 2 battles, 6 greedies, 1 pirate already paid.");
  });

  it("refuses damaged, cut-off and tampered codes with a clear reason", async () => {
    const code = await makeHandoffCode(handoff);
    await expect(readHandoffCode("hello")).rejects.toThrow("isn't a hand-off code");
    await expect(readHandoffCode(code.slice(0, code.length - 20))).rejects.toThrow("damaged or incomplete");
    const evil = await makeHandoffCode({ ...handoff, pillage: { ...pillage, battles: [{ ...pillage.battles[0], greedies: { "<script>": 5 } }] } } as never);
    await expect(readHandoffCode(evil)).rejects.toThrow("doesn't contain a valid pillage");
    const huge = await makeHandoffCode({ ...handoff, paid: { Marrowind: 5e12 } });
    await expect(readHandoffCode(huge)).rejects.toThrow("doesn't contain a valid pillage");
  });

  it("carries the Crew tab's list (checked like the rest); codes without one still work", async () => {
    const crew = { vessel: "Hot Carp", jobbers: ["Quillfin"], members: {
      Seaspray: { role: "crew" as const, status: "aboard" as const, since: "19:01:00" },
      Quillfin: { role: "jobber" as const, status: "aboard" as const, since: "19:02:00" },
      Grimbilge: { role: "crew" as const, status: "planked" as const, since: "19:03:00" } } };
    const back = await readHandoffCode(await makeHandoffCode({ ...handoff, crew }));
    expect(back.crew).toEqual(crew);
    expect(describeHandoff(back)).toBe("Pengybr's pillage since 19:05: 2 battles, 6 greedies, 1 pirate already paid, 3 pirates on the crew list.");
    expect((await readHandoffCode(await makeHandoffCode(handoff))).crew).toBeUndefined();
    const bad = [
      { ...crew, members: { "<img>": crew.members.Seaspray } },
      { ...crew, members: { Seaspray: { ...crew.members.Seaspray, status: "captain" } } },
      { ...crew, members: { Seaspray: { ...crew.members.Seaspray, since: "<b>" } } },
      { ...crew, jobbers: ["x y"] },
      { ...crew, vessel: "x".repeat(41) },
      "everyone",
    ];
    for (const c of bad) await expect(readHandoffCode(await makeHandoffCode({ ...handoff, crew: c } as never))).rejects.toThrow("doesn't contain a valid pillage");
    const extra = await readHandoffCode(await makeHandoffCode({ ...handoff, crew: { ...crew, members: { Seaspray: { ...crew.members.Seaspray, note: "hi" } } } } as never));
    expect(extra.crew!.members.Seaspray).toEqual(crew.members.Seaspray); // only the checked fields are kept
  });

  it("their crew list fills in pirates we didn't see board; ours wins; another ship's is ignored", () => {
    const mine = { vessel: "Hot Carp", jobbers: [], applicants: {}, members: {
      Seaspray: { pirate: "Seaspray", role: "crew" as const, status: "left" as const, since: "19:31:00", changedAt: "19:40:00" } } };
    const theirs = { vessel: "hot carp", jobbers: ["Quillfin"], members: {
      Seaspray: { role: "crew" as const, status: "aboard" as const, since: "19:01:00" },
      Quillfin: { role: "jobber" as const, status: "aboard" as const, since: "19:02:00" } } };
    const merged = mergeCrew(mine, theirs);
    expect(merged.members.Seaspray.status).toBe("left");
    expect(merged.members.Quillfin).toEqual({ pirate: "Quillfin", role: "jobber", status: "aboard", since: "19:02:00", changedAt: "19:02:00" });
    expect(merged.jobbers).toEqual(["Quillfin"]);
    expect(mergeCrew({ ...mine, vessel: "Thick Bass" }, theirs).members.Quillfin).toBeUndefined();
    expect(crewSnapshot(merged).members.Quillfin).toEqual({ role: "jobber", status: "aboard", since: "19:02:00" });
  });

  it("nobody is paid twice: the larger payment per pirate is kept", () => {
    expect(mergePaid({ Seaspray: 5000 }, { Marrowind: 15000, Seaspray: 2000 })).toEqual({ Seaspray: 5000, Marrowind: 15000 });
  });
});

import { owedOf } from "../src/pillage";
describe("what each pirate is still owed", () => {
  const row = (pirate: string, pay: number) => ({ pirate, greedies: 1, pay, note: "" });
  it("is earnings minus payments, never below zero", () => {
    expect(owedOf(row("Moonbilge", 600), {})).toBe(600);
    expect(owedOf(row("Moonbilge", 600), { Moonbilge: 400 })).toBe(200); // paid after an earlier battle
    expect(owedOf(row("Moonbilge", 600), { Moonbilge: 600 })).toBe(0);
    expect(owedOf(row("Gannetkeel", 0), { Gannetkeel: 200 })).toBe(0); // planked after being paid: nothing more, nothing back
  });
});

import { addHit as addHit2, applyAction as applyAction2, damageTaken as damageTaken2, newDamage as newDamage2, undoHit as undoHit2, undoLast as undoLast2 } from "../src/damage";
describe("a ram hurts both ships", () => {
  const battle = () => ({ ...newDamage2(), ourShip: "sloop", enemyShip: "war-frigate" });
  it("one click counts it on both ships, each taking the other's ram damage", () => {
    const d = battle();
    addHit2(d, "them", "ram");
    expect(d.events).toHaveLength(2);
    expect(damageTaken2(d, "us")).toBe(3); // the frigate's ram hits our sloop hard
    expect(damageTaken2(d, "them")).toBe(0.5); // our sloop's ram barely dents the frigate
    // Clicking it on our side is the same ram
    const d2 = battle();
    addHit2(d2, "us", "ram");
    expect([damageTaken2(d2, "us"), damageTaken2(d2, "them")]).toEqual([3, 0.5]);
  });
  it("undo on either ship takes back the whole ram", () => {
    const d = battle();
    addHit2(d, "them", "shot", 2);
    addHit2(d, "them", "ram");
    addHit2(d, "them", "ram");
    expect(undoHit2(d, "us", "ram")).toBe(true); // undone from the other card
    expect(d.events.filter((e) => e.kind === "ram")).toHaveLength(2); // one ram (two halves) left
    expect(undoLast2(d, "them")).toBe(true);
    expect(d.events.filter((e) => e.kind === "ram")).toHaveLength(0);
    expect(d.events).toEqual([{ side: "them", kind: "shot", count: 2 }]); // the shots are untouched
  });
  it("shortcuts and the enemy window count it the same way; old one-sided rams still undo", () => {
    const d = battle();
    applyAction2(d, { type: "hit", side: "us", kind: "ram", count: 1 });
    expect(d.events).toHaveLength(2);
    const old = { ...battle(), events: [{ side: "us" as const, kind: "ram" as const, count: 1 }] }; // saved by 1.4
    expect(undoLast2(old, "us")).toBe(true);
    expect(old.events).toHaveLength(0);
  });
});

import { summarize as summarize2, summaryLines as summaryLines2 } from "../src/pillage";
describe("the pillage summary counts greedies like the pay rules", () => {
  const p = {
    startedAt: "21:11:34", endedAt: "00:40:00", ended: true, crew: {},
    battles: [
      { id: 1, enemy: "Hot Mummichog", startedAt: "21:20:00", result: "won" as const, melee: true, greedies: { Mollybilge: 12, Starrybilge: 10 }, plunder: 100 },
      { id: 2, enemy: "Jealous Pollack", startedAt: "23:00:00", result: "lost" as const, melee: true, greedies: { Starrybilge: 5, Mollybilge: 0 } },
    ],
  };
  it("won battles only: the same top greedier as the pay list", () => {
    const s = summarize2(p as never, {}, "won");
    expect([s.greedies, s.top]).toEqual([22, { pirate: "Mollybilge", greedies: 12 }]);
    expect(summaryLines2(s)[1]).toBe("Plunder 100 PoE, 22 greedies in won battles, top greedy: Mollybilge (12).");
  });
  it("all battles: everything counts", () => {
    const s = summarize2(p as never, {}, "all");
    expect([s.greedies, s.top]).toEqual([27, { pirate: "Starrybilge", greedies: 15 }]);
    expect(summaryLines2(s)[1]).toBe("Plunder 100 PoE, 27 greedies, top greedy: Starrybilge (15).");
  });
});

import { DEFAULT_MY_LIST, cleanPirate, combine, editableLists, has, upsert, without } from "../src/lists";
describe("personal and shared blocklists", () => {
  const e = (pirate: string, ocean = "Emerald", reason = "x") => ({ pirate, ocean, reason, addedAt: 1 });
  it("cleans pirate names like the game", () => {
    expect(cleanPirate(" saltbilge ")).toBe("Saltbilge");
    expect(cleanPirate("yawnkeel-west")).toBe("Yawnkeel-West");
    expect(cleanPirate("two words")).toBeNull();
    expect(cleanPirate("<script>")).toBeNull();
  });
  it("adds, updates and removes on your own list", () => {
    let list = upsert([], e("Tidewalker"));
    list = upsert(list, e("Saltbilge", "Emerald", "first"));
    list = upsert(list, e("saltbilge", "Emerald", "second")); // same pirate: reason updated
    expect(list.map((x) => [x.pirate, x.reason])).toEqual([["saltbilge", "second"], ["Tidewalker", "x"]]);
    expect(has(list, "SALTBILGE", "Emerald")).toBe(true);
    expect(has(list, "Saltbilge", "Cerulean")).toBe(false); // oceans are separate
    expect(without(list, "Saltbilge", "Emerald").map((x) => x.pirate)).toEqual(["Tidewalker"]);
  });
  it("warns from your list and every joined list that's switched on, naming each list", () => {
    const my = { ...DEFAULT_MY_LIST, entries: [e("Saltbilge", "Emerald", "Mine")] };
    const joined = [
      { id: "a", name: "IC blocklist", owner: "Pengybr", role: "member" as const, showReasons: true, enabled: true, etag: null, entries: [e("Saltbilge", "Emerald", "Theirs"), e("Grimbilge")] },
      { id: "b", name: "Off list", owner: "Ann", role: "editor" as const, showReasons: false, enabled: false, etag: null, entries: [{ pirate: "Quietone", ocean: "Emerald", addedAt: 1 }] },
    ];
    const b = combine(my, joined);
    expect(b.find("Emerald", "saltbilge")).toMatchObject({ reason: "Mine", list: "My list, IC blocklist" });
    expect(b.find("Emerald", "Grimbilge")).toMatchObject({ list: "IC blocklist" });
    expect(b.find("Emerald", "Quietone")).toBeNull(); // switched off
    expect(editableLists(joined).map((l) => l.name)).toEqual(["My list", "Off list"]);
  });
});

import { fixScore, pillageScore } from "../src/pillage";
describe("wins and losses come from the pillage's battles", () => {
  const b = (id: number, result: string) => ({ id, enemy: "Hot Mummichog", startedAt: "", result, melee: false, greedies: {} });
  it("counts each battle once; corrections by hand stay with the pillage", () => {
    const p: any = { startedAt: "21:00:00", ended: false, crew: {}, battles: [b(1, "won"), b(2, "won"), b(3, "lost"), b(4, "ongoing")] };
    expect(pillageScore(p)).toEqual({ wins: 2, losses: 1 });
    fixScore(p, "wins", 1);
    expect(pillageScore(p)).toEqual({ wins: 3, losses: 1 });
    fixScore(p, "losses", -5); // never below 0
    expect(pillageScore(p)).toEqual({ wins: 3, losses: 0 });
    p.battles.push(b(5, "lost")); // a later loss still counts after correcting to 0
    expect(pillageScore(p)).toEqual({ wins: 3, losses: 1 });
    expect(pillageScore({ startedAt: null, ended: false, crew: {}, battles: [] })).toEqual({ wins: 0, losses: 0 }); // a new pillage
  });
});

import { PillageTracker as Tracker2 } from "../src/pillage";
import { parseLine as parse3 } from "../src/logparse";
describe("when a new pillage starts", () => {
  const run = (lines: string[]) => { const t = new Tracker2(); for (const l of lines) t.line(parse3(l)); return t.pillage; };
  const won = ["[19:05:00] You intercepted the Xebec 'Hot Mummichog'!", "[19:06:00] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.", "[19:06:00] Ye received 100 pieces of eight as your initial cut of the booty!"];
  const start = (ship: string) => [`[19:00:00] Going aboard the ${ship}...`, "[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians."];
  it("after the booty is divided (as before)", () => {
    expect(run([...start("Hot Carp"), ...won, "[20:00:00] The booty has been divided!", ...start("Hot Carp")]).battles).toHaveLength(0);
  });
  it("without a division: on another ship, after logging in again, or after a ferry", () => {
    expect(run([...start("Hot Carp"), ...won, ...start("Lunar Mummichog")]).battles).toHaveLength(0);
    expect(run([...start("Hot Carp"), ...won, "====== 2026/12/12 ======", ...start("Hot Carp")]).battles).toHaveLength(0);
    expect(run([...start("Hot Carp"), ...won, "[19:30:00] Ye hop on the ferry and are whisked away to Admiral Island.", ...start("Hot Carp")]).battles).toHaveLength(0);
  });
  it("but re-boarding the same ship mid-pillage carries on", () => {
    const p = run([...start("Hot Carp"), ...won, ...start("Hot Carp")]);
    expect(p.battles).toHaveLength(1);
    expect(p.vessel).toBe("Hot Carp");
  });
});


import { PAY_LIMITS, overLimits, parseRules, withinLimits } from "../src/pillage";
import { MAX_GREEDIES_PER_BATTLE } from "../src/handoff";
describe("security audit fixes (1.5.6)", () => {
  const pillage: PillageT = { startedAt: "19:05:00", ended: false, crew: {}, battles: [{ id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 3 } }] };
  const base = { from: "Pengybr", at: 1797000000000, pillage, paid: {} };

  it("M2: Phil's crafted code: huge rules are read but flagged, and can't be used with normal limits", async () => {
    // His code: 50,000,000 per greedy and a 1,000,000,000,000 bonus
    const evil = await readHandoffCode(await makeHandoffCode({ ...base, rules: { ...DEFAULT_RULES, rate: 50_000_000, bonusOn: true, bonusAmount: 1_000_000_000_000 } }));
    expect(overLimits(evil.rules!, false)).toEqual(["50,000,000 per greedy (limit 5,000)", "a 1,000,000,000,000 bonus (limit 100,000)"]);
    expect(overLimits(evil.rules!, true).length).toBe(2); // even with higher pay on, it's still over
  });

  it("M2: 9,999 greedies for one pirate in a battle is refused", async () => {
    const tooMany = await makeHandoffCode({ ...base, rules: DEFAULT_RULES, pillage: { ...pillage, battles: [{ ...pillage.battles[0], greedies: { Marrowind: 9999 } }] } });
    await expect(readHandoffCode(tooMany)).rejects.toThrow("doesn't contain a valid pillage");
    const ok = await makeHandoffCode({ ...base, rules: DEFAULT_RULES, pillage: { ...pillage, battles: [{ ...pillage.battles[0], greedies: { Marrowind: MAX_GREEDIES_PER_BATTLE } }] } });
    await expect(readHandoffCode(ok)).resolves.toBeTruthy();
  });

  it("M2: rules are checked field by field; odd ones and the old pot mode are dropped, not trusted", async () => {
    expect(parseRules({ ...DEFAULT_RULES, mode: "pot", pot: 100000 })).toBeNull();
    expect(parseRules({ ...DEFAULT_RULES, rate: -5 })).toBeNull();
    expect(parseRules({ ...DEFAULT_RULES, rate: 1.5 })).toBeNull();
    expect(parseRules({ ...DEFAULT_RULES, battles: "some" })).toBeNull();
    expect(parseRules({ ...DEFAULT_RULES, excludePlanked: "yes" })).toBeNull();
    expect(parseRules({ ...DEFAULT_RULES, extra: "ignored" })).toEqual(DEFAULT_RULES);
    expect(parseRules({ ...DEFAULT_RULES, mode: "perGreedy" })).toEqual(DEFAULT_RULES); // codes from 1.5.5 and before
    const weird = await readHandoffCode(await makeHandoffCode({ ...base, rules: { ...DEFAULT_RULES, battles: "some" } as never }));
    expect(weird.rules).toBeNull();
  });

  it("M2: two levels of limits: 5k / 100k normally, 15k / 500k with higher pay on, never more", () => {
    expect(PAY_LIMITS).toEqual({ normal: { rate: 5000, bonus: 100000 }, higher: { rate: 15000, bonus: 500000 } });
    expect(overLimits({ rate: 5000, bonusOn: true, bonusAmount: 100000 }, false)).toEqual([]);
    expect(overLimits({ rate: 5001, bonusOn: false, bonusAmount: 900000 }, false)).toEqual(["5,001 per greedy (limit 5,000)"]); // bonus off: its amount doesn't matter
    expect(overLimits({ rate: 15000, bonusOn: true, bonusAmount: 500000 }, true)).toEqual([]);
    expect(withinLimits({ ...DEFAULT_RULES, rate: 20000, bonusAmount: 900000 }, false)).toMatchObject({ rate: 5000, bonusAmount: 100000 });
    expect(withinLimits({ ...DEFAULT_RULES, rate: 20000, bonusAmount: 900000 }, true)).toMatchObject({ rate: 15000, bonusAmount: 500000 });
  });

  it("M2: the 'allow higher pay' switch is never part of a hand-off code", async () => {
    const code = await makeHandoffCode({ ...base, rules: DEFAULT_RULES, allowHigherPay: true } as never);
    const back = await readHandoffCode(code);
    expect(JSON.stringify(back.rules)).not.toMatch(/allowHigher/);
  });

  it("L2: a tell can't carry a disguised link, bold or a ping to Discord", () => {
    const line = forwardLine({ kind: "tell", pirate: "Evil", text: "[Official IC page](https://evil.example) @everyone **now**", time: "19:00:00" } as never, { ...DEFAULT_FORWARD, what: "alerts" } as never, "Pengybr");
    expect(line).toBe("💬 **Evil** tells ye: \\[Official IC page\\](https://evil.example) @\u200beveryone \\*\\*now\\*\\*");
  });
});

describe("voyage changes (1.5.7)", () => {
  it("any voyage other than a hunt or pillage is a voyage change; hunts and pillages keep their own events", () => {
    expect(parseLine("[15:28:10] This vessel is now Evading.")).toEqual({ kind: "voyageChange", voyage: "Evading", time: "15:28:10" });
    expect(parseLine("[15:28:10] This vessel is now Swabbie Ship Transporting.")?.kind).toBe("voyageChange");
    expect(parseLine("[15:28:10] This vessel is now Exploring the Ink-spewing Fiend of the Salty Abyss.")?.kind).toBe("huntStart");
    expect(parseLine("[15:28:10] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.")?.kind).toBe("pillageStart");
    expect(parseLine("[15:28:10] This vessel has been designated battle ready. Any officer in the crew may now sail her into sinking blockades, flotillas, and sea monster encounters.")).toBeNull();
    // Chat can't fake it
    expect(parseLine('[15:28:10] Astrobilge says, "This vessel is now Evading."')?.kind).not.toBe("voyageChange");
  });
});

describe("gunner pay rules", () => {
  it("typed amounts: commas allowed, at least 1, soft caps per rule", () => {
    expect(gunnerAmount("7,500", "segment", false)).toEqual({ value: 7500, clamped: false });
    expect(gunnerAmount("0", "segment", false)).toBeNull();
    expect(gunnerAmount("abc", "fixed", false)).toBeNull();
    expect(gunnerAmount("500000", "segment", false)).toEqual({ value: 20000, clamped: true });
    expect(gunnerAmount("500000", "fixed", false)).toEqual({ value: 200000, clamped: true });
    expect(gunnerAmount("500000", "fixed", true)).toEqual({ value: 500000, clamped: false });
    expect(gunnerAmount("5000000", "fixed", true)).toEqual({ value: 1000000, clamped: true });
  });
  it("fixed pay goes to gunners with the minimum segments", () => {
    const log = [{ gunners: ["Frothkeel", "Ohfrogkeel"] }, { gunners: ["Frothkeel", "frothkeel"] }, { gunners: ["Frothkeel", "Late"] }, {}];
    expect(segmentsGunned(log)).toEqual([{ pirate: "Frothkeel", segments: 3 }, { pirate: "Late", segments: 1 }, { pirate: "Ohfrogkeel", segments: 1 }]);
    const r = fixedPayout(log, 2);
    expect(r.paid.map((g) => g.pirate)).toEqual(["Frothkeel"]);
    expect(r.short.map((g) => g.pirate)).toEqual(["Late", "Ohfrogkeel"]);
    expect(fixedPayout(log, 0).min).toBe(1);
  });
});

describe("crew list across leaving and boarding (1.5.9)", () => {
  const at = (s: string) => `[20:00:${s}] `;
  it("going back aboard the same ship carries on; another ship or a ferry starts over; a log-in keeps it", async () => {
    const { crewFromLines, aboardNow, nextCrew } = await import("../src/crew");
    let crew = crewFromLines([at("00") + "Going aboard the Misty Roach...", at("01") + "Frothkeel has come aboard.", at("02") + "Ohfrogkeel has come aboard."]);
    expect(aboardNow(crew).map((m) => m.pirate)).toEqual(["Frothkeel", "Ohfrogkeel"]);
    expect(crew.vessel).toBe("Misty Roach");
    const back = nextCrew({ ...crew, leftAt: 1 }, parseLine(at("10") + "Going aboard the Misty Roach...")!);
    expect(aboardNow(back)).toHaveLength(2);
    expect(back.leftAt).toBeUndefined();
    expect(aboardNow(nextCrew(crew, { kind: "session", time: "" }))).toHaveLength(2);
    expect(aboardNow(nextCrew(crew, parseLine(at("20") + "Going aboard the Lunar Mummichog...")!))).toHaveLength(0);
    expect(aboardNow(nextCrew(crew, parseLine(at("30") + "Ye hop on the ferry and are whisked away to Admiral Island.")!))).toHaveLength(0);
  });

  it("a jobber taking the job keeps the ship, so stepping off and back on still carries on (1.6.5)", async () => {
    const { crewFromLines, aboardNow, nextCrew } = await import("../src/crew");
    let crew = crewFromLines([at("00") + "Going aboard the Misty Roach...", at("01") + "Frothkeel has come aboard.",
      at("02") + "Quillfin has applied for the posted job.", at("03") + "Seaspray has taken a job with 'Imperial Coalition'."]);
    expect(crew.vessel).toBe("Misty Roach");
    expect(crew.applicants).toHaveProperty("Quillfin");
    expect(crew.jobbers).toEqual(["Seaspray"]);
    crew = nextCrew({ ...crew, leftAt: 1 }, parseLine(at("04") + "Ohfrogkeel has taken a job with 'Imperial Coalition'.")!);
    expect(crew.leftAt).toBe(1);
    const back = nextCrew(crew, parseLine(at("10") + "Going aboard the Misty Roach...")!);
    expect(aboardNow(back).map((m) => m.pirate)).toEqual(["Frothkeel"]);
  });
});
