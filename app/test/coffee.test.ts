// 1.6.0: Barney's coffee notes: first after 3 days, then 15, 30 and every 60 after "Maybe later";
// a different message each time, round again after the fourth; 90 days after "Buy Barney a coffee".
import { describe, expect, it } from "vitest";
import { COFFEE_NOTES, COFFEE_URL, coffeeDue, coffeeLater, coffeeNote, coffeeState, coffeeThanks } from "../src/coffee";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 21, 12);

describe("coffee notes", () => {
  it("start 3 days after this version first runs, not on day one", () => {
    const s = coffeeState(null, T0);
    expect(coffeeDue(s, T0)).toBe(false);
    expect(coffeeDue(s, T0 + 3 * DAY - 1)).toBe(false);
    expect(coffeeDue(s, T0 + 3 * DAY)).toBe(true);
    expect(coffeeNote(s).key).toBe("hungry");
  });

  it("after Maybe later wait 15, then 30, then 60 days each time, with the next message", () => {
    let s = coffeeState(null, T0);
    let now = T0 + 3 * DAY;
    const waits: number[] = [], keys: string[] = [coffeeNote(s).key];
    for (let i = 0; i < 6; i++) {
      s = coffeeLater(s, now);
      waits.push((s.nextAt - now) / DAY);
      expect(coffeeDue(s, s.nextAt - 1)).toBe(false);
      now = s.nextAt;
      keys.push(coffeeNote(s).key);
    }
    expect(waits).toEqual([15, 30, 60, 60, 60, 60]);
    expect(keys).toEqual(["hungry", "sad", "crying", "grumpy", "hungry", "sad", "crying"]);
  });

  it("Buy Barney a coffee means thanks: 90 days, then the next message", () => {
    const s = coffeeThanks(coffeeState(null, T0), T0 + 3 * DAY);
    expect(s.nextAt).toBe(T0 + 93 * DAY);
    expect(coffeeNote(s).key).toBe("sad");
  });

  it("the Settings switch turns them off for good, and on again where they were", () => {
    const s = { ...coffeeState(null, T0), off: true };
    expect(coffeeDue(s, T0 + 999 * DAY)).toBe(false);
    expect(coffeeDue({ ...s, off: false }, T0 + 3 * DAY)).toBe(true);
  });

  it("a saved state is kept as it is (it survives updates); anything unreadable starts fresh", () => {
    const saved = { firstRun: T0, nextAt: T0 + 40 * DAY, shown: 2, off: false };
    expect(coffeeState(JSON.parse(JSON.stringify(saved)), T0 + 100 * DAY)).toEqual(saved);
    for (const bad of [null, "x", { nextAt: "soon" }, { firstRun: 1, nextAt: NaN, shown: 0 }]) {
      expect(coffeeState(bad, T0)).toEqual({ firstRun: T0, nextAt: T0 + 3 * DAY, shown: 0, off: false });
    }
  });

  it("four notes, four different Barneys, each with its own words; the link is the Buy Me a Coffee page", () => {
    expect(new Set(COFFEE_NOTES.map((n) => n.face)).size).toBe(4);
    expect(new Set(COFFEE_NOTES.map((n) => n.text)).size).toBe(4);
    expect(COFFEE_URL).toBe("https://buymeacoffee.com/barnacledev");
  });
});
