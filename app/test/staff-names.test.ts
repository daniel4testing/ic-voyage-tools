// 2.0.0-beta.4: the Staff page, with names that are nearly alike or hard to read. All made up.
import { describe, expect, it } from "vitest";
import { staffSaid } from "../src/biz-beside";
import { readNames, readStaff, type NameLine } from "../src/biz-parse";
import { sameList, type ListRow } from "../src/biz-read";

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

describe("a click on a pirate", () => {
  const rows = (open: number, from = 0) => [0, 1, 2, 3].map((i): ListRow => ({ y0: 10 + i * 20, y1: 22 + i * 20, open: i === open, print: (i + from) * 10 + (i === open ? 1 : 0) }));
  it("only changes who's picked, so the names needn't be read again", () => {
    expect(sameList(rows(0), rows(2))).toBe(true);
    expect(sameList(rows(0), rows(0))).toBe(true);
    expect(sameList(rows(0), rows(0, 1))).toBe(false); // scrolled by a line
    expect(sameList(rows(0), rows(0).slice(0, 3))).toBe(false);
    expect(sameList([], [])).toBe(false);
  });
  it("says which line couldn't be read", () => {
    const read = (l: NameLine[]) => readStaff(l, [], "Employees: 2")!;
    expect(read([line("Testy"), line("Tcsty", 30)])).toMatchObject({ unread: 1, under: "Testy" });
    expect(read([line("", 0), line("Testy")])).toMatchObject({ unread: 1, under: null });
    expect(read([line("Testy"), line("Testya")]).under).toBeUndefined();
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
  it("nobody has to be clicked, except the one whose name couldn't be read", () => {
    const list = new Map<string, string | null>(), r = (n: string[], open: string | null, unread = 0, count = 3) => ({ names: n, unread, count, throughput: 15, open: open ? { pirate: open, labor: { basic: { wage: 30, can: true }, skilled: { wage: 40, can: false } } } : null });
    expect(staffSaid(list, r(["Ann", "Bob"], "Ann", 1))).toEqual({ more: true, text: "2 of 3 read. Click the pirate missing here, so I can read the name larger" });
    expect(staffSaid(new Map(), { ...r(["Ann", "Bob"], null, 1), under: "Ann" }).text).toBe("2 of 3 read. Click the pirate under Ann, so I can read the name larger");
    expect(staffSaid(new Map(), { ...r(["Ann", "Bob"], null, 1), under: null }).text).toBe("2 of 3 read. Click the first pirate on the list, so I can read the name larger");
    expect(staffSaid(new Map(), r(["Ann", "Bob", "Cat"], null))).toEqual({ more: false, text: "3 read" });
    expect(staffSaid(list, r(["Ann", "Bob", "Cat"], "Cat"))).toEqual({ more: false, text: "3 read, and what 2 of them earn" });
    expect(staffSaid(list, r(["Ann", "Bob", "Cat"], "Bob"))).toEqual({ more: false, text: "3 read, and what each one earns" });
    expect([...list]).toEqual([["Ann", "basic, 30 an hour"], ["Bob", "basic, 30 an hour"], ["Cat", "basic, 30 an hour"]]);
    const long = new Map<string, string | null>();
    expect(staffSaid(long, r(["Ann", "Bob"], null, 0, 4)).text).toBe("2 of 4 read. Scroll the list for the rest");
    expect(staffSaid(long, r(["Cat", "Dan"], null, 0, 4)).more).toBe(false);
  });
});
