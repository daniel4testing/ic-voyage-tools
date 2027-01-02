// 1.9: Fill crew list, the parts that don't need a picture (e2e/ship-list.spec.ts has the rest).
import { describe, expect, it } from "vitest";
import { aboardNow, addEarly, crewFromLines, keepEarly, nextCrew } from "../src/crew";
import { parseLine } from "../src/logparse";
import { apart, headOf, nameOf, Names, type Line } from "../src/ship-list";

const line = (text: string, sure = 95, y0 = 0): Line => ({ text, sure, y0, y1: y0 + 12 });
const LOG = ["[15:00:00] Going aboard the Hot Carp...", "[15:01:00] Quillfin has come aboard."];

describe("names off the picture", () => {
  it("one capital in front, so I and l can be told apart", () => {
    expect(nameOf("lllowmere")).toBe("Illowmere");
    expect(nameOf("GaIIwind.")).toBe("Gallwind");
    for (const t of ["(Quillfin)", "(Quillfin", "CQuillfin)", "[Quillfin]", "(Quillfinl"]) expect(nameOf(t), t).toBe("Quillfin"); // the officer in charge
    expect(nameOf("Corquibble")).toBe("Corquibble");
    for (const no of ["The Made Up Crew", "Island.x", "50/75", "", "qq"]) expect(nameOf(no), no).toBeNull();
  });
  it("the head says how many, and whether it's this ship", () => {
    const head = ["hot carp Info", "Hot Carp", "The Made Up Crew", "Island.", "Pirates on board (50/75):"].map((t, i) => line(t, 95, i * 20));
    expect(headOf(head, "Hot Carp")).toEqual({ total: 50, ours: true, under: 92 });
    expect(headOf(head, "Merciless Sawfish")!.ours).toBe(false);
    expect(headOf([line("Quillfin")], "Hot Carp")).toBeNull();
    expect(apart("imperial barnacie", "barnacle", true)).toBe(1);
  });
  it("one pirate read two ways after a scroll counts once; two in one view are two", () => {
    const n = new Names(["Quillfin"]);
    n.add([line("Marrowind"), line("Tidewell", 70)]);
    n.add([line("Tidewel", 60), line("Qulllfin", 70), line("Smudge", 20)]);
    expect(n.list(3)).toEqual(["Marrowind", "Quillfin", "Tidewell"]);
    const two = new Names();
    two.add([line("Brinehart"), line("Brinehard")]);
    expect(two.list(1)).toEqual(["Brinehard", "Brinehart"]);
  });
});

describe("the crew list", () => {
  it("adds who was missing and leaves the others as they were", () => {
    const crew = addEarly(crewFromLines(LOG), ["Quillfin", "Tidewell"], "15:05:00");
    expect(aboardNow(crew).map((m) => [m.pirate, !!m.early])).toEqual([["Quillfin", false], ["Tidewell", true]]);
    expect(aboardNow(nextCrew(crew, parseLine("[15:06:00] Tidewell has left the vessel.")!)).length).toBe(1);
  });
  it("a whole list takes off who isn't on it any more, but only the ones it added", () => {
    const first = addEarly(crewFromLines(LOG), ["Tidewell", "Gullwing"], "15:05:00");
    expect(aboardNow(addEarly(first, ["Gullwing"], "15:06:00")).length).toBe(3);
    expect(aboardNow(addEarly(first, ["Gullwing"], "15:06:00", true)).map((m) => m.pirate)).toEqual(["Gullwing", "Quillfin"]);
  });
  it("keeps them after a restart on the same ship, unless they left", () => {
    const before = addEarly(crewFromLines(LOG), ["Tidewell", "Gullwing"], "15:05:00"), lines = [...LOG, "[15:06:00] Gullwing has left the vessel."];
    expect(aboardNow(keepEarly(crewFromLines(lines), before, lines)).map((m) => m.pirate)).toEqual(["Quillfin", "Tidewell"]);
    const other = ["[16:00:00] Going aboard the Misty Roach..."];
    expect(aboardNow(keepEarly(crewFromLines(other), before, other))).toEqual([]);
  });
});
