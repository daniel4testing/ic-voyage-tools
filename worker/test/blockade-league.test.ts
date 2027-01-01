// The Blockade League. The flags here are made up; the game's own list is the one it sent on December 20, 2026.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bestVictory, busiest, fightsIn, flagOf, islands, keepFights, ranked, roundsTable, saturdayOf, type Fight, type Side } from "../src/blockade-league";
import { flagCard, flagWeek, when } from "../src/blockade-league-view";
import { mondayLook } from "../src/bugle-blockades";
import { CARD_BYTES } from "../src/bugle-view";
import type { Db } from "../src/db";
import worker from "../src/index";
import { setup } from "./bugle-admin";

const real = (name: string) => readFileSync(new URL(`../../app/test/fixtures/blockades-${name}.json`, import.meta.url), "utf8");
const at = (t: string) => Date.parse(t) / 1000;
const NAMES: Record<number, string> = { 1: "Paper Armada", 2: "Imaginary Navy", 3: "Tea & Cannonballs", 4: "Sample & Sons", 5: "Fictional Few" };
/** One blockade as the game writes it. 0: the Brigand King. */
const raw = (id: number, end: string, island: string, attacker: number, defender: number | null, rounds: [number, number], more: object = {}, points: [number, number] = [0, 0]) => ({ blockadeId: id, island: `${island} Island`, islandId: id % 90, event: false, state: "completed", round: -1, roundTime: at(end) * 1000, winner: rounds[0] > rounds[1] ? 1 : 0,
  teams: [...(defender === null ? [] : [side(0, defender, "defender", rounds[1], points[1])]), side(1, attacker, "attacker", rounds[0], points[0])], ...more });
const side = (teamId: number, flag: number, role: string, roundsWon: number, points: number) => ({ teamId, flagId: flag || 900, name: flag ? NAMES[flag] : "Fleet of somebody shiny", role: flag ? role : "brigand_king", contender: true, points, roundsWon });
const sent = (...b: object[]) => JSON.stringify({ generatedAt: 1, blockades: b });
const fight = (id: number, weekend: string, island: string, a: number, d: number, won: "a" | "d", rounds: [number, number] = [2, 0]): Fight => { const s = (f: number, attacks: boolean, w: boolean): Side => ({ id: f, name: NAMES[f], attacks, rounds: rounds[w ? 0 : 1], points: null }); return { id, island, islandId: 1, weekend, end: at(`${weekend}T22:00:00Z`), winner: won === "d" ? 0 : 1, sides: [s(d, false, won === "d"), s(a, true, won === "a")] }; };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const dbOf = (raw: ReturnType<typeof setup>["raw"]): Db => { const stmt = (sql: string, p: unknown[] = []): ReturnType<Db["prepare"]> => ({ bind: (...v) => stmt(sql, v), first: async () => (raw.prepare(sql).get(...p) as never) ?? null, all: async () => ({ results: raw.prepare(sql).all(...p) as never[] }), run: async () => ({ meta: { changes: raw.prepare(sql).run(...p).changes } }) }); return { prepare: (sql) => stmt(sql), batch: async (all) => { for (const x of all) await x.run(); } }; };

describe("the game's list", () => {
  it("reads what the game really sent", () => {
    const all = fightsIn(real("emerald-2026-12-20-pukru-live"))!;
    expect(all.map((f) => [f.island, f.weekend, f.sides[f.winner].name, f.sides[f.winner].attacks, f.sides.map((s) => s.points).join("-")])).toEqual([
      ["Kiwara", "2026-12-19", "No Strings Attached", false, "86-53"], ["Kasidim", "2026-12-19", "Just Good Business", true, "0-185"], ["Blackthorpe", "2026-12-19", "No Bamboozles", false, "218-131"],
      ["Kakraphoon", "2026-12-19", "Ad Finem Maris", true, "0-269"], ["Bowditch", "2026-12-19", "Just Good Business", true, "0-181"], ["Caravanserai", "2026-12-19", "Just Good Business", true, "0-651"]]);
    expect(ranked(all, "attacks").map((r) => [r.name, r.won, r.tried, r.place])).toEqual([["Just Good Business", 3, 3, 1], ["Ad Finem Maris", 1, 1, 2]]);
    expect(ranked(all, "defenses").map((r) => r.name)).toEqual(["No Strings Attached", "No Bamboozles"]); // one of one, one of two
    expect(fightsIn(real("cerulean-2026-12-18"))).toEqual([]);
    for (const bad of ["", "<html>", "{}", "[]", "null"]) expect(fightsIn(bad)).toBeNull();
  });
  it("leaves out events and blockades nobody attacked or won, and knows which side the Brigand King is on", () => {
    const end = "2027-01-09T23:00:00Z", all = fightsIn(sent(raw(1, end, "Manu", 1, 2, [2, 0], { event: true }), raw(2, end, "Manu", 1, 2, [0, 1], { state: "active" }), raw(3, end, "Manu", 1, 2, [0, 0], { winner: -1 }),
      raw(4, end, "Manu", 0, 2, [2, 1]), raw(5, end, "Doyle", 1, 0, [2, 0]), raw(6, end, "Halley", 1, null, [2, 0]), raw(7, end, "Lincoln", 1, 2, [1, 1], { winner: 0 }), { ...raw(8, end, "Kent", 1, 2, [0, 2]), teams: [side(0, 2, "defender", 2, 0)] }))!;
    expect(all.map((f) => f.id)).toEqual([4, 5, 6, 7]);
    expect(all.slice(0, 2).map((f) => f.sides.map((s) => [s.name, s.attacks]))).toEqual([[["Imaginary Navy", false], ["the Brigand King", true]], [["the Brigand King", false], ["Paper Armada", true]]]);
    expect(ranked(all, "attacks").map((r) => [r.name, r.won])).toEqual([["Paper Armada", 2]]); // the King has no place
  });
  it("puts a blockade in the weekend it was fought, by the game's own days", () => {
    expect(["2027-01-09T20:30:00Z", "2027-01-10T20:00:00Z", "2027-01-11T02:00:00Z", "2027-01-11T09:00:00Z"].map((t) => saturdayOf(at(t)))).toEqual(Array(4).fill("2027-01-09"));
    expect(["2027", "2027-01", "2027-01-09", "2027-01-30", "2027-07-31", "2022-12-31"].map(when)).toEqual(["2027", "January 2027", "January 9 and 10, 2027", "January 30 and 31, 2027", "July 31 and August 1, 2027", "December 31, 2022 and January 1, 2023"]);
  });
});

describe("counting", () => {
  const W = ["2027-01-09", "2027-01-16", "2027-01-23"], all = [fight(1, W[0], "Manu", 1, 2, "d"), fight(2, W[0], "Doyle", 1, 4, "a"), fight(3, W[1], "Manu", 3, 2, "d"), fight(4, W[1], "Doyle", 5, 1, "a"), fight(5, W[2], "Manu", 3, 2, "a", [2, 1]), fight(6, W[2], "Kent", 1, 4, "a")];
  it("ranks by the most won, then by fewer tries, and shares a place", () => {
    expect(ranked(all, "attacks").map((r) => [r.place, r.name, r.won, r.tried])).toEqual([[1, "Paper Armada", 2, 3], [2, "Fictional Few", 1, 1], [3, "Tea & Cannonballs", 1, 2]]);
    expect(ranked([all[1], all[3]], "attacks").map((r) => r.place)).toEqual([1, 1]);
    expect(ranked([fight(1, W[0], "Manu", 1, 2, "a", [2, 1]), all[3]], "attacks").map((r) => [r.place, r.name])).toEqual([[1, "Fictional Few"], [2, "Paper Armada"]]); // fewer rounds lost
    expect(roundsTable(all, "won").map((r) => [r.place, r.name, r.won, r.lost])).toEqual([[1, "Imaginary Navy", 5, 2], [2, "Paper Armada", 4, 4], [3, "Fictional Few", 2, 0], [4, "Tea & Cannonballs", 2, 3]]);
    expect(roundsTable(all, "lost").map((r) => [r.place, r.name, r.lost])).toEqual([[1, "Sample & Sons", 4], [2, "Paper Armada", 4], [3, "Tea & Cannonballs", 3], [4, "Imaginary Navy", 2]]);
    expect(ranked(all, "wins")[0]).toMatchObject({ name: "Imaginary Navy", won: 2, tried: 3 });
    expect(busiest(all, true)).toEqual({ n: 3, names: ["Paper Armada"] }); expect(busiest([], true)).toBeNull();
    expect(islands(all).map((i) => [i.place, i.name, i.n, i.changed])).toEqual([[1, "Manu", 3, 1], [2, "Doyle", 2, 2], [3, "Kent", 1, 1]]);
  });
  it("finds the best victory: over whoever had been winning, then the clearest", () => {
    expect(bestVictory(all, all)).toMatchObject({ fight: { id: 5 }, loser: { name: "Imaginary Navy" }, form: 2 });
    expect(bestVictory(all.slice(0, 2), all)).toMatchObject({ fight: { id: 1 }, form: 0 }); // nothing before the first weekend
    const old = [fight(9, "2026-10-10", "Kent", 1, 4, "d"), fight(10, "2026-10-31", "Kent", 1, 4, "d")];
    expect(bestVictory([all[1]], [...old, ...all])!.form).toBe(1); // only ten weeks back
    const wide = fight(7, W[0], "Kent", 5, 4, "a"); wide.sides[1].points = 300; expect(bestVictory([all[0], wide], all)!.fight.id).toBe(7);
    expect(bestVictory([], all)).toBeNull();
  });
});

describe("keeping and showing them", () => {
  async function site() {
    const s = setup(), db = dbOf(s.raw);
    await keepFights(db, "Emerald", sent(raw(10, "2027-01-09T23:00:00Z", "Manu", 1, 2, [0, 2]), raw(11, "2027-01-10T19:00:00Z", "Doyle", 1, 4, [2, 1], {}, [150, 90])));
    await keepFights(db, "Emerald", sent(raw(20, "2027-02-06T23:00:00Z", "Manu", 3, 2, [2, 0], {}, [212, 190]), raw(21, "2027-02-06T23:00:00Z", "Kent", 0, 1, [0, 2]), raw(11, "2027-01-10T19:00:00Z", "Doyle", 1, 4, [2, 1], {}, [150, 90])));
    return { ...s, db };
  }
  it("keeps Monday's list for good, once each, and the Bugle's reading goes on without the tables", async () => {
    const s = setup(), db = dbOf(s.raw), f = vi.fn(async (url: string) => (url.startsWith("https://emerald.") ? new Response(real("emerald-2026-12-20-pukru-live")) : new Response("busy", { status: 503 }))); vi.stubGlobal("fetch", f);
    const monday = at("2026-12-21T12:05:00Z"); await mondayLook(db, monday); await mondayLook(db, monday + 300);
    expect(f).toHaveBeenCalledTimes(3); expect(s.raw.prepare("SELECT ocean, COUNT(*) AS n FROM blockades GROUP BY ocean").all()).toEqual([{ ocean: "Emerald", n: 6 }]);
    const bare = setup(); bare.raw.exec("DROP TABLE blockades"); vi.spyOn(console, "warn").mockImplementation(() => {}); await mondayLook(dbOf(bare.raw), monday);
    expect((bare.raw.prepare("SELECT results FROM blockade_news WHERE ocean = 'Emerald'").get() as { results: string }).results).toContain("Kasidim");
  });
  it("opens on the newest month, and shows a weekend and a year", async () => {
    const { open } = await site(), { status, text } = await open("/league/blockades");
    expect(status).toBe(200); expect(text).toContain("<h2>February 2027</h2>"); expect(text).toContain("2 blockades on 1 weekend"); expect(text).toContain('href="/league/blockades?at=2027-01" aria-label="Earlier"'); expect(text).toContain('<span class="step nx">'); expect(text).not.toContain("noindex");
    expect(text).toContain("Tea &amp; Cannonballs took Manu"); expect(text).toContain("They beat Imaginary Navy, who had won 1 blockade in the ten weeks before. It ended 2 - 0, with 212 to 190 points in the last round.");
    expect(text).toContain('<a href="/league/blockades?at=2027-02-06">Weekend</a>'); expect(text).toContain("Best attackers");
    const weekend = (await open("/league/blockades?at=2027-01-09")).text;
    expect(weekend).toContain("2 blockades, 1 island changed hands"); expect(weekend).toContain("<b><a href=\"/league/blockades/emerald/1?at=2027-01\">Paper Armada</a></b><small>took it</small>"); expect(weekend).toContain("Sample &amp; Sons"); expect(weekend).toContain("noindex");
    const year = (await open("/league/blockades/emerald?at=2027")).text; expect(year).toContain("4 blockades on 2 weekends"); expect(year).toContain("Month by month"); expect(year).toContain("Most rounds won"); expect(year).toContain("Most rounds lost"); expect(year).toContain("changed hands once");
    expect((await open("/league/blockades?at=1999")).text).toContain("February 2027");
    expect((await open("/league/blockades/meridian")).text).toContain("No blockades yet"); expect((await open("/league/blockades/obsidian")).text).toContain("No blockades on Obsidian"); expect((await open("/league/obsidian")).text).toContain('<a href="/league/blockades/obsidian">Blockade<span>&nbsp;League</span></a>');
  });
  it("says so while a weekend is still on", async () => {
    vi.useFakeTimers({ now: new Date("2027-02-07T18:00:00Z"), toFake: ["Date"] });
    expect((await (await site()).open("/league/blockades")).text).toContain("2 blockades on 1 weekend so far");
  });
  it("finds a flag, and shows its card and its blockades under its newest name", async () => {
    const { open, db, raw: box } = await site(), find = (q: string) => worker.fetch(new Request(`https://barnacle.here/league/blockades/emerald?flag=${encodeURIComponent(q)}`), { DB: db } as never);
    expect((await find("paper")).headers.get("Location")).toBe("https://barnacle.here/league/blockades/emerald/1"); expect(await (await find("a")).text()).toContain('<ul class="found">');
    const none = await (await find("<img src=x>")).text(); expect(none).toContain("No flag called"); expect(none).not.toContain("<img src=x>");
    const jan = (await open("/league/blockades/emerald/1?at=2027-01")).text;
    expect(jan).toContain("<b>1st</b><span>of 1 attacker<br><em>won 1 of 2</em>"); expect(jan).toContain('<li class="on"><b>1 of 2</b>islands taken</li>'); expect(jan).toContain("https://barnacle.here/league/blockades/emerald/1?brag=attacks&amp;at=2027-01"); expect(jan).toContain("noindex"); expect(jan).toContain("Rounds: 2 won, 3 lost");
    expect((await open("/league/blockades/emerald/1")).text).toContain("of 2 defenders"); expect((await open("/league/blockades/emerald/1")).text).toContain("The Brigand King");
    expect((await open("/league/blockades/emerald/1?at=2027&brag=wins")).text).toContain("<b>1st</b><span>of 4 flags");
    expect((await open("/league/blockades/emerald/4")).text).toContain("1 blockade fought"); expect((await open("/league/blockades/emerald/900")).status).toBe(404); expect((await open("/league/blockades/emerald/77")).status).toBe(404);
    box.prepare("UPDATE blockades SET sides = replace(sides, 'Paper Armada', 'Cardboard Armada') WHERE id = 21").run();
    expect((await flagOf(db, "Emerald", 1))!.name).toBe("Cardboard Armada"); expect((await open("/league/blockades?at=2027")).text).not.toContain("Paper Armada");
  });
  it("makes a card Discord takes, whatever the flag is called", () => {
    const x = flagWeek([fight(1, "2027-01-09", "Manu", 1, 2, "a")], 1, "</script>**[Wide]**".padEnd(50, "*"), "2027-01-09", null), card = flagCard("Emerald", x, "https://barnacle.here/league/blockades/emerald/1?brag=attacks&at=2027-01");
    expect(new TextEncoder().encode(card).length).toBeLessThan(CARD_BYTES); expect(card).not.toContain("</script>"); expect(JSON.parse(card).component.type).toBe(17); expect(card).toContain("**1 of 1** islands taken"); expect(card).toContain("**1st** of 1 attacker");
  });
  it("leaves a flag out when the admin says so, everywhere", async () => {
    const { open, say } = await site();
    expect((await say({ action: "blockade-hide", ocean: "Emerald", name: "armada", back: "/admin#blockades" })).text).toContain("no flag with that whole name");
    expect((await say({ action: "blockade-hide", ocean: "Emerald", name: "paper armada", back: "/admin#blockades" })).text).toContain("The flag is left out of the Blockade League.");
    for (const p of ["", "?at=2027", "?at=2027-01-09", "/emerald/2", "/emerald?flag=paper"]) expect((await open(`/league/blockades${p}`)).text.replace(/value="[^"]*"|No flag called[^<]*/g, "").toLowerCase(), p).not.toContain("paper armada");
    expect((await open("/league/blockades?at=2027-01-09")).text).toMatch(/A flag that isn.{1,5}t shown/); expect((await open("/league/blockades/emerald/1")).status).toBe(404);
    expect((await say({ action: "blockade-show", ocean: "Emerald", id: "1", back: "/admin#blockades" })).text).toContain("The flag is back"); expect((await open("/league/blockades?at=2027")).text).toContain("Paper Armada");
  });
  it("still answers before the database step", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {}); const { raw: box, open } = setup(); box.exec("DROP TABLE blockades; DROP TABLE blockade_hidden");
    const { status, text } = await open("/league/blockades"); expect(status).toBe(200); expect(text).toContain("No blockades yet");
  });
});
