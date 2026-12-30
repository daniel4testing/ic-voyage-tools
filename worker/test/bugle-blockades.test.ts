// 1.8: the weekend's blockades in The Barnacle Bugle, with the lists the game really sent on December 19 and 20, 2026.
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NEWS_DAYS, blockadeNews, finished, mondayLook, runsOf, weekOf, type BlockadeResult } from "../src/bugle-blockades";
import { JOKES } from "../src/bugle-jokes";
import { press, type PillageFacts } from "../src/bugle-press";
import { issuePage } from "../src/bugle-view";
import type { Db, DbStatement } from "../src/db";

const real = (name: string) => readFileSync(new URL(`../../app/test/fixtures/blockades-${name}.json`, import.meta.url), "utf8");
const sunday = Math.floor(Date.parse("2026-12-20T04:00:00Z") / 1000), DAY = 86_400;
function shelf(): Db {
  const raw = new Database(":memory:");
  raw.exec(readFileSync(new URL("../migrations/0018_bugle.sql", import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  return { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
}
const answers = (...texts: (string | null)[]) => { const f = vi.fn(async (_url: string, _init?: RequestInit) => { const t = texts.length > 1 ? texts.shift()! : texts[0]; if (t === null) throw new Error("down"); return new Response(t); }); vi.stubGlobal("fetch", f); return f; };
afterEach(() => vi.unstubAllGlobals());

const run_ = (day: string): PillageFacts => ({ kind: "pillage", ocean: "Emerald", captain: "Captainpretend", ship: "Soggy Biscuit", day, hour: 21, minutes: 90, crew: ["Captainpretend", "Pretendpolly"], stayed: ["Captainpretend"], fresh: [], regular: null, sunk: false, rumOut: false, ex: [],
  battles: [{ name: "Grim Haddock", type: null, win: true, poe: 900, greedies: { Pretendpolly: 3 } }] });
const page = (day: string, seed: number, news: Parameters<typeof press>[4]) => issuePage(press(run_(day), seed, [], "plain", news).issue, "abc234", new Set(), null);
const MONDAY = "2026-12-21", WEDNESDAY = "2026-12-23";

describe("reading the game's list", () => {
  it("takes the finished blockades, with who held and who took, and no events", () => {
    const got = finished(real("emerald-2026-12-20-pukru-live"))!;
    expect(got.map((r) => [r.island, r.winner, `${r.won}-${r.lost}`, r.held, r.king])).toEqual([
      ["Kiwara", "No Strings Attached", "2-0", true, "lost"], ["Kasidim", "Just Good Business", "2-0", false, null], ["Blackthorpe", "No Bamboozles", "2-0", true, null],
      ["Kakraphoon", "Ad Finem Maris", "2-0", false, null], ["Bowditch", "Just Good Business", "2-0", false, null], ["Caravanserai", "Just Good Business", "2-0", false, null]]);
    expect(finished(real("cerulean-2026-12-18"))).toEqual([]);
    for (const bad of ["", "<html>", "{}", "[]", "null"]) expect(finished(bad)).toBeNull();
  });
  it("reads it once an hour, keeps the results when they leave the list, and forgets them before the next weekend", async () => {
    const db = shelf(), f = answers(real("emerald-2026-12-20-pukru-live"), JSON.stringify({ blockades: [] }), null);
    expect((await blockadeNews(db, "Emerald", sunday)).results).toHaveLength(6);
    expect((await blockadeNews(db, "Emerald", sunday + 1800)).results).toHaveLength(6);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0][0]).toBe("https://emerald.puzzlepirates.com/yoweb/blockade/json.wm");
    expect((await blockadeNews(db, "Emerald", sunday + 4 * DAY)).results).toHaveLength(6);
    expect((await blockadeNews(db, "Emerald", sunday + 5 * DAY))).toMatchObject({ seen: false, results: { length: 6 } }); // the game's website is down
    expect((await blockadeNews(db, "Emerald", sunday + (NEWS_DAYS + 1) * DAY)).results).toEqual([]);
  });
  it("never stops an issue: other oceans, no table, no answer", async () => {
    const f = answers(null);
    expect(await blockadeNews(shelf(), "Obsidian", sunday)).toEqual({ results: [], seen: false });
    expect(f).not.toHaveBeenCalled();
    expect(await blockadeNews(shelf(), "Emerald", sunday)).toMatchObject({ results: [], seen: false });
    expect(await blockadeNews({ prepare: () => { throw new Error("no such table"); }, batch: async () => {} } as never, "Emerald", sunday)).toMatchObject({ results: [], seen: false });
  });
});

describe("in the paper", () => {
  const news = { results: finished(real("emerald-2026-12-20-pukru-live"))!, seen: true };
  it("has a report on Mondays with the king's defeat in it, and complete lines", () => {
    for (let seed = 1; seed < 400; seed++) {
      const html = page(MONDAY, seed, news);
      expect(html).toMatch(/The weekend.{1,5}s blockades/);
      expect(html).toContain("Kiwara"); expect(html.split('class="exp isles"')[1].split("</ul>")[0].match(/<li>/g)).toHaveLength(4);
      expect(html).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
  });
  it("mentions one now and then on other days, and a quiet weekend only when the list was read", () => {
    const with_ = Array.from({ length: 900 }, (_, i) => press(run_(WEDNESDAY), i, [], "plain", news).issue);
    expect(with_.every((o) => !o.blockades)).toBe(true);
    const n = with_.filter((o) => news.results.some((r) => o.notices.some(([h, t]) => `${h} ${t}`.includes(r.island)))).length / 900;
    expect(n).toBeGreaterThan(0.27); expect(n).toBeLessThan(0.4);
    expect(with_.every((o) => o.notices.length === 4 && !JSON.stringify(o.notices).match(/\{\w+\}|undefined/))).toBe(true);
    const quiet = (seen: boolean) => press(run_(MONDAY), 7, [], "plain", { results: [], seen }).issue.notices.some(([h]) => h === JOKES.blockade.quiet[0][0]);
    expect(quiet(true)).toBe(true); expect(quiet(false)).toBe(false);
  });
  it("shows a flag's name as text, whatever is in it", () => {
    const list = { blockades: [{ blockadeId: 1, island: "Kasidim Island", event: false, state: "completed", roundTime: sunday * 1000, winner: 1, teams: [{ teamId: 0, role: "defender", name: "[[Oops]] {ship}", roundsWon: 1 }, { teamId: 1, role: "attacker", name: "<b>& Sons</b>", roundsWon: 2 }] }] };
    for (let seed = 1; seed < 40; seed++) { const html = page(MONDAY, seed, { results: finished(JSON.stringify(list))!, seen: true }); expect(html).not.toContain("<b>& Sons"); expect(html).not.toContain("[["); expect(html).not.toContain("{ship}"); }
  });
});

describe("runs", () => {
  const T = Math.floor(Date.parse("2027-01-02T21:00:00Z") / 1000), WEEK = 7 * DAY; // a Saturday
  let id = 0;
  const b = (weeksAgo: number, island: string, winner: string, loser: string, held: boolean, more: Partial<BlockadeResult> = {}): BlockadeResult => ({ id: ++id, island, winner, loser, won: 2, lost: 0, held, king: null, end: T - weeksAgo * WEEK + id, ...more });
  const run = (list: BlockadeResult[], whole = [0, 1, 2, 3, 4].map((w) => weekOf(T) - w)) => runsOf({ whole, list }, [list[0]])[list[0].id];
  it("counts weekends in a row, and only when no weekend is missing", () => {
    const siege = [b(0, "Kiwara", "Anchors", "Whales", true), b(1, "Kiwara", "Anchors", "Eels", true), b(2, "Kiwara", "Anchors", "Whales", true)];
    expect(run(siege)).toEqual({ kind: "siege", n: 3 });
    expect(run(siege, [weekOf(T), weekOf(T) - 2])).toBeUndefined(); // last weekend's results were missed
    expect(run([siege[0], siege[2]])).toBeUndefined(); // nobody attacked it last weekend
    expect(run([b(0, "Kiwara", "Anchors", "Eels", true), b(1, "Kiwara", "Anchors", "Eels", true)])).toEqual({ kind: "again", n: 2 });
    expect(run([b(0, "Bowditch", "Eels", "Whales", false), b(1, "Bowditch", "Whales", "Anchors", false)])).toEqual({ kind: "hands", n: 2 });
  });
  it("counts a flag's losses and wins on any island, and stops at the other kind", () => {
    const lost = [b(0, "Pukru", "Anchors", "Whales", true), b(0, "Kasidim", "Eels", "Whales", true, { end: T - 9000 }), b(1, "Bowditch", "Crabs", "Whales", false), b(2, "Namath", "Whales", "Crabs", true)];
    expect(run(lost)).toEqual({ kind: "losing", n: 3 });
    expect(run(lost.slice(0, 2))).toBeUndefined();
    expect(run(lost, [weekOf(T)])).toBeUndefined();
    expect(run([b(0, "Pukru", "Anchors", "Whales", true), b(1, "Kasidim", "Anchors", "Eels", false), b(2, "Namath", "Anchors", "Crabs", false)])).toEqual({ kind: "winning", n: 3 });
    expect(run([b(0, "Pukru", "Anchors", "the Brigand King", true, { king: "lost" }), b(1, "Bowditch", "Crabs", "the Brigand King", true, { king: "lost" }), b(2, "Bowditch", "Crabs", "the Brigand King", true, { king: "lost" })])).toBeUndefined();
  });
  it("prints them, complete, and says each flag's run once", () => {
    const list = [b(0, "Pukru", "Anchors", "Whales", true), b(0, "Kasidim", "Whelks", "Whales", false), b(0, "Namath", "Crabs", "Whales", true), b(0, "Kiwara", "Eels", "Squids", true), b(1, "Kiwara", "Eels", "Squids", true)];
    const results = list.slice(0, 4), news = { results, seen: true, runs: runsOf({ whole: [weekOf(T), weekOf(T) - 1], list }, results) };
    const losing = JOKES.blockade.runs.losing.length;
    expect(losing).toBeGreaterThan(5);
    let notes = 0;
    for (let seed = 1; seed < 300; seed++) {
      const o = press(run_("2027-01-04"), seed, [], "plain", news).issue, all = o.blockades!.list.map(([, t]) => t).join(" ");
      expect(all).not.toMatch(/\{\w+\}|undefined/);
      expect(all).toMatch(/second|2 weekends|Weekend 2|gone again/);
      const other = press(run_("2027-01-06"), seed, [], "plain", news).issue.notices.map((n) => n.join(" ")).join(" ");
      expect(other).not.toMatch(/\{\w+\}|undefined/);
      if (/Whales|Squids/.test(other)) notes++;
    }
    expect(notes).toBeGreaterThan(20);
  });
  it("looks at every ocean once on a Monday, and again only if one didn't answer", async () => {
    const db = shelf(), monday = Math.floor(Date.parse("2027-01-04T12:00:00Z") / 1000), f = answers(JSON.stringify({ blockades: [] }));
    await mondayLook(db, monday - 300);
    expect(f).not.toHaveBeenCalled();
    for (const t of [0, 300, 7200, 20_000, 30 * 3600]) await mondayLook(db, monday + t);
    expect(f).toHaveBeenCalledTimes(3);
    await mondayLook(db, monday + 3 * DAY);
    expect(f).toHaveBeenCalledTimes(3);
    const down = shelf(), g = answers(null);
    await mondayLook(down, monday); await mondayLook(down, monday + 300); await mondayLook(down, monday + 3700);
    expect(g).toHaveBeenCalledTimes(6);
  });
});
