import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { damageMessage, newDamage, shotsLeft, totals } from "../src/damage";
import { shipById, shipFromLogType } from "../src/ships";
import { parseLine } from "../src/logparse";
import { DEFAULT_RULES, PillageTracker, computePayouts, type Pillage } from "../src/pillage";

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

describe("damage counter", () => {
  it("uses each ship's cannon size, ram and rock damage", () => {
    const d = { ...newDamage(), ourShip: "war-frigate", enemyShip: "xebec" };
    d.events.push("shotUs", "shotUs", "shotThem", "ram", "rockThem");
    const t = totals(d);
    // We take two medium balls (1.5 each) plus the xebec's ram (2.5).
    expect(t.us.damage).toBe(5.5);
    // They take one large ball (2) plus our ram (3) plus their own rock damage (1.75).
    expect(t.them.damage).toBe(6.75);
  });

  it("counts shots left to max and to sink", () => {
    const xebec = shipById("xebec")!;
    const wf = shipById("war-frigate")!;
    expect(shotsLeft(xebec, wf, 0, "maxSf")).toBe(11); // 21 / 2, rounded up
    expect(shotsLeft(xebec, wf, 20, "maxSf")).toBe(1);
    expect(shotsLeft(xebec, wf, 22, "maxSf")).toBe(0);
    expect(shotsLeft(wf, xebec, 0, "full")).toBe(34); // 50 / 1.5, rounded up
  });

  it("recalculates when a ship is changed after the fact, and undoes exactly", () => {
    const d = { ...newDamage(), ourShip: "sloop", enemyShip: "sloop" };
    d.events.push("shotUs", "shotUs");
    expect(totals(d).us.damage).toBe(2);
    d.enemyShip = "war-frigate";
    expect(totals(d).us.damage).toBe(4);
    d.events.pop();
    expect(totals(d).us.damage).toBe(2);
  });

  it("writes a plain vessel chat message", () => {
    const d = { ...newDamage(), ourShip: "war-frigate", enemyShip: "xebec" };
    d.events.push("shotThem", "shotThem", "shotThem", "shotUs");
    expect(damageMessage(d)).toBe("Damage - us: 5% of max (19 shots to max), them: 29% of max (8 shots to max)");
    expect(/^[A-Za-z0-9 :,.\-()/%]+$/.test(damageMessage(d))).toBe(true);
  });

  it("recognises ship types from battle lines", () => {
    expect(shipFromLogType("Grand Frigate")?.id).toBe("grand-frigate");
    expect(shipFromLogType("Merchant Brig")?.id).toBe("merchant-brig");
    expect(shipFromLogType("Mystery Boat")).toBeNull();
  });
});
