import { describe, expect, it } from "vitest";
import { parseLine } from "../src/logparse";
import { addByHand, askLines, balance, gaveBack, givesBack, leftShip, lookBack, newSinkRun, owes, payFor, question, readSinkRun, received, recentLines, shipSunk, sinkRows, sinksLeft, totals, type SinkRun } from "../src/sinkrun";

const T = Date.UTC(2026, 11, 9, 22);
const pay = (r: SinkRun, who: string, n: number, time = "22:00:00") => received(r, who, n, T, time);
function sink(r: SinkRun, who: string[], time = "22:30:00") {
  shipSunk(r, { name: "Soggy Herring", type: "Junk" }, T, time);
  for (const p of who) leftShip(r, p, time);
}

describe("sink runs", () => {
  it("reads the money coming in", () => {
    expect(parseLine("[22:31:02] Ye have received 15,000 pieces of eight from Brinebeard.")).toEqual({ kind: "received", pirate: "Brinebeard", amount: 15000, time: "22:31:02" });
    expect(parseLine("[22:31:02] Ye received 15,000 pieces of eight from treasure recently hauled aboard!")?.kind).toBe("treasure");
  });

  it("works for paying each time and for paying all at once", () => {
    const r = newSinkRun(10, 15000, T);
    const aboard = ["Coralline", "Tidepool", "Oldgregor"];
    pay(r, "Coralline", 150000); pay(r, "Tidepool", 15000); pay(r, "Oldgregor", 5000);
    expect(sinkRows(r, aboard).map((x) => [x.pirate, x.state, x.owes])).toEqual([["Oldgregor", "owes", 10000], ["Tidepool", "ready", 0], ["Coralline", "allPaid", 0]]);
    pay(r, "Oldgregor", 10000);
    sink(r, aboard);
    expect(sinksLeft(r)).toBe(9);
    // Next ship: whoever pays each time owes again, whoever paid for ten doesn't
    expect(sinkRows(r, aboard).map((x) => [x.pirate, x.state])).toEqual([["Oldgregor", "owes"], ["Tidepool", "owes"], ["Coralline", "allPaid"]]);
    expect(balance(r, "Coralline")).toBe(135000);
  });

  it("charges only who went down: not who left before, nor who stayed ashore", () => {
    const r = newSinkRun(5, 10000, T);
    pay(r, "Tidepool", 50000); pay(r, "Lateling", 50000);
    leftShip(r, "Lateling", "22:29:59");
    sink(r, ["Tidepool"]);
    leftShip(r, "Lateling", "22:31:00");
    expect(r.ships[0].aboard).toEqual(["Tidepool"]);
    expect(givesBack(r)).toEqual([{ pirate: "Lateling", amount: 50000 }, { pirate: "Tidepool", amount: 40000 }]);
  });

  it("the hard evening: a friend's share, a main for an alt, an overpayment, a late payer, and the takings sent on", () => {
    const r = newSinkRun(1, 15000, T);
    const aboard = ["Kelpie", "Friendly", "Altling", "Roundup", "Lately"];
    pay(r, "Kelpie", 15000); pay(r, "Kelpie", 15000, "22:01:00");
    let q = question(r, aboard)!;
    expect(q).toMatchObject({ amount: 15000, why: "extra" });
    expect(q.owing).toContain("Friendly");
    payFor(r, q.payment.id, q.amount, "Friendly");
    pay(r, "Mainling", 15000); // not aboard: their alt is
    q = question(r, aboard)!;
    expect(q).toMatchObject({ why: "notAboard", amount: 15000 });
    payFor(r, q.payment.id, q.amount, "Altling");
    pay(r, "Roundup", 30000); // too much in one go
    q = question(r, aboard)!;
    expect(q).toMatchObject({ why: "extra", amount: 15000, owing: ["Lately"] });
    expect(gaveBack(r, "Roundup", 15000, T, "22:10:00")).toBe(15000);
    expect(question(r, aboard)).toBeNull();
    sink(r, aboard);
    expect(owes(r, "Lately", false)).toBe(15000);
    r.over = T;
    pay(r, "Lately", 15000, "22:40:00");
    expect(sinkRows(r, [])).toEqual([]);
    // The host's takings go to a friend who sank too: nothing of that is a refund
    expect(gaveBack(r, "Kelpie", 255000, T, "22:45:00")).toBe(0);
    expect(totals(r)).toEqual({ received: 90000, back: 15000, toGive: 0, keep: 75000, pirates: 5 });
  });

  it("gives money back to whoever sent it, never more than is left, and never twice", () => {
    const r = newSinkRun(5, 10000, T);
    const p = pay(r, "Mainling", 50000)!;
    payFor(r, p.id, 50000, "Altling");
    sink(r, ["Altling"]);
    expect(givesBack(r)).toEqual([{ pirate: "Mainling", amount: 40000 }]);
    expect(gaveBack(r, "Altling", 40000, T, "")).toBe(0); // the alt sent nothing
    expect(gaveBack(r, "Mainling", 25000, T, "")).toBe(25000);
    expect(givesBack(r)).toEqual([{ pirate: "Mainling", amount: 15000 }]);
    expect(gaveBack(r, "Mainling", 99000, T, "")).toBe(15000);
    expect(givesBack(r)).toEqual([]);
  });

  it("a friend's share found out only after the run isn't sent back", () => {
    const r = newSinkRun(1, 15000, T);
    pay(r, "Kelpie", 15000); pay(r, "Kelpie", 15000, "22:01:00");
    sink(r, ["Kelpie", "Friendly"]);
    r.over = T;
    const q = question(r, [])!;
    expect(q).toMatchObject({ amount: 15000, owing: ["Friendly"] });
    payFor(r, q.payment.id, q.amount, "Friendly");
    expect(givesBack(r)).toEqual([]);
    expect(sinkRows(r, [])).toEqual([]);
  });

  it("free pirates never owe, and get everything back", () => {
    const r = newSinkRun(3, 10000, T, ["Barnabella"]);
    pay(r, "Barnabella", 10000);
    sink(r, ["Barnabella"]);
    expect(owes(r, "Barnabella", true)).toBe(0);
    expect(givesBack(r)).toEqual([{ pirate: "Barnabella", amount: 10000 }]);
  });

  it("asks in lines the app may type", () => {
    const r = newSinkRun(10, 15000, T);
    const crew = "Saltywren Mistymarlin Oldgregor Tidepool Brinebeard Coralline Seabiscuit Longbeardy".split(" ");
    const lines = askLines(r, crew);
    expect(lines[0]).toMatch(/^Sink 1 of 10, 15,000 PoE each\. Still to pay: /);
    for (const l of lines) { expect(l.length).toBeLessThanOrEqual(120); expect(l).toMatch(/^[A-Za-z0-9 :,.\-()/%!]+$/); }
    for (const p of crew) expect(lines.join(" ")).toContain(`${p} 15,000`);
    for (const p of crew) addByHand(r, p, 15000, T);
    expect(askLines(r, crew)).toEqual(["Everyone has paid for sink 1 of 10. Hold yer breath!"]);
  });

  it("looks back half an hour, across midnight, and doesn't count a line twice", () => {
    const now = new Date(2026, 11, 10, 0, 10, 0).getTime();
    const log = "====== 2026/12/9 ======\n[00:05:00] Ye have received 9,000 pieces of eight from Morningtide.\n[23:20:00] Ye have received 1,000 pieces of eight from Tooearly.\n[23:50:00] Ye have received 15,000 pieces of eight from Tidepool.\n[00:05:00] Ye have received 15,000 pieces of eight from Coralline.\n";
    const r = newSinkRun(3, 15000, now);
    expect(lookBack(r, log, now)).toBe(2);
    expect(r.payments.map((p) => p.from)).toEqual(["Tidepool", "Coralline"]);
    expect(received(r, "Coralline", 15000, now, "00:05:00")).toBeNull();
    expect(received(r, "Coralline", 15000, now, "00:05:00")).not.toBeNull(); // a real second one
    // No date in what was read: worked back from now
    expect(recentLines("[23:00:00] a\n[23:50:00] b\n[00:05:00] c\n", now - 30 * 60_000, now).map((l) => l.line.slice(-1))).toEqual(["b", "c"]);
    // Yesterday's evening, read today at the same time
    const nextDay = new Date(2026, 11, 11, 0, 10, 0).getTime();
    expect(recentLines(log, nextDay - 30 * 60_000, nextDay)).toEqual([]);
  });

  it("throws away a saved run it can't read", () => {
    expect(readSinkRun(null)).toBeNull();
    expect(readSinkRun({ price: 1 })).toBeNull();
    const r = newSinkRun(2, 5000, T);
    expect(readSinkRun(JSON.parse(JSON.stringify(r)))).toEqual(r);
  });
});
