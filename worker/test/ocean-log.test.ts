// barnacle.here/<ocean>, the ship's log, the menu and tabs every tool shares, and the front page's lines. Every name is made up.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ahead, entriesBefore } from "../src/ocean-log";
import { SPOT, forgetLines } from "../src/ocean-log-view";
import { buildSite } from "../scripts/build-help.mjs";
import { pressRelease } from "../src/bugle-releases";
import { setup } from "./bugle-admin";

const at = (t: string) => Date.parse(t) / 1000, NOW = "2027-01-12T20:00:00Z"; // a Tuesday
function filled() {
  vi.useFakeTimers({ now: new Date(NOW), toFake: ["Date"] }); forgetLines();
  const s = setup(), run = (sql: string, ...v: unknown[]) => s.raw.prepare(sql).run(...v);
  const paper = (code: string, day: string, ocean: string, head: string, more: object = {}) => run("INSERT INTO bugles (code, owner, run, issue, keys, hidden, created_at) VALUES (?, 'x', ?, ?, '[]', '[]', ?)", code, `edition:${code}`, JSON.stringify({ ...pressRelease("1.8", day), ocean, head, sub: "More inside.", edition: { ...pressRelease("1.8", day).edition, special: undefined, ...more } }), at(`${day}T20:00:00Z`));
  paper("aaaaa1", "2027-01-12", "Emerald", "[[Saltbeard]] buys every lime"); paper("aaaaa2", "2027-01-08", "", "Gulls on strike", { special: true }); paper("aaaaa3", "2027-01-11", "Emerald", "Not yet", { draft: "1" }); paper("aaaaa4", "2027-01-10", "Meridian", "Meridian only");
  for (const [d, wood] of [["2027-01-09", 20], ["2027-01-10", 20], ["2027-01-11", 25]] as const) run("INSERT INTO market_days (ocean, day, goods) VALUES ('Emerald', ?, ?)", d, JSON.stringify({ Wood: [wood, 90], Hemp: [30, 90] }));
  const crew = (id: number, name: string, division: string, wins: number) => ({ id, name, division, place: 1, move: null, battles: 200, wins, losses: 200 - wins, days: 7, seconds: 300 });
  run("INSERT INTO league_weeks (ocean, week, made_at, crews) VALUES ('Emerald', '2027-01-04', 1, ?)", JSON.stringify([crew(1, "Paper <Crew>", "Krakens", 180), crew(2, "Inkwell", "Sharks", 120)]));
  const side = (id: number, name: string, attacks: boolean, rounds: number) => ({ id, name, attacks, rounds, points: 1 });
  run("INSERT INTO blockades (ocean, id, weekend, ended_at, island, island_id, winner, flags, sides) VALUES ('Emerald', 1, '2027-01-09', 1, 'Manu', 1, 0, ',1,2,', ?)", JSON.stringify([side(1, "Paper Armada", true, 2), side(2, "Imaginary Navy", false, 1)]));
  return s;
}
afterEach(() => vi.useRealTimers());

describe("the ship's log", () => {
  it("has every tool's news, newest first, without drafts, other oceans' papers or pirates' names", async () => {
    const s = filled(), all = await entriesBefore(s.env.DB, "Emerald", "2027-01-13", at(NOW));
    expect(all.map((e) => [e.day, e.tool, e.title])).toEqual([["2027-01-12", "Bugle", "A pirate buys every lime"], ["2027-01-11", "Crews", "Paper <Crew> won 90% of its battles"], ["2027-01-11", "Market", "Wood went up 25%"], ["2027-01-10", "Blockades", "Paper Armada took Manu"], ["2027-01-08", "Bugle", "Gulls on strike"]]);
    expect(all[1].text).toBe("First of the Krakens last week. Also first: Inkwell of the Sharks.");
    expect(all[2]).toMatchObject({ text: "From 20 PoE the day before to 25.", link: "/market/emerald/wood?at=2027-01-11" });
    expect(all[3].text).toBe("They beat Imaginary Navy, 2 rounds to 1. 1 blockade that weekend, and 1 island changed hands.");
    const { status, text } = await s.open("/emerald");
    expect(status).toBe(200); expect(text).toContain("Today, January 12"); expect(text).toContain("Yesterday, January 11"); expect(text).toContain("Paper &lt;Crew&gt;");
    expect(text).not.toContain("Saltbeard"); expect(text).not.toContain("noindex"); expect(text).not.toContain("Not yet");
    for (const e of all) expect((await s.open(e.link)).status, e.link).toBe(200);
  });
  it("goes back in time, and then asks search engines to leave that page out", async () => {
    const s = filled(), { text } = await s.open("/Emerald?before=2027-01-10");
    expect(text).toContain("Gulls on strike"); expect(text).not.toContain("took Manu"); expect(text).toContain("noindex"); expect(text).not.toContain("Coming up");
    expect((await s.open("/emerald?before=2020-01-01")).text).toContain("first page");
    expect((await s.open("/emerald?before=2027-99-99")).status).toBe(200); expect((await s.open("/atlantis")).status).toBe(404);
  });
  it("says what's coming, and knows the holidays without blockades", async () => {
    const { env: { DB } } = filled(), days = async (o: "Emerald" | "Obsidian", t: string) => (await ahead(DB, o, at(t))).map((a) => `${a.day} ${a.title}`);
    expect(await days("Emerald", NOW)).toEqual(["2027-01-16 A weekend for blockades", "2027-01-18 A new Crew League table"]);
    expect(await days("Emerald", "2027-01-01T20:00:00Z")).toEqual(["2027-01-04 A new Crew League table", "2027-01-09 Blockades are back"]);
    expect(await days("Obsidian", "2027-01-04T20:00:00Z")).toEqual(["2027-01-04 The first Crew League table"]); // Monday, and it isn't there yet
  });
  it("still shows when a tool can't answer, or nothing has happened", async () => {
    const s = filled(); vi.spyOn(console, "warn").mockImplementation(() => {}); s.raw.exec("DROP TABLE market_days; DROP TABLE league_weeks");
    expect((await s.open("/emerald")).text).toContain("took Manu"); expect((await s.open("/cerulean")).status).toBe(200);
  });
});

describe("one site", () => {
  it("keeps the ocean on every tab, and has the same menu everywhere", async () => {
    const s = filled();
    for (const path of ["/meridian", "/league/meridian", "/league/blockades/meridian", "/market/meridian", "/bugle/papers/meridian"]) {
      const { text } = await s.open(path), fold = /<nav class="fold".*?<\/nav>/s.exec(text)![0];
      expect([...fold.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/meridian", "/bugle/papers/meridian", "/league/meridian", "/league/blockades/meridian", "/market/meridian"]);
      expect(text, path).toContain('<header class="site">'); expect(text, path).toContain('<footer class="sitefoot">'); expect(text.match(/<h1/g), path).toHaveLength(1);
      expect(text, path).not.toMatch(/href="\/(wait|play|live|phone|join|supply)"/);
    }
  });
  it("puts each ocean's newest line on the front page, few questions at a time, and the page stands without them", async () => {
    const s = filled(), file = String(buildSite()["index.html"]), ASSETS = { fetch: async () => new Response(file, { headers: { "content-type": "text/html" } }) };
    expect(file).toMatch(SPOT); expect(file).not.toMatch(/href="\/wait|href="\/play/);
    let asked = 0; const env = { ...s.env, ASSETS, DB: { ...s.env.DB, prepare: (sql: string) => { asked++; return s.env.DB.prepare(sql); } } };
    const text = await (await s.worker.fetch(new Request("https://barnacle.here/"), env as never)).text();
    expect(asked).toBeLessThan(45); // Cloudflare allows 50 in one visit
    expect(text).toContain("A pirate buys every lime"); expect(text).toContain("Meridian only"); expect(text).not.toContain("<!--log-->");
    forgetLines(); vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken = { ...env, DB: { prepare: () => { throw new Error("down"); } } };
    const page = await s.worker.fetch(new Request("https://barnacle.here/"), broken as never);
    expect(page.status).toBe(200); expect(await page.text()).toContain('href="/emerald"');
  });
});
