// The saved details of each run (1.8), from log lines worded like the real ones.
import { beforeEach, describe, expect, it } from "vitest";
import { parseLine } from "../src/logparse";
import { PillageTracker } from "../src/pillage";
import { RunBook, pastTime, type RunNotes, type RunRecord } from "../src/run-details";
import { fixLoot, fixSunk, type KrakenRun } from "../src/kraken";

const NOW = new Date(2026, 11, 23, 23, 0, 0).getTime();
let db: Map<string, RunRecord>;
let kept: RunNotes | null;
let book: RunBook;
let tracker: PillageTracker;
const newBook = (saved: RunNotes | null = null) => new RunBook({
  who: () => "pengybr@emerald", me: () => "Pengybr", vessel: () => "Hot Carp", ship: () => "war-brig",
  crew: () => ({ aboard: ["Pengybr", "Blinkbarrel", "Jackabilge"], jobbers: ["Jackabilge"] }),
  put: (r) => void db.set(r.id, r), remove: (id) => void db.delete(id), keep: (n) => { kept = structuredClone(n); },
}, saved);
beforeEach(() => { db = new Map(); kept = null; tracker = new PillageTracker(); book = newBook(); });

/** Reads lines the way main.ts does. */
function read(text: string) {
  for (const line of text.trim().split("\n").map((l) => l.trim())) {
    const e = parseLine(line);
    const before = tracker.pillage, endedBefore = before.ended;
    tracker.line(e);
    if (!e) continue;
    if (e.kind === "bootyDivided" && !endedBefore && tracker.pillage.battles.length) book.pillage(tracker.pillage, 0, pastTime(e.time, NOW), true);
    book.line(e, before, tracker.pillage, NOW);
  }
}
const runs = () => [...db.values()];

const WIN = `
  [20:01:00] You have been intercepted by the Xebec 'Grim Eel'!
  [20:05:00] Grim Eel has grappled Hot Carp. A melee breaks out between the crews!
  [20:06:00] Blinkbarrel swings a devious blow against Brute Jim, jarring some treasure loose!
  [20:08:00] The victors plundered 12,000 pieces of eight and 40 units of goods from the defeated vessel.
  [20:08:00] Ye received 659 pieces of eight as your initial cut of the booty!`;
const DIVIDE = `
  [20:30:00] Tangbarrel is dividing the booty.
  [20:30:20] The booty has been divided!`;

describe("the lines", () => {
  it("reads the cuts, chests and boxes", () => {
    expect(parseLine("[20:30:21] You received 1,234 pieces of eight as your cut of the booty!")).toEqual({ kind: "divisionCut", amount: 1234, time: "20:30:21" });
    expect(parseLine("[20:30:21] The crew opens 12 chests and finds 9 items and 45,000 pieces of eight.  3 chests are set aside for the vessel owner.")).toMatchObject({ opened: 12, items: 9, poe: 45000, aside: 3 });
    expect(parseLine("[20:30:21] The crew opens 1 chest and finds 1 item and 900 pieces of eight.  1 chest is set aside for the vessel owner.")).toMatchObject({ opened: 1, aside: 1 });
    expect(parseLine("[20:30:21] The crew opens 5 chests and finds 2 items and 900 pieces of eight.  No chests are set aside for the vessel owner.")).toMatchObject({ aside: 0 });
    expect(parseLine("[20:30:21] Ye received 800 pieces of eight from Atlantean chests!")).toMatchObject({ kind: "chestPoe", from: "atlantean", amount: 800 });
    expect(parseLine("[20:10:00] Ye have taken aboard 12 ancient lockers!")).toMatchObject({ boxes: { ancient: 12 } });
    expect(parseLine("[20:10:00] Ye have taken aboard 12 fetish jars!")).toMatchObject({ boxes: null });
    expect(parseLine('[20:10:00] Tangbarrel says, "Ye received 800 pieces of eight from Atlantean chests!"')).toMatchObject({ kind: "chat" });
  });
  it("dates a line read late to the last time the clock showed it", () => {
    expect(new Date(pastTime("22:59:00", NOW)).getDate()).toBe(23);
    expect(new Date(pastTime("23:30:00", NOW)).getDate()).toBe(22);
  });
});

describe("a pillage with a hunt's lines in it", () => {
  const WOLVES = `[20:07:50] The mercenaries have taken 28 Wolf Box as their share last round.
    [20:20:00] Ye received 344 pieces of eight from treasure recently hauled aboard!
    [20:25:00] Ye have taken aboard 210 wolf boxes!`;
  const only = () => { expect(runs()).toHaveLength(1); return runs()[0]; };
  it("is saved, wolf boxes, lavish lockers and all, with whose it was", () => {
    read(`${WIN}${WOLVES}${DIVIDE}\n[20:30:21] Ye received 728 pieces of eight from lavish lockers!`);
    expect(only()).toMatchObject({ kind: "pillage", runBy: "Tangbarrel", chestPoe: 728 });
  });
  it("is saved when treasure came aboard before its first battle", () => {
    read(`[20:00:00] Ye received 344 pieces of eight from treasure recently hauled aboard!${WIN}${DIVIDE}`);
    expect(only()).toMatchObject({ kind: "pillage" });
  });
  it("isn't cut in two by \"now Pillaging\" after its first battle on a new ship", () => {
    read(`${WIN}${DIVIDE}`);
    db.clear();
    read(`[21:00:00] Going aboard the Little Ralph...
      [21:18:00] You intercepted the Cutter 'Hairy Mackerel'!
      [21:29:00] The victors plundered 4,675 pieces of eight and 15 units of goods from the defeated vessel.
      [21:29:00] Ye received 468 pieces of eight as your initial cut of the booty!
      [21:50:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.
      [22:29:00] Moonbilge is dividing the booty.
      [22:29:10] The booty has been divided!`);
    expect(only()).toMatchObject({ kind: "pillage", runBy: "Moonbilge", battles: [{ plunder: 4675 }] });
  });
  it("keeps its day and its runner when a later hunt's booty is divided", () => {
    read(`${WIN}${DIVIDE}`);
    const was = structuredClone(only());
    read(`[21:00:00] This vessel is now Exploring the Slime-wreathed Fiend of the Yawning Abyss.
      [22:30:00] Pengybr is dividing the booty.
      [22:30:10] The booty has been divided!`);
    expect(only()).toEqual(was);
  });
  it("left without a division doesn't hide the Atlantis run after it", () => {
    read(`${WIN}
      [20:40:00] Ye accepted the offer to job with 'Some Crew'.
      [20:41:00] Going aboard the Symbiosis...
      [21:00:00] Ye received 900 pieces of eight from treasure recently hauled aboard!
      [21:00:00] The mercenaries have taken 3 Sunken box as their share last round.
      [21:20:00] Astrobilge is dividing the booty.
      [21:20:10] The booty has been divided!`);
    expect(runs().find((r) => r.kind === "atlantis")).toMatchObject({ treasure: 900, segments: 1, runBy: "Astrobilge" });
  });
});

describe("a pillage", () => {
  it("keeps your own cuts, the enemy's ship, who ran it and who was aboard", () => {
    read(`[20:00:00] This vessel is now Pillaging.${WIN}${DIVIDE}
      [20:30:20] You received 700 pieces of eight as your cut of the booty!`);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ kind: "pillage", who: "pengybr@emerald", vessel: "Hot Carp", ship: "war-brig", runBy: "Tangbarrel", divided: true, share: 700, minutes: 30,
      jobbers: ["Jackabilge"], battles: [{ enemy: "Grim Eel", ship: "Xebec", result: "won", plunder: 12000, cut: 659, greedies: { Blinkbarrel: 1 } }] });
    expect(runs()[0].aboard.sort()).toEqual(["Blinkbarrel", "Jackabilge"]);
  });
  it("carries on after a restart, and the next pillage is a new record", () => {
    read(`[20:00:00] This vessel is now Pillaging.${WIN}`);
    book = newBook(kept);
    read(`${DIVIDE}\n[20:31:00] This vessel is now Pillaging.${WIN}${DIVIDE}`);
    expect(runs().map((r) => r.kind === "pillage" && r.battles.map((b) => b.cut))).toEqual([[659], [659]]);
    expect(runs()[0].share).toBeNull();
  });
  it("ended by hand, then divided: one record", () => {
    read(`[20:00:00] This vessel is now Pillaging.${WIN}`);
    tracker.pillage.ended = true;
    book.pillage(tracker.pillage, 0, NOW, false);
    expect(runs()[0]).toMatchObject({ divided: false, runBy: null });
    read(DIVIDE);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ divided: true, runBy: "Tangbarrel" });
  });
  it("left before the division: kept without a runner once the next pillage starts, without the new ship's crew", () => {
    read(`[20:00:00] This vessel is now Pillaging.${WIN}
      [20:10:00] Ye hop on the ferry and are whisked away to Admiral Island.
      [20:15:00] Going aboard the Dizzy Cod...
      [20:16:00] This vessel is now Pillaging.`);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ divided: false, runBy: null, ship: null, aboard: ["Blinkbarrel"], battles: [{ cut: 659 }] });
  });
  it("notes greedy pay sent afterwards, but nothing once History is cleared", () => {
    read(`[20:00:00] This vessel is now Pillaging.${WIN}${DIVIDE}`);
    book.paid(5000);
    expect(runs()[0]).toMatchObject({ paid: 5000 });
    db.clear();
    book.forget();
    read("[20:30:21] You received 700 pieces of eight as your cut of the booty!");
    book.paid(9000);
    expect(runs()).toHaveLength(0);
  });
});

const SEGMENTS = `
  [20:20:00] Ye received 1,500 pieces of eight from treasure recently hauled aboard!
  [20:20:00] The mercenaries have taken 2 Sunken box as their share last round.
  [20:20:01] Yer mercenaries contributed 196 PoE towards restocking.
  [20:32:00] Ye received 500 pieces of eight from treasure recently hauled aboard!`;
const HUNT_END = `
  [21:00:00] Pengybr is dividing the booty.
  [21:00:20] The booty has been divided!`;

describe("an Atlantis run", () => {
  it("keeps totals only, with the citadel's boxes, the mercenaries' share and the chests opened at the end", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}
      [20:40:00] Ye have taken aboard 14 sunken boxes!
      [20:40:00] Ye have taken aboard 3 antediluvian chests!${HUNT_END}
      [21:00:20] The crew opens 12 chests and finds 9 items and 45,000 pieces of eight.  3 chests are set aside for the vessel owner.
      [21:00:20] Ye received 800 pieces of eight from Atlantean chests!
      [21:00:21] You received 2,000 pieces of eight as your cut of the booty!`);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ kind: "atlantis", place: "the Sunken Citadel", segments: 2, treasure: 2000, minutes: 52, runBy: "Pengybr", share: 2000, chestPoe: 800,
      citadel: { sunken: 14, ancient: 0, antediluvian: 3 }, mercenaries: { sunken: 2, ancient: 0, antediluvian: 0 }, chests: { opened: 12, aside: 3 } });
  });
  it("Haunted Seas, Cursed Isles and hunts the log doesn't name aren't kept", () => {
    const seg = "\n[20:20:00] Ye received 1,500 pieces of eight from treasure recently hauled aboard!";
    read(`[20:08:00] This vessel is now Exploring the Fog.${seg}\n[20:40:00] Ye have taken aboard 4 fetish jars!${HUNT_END}\n[21:00:20] Ye received 800 pieces of eight from cursed chests!`);
    read(`[21:08:00] This vessel is now Exploring the Mist.${seg}${HUNT_END}`);
    expect(runs()).toHaveLength(0);
  });
  it("battles on the hunt don't make a pillage", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${WIN}${SEGMENTS}${HUNT_END}`);
    expect(runs().map((r) => r.kind)).toEqual(["atlantis"]);
  });
  it("Undo takes it out; ending it again puts back one, and the next hunt is another", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}`);
    book.atlantis(3, 14000, NOW, NOW - 3_600_000);
    expect(runs()[0]).toMatchObject({ segments: 3, gunnerPay: 14000, minutes: 60, divided: false });
    book.drop("atlantis");
    expect(runs()).toHaveLength(0);
    book.atlantis(3, 14000, NOW);
    read(SEGMENTS.replaceAll("20:", "22:"));
    read(HUNT_END.replaceAll("21:", "22:"));
    expect(runs()).toHaveLength(2);
    expect(runs()[1]).toMatchObject({ segments: 2, treasure: 2000 });
  });
  const LEAVING = "\n[20:50:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.";
  it("leaving sets the ship to Pillaging, then Evading: the booty can still be added, and the division belongs to the run", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}`);
    const id = book.atlantisId();
    book.atlantis(2, 0, NOW); // main.ts ends the hunt at the first of the two lines
    read(`${LEAVING}\n[20:50:05] This vessel is now Evading.`);
    expect(id).toBeTruthy();
    expect(book.atlantisId()).toBe(id);
    read(`[20:55:00] You have been intercepted by the Xebec 'Grim Eel'!`);
    expect(book.atlantisId()).toBe(id); // on the way home
    read(`${HUNT_END}\n[21:00:20] The crew opens 12 chests and finds 9 items and 45,000 pieces of eight.  3 chests are set aside for the vessel owner.`);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ id, runBy: "Pengybr", divided: true, chests: { opened: 12 } });
  });
  it("the last segment's lines can come after the ship has left", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}`);
    const id = book.atlantisId();
    book.atlantis(2, 0, NOW);
    read(`${LEAVING}\n[20:50:05] This vessel is now Evading.\n[20:52:00] Ye received 7 pieces of eight from treasure recently hauled aboard!`);
    expect(book.atlantisId()).toBe(id);
    read(HUNT_END);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ segments: 3, treasure: 2007, divided: true });
  });
  it("a real pillage after the hunt is still its own", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}${LEAVING}${WIN.replaceAll("20:0", "20:5")}`);
    expect(book.atlantisId()).toBeNull();
    read(HUNT_END);
    expect(runs().map((r) => [r.kind, r.divided])).toEqual([["atlantis", false], ["pillage", true]]);
  });
  it("left before the division: kept, without a runner", () => {
    read(`[20:08:00] This vessel is now Exploring the Sunken Citadel.${SEGMENTS}\n[20:50:00] Ye hop on the ferry and are whisked away to Admiral Island.`);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ kind: "atlantis", runBy: null, divided: false, minutes: 24 });
  });
});

describe("a kraken run", () => {
  const entry = (t: number): KrakenRun["entries"][number] => ({ startedAt: t, endedAt: t + 600_000, lair: "the Fiend", ship: "Hot Carp", fix: {}, bombs: 1,
    events: [{ kind: "load", t: t + 1000, pirate: "Blinkbarrel", ship: "Hot Carp", loot: "eggs", n: 1 }] as KrakenRun["entries"][number]["events"] });
  it("keeps who brought what, the entries, and the chests that come after", () => {
    const at = NOW - 3_600_000;
    read("[21:50:00] This vessel is now Exploring the Fiend.\n[22:20:00] Pengybr is dividing the booty.\n[22:20:10] The booty has been divided!");
    book.kraken({ entries: [entry(at), entry(at + 700_000)], lair: "the Fiend", since: 0, over: null }, ["Pengybr"], at + 1_400_000);
    read("[22:20:10] Ye received 800 pieces of eight from kraken chests!");
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ kind: "kraken", lair: "the Fiend", lairMinutes: 20, bombs: 2, runBy: "Pengybr", chestPoe: 800, loot: { Blinkbarrel: { eggs: 2 } } });
    book.drop("kraken");
    expect(runs()).toHaveLength(0);
  });
  it("takes counts corrected after the run", () => {
    const at = NOW - 3_600_000;
    const run: KrakenRun = { entries: [entry(at)], lair: "the Fiend", since: 0, over: { at: at + 700_000, why: "You ended it" } };
    book.kraken(run, ["Pengybr"], at + 700_000);
    fixLoot(run.entries[0], "Elderbilge", "eggs", 1, ["Pengybr"], NOW);
    fixSunk(run.entries[0], 3);
    book.krakenFixed(run, ["Pengybr"]);
    expect(runs()).toHaveLength(1);
    expect(runs()[0]).toMatchObject({ bombs: 3, loot: { Blinkbarrel: { eggs: 1 }, Elderbilge: { eggs: 1 } } });
  });
});
