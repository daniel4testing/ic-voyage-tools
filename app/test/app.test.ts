import { describe, expect, it } from "vitest";
import { parseClientTitle, parseLine } from "../src/logparse";
import { AlertMaker, Blocklist, splitLines } from "../src/matcher";

describe("log lines", () => {
  it("finds boardings and job applications", () => {
    expect(parseLine("[15:17:04] Sicksf has come aboard.")).toEqual({ kind: "boarded", pirate: "Sicksf", time: "15:17:04" });
    expect(parseLine("[09:01:00] Tbarry has applied for the posted job.\r")).toEqual({ kind: "applied", pirate: "Tbarry", time: "09:01:00" });
    expect(parseLine("[09:01:00] Yassenn-West has come aboard.")).toMatchObject({ pirate: "Yassenn-West" });
  });

  it("reads pirates leaving the ship", () => {
    expect(parseLine("[15:17:04] Sicksf has left the vessel.")).toEqual({ kind: "left", pirate: "Sicksf", time: "15:17:04" });
  });

  it("reads which vessel you board", () => {
    expect(parseLine("[16:03:34] Going aboard the Hot Carp...")).toEqual({ kind: "goingAboard", vessel: "Hot Carp", time: "16:03:34" });
  });

  it("reads plank confirmations", () => {
    expect(parseLine("[12:00:01] Breezybree forced Achinaboys to walk the plank.")).toEqual({
      kind: "planked", by: "Breezybree", pirate: "Achinaboys", time: "12:00:01",
    });
  });

  it("ignores swabbies, brigands, chat and other events", () => {
    for (const l of [
      "[15:17:04] A swabbie has come aboard.",
      "[15:17:04] 54 swabbies have come aboard.",
      "[15:17:04] Grant Haymaker has come aboard.",
      '[15:17:04] Tbarry says, "Sicksf has come aboard."',
      "[15:17:04] Sicksf has taken a job with '- Virtute et Armis -'.",
      "====== 2026/12/08 ======",
    ]) {
      expect(parseLine(l)).toBeNull();
    }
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
    { pirate: "Tbarry", ocean: "Emerald", reason: "stole", addedBy: "Alice", addedAt: 0, expiresAt: null },
    { pirate: "Oldnews", ocean: "Emerald", reason: "x", addedBy: "Alice", addedAt: 0, expiresAt: 1000 },
  ]);
  const boarded = (pirate: string) => ({ kind: "boarded" as const, pirate, time: "12:00:00" });

  it("warns for listed pirates on the same ocean only", () => {
    const maker = new AlertMaker();
    expect(maker.check(boarded("Tbarry"), list, "Emerald", "Pengybr", 5_000_000)?.reason).toBe("stole");
    expect(new AlertMaker().check(boarded("Tbarry"), list, "Meridian", "Pengybr", 5_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Someone"), list, "Emerald", "Pengybr", 5_000_000)).toBeNull();
  });

  it("skips expired entries, yourself, and an unknown ocean", () => {
    expect(new AlertMaker().check(boarded("Oldnews"), list, "Emerald", null, 2_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Tbarry"), list, "Emerald", "tbarry", 5_000_000)).toBeNull();
    expect(new AlertMaker().check(boarded("Tbarry"), list, null, null, 5_000_000)).toBeNull();
  });

  it("doesn't repeat the same warning within two minutes", () => {
    const maker = new AlertMaker();
    expect(maker.check(boarded("Tbarry"), list, "Emerald", null, 5_000_000)).not.toBeNull();
    expect(maker.check(boarded("Tbarry"), list, "Emerald", null, 5_060_000)).toBeNull();
    expect(maker.check({ ...boarded("Tbarry"), kind: "applied" }, list, "Emerald", null, 5_060_000)).not.toBeNull();
    expect(maker.check(boarded("Tbarry"), list, "Emerald", null, 5_121_000)).not.toBeNull();
  });
});
