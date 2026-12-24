// 2.0.0-beta.4: the Staff page, with names that are nearly alike or hard to read. All made up.
import { describe, expect, it } from "vitest";
import { staffSaid } from "../src/biz-beside";
import { readNames, readStaff, type NameLine } from "../src/biz-parse";

const line = (text: string, sure = 95, open = false): NameLine => ({ text, sure, open });
const names = (lines: NameLine[], known: string[] = [], title = "") => readNames(lines, title, known);

describe("who's on the list", () => {
  it("names that differ by one letter are different pirates, whoever is known already", () => {
    const alts = ["Testy", "Testya", "Testyy", "Testie"];
    expect(names(alts.map((n) => line(n)), ["Testy"])).toEqual(alts);
    expect(names(alts.map((n) => line(n)))).toEqual(alts);
    expect(names([line("Testya"), line("Testyb")], ["Testy"])).toEqual(["Testya", "Testyb"]);
  });
  it("letters that look the same are put right with a name that's known", () => {
    expect(names([line("Biily"), line("Rnarla", 60)], ["Billy", "Marla"])).toEqual(["Billy", "Marla"]);
    expect(names([line("WilIiam"), line("llliad", 60), line("Test-East")])).toEqual(["William", "Illiad", "Test-East"]);
  });
  it("a line that couldn't be read is said, not made up, and never somebody else", () => {
    expect(names([line("Testy"), line("Tcsty", 30), line("", 0), line("x", 95)], ["Testy"])).toEqual(["Testy", null, null, null]);
  });
  it("the open pirate's name comes from the large one on their page", () => {
    expect(names([line("Testy"), line("[Testyq |", 40, true)], [], "Testyo")).toEqual(["Testy", "Testyo"]);
  });
});

describe("what somebody earns", () => {
  const page = (open: string) => [{ text: open, dark: true }, { text: "Basic labor: 30 per hour", dark: true }, { text: "Skilled labor: 40 per hour", dark: false }];
  it("is only theirs", () => {
    const r = readStaff([line("Testy"), line("Testya", 95, true)], page("Testya"), "Employees: 2 Maximum labor throughput: 15/hr", ["Testy"])!;
    expect(r).toMatchObject({ names: ["Testy", "Testya"], open: { pirate: "Testya" }, count: 2, unread: 0 });
    // Scrolled out of sight, a name that isn't known for sure is nobody's
    expect(readStaff([line("Testy")], page("Testyo"), "Employees: 2", ["Testy"])!.open).toBeNull();
  });
  it("adds up while you click, and only says to scroll when there's more", () => {
    const list = new Map<string, string | null>(), r = (n: string[], open: string | null, unread = 0, count = 3) => ({ names: n, unread, count, throughput: 15, open: open ? { pirate: open, labor: { basic: { wage: 30, can: true }, skilled: { wage: 40, can: false } } } : null });
    expect(staffSaid(list, r(["Ann", "Bob"], "Ann", 1))).toEqual({ more: true, text: "2 of 3 read. Click the pirate missing here, so I can read the name larger" });
    expect(staffSaid(list, r(["Ann", "Bob", "Cat"], "Cat"))).toEqual({ more: false, text: "3 read. Click each one in the game to add what they earn: 2 of 3" });
    expect(staffSaid(list, r(["Ann", "Bob", "Cat"], "Bob"))).toEqual({ more: false, text: "3 read, and what each one earns" });
    expect([...list]).toEqual([["Ann", "basic, 30 an hour"], ["Bob", "basic, 30 an hour"], ["Cat", "basic, 30 an hour"]]);
    const long = new Map<string, string | null>();
    expect(staffSaid(long, r(["Ann", "Bob"], null, 0, 4)).text).toBe("2 of 4 read. Scroll the list for the rest");
    expect(staffSaid(long, r(["Cat", "Dan"], null, 0, 4)).more).toBe(false);
  });
});
