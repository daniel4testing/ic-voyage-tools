// 1.7: the end-of-pillage thank-you (issue #48).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLine } from "../src/logparse";
import { PillageTracker } from "../src/pillage";
import { THANKS_LINE, thanksAfterDivision } from "../src/thanks";

const pillage = (battles: boolean) => {
  const t = new PillageTracker();
  const lines = ["[20:00:00] This vessel is now Pillaging, Average Brigands.", ...(battles ? ["[20:05:00] You intercepted the Sloop 'One'!"] : [])];
  for (const l of lines) t.line(parseLine(l));
  return t.pillage;
};

describe("end-of-pillage thank-you", () => {
  it("is the same line in the window and in the native code", () => {
    const rust = readFileSync(new URL("../src-tauri/src/lib.rs", import.meta.url), "utf8");
    expect(/const THANKS_LINE: &str = "(.*)";/.exec(rust)?.[1]).toBe(THANKS_LINE);
  });
  it("reads who is dividing the booty", () => {
    expect(parseLine("[21:00:00] Pengybr is dividing the booty.")).toEqual({ kind: "bootyDividing", pirate: "Pengybr", time: "21:00:00" });
    expect(parseLine('[21:00:00] Pengybr says, "Tangbarrel is dividing the booty."')?.kind).toBe("chat");
  });
  it("posts only for the pirate who divided a real pillage that was still going", () => {
    expect(thanksAfterDivision(pillage(true), false, "Pengybr", "pengybr")).toBe("post");
    expect(thanksAfterDivision(pillage(true), false, "Tangbarrel", "Pengybr")).toBe("Thank-you not posted: Tangbarrel divided the booty.");
    expect(thanksAfterDivision(pillage(true), false, null, "Pengybr")).toContain("didn't say who");
    expect(thanksAfterDivision(pillage(true), true, "Pengybr", "Pengybr")).toBeNull();
    expect(thanksAfterDivision(pillage(false), false, "Pengybr", "Pengybr")).toBeNull();
  });
});
