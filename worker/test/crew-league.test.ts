// The Crew League. Every crew here is made up; the pages are shaped like the game's.
import { afterEach, describe, expect, it, vi } from "vitest";
import { pressEdition, withSections } from "../src/bugle-edition";
import { CARD_BYTES, issuePage } from "../src/bugle-view";
import { addDays, awards, battleDays, climber, crewList, leagueLook, makeWeek, mondayOf, standings, type Week } from "../src/crew-league";
import { nth, span } from "../src/crew-league-table";
import { crewCard } from "../src/crew-league-view";
import type { Db } from "../src/db";
import worker from "../src/index";
import { setup } from "./bugle-admin";

const at = (t: string) => Date.parse(`${t}:00Z`) / 1000;
const row = (day: string, b: number, w: number, l: number) => `<tr><td>${day}</td>\n<td align="right">${b}</td>\n<td align="right">${w}</td>\n<td align="right">${l}</td>\n<td align="right">1</td>\n<td align="right">0</td>\n<td align="right">10 mins\n2 secs\n</td></tr>`;
const record = (days: [string, number, number, number][]) => `<title>Crew Battle Records</title><table>\n<tr><th colspan="7">Overall battle stats</th></tr>\n<tr><td><u>Date</u></td><td><u>Battles</u></td><td><u>Wins</u></td><td><u>Losses</u></td><td><u>PVP wins</u></td><td><u>PVP losses</u></td><td><u>Avg. duration</u></td></tr>\n${days.map((d) => row(...d)).join("\n")}\n</table><br><table><tr><th>Recent PVP battles</th></tr><tr><td>7 pirates from</td></tr></table>`;
/** The page of a crew that hasn't fought all week: no table of days at all. */
const idle = `<title>Crew Battle Records</title><table>\n<tr><th colspan="3">Recent PVP battles</th></tr>\n</table>\n<p><a href="info.wm?crewid=13">Back to crew info</a>`;
const fame = (names: Record<number, string>) => Object.entries(names).map(([id, n]) => `<td><a href="/yoweb/crew/info.wm?crewid=${id}">${n}</a></td>`).join("\n");
const crew = (id: number, battles: number, wins: number, losses: number, name = `Pretend Crew ${id}`) => ({ id, name, battles, wins, losses, days: 5, seconds: 600 });
afterEach(() => vi.unstubAllGlobals());

/** A server with the game's pages behind it. `NAMES` fight every day: battles, wins, losses. */
function game(names: Record<number, string>, daily: Record<number, [number, number, number]>) {
  const s = setup(), asked: { url: string; at: number }[] = [], down = new Set<string>(); let clock = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push({ url, at: clock });
    if ([...down].some((d) => url.includes(d))) return new Response("busy", { status: 503 });
    if (!url.startsWith("https://emerald.")) return new Response("busy", { status: 503 });
    if (url.includes("/ratings/")) return new Response(fame(names));
    const id = +url.split("=")[1], today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(clock * 1000));
    return new Response(daily[id] ? record(Array.from({ length: 7 }, (_, i) => [addDays(today, -1 - i), ...daily[id]] as [string, number, number, number])) : idle);
  });
  const db: Db = { prepare: (sql) => stmt(sql), batch: async (all) => { for (const x of all) await x.run(); } };
  const stmt = (sql: string, p: unknown[] = []): ReturnType<Db["prepare"]> => ({ bind: (...v) => stmt(sql, v), first: async () => (s.raw.prepare(sql).get(...p) as never) ?? null, all: async () => ({ results: s.raw.prepare(sql).all(...p) as never[] }), run: async () => ({ meta: { changes: s.raw.prepare(sql).run(...p).changes } }) });
  const run = async (from: string, to: string) => { for (clock = at(from); clock < at(to); clock += 300) await leagueLook(db, clock); };
  return { ...s, db, run, asked, down };
}

describe("the game's pages", () => {
  it("reads the crews and their days, and says when it isn't the page", () => {
    expect(crewList(fame({ 7: "Rum &amp; Co", 8: "- [[Dash]] -" }))).toEqual([{ id: 7, name: "Rum & Co" }, { id: 8, name: "- Dash -" }]);
    expect(crewList("<html>down for repairs</html>")).toBeNull();
    expect(battleDays(record([["2027-01-02", 1224, 1176, 38]]))).toEqual([{ day: "2027-01-02", battles: 1224, wins: 1176, losses: 38, pvpWins: 1, pvpLosses: 0, seconds: 602 }]);
    expect(battleDays(record([]))).toEqual([]);
    expect(battleDays(idle)).toEqual([]); expect(battleDays(idle.split("<p>")[0])).toBeNull(); // cut off halfway
    expect(battleDays("<html>down</html>")).toBeNull();
    expect(battleDays(record([["2027-01-02", 5, 4, 1]]).replace(">4<", ">four<"))).toBeNull();
  });
  it("knows a week, across the new year", () => {
    expect(["2026-12-28", "2027-01-01", "2027-01-03", "2027-01-04"].map(mondayOf)).toEqual(["2026-12-28", "2026-12-28", "2026-12-28", "2027-01-04"]);
    expect(span("2026-12-28")).toBe("Dec 28, 2026 to Jan 3, 2027"); expect(span("2027-01-04")).toBe("Jan 4 to Jan 10, 2027");
    expect([1, 2, 3, 4, 11, 12, 13, 21, 101, 111].map(nth).join(" ")).toBe("1st 2nd 3rd 4th 11th 12th 13th 21st 101st 111th");
  });
});

describe("the week's table", () => {
  const first: Week = { week: "2027-01-04", crews: standings([crew(1, 200, 150, 50), crew(2, 200, 190, 10), crew(3, 149, 100, 0), crew(4, 50, 40, 10), crew(5, 10, 10, 0), crew(6, 9, 9, 0), crew(7, 20, 0, 0)], null) };
  it("puts crews with crews that fought as much, by the share they won", () => {
    expect(first.crews.map((c) => [c.id, c.division, c.place])).toEqual([[2, "Krakens", 1], [1, "Krakens", 2], [3, "Sharks", 1], [4, "Sharks", 2], [5, "Crabs", 1], [6, null, 0], [7, null, 0]]);
    expect(first.crews.every((c) => c.move === null && !c.from)).toBe(true);
  });
  it("follows a crew from week to week", () => {
    const next: Week = { week: "2027-01-11", crews: standings([crew(1, 200, 199, 1), crew(2, 60, 60, 0), crew(3, 149, 100, 0), crew(8, 150, 150, 0)], first) };
    expect(next.crews.map((c) => [c.id, c.place, c.move, c.from, c.top])).toEqual([[8, 1, null, undefined, 1], [1, 2, 0, undefined, undefined], [3, 1, 0, undefined, 2], [2, 2, null, "Krakens", undefined]].map((x) => x));
    expect(awards(next).map((a) => [a.crew.id, a.text])).toEqual([[1, "most battles: 200"], [8, "best of all: 100% won"], [3, "longest at the top: 2 weeks"]]);
    expect(climber(next)).toBeUndefined();
  });
});

describe("reading and keeping the battles", () => {
  const names = { 11: "Pretend Pirates", 12: "Imaginary Navy", 13: "Quiet Quayside", 14: "Tiny Test Crew" }, daily: Record<number, [number, number, number]> = { 11: [30, 27, 3], 12: [30, 20, 10], 14: [2, 2, 0] };
  it("asks one page at a time, keeps every day from the first look, and makes Monday's table once", async () => {
    const g = game(names, daily);
    await g.run("2026-12-31T20:00", "2026-12-31T21:00");
    const mine = g.asked.filter((a) => a.url.includes("emerald"));
    expect(mine.map((a) => a.url.split("/").pop())).toEqual(["top_fame_97.html", ...[11, 12, 13, 14].map((id) => `battleinfo.wm?crewid=${id}`)]);
    expect(new Set(mine.map((a) => a.at)).size).toBe(mine.length);
    expect(g.raw.prepare("SELECT since FROM league_oceans WHERE ocean = 'Emerald'").get()).toEqual({ since: "2026-12-24" });
    await g.run("2026-12-31T21:00", "2027-01-04T12:00");
    expect(g.asked.filter((a) => a.url.includes("emerald"))).toHaveLength(5); // nothing more until Monday
    expect(g.raw.prepare("SELECT COUNT(*) AS n FROM league_weeks").get()).toEqual({ n: 0 });
    await g.run("2027-01-04T12:00", "2027-01-05T00:00");
    expect(g.raw.prepare("SELECT ocean, week FROM league_weeks").all()).toEqual([{ ocean: "Emerald", week: "2026-12-28" }]);
    const days = g.raw.prepare("SELECT MIN(day) AS a, MAX(day) AS b, COUNT(*) AS n FROM league_days WHERE crew = 11").get();
    expect(days).toEqual({ a: "2026-12-24", b: "2027-01-03", n: 11 });
    await g.run("2027-01-07T12:00", "2027-01-07T13:00"); await g.run("2027-01-11T12:00", "2027-01-11T13:00");
    expect(g.raw.prepare("SELECT week FROM league_weeks ORDER BY week").all()).toEqual([{ week: "2026-12-28" }, { week: "2027-01-04" }]);
    expect(g.raw.prepare("SELECT COUNT(*) AS n FROM league_days WHERE crew = 11 AND day >= '2027-01-01'").get()).toEqual({ n: 10 });
    expect((await g.open("/league")).text).toContain("Jan 4 to Jan 10, 2027");
  });
  it("tries a page that doesn't answer again an hour later, and makes the table without it after a day", async () => {
    const g = game(names, daily); await g.run("2026-12-31T20:00", "2026-12-31T21:00"); g.down.add("crewid=12"); g.asked.length = 0;
    await g.run("2027-01-04T12:00", "2027-01-05T12:00");
    const tries = g.asked.filter((a) => a.url.endsWith("=12")); expect(tries.length).toBeGreaterThan(20); expect(tries.length).toBeLessThan(25);
    expect(g.raw.prepare("SELECT COUNT(*) AS n FROM league_weeks").get()).toEqual({ n: 0 });
    await g.run("2027-01-05T12:00", "2027-01-05T13:30"); expect(g.raw.prepare("SELECT COUNT(*) AS n FROM league_weeks").get()).toEqual({ n: 1 });
  });
  it("makes no table for a week it only saw part of, and stops with the admin's button", async () => {
    const g = game(names, daily); await g.run("2026-12-30T20:00", "2026-12-30T22:00"); // since Dec 23, a Wednesday
    expect(g.raw.prepare("SELECT COUNT(*) AS n FROM league_weeks").get()).toEqual({ n: 0 });
    g.raw.prepare("INSERT INTO phone_market (ocean, at, note) VALUES ('*', 1, 'stopped')").run(); g.asked.length = 0;
    await g.run("2027-01-04T12:00", "2027-01-04T13:00"); expect(g.asked).toHaveLength(0);
  });
});

describe("the pages", () => {
  async function site() {
    const g = game({}, {}), week = "2026-12-28", names: [number, string, number, number, number][] = [[1, "Pretend Pirates", 200, 190, 10], [2, "Imaginary Navy", 210, 150, 60], [3, "Example <Raiders>", 60, 50, 10], [4, "Quiet Quayside", 4, 4, 0]];
    for (const [id, name, b, w, l] of names) {
      g.raw.prepare("INSERT INTO league_crews (ocean, id, name, seen_at) VALUES ('Emerald', ?, ?, 1)").run(id, name);
      g.raw.prepare("INSERT INTO league_days VALUES ('Emerald', ?, ?, ?, ?, ?, 0, 0, 600)").run(id, "2027-01-02", b, w, l);
    }
    await makeWeek(g.db, "Emerald", week, 1);
    return { ...g, week };
  }
  it("shows the league, finds a crew, and shows its card and what it brags about", async () => {
    const { open, db } = await site(), { text, status } = await open("/league");
    expect(status).toBe(200); expect(text).toContain("Pretend Pirates</a><small>200 battles"); expect(text).toContain("Example &lt;Raiders&gt;"); expect(text).not.toContain("Quiet Quayside</a>"); expect(text).not.toContain("noindex");
    const find = async (q: string) => worker.fetch(new Request(`https://barnacle.here/league/emerald?crew=${encodeURIComponent(q)}`), { DB: db } as never);
    expect((await find("pretend")).headers.get("Location")).toBe("https://barnacle.here/league/emerald/1");
    expect(await (await find("i")).text()).toContain('<ul class="found">');
    const none = await (await find('<img src=x>')).text(); expect(none).toContain("No crew called"); expect(none).not.toContain("<img src=x>");
    const page = (await open("/league/emerald/1?brag=battles")).text;
    expect(page).toContain("<b>1st</b><span>of 2 Krakens"); expect(page).toContain('<li class="on"><b>200</b>battles'); expect(page).toContain("https://barnacle.here/league/emerald/1?week=2026-12-28&amp;brag=battles"); expect(page).toContain("noindex");
    expect((await open("/league/emerald/4")).text).toContain("6 more battles and it would");
    expect((await open("/league/emerald/999")).status).toBe(404); expect((await open("/league/meridian")).text).toContain("The first table comes on a Monday");
    expect((await open("/league/atlantis")).status).toBe(404);
  });
  it("makes a card Discord takes, whatever the crew is called", async () => {
    const w: Week = { week: "2026-12-28", crews: standings([crew(1, 1099, 900, 100, "</script>**[Wide]**".padEnd(50, "*"))], null) }, card = crewCard("Emerald", w, w.crews[0], "days", "https://barnacle.here/league/emerald/1?week=2026-12-28&brag=days");
    expect(new TextEncoder().encode(card).length).toBeLessThan(CARD_BYTES); expect(card).not.toContain("</script>"); expect(JSON.parse(card).component.type).toBe(17); expect(card).toContain("**5 of 7** days at sea");
  });
  it("leaves a crew out when the admin says so, everywhere", async () => {
    const { open, say } = await site();
    expect((await say({ action: "league-hide", ocean: "Emerald", name: "pretend pirates", back: "/admin#league" })).text).toContain("The crew is left out of the league.");
    const { text } = await open("/league"); expect(text).not.toContain("Pretend Pirates"); expect(text).toMatch(/<td class="p">1<\/td><td><a[^>]*>Imaginary Navy/);
    expect((await open("/league/emerald/1")).status).toBe(404); expect((await open("/league/emerald?crew=pretend")).text).toContain("No crew called");
    expect((await say({ action: "league-show", ocean: "Emerald", id: "1", back: "/admin#league" })).text).toContain("The crew is back"); expect((await open("/league")).text).toContain("Pretend Pirates");
  });
  it("still answers before the database step", async () => {
    const { raw, open } = setup(); for (const t of ["oceans", "crews", "days", "weeks"]) raw.exec(`DROP TABLE league_${t}`);
    const { status, text } = await open("/league"); expect(status).toBe(200); expect(text).toContain("The first table comes on a Monday");
  });
});

describe("in the Bugle's ocean edition", () => {
  const before: Week = { week: "2026-12-28", crews: standings([crew(1, 200, 100, 100), crew(2, 200, 190, 10), crew(3, 200, 180, 20)], null) }, week: Week = { week: "2027-01-04", crews: standings([crew(1, 200, 199, 1), crew(2, 200, 190, 10), crew(3, 200, 180, 20)], before) };
  const paper = (seed: number, league: Week | null, skip: "league"[] = []) => pressEdition({ ocean: "Emerald", day: "2027-01-11", now: Date.now(), head: "", note: "", news: { results: [], seen: true }, pages: [], league, skip }, seed).issue;
  it("shares a Monday's front page with the blockades, and never has two bits of news with one title", () => {
    const news = { seen: true, results: [{ id: 5, island: "Doyle", winner: "Pretend Republic", loser: "Paper Armada", won: 3, lost: 1, held: false, king: null, end: 1 }] }, about: Record<string, number> = {};
    const table: Week = { week: "2027-01-04", crews: standings([crew(1, 200, 190, 10), crew(2, 200, 150, 50), crew(3, 200, 140, 60)], { week: "2026-12-28", crews: standings([crew(1, 200, 100, 100), crew(2, 200, 150, 50), crew(3, 200, 140, 60)], null) }) };
    for (let seed = 1; seed < 80; seed++) { const ed = pressEdition({ ocean: "Emerald", day: "2027-01-11", now: Date.now(), head: "", note: "", news, pages: [], league: table }, seed).issue.edition!; about[ed.about ?? "-"] = (about[ed.about ?? "-"] ?? 0) + 1; expect(new Set(ed.world.map((w) => w[0])).size).toBe(3); }
    expect(about.league).toBeGreaterThan(20); expect(about.blockades).toBeGreaterThan(20); expect(about.league + about.blockades).toBe(79);
  });
  it("puts the biggest climb in the headline and the top three in the paper", () => {
    for (let seed = 1; seed < 60; seed++) {
      const o = paper(seed, week), html = issuePage(o, "abc234", new Set(), null);
      expect(o.head).toContain("Pretend Crew 1"); expect(o.head).toContain("2"); expect(html).toContain("The Crew League"); expect(html).toContain("biggest climb: 2 places"); expect(html).toContain("<dd>600</dd><dt>battles in the league"); expect(o.scene).toBe("battle"); expect(`${o.head}${o.edition!.league!.intro}`).not.toMatch(/[{}]/);
      const without = withSections(o, ["league"], seed); expect(without.head).not.toContain("Pretend Crew"); expect(issuePage(without, "abc234", new Set(), null)).not.toMatch(/<\/span>The Crew League|battles in the league/);
      expect(paper(seed, week, ["league"]).head).not.toContain("Pretend Crew");
    }
    expect(issuePage(paper(1, null), "abc234", new Set(), null)).not.toContain("The Crew League");
  });
});
