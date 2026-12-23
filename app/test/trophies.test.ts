import { describe, expect, it } from "vitest";
import { addPage, failed, nextPage, parseTrophies } from "../src/trophies";
import { folded, group, trophyPage } from "./fixtures/trophy-page";

const HOUR = 3_600_000;

describe("trophy pages", () => {
  it("takes the highest step of each ladder", () => {
    const p = parseTrophies(trophyPage("Brinehart", group("", ["Ink Splotch", "Rorschach", "One-eyed Jack", "Seal of Ink", "Boom! Headshot", "Hoard Burglar", "Ultimate Gunner"])))!;
    expect(p).toEqual({ best: { ink: 3, eggs: 1, bombs: 3, chests: 1 }, any: true, folded: [] });
  });
  it("doesn't take a group's heading for a trophy: players write those themselves", () => {
    expect(parseTrophies(trophyPage("Brinehart", group("Hard Boiled", ["Deviled Eggs"])))!.best).toEqual({ eggs: 3 });
  });
  it("notices the folded Hidden group, and a page with nothing on it", () => {
    expect(parseTrophies(trophyPage("Brinehart", folded("Brinehart", 3)))).toEqual({ best: {}, any: true, folded: [3] });
    expect(parseTrophies(trophyPage("Zzqx"))).toEqual({ best: {}, any: false, folded: [] });
    expect(parseTrophies("<html><title>Down for maintenance</title></html>")).toBeNull();
  });
});

describe("which page to read", () => {
  const first = parseTrophies(trophyPage("Brinehart", group("", ["One-eyed Jack"]), folded("Brinehart", 3)))!;
  const hidden = parseTrophies(trophyPage("Brinehart", group("", ["One-eyed Jack"]), group("Hidden", ["Flailing Flan", "Kraken Skulls"])))!;
  it("the first page, then the hidden group, then nothing for a day", () => {
    expect(nextPage(undefined, 0)).toBe("first");
    const a = addPage(undefined, "first", first, 0);
    expect(nextPage(a, 1)).toBe(3);
    const b = addPage(a, 3, hidden, 6000);
    expect(b.best).toEqual({ eggs: 2, bombs: 1 });
    expect(nextPage(b, 23 * HOUR)).toBeNull();
    expect(nextPage(b, 25 * HOUR)).toBe("first");
  });
  it("leaves the hidden group alone when every ladder is already at the top", () => {
    const all = parseTrophies(trophyPage("Brinehart", group("", ["Hard Boiled", "Boom! Headshot", "Seal of Ink", "Hoard Bandit"]), folded("Brinehart", 2)))!;
    expect(nextPage(addPage(undefined, "first", all, 0), 1)).toBeNull();
  });
  it("tries again an hour after an error, keeping what it knew", () => {
    const e = failed(addPage(undefined, "first", first, 0), 3, "Yoweb answered 503", 6000);
    expect(e.best).toEqual({ eggs: 1 });
    expect(nextPage(e, HOUR / 2)).toBeNull();
    expect(nextPage(e, 2 * HOUR)).toBe("first");
    expect(addPage(undefined, "first", null, 0).error).toBeTruthy();
  });
});
