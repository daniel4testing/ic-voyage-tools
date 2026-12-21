// 1.6.5: the Santa hat is on from Dec 15 to Jan 6, both days included.
import { describe, expect, it } from "vitest";
import { inSantaSeason } from "../src/santa-hat";

const on = (y: number, m: number, d: number, h = 12) => inSantaSeason(new Date(y, m - 1, d, h));

describe("Santa hat season", () => {
  it("starts Dec 15 and ends after Jan 6", () => {
    expect(on(2026, 12, 14, 23)).toBe(false);
    expect(on(2026, 12, 15, 0)).toBe(true);
    expect(on(2026, 12, 25)).toBe(true);
    expect(on(2026, 12, 31, 23)).toBe(true);
    expect(on(2027, 1, 1, 0)).toBe(true);
    expect(on(2027, 1, 6, 23)).toBe(true);
    expect(on(2027, 1, 7, 0)).toBe(false);
  });
  it("is off the rest of the year", () => {
    for (const [m, d] of [[2, 1], [6, 15], [11, 30], [12, 1]]) expect(on(2027, m, d)).toBe(false);
  });
});
