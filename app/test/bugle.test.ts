// 1.8: The Barnacle Bugle: the facts it's written from, and the line with its link. Every pirate here is made up.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanFacts } from "../../worker/src/bugle-facts";
import { BUGLE_MAX, BUGLE_PAGE, BUGLE_TEXT, atlantisFacts, bugleLine, bugleText, pillageFacts, plainText, type BugleFrom } from "../src/bugle";
import { parseLine } from "../src/logparse";
import { PillageTracker } from "../src/pillage";
import { RunBook } from "../src/run-details";

function play(lines: string[]) {
  const tracker = new PillageTracker();
  const book = new RunBook({ who: () => "captainpretend@emerald", me: () => "Captainpretend", ship: () => null, vessel: () => "Soggy Biscuit", crew: () => ({ aboard: [], jobbers: [] }), put() {}, remove() {}, keep() {} });
  const day = new Date(), at = (t: string) => { const d = new Date(day); d.setHours(...(t.split(":").map(Number) as [number, number, number]), 0); return d.getTime(); };
  let now = day.getTime();
  for (const l of lines) { const e = parseLine(l), before = tracker.pillage; if (!e) throw new Error(`not read: ${l}`); now = at(l.slice(1, 9)); tracker.line(e); book.line(e, before, tracker.pillage, now); }
  const from: BugleFrom = { me: "Captainpretend", ocean: "Emerald", vessel: "Soggy Biscuit", aboard: ["Pretendpolly", "Bogusbea"], notes: book.notes, now, runs: [] };
  return { tracker, book, from };
}
const win = (t: string, name: string, cut: number) => [`[${t}:00] You intercepted the War Brig '${name}'!`, `[${t}:20] Pretendpolly swings a devious blow against Brigand One, jarring some treasure loose!`, `[${t}:40] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.`, `[${t}:40] Ye received ${cut} pieces of eight as your initial cut of the booty!`];

describe("the facts", () => {
  it("come from the chat log: battles, cuts, expeditions, who sailed", () => {
    const { tracker, from } = play([
      "[20:00:00] Going aboard the Soggy Biscuit...", "[20:00:05] This vessel is now Pillaging, Average Brigands.",
      ...win("20:05", "Grim Haddock", 1200), "[20:09:00] The split belly of a long lost ship spills its treasure into the sea below.", "[20:12:00] There's nothin' left to this wreck but wreckage. Off we go.",
      "[20:15:00] You intercepted the Grand Frigate 'Royal Eel'!", "[20:15:01] Sacre bleu! You're in the presence of royalty! Admiral Finius approaches!", "[20:19:00] The victors plundered 90,000 pieces of eight from the defeated vessel.", "[20:19:00] Ye received 2,400 pieces of eight as your initial cut of the booty!",
      "[20:25:00] Bogusbea forced Rottenrob to walk the plank.", "[20:30:00] There be no rum left on this vessel! The crew starts to grumble.",
    ]);
    const { facts } = pillageFacts(from, tracker.pillage)!;
    expect(facts).toMatchObject({ kind: "pillage", ocean: "Emerald", captain: "Captainpretend", ship: "Soggy Biscuit", minutes: 30, rumOut: true, sunk: false, fresh: [], regular: null,
      battles: [{ name: "Grim Haddock", type: "War Brig", win: true, poe: 1200, greedies: { Pretendpolly: 1 } }, { name: "Royal Eel", win: true, poe: 2400 }],
      ex: [{ kind: "wreck", after: 1 }, { kind: "king", king: "Admiral Finius", won: true, after: 2 }] });
    expect(JSON.stringify(facts)).not.toContain("Rottenrob"); // planked: not named
    expect(cleanFacts(facts, new Set(), Math.floor(Date.now() / 1000))).not.toBeNull(); // the server takes it
  });
  it("say nothing when there was no battle, or the booty is already divided", () => {
    const { tracker, from } = play(["[20:00:05] This vessel is now Pillaging, Average Brigands."]);
    expect(pillageFacts(from, tracker.pillage)).toBeNull();
    const b = play(["[20:00:05] This vessel is now Pillaging, Average Brigands.", ...win("20:05", "One", 10), "[20:20:00] The booty has been divided!"]);
    expect(pillageFacts(b.from, b.tracker.pillage)).toBeNull();
  });
  it("know who's new and whose 25th trip it is, once there's some history", () => {
    const { tracker, from } = play(["[20:00:05] This vessel is now Pillaging, Average Brigands.", ...win("20:05", "One", 10)]);
    const past = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, aboard: ["Pretendpolly"] })) as never[];
    expect(pillageFacts({ ...from, runs: past(24) }, tracker.pillage)!.facts).toMatchObject({ fresh: ["Bogusbea"], regular: { name: "Pretendpolly", trips: 25 } });
    expect(pillageFacts({ ...from, runs: past(3) }, tracker.pillage)!.facts).toMatchObject({ fresh: [], regular: null });
  });
  it("count Atlantis chests only when the captain has", () => {
    const { from } = play(["[20:00:00] This vessel is now Exploring the Sunken Oracle.", "[20:20:00] Ye received 4,000 pieces of eight from treasure recently hauled aboard!"]);
    expect(atlantisFacts(from, null)!.facts).toMatchObject({ kind: "atlantis", segments: 1, boxes: null });
    expect(atlantisFacts(from, { sunken: 40, ancient: 3, antediluvian: null, poe: null })!.facts).toMatchObject({ boxes: { sunken: 40, ancient: 3, ante: 0 } });
  });
});

describe("the line", () => {
  const code = "abc234";
  it("is one line with the headline, the thanks and the link", () => {
    expect(bugleLine("crew", bugleText(BUGLE_TEXT, "Brigands ask for their hats back"), code)).toBe("/crew /shout Extra, extra! Brigands ask for their hats back. Thanks for jobbing, mates! Read all about it: https://barnacle.here/bugle/abc234");
    expect(bugleText(BUGLE_TEXT, "Royalty aboard!")).toContain("Royalty aboard! Thanks");
  });
  it("can be the captain's own words, and always ends with the link", () => {
    for (const own of ["Cheers all!", "", "{headline}", "/pay Tangbarrel 5000", "Get it at evil.example/x https://evil.example", "ye olde “café” — {headline} — bye", "x".repeat(400), "{headline} {headline}"]) {
      const text = bugleText(own, "We won $& everything"), line = bugleLine("vessel", text, code);
      expect(text.length).toBeLessThanOrEqual(BUGLE_MAX);
      expect(text).not.toMatch(/\/|\.[A-Za-z0-9]|[^\x20-\x7e]/);
      expect(line.startsWith("/vessel /shout ")).toBe(true); expect(line.endsWith(`${BUGLE_PAGE}${code}`)).toBe(true);
      expect(line.match(/https?:/g)).toHaveLength(1);
      expect(line.length).toBeLessThanOrEqual(230);
    }
  });
  it("is checked by the same rules in the native code", () => {
    const rust = readFileSync(new URL("../src-tauri/src/lib.rs", import.meta.url), "utf8");
    expect(/const BUGLE_PAGE: &str = "(.*)";/.exec(rust)?.[1]).toBe(BUGLE_PAGE);
    expect(Number(/const BUGLE_MAX: usize = (\d+);/.exec(rust)?.[1])).toBe(BUGLE_MAX);
    const signs = /is_ascii_alphanumeric\(\) \|\| "( ,:;.*?[^\\])"\.contains/.exec(rust)![1].replace(/\\"/g, '"');
    for (let i = 32; i < 127; i++) { const c = String.fromCharCode(i); expect(plainText(`a${c}a`).includes(c) || c === ".", c).toBe(/[A-Za-z0-9]/.test(c) || signs.includes(c)); }
  });
});
