import { describe, expect, it } from "vitest";
import { parseClientTitle, parseLine } from "../src/logparse";
import { AlertMaker, Blocklist, splitLines } from "../src/matcher";

describe("log lines", () => {
  it("finds boardings and job applications", () => {
    expect(parseLine("[15:17:04] Sickbilge has come aboard.")).toEqual({ kind: "boarded", pirate: "Sickbilge", time: "15:17:04" });
    expect(parseLine("[09:01:00] Tarrybilge has applied for the posted job.\r")).toEqual({ kind: "applied", pirate: "Tarrybilge", time: "09:01:00" });
    expect(parseLine("[09:01:00] Yawnkeel-West has come aboard.")).toMatchObject({ pirate: "Yawnkeel-West" });
  });

  it("reads pirates taking a job", () => {
    expect(parseLine("[15:17:04] Sickbilge has taken a job with '- Virtute et Armis -'.")).toEqual({ kind: "jobTaken", pirate: "Sickbilge", crew: "- Virtute et Armis -", time: "15:17:04" });
  });

  it("reads pirates leaving the ship", () => {
    expect(parseLine("[15:17:04] Sickbilge has left the vessel.")).toEqual({ kind: "left", pirate: "Sickbilge", time: "15:17:04" });
  });

  it("reads log-in sections and ferries, which mean you're no longer aboard", () => {
    expect(parseLine("====== 2026/12/08 ======\r")).toMatchObject({ kind: "session" });
    expect(parseLine("====== 2026/12/8 ======")).toMatchObject({ kind: "session" });
    expect(parseLine("[23:11:55] Ye hop on the ferry and are whisked away to Wensleydale...")).toMatchObject({ kind: "ferry" });
  });

  it("reads which vessel you board", () => {
    expect(parseLine("[16:03:34] Going aboard the Hot Carp...")).toEqual({ kind: "goingAboard", vessel: "Hot Carp", time: "16:03:34" });
  });

  it("reads plank confirmations", () => {
    expect(parseLine("[12:00:01] Breezybilge forced Anchorbeard to walk the plank.")).toEqual({
      kind: "planked", by: "Breezybilge", pirate: "Anchorbeard", time: "12:00:01",
    });
  });

  it("ignores swabbies, brigands, chat and other events", () => {
    for (const l of [
      "[15:17:04] A swabbie has come aboard.",
      "[15:17:04] 54 swabbies have come aboard.",
      "[15:17:04] Grant Haymaker has come aboard.",
    ]) {
      expect(parseLine(l)).toBeNull();
    }
    // Someone typing a boarding line in chat is chat, never a boarding
    expect(parseLine('[15:17:04] Tarrybilge says, "Sickbilge has come aboard."')).toMatchObject({ kind: "chat", channel: "say", pirate: "Tarrybilge" });
    expect(parseLine('[15:17:04] Tarrybilge global chats, "Sickbilge has applied for the posted job."')).toMatchObject({ kind: "chat" });
  });

  it("reads the client window title", () => {
    expect(parseClientTitle("Puzzle Pirates - Pengybr on the Emerald ocean")).toEqual({ pirate: "Pengybr", ocean: "Emerald" });
    expect(parseClientTitle("Puzzle Pirates")).toBeNull();
  });

  it("splits streamed text into lines", () => {
    expect(splitLines("a\r\nb\n\nc\r\n")).toEqual(["a", "b", "c"]);
  });
});

describe("warnings", () => {
  const list = new Blocklist([
    { pirate: "Tarrybilge", ocean: "Emerald", reason: "stole", addedBy: "Alice", addedAt: 0, expiresAt: null },
    { pirate: "Oldnews", ocean: "Emerald", reason: "x", addedBy: "Alice", addedAt: 0, expiresAt: 1000 },
  ]);
  const boarded = (pirate: string) => ({ kind: "boarded" as const, pirate, time: "12:00:00" });

  it("warns for listed pirates on the same ocean only", () => {
    const maker = new AlertMaker();
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", "Pengybr", 5_000_000)?.reason).toBe("stole");
    expect(new AlertMaker().check(boarded("Tarrybilge"), list, "Meridian", "Pengybr", 5_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Someone"), list, "Emerald", "Pengybr", 5_000_000)).toBeNull();
  });

  it("skips expired entries, yourself, and an unknown ocean", () => {
    expect(new AlertMaker().check(boarded("Oldnews"), list, "Emerald", null, 2_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Tarrybilge"), list, "Emerald", "tarrybilge", 5_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Tarrybilge"), list, null, null, 5_000_000)).toBeNull();
  });

  it("warns again when a pirate comes back after leaving or being planked", () => {
    const maker = new AlertMaker();
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", null, 5_000_000)).not.toBeNull();
    maker.forget("Tarrybilge"); // planked
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", null, 5_010_000)).not.toBeNull();
  });

  it("doesn't repeat the same warning within two minutes", () => {
    const maker = new AlertMaker();
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", null, 5_000_000)).not.toBeNull();
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", null, 5_060_000)).toBeNull();
    expect(maker.check({ ...boarded("Tarrybilge"), kind: "applied" }, list, "Emerald", null, 5_060_000)).not.toBeNull();
    expect(maker.check(boarded("Tarrybilge"), list, "Emerald", null, 5_121_000)).not.toBeNull();
  });
});

import { aboardFromLines, enemyFromLines, vesselFromLines } from "../src/logparse";

describe("which vessel you're aboard", () => {
  it("follows boarding, ferries and new log-ins", () => {
    expect(vesselFromLines(["[10:00:00] Going aboard the Hot Carp..."])).toBe("Hot Carp");
    expect(vesselFromLines(["[10:00:00] Going aboard the Hot Carp...", "[11:00:00] Ye hop on the ferry and are whisked away to Wensleydale..."])).toBeNull();
    expect(vesselFromLines(["[10:00:00] Going aboard the Hot Carp...", "====== 2026/12/09 ======"])).toBeNull();
    expect(vesselFromLines(["====== 2026/12/09 ======", "[10:00:00] Going aboard the Misty Roach..."])).toBe("Misty Roach");
    expect(vesselFromLines(["[10:00:00] Pengybr says, \"Going aboard the Fake Ship...\""], "Hot Carp")).toBe("Hot Carp");
  });
});

describe("which battle is still going", () => {
  it("keeps the enemy only until the booty, a ferry or a new log-in", () => {
    const start = "[19:05:00] You intercepted the Xebec 'Slow Lamprey'!";
    expect(enemyFromLines([start])).toBe("Slow Lamprey");
    expect(enemyFromLines([start, "[19:40:00] The booty has been divided!"])).toBeNull();
    expect(enemyFromLines([start, "====== 2026/12/9 ======"])).toBeNull();
    expect(enemyFromLines(["[10:00:00] Ye hop on the ferry and are whisked away to Wensleydale..."])).toBeNull();
  });
});

describe("jobbing", () => {
  it("knows you're jobbing, then learns the ship's name at the first grapple", () => {
    const job = "[22:30:00] Ye accepted the offer to job with 'Midnight Aurora'.";
    expect(aboardFromLines([job])).toEqual({ vessel: null, crew: "Midnight Aurora" });
    const battle = [job,
      "[22:35:00] You have been intercepted by the Grand Frigate 'Tall Mullet'!",
      "[22:38:23] Tall Mullet has grappled Felonious Bream. A melee breaks out between the crews!"];
    expect(aboardFromLines(battle)).toEqual({ vessel: "Felonious Bream", crew: "Midnight Aurora" });
    // Either ship can be the grappler.
    const other = [job, "[22:35:00] You intercepted the Xebec 'Greedy Shiner'!",
      "[22:52:14] Felonious Bream has grappled Greedy Shiner. A melee breaks out between the crews!"];
    expect(aboardFromLines(other).vessel).toBe("Felonious Bream");
    // A ferry ends it.
    expect(aboardFromLines([...battle, "[23:00:00] Ye hop on the ferry and are whisked away to Wensleydale..."])).toEqual({ vessel: null, crew: null });
  });
});

describe("chat said from the shore (9.18)", () => {
  it("is local chat, like says", () => {
    expect(parseLine('[17:37:16] Swigbarrel says from the shore, "howdy"')).toEqual({ kind: "chat", channel: "say", pirate: "Swigbarrel", text: "howdy", time: "17:37:16" });
    expect(parseLine('[17:37:20] Swigbarrel says, "hi"')).toMatchObject({ kind: "chat", channel: "say" });
  });
});

describe("Discord DM channel choices (9.19)", () => {
  it("offer no Crew or Flag choice: the game logs those as local chat", async () => {
    const { CHANNEL_LABELS } = await import("../src/forward");
    const keys = CHANNEL_LABELS.map((c) => c.key);
    expect(keys).not.toContain("crew");
    expect(keys).not.toContain("flag");
    expect(keys).toEqual(expect.arrayContaining(["officer", "flagofficer", "flagbroadcast", "say"]));
  });
});
