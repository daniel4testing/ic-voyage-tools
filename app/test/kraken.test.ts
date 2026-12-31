// Kraken Hunt (1.8): counted from the lines seen in two live entries on Dec 19 2026.
import { describe, expect, it } from "vitest";
import { ownerFromLines } from "../src/clientlog";
import {
  BOMB_TEXT, ENTRY_MS, saidText, typeable, GameLogReader, applyKraken, bombView, chatEvents, entryLeft, entryLines, fixLoot, fixSunk, headDown, headsSunk, krakenChat, lairName, lootOf, mineFromTotals, newRun, openEntry,
  parseBreakIn, runLines, runSummary, setBomber, sunkText, tallyEntry, tallyRun, timeOutEntry, type KrakenEvent, type KrakenRun,
} from "../src/kraken";

const DAY = new Date(2026, 11, 19);
const at = (hms: string) => { const [h, m, s] = hms.split(":").map(Number); return new Date(2026, 11, 19, h, m, s).getTime(); };
const g = (hms: string, text: string, ms = "300") => `2026/12/19 ${hms}:${ms} INFO hn.doLog: ${text}`;
const LATER = at("23:00:00");

/** Reads chat lines and game log lines of one or more pirates into a run, as the app does. */
function play(logs: { pirate: string; chat?: string[]; game?: string[] }[], run: KrakenRun = newRun(), ship: string | null = null): KrakenRun {
  const events: KrakenEvent[] = logs.flatMap(({ pirate, chat = [], game = [] }) => {
    const r = new GameLogReader(pirate);
    return [...chatEvents(chat, LATER, pirate), ...game.map((l) => r.read(l)).filter((e): e is KrakenEvent => !!e)];
  });
  for (const e of events.sort((a, b) => a.t - b.t)) applyKraken(run, e, ship);
  return run;
}
const row = (run: KrakenRun, pirate: string, own = ["Pengybr"], now = LATER) => tallyEntry(run.entries.at(-1)!, own, now).rows.find((r) => r.pirate === pirate)?.counts;

const START = "[01:34:00] 7 lifeboats have been removed from yer hold and provided to the crew.";
const END = ["[02:04:29] Imperial Barnacle disengaged from the battle.", "[02:04:29] Elderbilge has come aboard.", "[02:04:30] A displeased kraken dips into the dark depths and disappears."];
const trip = (from: string) => [g(from, "Skirmish did start."), g(from, "Enabling environment mod for skirmish [mod=kraken]"), g(from, "Kraken head added. [monster=12]")];
const dock = (t: string) => g(t, "Skirmish should finish. [executing=true, sinkings=0]");
const pick = (t: string, what = "unit of kraken's ink") => `[${t}] Ye've picked up 1 ${what}. Return to a safe zone to keep this treasure!`;

describe("kraken lines", () => {
  it("reads the chat log's", () => {
    expect(krakenChat("7 lifeboats have been removed from yer hold and provided to the crew.", 1, "Pengybr")).toEqual({ kind: "start", t: 1, boats: 7 });
    expect(krakenChat("1 lifeboat has been removed from yer hold and provided to the crew.", 1, "Pengybr")).toMatchObject({ kind: "start", boats: 1 });
    expect(krakenChat("Elderbilge loaded 1 unit of kraken's ink safely aboard the Imperial Barnacle", 1, "Pengybr")).toEqual({ kind: "load", t: 1, pirate: "Elderbilge", loot: "ink", n: 1, ship: "Imperial Barnacle" });
    expect(krakenChat("Elderbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle.", 1, "Pengybr")).toMatchObject({ loot: "eggs", ship: "Imperial Barnacle" });
    expect(krakenChat("The booty has been divided!", 1, "Pengybr")).toMatchObject({ kind: "over" });
    expect(krakenChat("This vessel is now Evading.", 1, "Pengybr")).toMatchObject({ kind: "over", why: "The ship is now Evading" });
    // Chat can't fake them
    expect(krakenChat('Elderbilge says, "Bob loaded 1 egg safely aboard the X"', 1, "Pengybr")).toBeNull();
  });
  it("sorts the loot", () => {
    expect(["kraken's egg", "cephalo pod", "unit of kraken's ink", "cuttle box", "tentacle locker"].map(lootOf)).toEqual(["eggs", "pods", "ink", "other", "other"]);
  });
  it("knows a lair by its kind of name", () => {
    expect(lairName("the Slime-wreathed Fiend of the Yawning Abyss")).toBe("Slime-wreathed Fiend of the Yawning Abyss");
    expect(lairName("the Immense Destroyer of Neptune's Kingdom")).toBe("Immense Destroyer of Neptune's Kingdom");
    for (const other of ["Atlantis", "the Haunted Seas", "the Cursed Isles"]) expect(lairName(other)).toBeNull();
  });
  it("dates chat lines back from now, over midnight, and leaves out the session before", () => {
    const now = new Date(2026, 11, 20, 0, 10, 0).getTime();
    const e = chatEvents(["====== 2026/12/19 ======", "[23:55:00] 2 lifeboats have been removed from yer hold and provided to the crew.", "[00:05:00] Jo loaded 1 kraken's egg safely aboard the X"], now, "Pengybr");
    expect(e.map((x) => new Date(x.t).getDate())).toEqual([19, 20]);
    expect(chatEvents(["[23:55:00] 2 lifeboats have been removed from yer hold", "====== 2026/12/20 ======", "[00:05:00] hi"], now, "Pengybr")).toEqual([]);
  });
  it("tells whose game log it is from the boat with their name", () => {
    expect(ownerFromLines([g("01:34:05", "Vessel change [ovid=-1, nvid=900]"), g("01:34:05", "Got vessel object [vobj=Pengybr (900, Midnight Aurora, harpoonboat)]"), g("01:34:06", "Got vessel object [vobj=Elderbilge (901, Midnight Aurora, rowboat)]")])).toBe("Pengybr");
    expect(ownerFromLines([g("01:34:05", "Vessel change [ovid=-1, nvid=6713577]"), g("01:34:05", "Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]")])).toBeNull();
  });
});

describe("counting an entry", () => {
  it("counts your pickup when the boat docks, and loses it when you sink", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, pick("01:40:00"), pick("01:51:49")],
      game: [...trip("01:34:10"), dock("01:42:20"), ...trip("01:42:40"), g("01:57:02", "Starting sink animation. [vesselId=900, sinkings=1]"), g("01:57:02", "Player sinking."), g("01:57:04", "Skirmish should finish. [executing=true, sinkings=1]")] }]);
    expect(row(run, "Pengybr")).toMatchObject({ ink: 1 });
    expect(tallyEntry(run.entries[0], ["Pengybr"], LATER).own.Pengybr).toMatchObject({ picked: 2, delivered: 1, boat: [], lostSunk: { ink: 1 }, lostTime: { ink: 0 } });
  });
  it("treasure held when the lair closes is lost, though the trip ends just like a delivery", () => {
    const logs = [{ pirate: "Pengybr", chat: [START, pick("02:04:09"), ...END], game: [...trip("01:34:10"), dock("02:04:29")] }];
    expect(tallyEntry(play(logs).entries[0], ["Pengybr"], LATER).own.Pengybr).toMatchObject({ picked: 1, delivered: 0, lostTime: { ink: 1 } });
    // and it isn't counted for a moment before the end line has been read
    const early = play([{ pirate: "Pengybr", chat: [START, pick("02:04:09")], game: logs[0].game }]);
    expect(tallyEntry(early.entries[0], ["Pengybr"], at("02:04:31")).own.Pengybr).toMatchObject({ delivered: 0, boat: ["ink"] });
  });
  it("another boat sinking in the same turn doesn't undo your delivery", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, pick("01:40:00", "kraken's egg")], game: [...trip("01:34:10"), g("01:42:20", "Skirmish should finish. [executing=true, sinkings=1]")] }]);
    expect(row(run, "Pengybr")).toMatchObject({ eggs: 1 });
  });
  it("a boat holds one treasure and one ink", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, pick("01:40:00", "kraken's egg"), pick("01:40:20")], game: [...trip("01:34:10"), dock("01:42:20")] }]);
    expect(row(run, "Pengybr")).toEqual({ eggs: 1, pods: 0, ink: 1, other: 0 });
  });
  it("without the game log, a pickup is never guessed", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, pick("01:40:00"), pick("01:50:00"), ...END] }]);
    expect(tallyEntry(run.entries[0], ["Pengybr"], LATER).own.Pengybr).toMatchObject({ picked: 2, delivered: 0, unsure: 2, lostTime: { ink: 0 } });
  });
  it("two games: each load once, the missed ones filled in, and yours not twice", () => {
    const load = (t: string, p: string) => `[${t}] ${p} loaded 1 unit of kraken's ink safely aboard the Imperial Barnacle`;
    const run = play([
      { pirate: "Pengybr", chat: [START, pick("01:40:00"), load("01:41:00", "Elderbilge"), load("01:50:00", "Silverbilge"), ...END], game: [...trip("01:34:10"), dock("01:42:20")] },
      { pirate: "Silverbilge", chat: [START.replace("01:34:00", "01:34:01"), load("01:41:01", "Elderbilge"), load("01:42:20", "Pengybr"), load("01:45:00", "Elmbarrel"), pick("01:48:00"), ...END], game: [...trip("01:34:10"), dock("01:50:00")] },
    ]);
    expect(run.entries).toHaveLength(1);
    const t = tallyEntry(run.entries[0], ["Pengybr"], LATER);
    expect(Object.fromEntries(t.rows.map((r) => [r.pirate, r.counts.ink]))).toEqual({ Elderbilge: 1, Elmbarrel: 1, Pengybr: 1, Silverbilge: 1 });
  });
  it("leaves out loads aboard another ship", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, "[01:41:00] Jo loaded 1 kraken's egg safely aboard the Hot Carp"] }], newRun(), "Imperial Barnacle");
    expect(tallyEntry(run.entries[0], ["Pengybr"], LATER).total.eggs).toBe(0);
  });
  it("reading the same lines again changes nothing", () => {
    const logs = [{ pirate: "Pengybr", chat: [START, pick("01:40:00"), "[01:41:00] Jo loaded 1 kraken's egg safely aboard the X", ...END], game: [...trip("01:34:10"), dock("01:42:20")] }];
    const once = play(logs);
    const copy = structuredClone(once);
    expect(play(logs, copy)).toEqual(once);
  });
  it("fixes by hand and from the ship totals", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, "[01:41:00] Jo loaded 1 unit of kraken's ink safely aboard the X"] }]);
    const e = run.entries[0];
    fixLoot(e, "Pengybr", "ink", 2, ["Pengybr"], LATER);
    expect(row(run, "Pengybr")!.ink).toBe(2);
    expect(mineFromTotals(e, "Pengybr", { ink: 5, eggs: 0 }, ["Pengybr"], LATER)).toEqual({ ink: 4, eggs: 0 });
    fixLoot(e, "Pengybr", "ink", -3, ["Pengybr"], LATER);
    expect(row(run, "Pengybr")!.ink).toBe(0);
  });
});

describe("entries and runs", () => {
  it("starts, ends, and starts the next one", () => {
    const run = play([{ pirate: "Pengybr", chat: ["[00:53:00] 5 lifeboats have been removed from yer hold and provided to the crew.", "[01:23:10] A displeased kraken dips into the dark depths and disappears.", START, ...END] }]);
    expect(run.entries.map((e) => [e.startedAt, e.endedAt])).toEqual([[at("00:53:00"), at("01:23:10")], [at("01:34:00"), at("02:04:29")]]);
  });
  it("an entry whose start line was missed runs from the first boat trip, until the line turns up", () => {
    const run = play([{ pirate: "Pengybr", game: trip("01:34:10") }]);
    expect(run.entries[0]).toMatchObject({ approx: true });
    applyKraken(run, { kind: "start", t: at("01:34:00"), boats: 1 });
    expect(run.entries).toHaveLength(1);
    expect(run.entries[0].approx).toBeUndefined();
    expect(run.entries[0].startedAt).toBe(at("01:34:00"));
  });
  it("an entry with no end line is closed by the clock, and a late end line still counts", () => {
    const run = play([{ pirate: "Pengybr", chat: [START] }]);
    expect(timeOutEntry(run, at("02:04:30"))).toBe(false);
    expect(timeOutEntry(run, at("02:06:01"))).toBe(true);
    expect(openEntry(run)).toBeNull();
    expect(run.entries[0].endedAt).toBe(at("01:34:00") + ENTRY_MS);
    applyKraken(run, { kind: "end", t: at("02:04:29") });
    expect(run.entries[0].endedAt).toBe(at("02:04:29"));
  });
  it("lines from a finished run don't start it again", () => {
    const run = newRun(at("02:10:00"));
    play([{ pirate: "Pengybr", chat: [START, ...END], game: trip("01:34:10") }], run);
    expect(run.entries).toEqual([]);
  });
  it("sums a run up in lines the app may type", () => {
    const run = play([{ pirate: "Pengybr", chat: [START, "[01:41:00] Elderbilge loaded 1 kraken's egg safely aboard the X", "[01:43:00] Elderbilge loaded 1 kraken's egg safely aboard the X", "[01:44:00] Jo loaded 1 cephalo pod safely aboard the X", ...END] }]);
    expect(runLines(run, ["Pengybr"], LATER)).toEqual(["Kraken run, 1 entry: 2 eggs, 1 pod, most eggs: Elderbilge with 2, most pods: Jo with 1"]);
    expect(entryLines(run, 0, ["Pengybr"], LATER)).toEqual(["Kraken entry 1: Elderbilge 2 eggs, Jo 1 pod"]);
    expect(runSummary(run, ["Pengybr"], LATER)).toMatchObject({ entries: 1, minutes: 30, topEggs: { pirates: ["Elderbilge"], n: 2 } });
    expect(tallyRun(run, ["Pengybr"], LATER).total).toEqual({ eggs: 2, pods: 1, ink: 0, other: 0 });
    expect(runLines(newRun(), [], LATER)).toEqual(["Kraken run, 0 entries: no treasure"]);
  });
  it("counts how often the kraken was sunk, by whom, and takes a correction", () => {
    const run = newRun(), t0 = at("01:40:00");
    applyKraken(run, { kind: "start", t: t0, boats: 2 });
    const down = (t: number, pirate: string, mine: boolean) => applyKraken(run, { kind: "headdown", t: t0 + t, pirate, mine });
    down(60_000, "Pengybr", true); down(160_000, "Silverbilge", false); down(160_000, "Pengybr", true);
    expect(headsSunk(run.entries[0], ["Pengybr"])).toEqual({ n: 2, by: ["Pengybr"], named: 2, mine: 2 });
    expect(entryLines(run, 0, ["Pengybr"], LATER)).toEqual(["Kraken entry 1: no treasure, kraken sunk 2 times by Pengybr"]);
    fixSunk(run.entries[0], 5);
    expect(headsSunk(run.entries[0], ["Pengybr"]).n).toBe(5);
    down(260_000, "Pengybr", false); // someone else's keg: no name
    expect(headsSunk(run.entries[0], ["Pengybr"])).toEqual({ n: 6, by: ["Pengybr"], named: 2, mine: 2 });
    expect(sunkText({ n: 3, by: ["Pengybr"], named: 2, mine: 2 })).toBe("3 times (2 by Pengybr)");
  });
  it("counts for the bomber you picked, in the next entry too, until your own powder boat hits", () => {
    const run = newRun(), t0 = at("01:00:00");
    applyKraken(run, { kind: "start", t: t0, boats: 2 });
    applyKraken(run, { kind: "headdown", t: t0 + 60_000, pirate: "Pengybr", mine: false });
    setBomber(run.entries[0], "Elderbilge");
    expect(headsSunk(run.entries[0], ["Pengybr"])).toEqual({ n: 1, by: ["Elderbilge"], named: 1, mine: 0 });
    expect(runSummary(run, ["Pengybr"], LATER)).toMatchObject({ bombs: 0, sunk: { n: 1, by: ["Elderbilge"] } });
    applyKraken(run, { kind: "end", t: t0 + ENTRY_MS });
    applyKraken(run, { kind: "start", t: t0 + ENTRY_MS + 240_000, boats: 2 });
    expect(run.entries[1].bomber).toBe("Elderbilge");
    applyKraken(run, { kind: "headdown", t: t0 + ENTRY_MS + 300_000, pirate: "Pengybr", mine: true });
    expect(headsSunk(run.entries[1], ["Pengybr"])).toEqual({ n: 1, by: ["Pengybr"], named: 1, mine: 1 });
    setBomber(run.entries[0], null);
    expect(headsSunk(run.entries[0], ["Pengybr"]).by).toEqual([]);
  });
  // Dec 19 2026: with Pete at the start, the entry ended 30:00 after he was done
  it("waits for Purser Pete at the start of an entry", () => {
    const chat = ["[01:34:32] 4 lifeboats have been removed from yer hold and provided to the crew.", "[01:34:35] The purser is checking a manifest before we engage. Stand by."];
    const during = play([{ pirate: "Pengybr", chat }]).entries[0];
    expect(entryLeft(during, at("01:34:45"))).toBe(ENTRY_MS);
    expect(entryLeft(during, at("01:40:32"))).toBe(24 * 60_000); // his last line never came
    const run = play([{ pirate: "Pengybr", chat: [...chat, "[01:34:49] Manifest checked. Back to it!"] }]);
    expect(entryLeft(run.entries[0], at("02:04:19"))).toBe(30_000);
    expect(timeOutEntry(run, at("02:04:50"))).toBe(false);
    const later = play([{ pirate: "Pengybr", chat: [chat[0], "[01:50:00] The purser is checking a manifest before we engage. Stand by.", "[01:50:14] Manifest checked. Back to it!"] }]);
    expect(later.entries[0].pete).toBeUndefined();
  });
  // Dec 25 2026: once with the lifeboats line, once without it (the start came from the game log a second later)
  it("knows who went out in the boats, treasure or not", () => {
    const left = (t: string) => ["Elderbilge", "Plankabilge", "Zenbilge"].map((p) => `[${t}] ${p} has left the vessel.`);
    const swabbie = "[02:12:00] A swabbie has left the vessel.";
    const first = play([{ pirate: "Pengybr", chat: ["[02:10:00] Bythebilge has left the vessel.", swabbie, START.replace(/^\[[\d:]+\]/, "[02:13:18]"), ...left("02:13:18"), "[02:20:00] Cratechase has left the vessel."] }]);
    expect(first.entries[0].crew).toEqual(["Elderbilge", "Plankabilge", "Zenbilge", "Cratechase"]);
    const second = play([{ pirate: "Pengybr", chat: left("01:00:14"), game: [g("01:00:15", "Enabling environment mod for skirmish [mod=kraken]", "048")] }]);
    expect(second.entries[0]).toMatchObject({ approx: true, crew: ["Elderbilge", "Plankabilge", "Zenbilge"] });
  });
  it("reads the game's counter", () => {
    expect([parseBreakIn("18:40"), parseBreakIn("1840"), parseBreakIn("30:00")]).toEqual([1_120_000, 1_120_000, ENTRY_MS]);
    expect([parseBreakIn("30:01"), parseBreakIn("5:75"), parseBreakIn("soon")]).toEqual([null, null, null]);
  });
});

describe("the bombing count", () => {
  const T = DAY.getTime();
  const s = (n: number) => T + n * 1000;
  it("follows the game's turns", () => {
    const turns = [s(0)];
    const b = headDown(turns, s(6)); // pressed 6 s after the turn that sank the head
    expect(bombView(b, turns, s(8))).toMatchObject({ turn: 1, leftMs: 12_000, synced: true });
    expect(bombView(b, turns, s(21))).toMatchObject({ turn: 1, leftMs: 0 }); // the next turn's line is a moment late
    turns.push(s(20.2));
    expect(bombView(b, turns, s(22))).toMatchObject({ turn: 2, leftMs: 18_200 });
    turns.push(s(40.2), s(60.2), s(80.2));
    expect(bombView(b, turns, s(81))).toMatchObject({ turn: 5, late: false });
    turns.push(s(100.2));
    expect(bombView(b, turns, s(101))).toMatchObject({ turn: 5, late: true, leftMs: 0 });
  });
  it("without the game log, runs from the press", () => {
    const b = headDown([], s(5));
    expect(bombView(b, [], s(10))).toMatchObject({ turn: 1, leftMs: 15_000, synced: false });
    expect(bombView(b, [], s(50))).toMatchObject({ turn: 3, leftMs: 15_000 });
    expect(bombView(b, [], s(106))).toMatchObject({ late: true });
  });
});

// Copied from the game log of a solo bombing run (Dec 22 2026), going in with swabbies
describe("a real bombing run", () => {
  const L = (t: string, text: string) => `2026/12/22 ${t} INFO rp.doLog: ${text}`;
  const LOG = [
    L("22:43:18:843", "Vessel change [ovid=6713577, nvid=5889079]"),
    L("22:43:19:291", "Got vessel object [vobj=Pengybr (5889079, Midnight Aurora, powderboat)]"),
    L("22:43:19:616", "Skirmish did start."),
    L("22:43:19:616", "Enabling environment mod for skirmish [mod=kraken]"),
    L("22:43:19:780", "Kraken head added. [monster=1489352991]"),
    L("22:46:18:456", "Executing skirmish hands..."),
    L("22:46:38:461", "Executing skirmish hands..."),
    L("22:46:45:194", "Starting sink animation. [vesselId=5886908, sinkings=1]"),
    L("22:46:45:429", "Kraken head sinking."),
    ...["22:46:58:501", "22:47:18:520", "22:47:38:463", "22:47:58:480", "22:48:18:349"].map((t) => L(t, "Executing skirmish hands...")),
    L("22:48:18:483", "Kraken head surfacing."),
    L("22:48:28:545", "Player sinking."),
    L("22:48:31:132", "Vessel change [ovid=5889079, nvid=5883380]"),
    L("22:48:31:606", "Got vessel object [vobj=Pengybr (5883380, Midnight Aurora, powderboat)]"),
    L("22:48:31:903", "Enabling environment mod for skirmish [mod=kraken]"),
  ];
  const read = (pirate = "Pengybr", lines = LOG) => { const r = new GameLogReader(pirate); return lines.map((l) => r.read(l)).filter((e): e is KrakenEvent => !!e); };
  const when = (h: number, m: number, s: number) => new Date(2026, 11, 22, h, m, s).getTime();
  it("the clock starts with the first boat, as there's no lifeboats line, and the next boat isn't a new entry", () => {
    const run = newRun();
    for (const e of read()) applyKraken(run, e);
    expect(run.entries).toHaveLength(1);
    expect(run.entries[0].approx).toBe(true);
    expect(Math.abs(run.entries[0].startedAt - when(22, 43, 20))).toBeLessThan(1_000);
    expect(runSummary(run, ["Pengybr"], when(22, 50, 0)).bombs).toBe(1);
  });
  it("the head goes down by the log, and comes back with the fifth turn", () => {
    const events = read();
    const down = events.find((e) => e.kind === "headdown")!, up = events.find((e) => e.kind === "headup")!;
    expect(down).toMatchObject({ mine: true });
    const turns = events.filter((e) => e.kind === "turn").map((e) => e.t);
    const b = headDown(turns, down.t);
    expect(bombView(b, turns, when(22, 46, 50))).toMatchObject({ turn: 1, synced: true });
    expect(bombView(b, turns, when(22, 47, 25))).toMatchObject({ turn: 3 });
    expect(bombView(b, turns, when(22, 48, 10))).toMatchObject({ turn: 5, late: false });
    expect(bombView(b, turns, up.t)).toMatchObject({ late: true });
  });
  it("the tentacles are there from turn 4 and the guards from turn 5 (Dec 25 2026)", () => {
    const G = (t: string, text: string) => `2026/12/25 ${t} INFO rp.doLog: ${text}`;
    const at = (m: number, s: number) => new Date(2026, 11, 25, 1, m, s).getTime();
    // The keg's turn at 01:09:35, then the times "Adding vessel to skirmish view" came: 10 or more tentacles, then the 2 guards
    const played = read("Pengybr", [G("01:00:15:048", "Enabling environment mod for skirmish [mod=kraken]"),
      ...["01:09:35:300", "01:09:55:300", "01:10:15:300", "01:10:35:300", "01:10:55:300"].map((t) => G(t, "Executing skirmish hands..."))])
      .filter((e) => e.kind === "turn").map((e) => e.t);
    const b = headDown(played, at(9, 38));
    expect(bombView(b, played, at(10, 34)).turn).toBe(3); // still none
    expect(bombView(b, played, at(10, 43)).turn).toBe(4);
    expect(bombView(b, played, at(11, 8)).turn).toBe(5);
    expect(BOMB_TEXT.down).toContain("back in 3 turns");
    expect(BOMB_TEXT[4]).toBe("OOZ next!"); // turn 5's moves are played with the head already up
    expect(BOMB_TEXT[5]).toBe("Head up next!");
  });
  it("someone else's kegs count too, also one that lands while your own boat is docked (Dec 25 2026)", () => {
    const G = (t: string, text: string) => `2026/12/25 ${t} INFO rp.doLog: ${text}`;
    const sweep = (t: string, n: number) => Array.from({ length: n }, (_, i) => G(t, `Starting sink animation. [vesselId=${5880000 + i}, sinkings=${i + 1}]`));
    const run = newRun(), r = new GameLogReader("Pengybr");
    const lines = [G("17:43:21:400", "Got vessel object [vobj=Pengybr (5883380, Midnight Aurora, speedboat)]"), G("17:43:21:503", "Enabling environment mod for skirmish [mod=kraken]"),
      G("17:47:18:870", "Kraken head sinking."), ...sweep("17:48:59:523", 12),
      G("17:50:34:900", "Skirmish should finish. [executing=true, sinkings=0]"), ...sweep("17:50:35:589", 9), // docked
      G("17:50:37:049", "Enabling environment mod for skirmish [mod=kraken]"), ...sweep("17:52:19:391", 11), ...sweep("17:55:38:980", 12), ...sweep("17:57:59:000", 5)];
    const downs = lines.map((l) => r.read(l)).filter((e): e is KrakenEvent => !!e).map((e) => (applyKraken(run, e), e)).filter((e) => e.kind === "headdown");
    expect(downs).toHaveLength(5); // one was missed between the last two: still counted. Five boats at once, long after, aren't the head
    expect(downs.every((e) => e.kind === "headdown" && !e.mine)).toBe(true);
    expect(run.entries.at(-1)!.events.filter((e) => e.kind === "headdown")).toHaveLength(5);
  });
  it("a second keg while the head is down starts the five turns over", () => {
    const sinking = (t: string, n: number) => Array.from({ length: n }, (_, i) => L(t, `Starting sink animation. [vesselId=${5880000 + i}, sinkings=${i + 1}]`));
    const turns = (...t: string[]) => t.map((x) => L(x, "Executing skirmish hands..."));
    const lines = [...LOG.slice(0, 4),
      ...turns("22:52:18:476"), ...sinking("22:52:23:966", 10), L("22:52:24:196", "Kraken head sinking."),
      ...turns("22:52:38:518", "22:52:58:511", "22:53:18:460", "22:53:38:469"), ...sinking("22:53:45:283", 1), ...sinking("22:53:45:703", 1), // two tentacles, bombed elsewhere
      ...turns("22:53:58:472"), ...sinking("22:54:03:350", 10),
      ...turns("22:54:18:400", "22:54:38:400", "22:54:58:400", "22:55:18:400", "22:55:38:350"), L("22:55:38:483", "Kraken head surfacing.")];
    const events = read("Pengybr", lines);
    const downs = events.filter((e) => e.kind === "headdown").map((e) => e.t);
    expect(downs.map((t) => Math.floor(t / 1000) * 1000)).toEqual([when(22, 52, 24), when(22, 54, 3)]);
    const played = events.filter((e) => e.kind === "turn").map((e) => e.t);
    expect(bombView(headDown(played, downs[1]), played, when(22, 55, 30))).toMatchObject({ turn: 5, late: false });
    const run = newRun();
    for (const e of events) applyKraken(run, e);
    expect(runSummary(run, ["Pengybr"], when(22, 56, 0)).bombs).toBe(2);
  });
  it("one game open: ink brought home counts, ink held until the lair closes is lost", () => {
    const lines = [...LOG.slice(0, 4),
      L("22:59:38:340", "Skirmish should finish. [executing=true, sinkings=0]"), L("22:59:44:417", "Enabling environment mod for skirmish [mod=kraken]"),
      L("23:05:35:070", "Player sinking."), L("23:05:38:402", "Enabling environment mod for skirmish [mod=kraken]"),
      L("23:13:18:484", "Skirmish should finish. [executing=true, sinkings=0]"), L("23:13:18:758", "Vessel change [ovid=5887886, nvid=6713577]")];
    const chat = ["[22:58:38] Ye've picked up 1 unit of kraken's ink. Return to a safe zone to keep this treasure!",
      "[23:08:18] Ye've picked up 1 unit of kraken's ink. Return to a safe zone to keep this treasure!",
      "[23:13:20] A displeased kraken dips into the dark depths and disappears."];
    const run = newRun(), now = when(23, 20, 0);
    for (const e of [...read("Pengybr", lines), ...chatEvents(chat, now, "Pengybr")].sort((a, b) => a.t - b.t)) applyKraken(run, e);
    expect(run.entries).toHaveLength(1);
    expect(run.entries[0].endedAt).toBe(when(23, 13, 20));
    expect(tallyEntry(run.entries[0], ["Pengybr"], now).own.Pengybr).toMatchObject({ picked: 2, delivered: 1, lostSunk: { ink: 0 }, lostTime: { ink: 1 } });
  });
  it("with two games open it's one bomb, and somebody else's keg isn't yours", () => {
    const run = newRun();
    const other = LOG.map((l) => l.replace("powderboat", "rowboat").replaceAll("Pengybr", "Silverbilge").replace("22:46:45:429", "22:46:45:600"));
    for (const e of [...read("Silverbilge", other), ...read()].sort((a, b) => a.t - b.t)) applyKraken(run, e);
    expect(runSummary(run, ["Pengybr"], when(22, 50, 0)).bombs).toBe(1);
    const watching = newRun();
    for (const e of read("Silverbilge", other)) applyKraken(watching, e);
    expect(runSummary(watching, ["Silverbilge"], when(22, 50, 0)).bombs).toBe(0);
  });
});

describe("the player's own words for the kraken lines", () => {
  it("are said instead of Barney's, with the move filled in", () => {
    expect(saidText(4)).toBe("OOZ next!");
    expect(saidText(4, { 4: "OOZ, everybody out" })).toBe("OOZ, everybody out");
    expect(saidText("move3")).toBe("Down 3! The head goes down on move 3 of this turn.");
    expect(saidText("move3", { move: "Bomb lands on {move}" })).toBe("Bomb lands on 3");
    expect(saidText("sunk", { sunk: " ?? " })).toBe(BOMB_TEXT.sunk);
  });
  it("only have what the native side types, and never another command", () => {
    expect(typeable("Kraken's down?  Olé – go")).toBe("Krakens down Ole - go");
    expect(typeable("/job Someone")).toBe("job Someone");
    expect(typeable("' /pay Someone 5 / /tell x")).toBe("pay Someone 5 tell x");
    expect(typeable("eggs/pods")).toBe("eggs/pods");
    for (const s of ["x".repeat(300), "é".repeat(200), "/ ".repeat(90) + "a"]) expect(typeable(s)).toMatch(/^[A-Za-z0-9 :,.\-()/%!]{1,120}$/);
  });
});
