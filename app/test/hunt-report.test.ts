// 1.6.0: paying gunners by hand (copy each /pay) and the hunt's pay report for vessel chat.
import { describe, expect, it } from "vitest";
import { huntPaid, huntReportLines, payCommand } from "../src/hunt";

const seg = (amount: number, ok: string[], bad: string[] = []) => ({ amount, results: [...ok.map((p) => ({ pirate: p, ok: true })), ...bad.map((p) => ({ pirate: p, ok: false }))] });

describe("hunt pay by hand and report", () => {
  it("the /pay to copy is exactly what the app would type", () => {
    expect(payCommand("Nornirishh", 5000)).toBe("/pay Nornirishh 5000");
    expect(payCommand("Freaper", 12500.4)).toBe("/pay Freaper 12500");
  });

  it("adds up confirmed payments per gunner, most first; failed ones don't count", () => {
    const paid = huntPaid([seg(5000, ["Nornirishh", "Deathtoplums"]), seg(5000, ["Nornirishh", "Deathtoplums"], ["Freaper"]), seg(5000, ["Nornirishh", "Freaper"])]);
    expect(paid.rows).toEqual([
      { pirate: "Nornirishh", total: 15000, segments: 3 },
      { pirate: "Deathtoplums", total: 10000, segments: 2 },
      { pirate: "Freaper", total: 5000, segments: 1 },
    ]);
    expect(paid.total).toBe(30000);
    expect(paid.segments).toBe(3);
  });

  it("a fixed pay at the end of the hunt counts too", () => {
    const paid = huntPaid([{ amount: 0, results: [] }], { amount: 50000, results: [{ pirate: "Freaper", ok: true }, { pirate: "Bob", ok: false }] });
    expect(paid.rows).toEqual([{ pirate: "Freaper", total: 50000, segments: 0 }]);
  });

  it("reads 'so far' during the hunt and 'this hunt' after it, with the total", () => {
    const paid = huntPaid([seg(5000, ["Nornirishh", "Deathtoplums"]), seg(5000, ["Nornirishh"])]);
    expect(huntReportLines(paid, false)).toEqual(["Gunner pay so far (2 segments): Nornirishh 10,000, Deathtoplums 5,000, total 15,000 PoE"]);
    expect(huntReportLines(paid, true)[0]).toMatch(/^Gunner pay this hunt \(2 segments\): /);
    expect(huntReportLines(huntPaid([]), false)).toEqual(["Gunner pay so far (0 segments): nobody paid yet"]);
  });

  it("a long crew splits into chat-sized lines, nobody cut in half", () => {
    const names = Array.from({ length: 14 }, (_, i) => `Gunnerpirate${i}`);
    const lines = huntReportLines(huntPaid([seg(5000, names)]), false);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(120);
    expect(lines.join(", ")).toContain("Gunnerpirate13 5,000");
    expect(lines.at(-1)).toMatch(/total 70,000 PoE$/);
  });
});
