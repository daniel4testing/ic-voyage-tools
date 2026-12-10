import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addHit, damageMessage, newDamage, sideView, undoHit } from "../src/damage";
import { shipById, shipFromLogType, shipImageUrl } from "../src/ships";
import { parseLine } from "../src/logparse";
import { DEFAULT_RULES, PillageTracker, computePayouts, greedyCountLines, type Pillage } from "../src/pillage";

const feed = (t: PillageTracker, lines: string[]) => lines.forEach((l) => t.line(parseLine(l)));

describe("pillage tracking", () => {
  it("counts greedies per battle and tells wins from losses", () => {
    const t = new PillageTracker();
    feed(t, [
      "[06:35:11] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.",
      "[16:07:00] You intercepted the Xebec 'Cowardly Lamprey'!",
      "[15:58:35] Hot Carp has grappled Cowardly Lamprey. A melee breaks out between the crews!",
      "[15:59:33] Kenbache executes a masterful strike against Cracked Jude, who drops some treasure in surprise!",
      "[15:59:48] Hugoboss performs a powerful attack against Fiery Sawyer, and steals some loot in the process!",
      "[16:00:27] Kenbache swings a devious blow against Wild Dagger, jarring some treasure loose!",
      "[16:02:45] The victors plundered 86,727 pieces of eight and 28 units of goods from the defeated vessel.",
      "[16:02:45] Ye received 2065 pieces of eight as your initial cut of the booty!",
      "[18:25:48] You have been intercepted by the Grand Frigate 'Bright Halibut'!",
      "[18:28:53] Bright Halibut has grappled Hot Carp. A melee breaks out between the crews!",
      "[18:30:00] Sonatar delivers an overwhelming barrage against Brassy Holly, causing some treasure to fall from their grip!",
      "[18:38:38] The victors plundered 20,849 pieces of eight and 252 units of goods from the defeated vessel.",
      "[18:38:38] The victors reclaim 27 Lavish Lockers that had been stolen during the fight.",
      "[18:43:15] The booty has been divided!",
    ]);
    const [won, lost] = t.pillage.battles;
    expect(won).toMatchObject({ enemy: "Cowardly Lamprey", result: "won", greedies: { Kenbache: 2, Hugoboss: 1 } });
    expect(lost).toMatchObject({ enemy: "Bright Halibut", result: "lost", greedies: { Sonatar: 1 } });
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

  it("shares a pot by greedies", () => {
    const rows = computePayouts(pillage, { ...DEFAULT_RULES, mode: "pot", pot: 100000, excludePlanked: true, excludeLeft: true }, "Me");
    const by = Object.fromEntries(rows.map((r) => [r.pirate, r]));
    expect(by.Alice.pay).toBe(80000);
    expect(by.Bob.pay).toBe(20000);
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

  it("lists this battle, then the pillage total", () => {
    expect(greedyCountLines(p, p.battles[1], "won")).toEqual([
      "Greedies this battle: Brinehart 1, Seaspray 1",
      "Greedy total: Marrowind 2, Seaspray 2, Brinehart 1",
    ]);
  });

  it("splits long lists so every line fits in chat", () => {
    const many: Pillage = { ...p, battles: [{ id: 1, enemy: "A", startedAt: "", result: "won", melee: true,
      greedies: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Pirate${"abcdefghijklmnopqrst"[i]}name`, i + 1])) }] };
    const lines = greedyCountLines(many, many.battles[0], "won");
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) {
      expect(l.length).toBeLessThanOrEqual(120);
      expect(/^[A-Za-z0-9 :,.\-()/%]+$/.test(l)).toBe(true);
    }
    expect(lines.join(" ")).toContain("Pirateaname 1");
  });
});

describe("ship pictures", () => {
  it("points at the ship's dock image on YPPedia", () => {
    expect(shipImageUrl(shipById("war-frigate")!, 160)).toBe("https://yppedia.puzzlepirates.com/Special:FilePath/War_frigate_dock.png?width=160");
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

  it("recognises ship types from battle lines", () => {
    expect(shipFromLogType("Grand Frigate")?.id).toBe("grand-frigate");
    expect(shipFromLogType("Merchant Brig")?.id).toBe("merchant-brig");
    expect(shipFromLogType("Mystery Boat")).toBeNull();
  });
});

import { applyAction, undoLast } from "../src/damage";
import { duplicates, fromKeyEvent, normalise, prettyKeys, SHORTCUTS } from "../src/shortcuts";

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
      "[19:02:00] Sicksf has taken a job with 'Midnight Aurora'.",
      "[19:02:05] Sicksf has come aboard.",
      "[19:03:00] Tbarry has come aboard.",
      "[19:03:30] Tbarry has taken a job with 'Midnight Aurora'.",
      "[19:04:00] Grimwake has come aboard.",
      "[19:04:10] Pengybr forced Grimwake to walk the plank.",
      "[19:05:00] Marrowind has left the vessel.",
    ]);
    expect(aboardNow(crew).map((m) => `${m.pirate}:${m.role}`)).toEqual(["Sicksf:jobber", "Tbarry:jobber"]);
    expect(gone(crew).map((m) => `${m.pirate}:${m.status}`)).toEqual(["Marrowind:left", "Grimwake:planked"]);
    expect(crewFromLines(["[19:01:00] Marrowind has come aboard.", "[20:00:00] Going aboard the Misty Roach..."]).members).toEqual({});
  });
});
