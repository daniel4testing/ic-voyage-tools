// 1.8: the weekend's blockades in The Barnacle Bugle, with the lists the game really sent on December 19 and 20, 2026.
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NEWS_DAYS, blockadeNews, finished } from "../src/bugle-blockades";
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

const run = (day: string): PillageFacts => ({ kind: "pillage", ocean: "Emerald", captain: "Captainpretend", ship: "Soggy Biscuit", day, hour: 21, minutes: 90, crew: ["Captainpretend", "Pretendpolly"], stayed: ["Captainpretend"], fresh: [], regular: null, sunk: false, rumOut: false, ex: [],
  battles: [{ name: "Grim Haddock", type: null, win: true, poe: 900, greedies: { Pretendpolly: 3 } }] });
const page = (day: string, seed: number, news: Parameters<typeof press>[4]) => issuePage(press(run(day), seed, [], "plain", news).issue, "abc234", new Set(), null);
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
    expect(await blockadeNews(shelf(), "Emerald", sunday)).toEqual({ results: [], seen: false });
    expect(await blockadeNews({ prepare: () => { throw new Error("no such table"); }, batch: async () => {} } as never, "Emerald", sunday)).toEqual({ results: [], seen: false });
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
    const with_ = Array.from({ length: 900 }, (_, i) => press(run(WEDNESDAY), i, [], "plain", news).issue);
    expect(with_.every((o) => !o.blockades)).toBe(true);
    const n = with_.filter((o) => news.results.some((r) => o.notices.some(([h, t]) => `${h} ${t}`.includes(r.island)))).length / 900;
    expect(n).toBeGreaterThan(0.27); expect(n).toBeLessThan(0.4);
    expect(with_.every((o) => o.notices.length === 4 && !JSON.stringify(o.notices).match(/\{\w+\}|undefined/))).toBe(true);
    const quiet = (seen: boolean) => press(run(MONDAY), 7, [], "plain", { results: [], seen }).issue.notices.some(([h]) => h === JOKES.blockade.quiet[0][0]);
    expect(quiet(true)).toBe(true); expect(quiet(false)).toBe(false);
  });
  it("shows a flag's name as text, whatever is in it", () => {
    const list = { blockades: [{ blockadeId: 1, island: "Kasidim Island", event: false, state: "completed", roundTime: sunday * 1000, winner: 1, teams: [{ teamId: 0, role: "defender", name: "[[Oops]] {ship}", roundsWon: 1 }, { teamId: 1, role: "attacker", name: "<b>& Sons</b>", roundsWon: 2 }] }] };
    for (let seed = 1; seed < 40; seed++) { const html = page(MONDAY, seed, { results: finished(JSON.stringify(list))!, seen: true }); expect(html).not.toContain("<b>& Sons"); expect(html).not.toContain("[["); expect(html).not.toContain("{ship}"); }
  });
});
