// The Bugle's daily draft and its DM, the admin page's list of papers, pieces from the leagues, and the paper about a new Barnacle.
import { afterEach, describe, expect, it, vi } from "vitest";
import { dailyDraft, handleDraftButton } from "../src/bugle-daily";
import { blockadeNotes, crewNotes, type Blockades } from "../src/bugle-leagues";
import { desk, seeded, type Issue } from "../src/bugle-press";
import { sendPapers } from "../src/bugle-news";
import { putOut } from "../src/bugle-print";
import { pressRelease, RELEASES } from "../src/bugle-releases";
import type { Row } from "../src/bugle-shared";
import { issuePage } from "../src/bugle-view";
import { ADMIN, setup } from "./bugle-admin";

afterEach(() => vi.unstubAllGlobals());
const at = (iso: string) => Date.parse(iso) / 1000, NEWS = "300000000000000001", POST = "400000000000000001";

function start() {
  const s = setup(), calls: { method: string; url: string; body: any }[] = [], refuse: Record<string, number> = {};
  Object.assign(s.env, { BARNACLE_GUILD_ID: "200000000000000001", DISCORD_BOT_TOKEN: "bot" });
  vi.stubGlobal("fetch", async (url: string, init?: { method?: string; body?: unknown }) => {
    if (!String(url).startsWith("https://discord.com")) return new Response("", { status: 404 });
    calls.push({ method: init!.method!, url: String(url).replace("https://discord.com/api/v10", ""), body: typeof init!.body === "string" ? JSON.parse(init!.body) : null });
    const no = Object.entries(refuse).find(([part]) => String(url).includes(part));
    if (no) return Response.json({}, { status: no[1] });
    return init!.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ id: POST });
  });
  const papers = () => (s.raw.prepare("SELECT * FROM bugles ORDER BY rowid").all() as Row[]).map((row) => ({ row, o: JSON.parse(row.issue) as Issue }));
  const market = (day: string) => s.raw.prepare("INSERT INTO market_days (ocean, day, goods, places) VALUES ('Emerald', ?, ?, '{}')").run(day, JSON.stringify({ Iron: [40, 50], Wood: [40, 50], Swill: [20, 300] }));
  const press = async (id: string, now: number, uid = ADMIN) => { const work: Promise<unknown>[] = [], said = await handleDraftButton({ type: 3, user: { id: uid, username: "x" }, data: { custom_id: id } } as never, s.env as never, (w) => work.push(w), now); await Promise.all(work); return said; };
  const buttons = () => (calls.filter((c) => c.body?.components).at(-1)!.body.components[0].components as { custom_id?: string }[]).flatMap((b) => b.custom_id ?? []);
  return { ...s, calls, refuse, papers, market, press, buttons, tick: (iso: string) => dailyDraft(s.env as never, at(iso)) };
}

describe("the daily draft", () => {
  it("is printed once a day, when the prices are in, and the admin gets a DM about it", async () => {
    const s = start();
    expect(await s.tick("2027-01-05T09:55:00Z")).toBe(false); expect(await s.tick("2027-01-05T10:05:00Z")).toBe(false);
    s.market("2027-01-05");
    expect(await s.tick("2027-01-05T10:10:00Z")).toBe(true); expect(await s.tick("2027-01-05T10:15:00Z")).toBe(false); expect(await s.tick("2027-01-06T05:00:00Z")).toBe(false);
    const [{ row, o }] = s.papers();
    expect(s.papers()).toHaveLength(1); expect(o.edition!.draft).toMatch(/^[0-9a-f]{16}$/);
    expect((await s.open(`/bugle/${row.code}`)).status).toBe(404);
    expect(s.calls.map((c) => c.url)).toEqual(["/users/@me/channels", `/channels/${POST}/messages`]);
    expect(s.calls[0].body).toEqual({ recipient_id: ADMIN });
    expect(s.calls[1].body.content).toContain(`/bugle/${row.code}?draft=${o.edition!.draft}`); expect(s.calls[1].body.allowed_mentions).toEqual({ parse: [] });
  });
  it("comes without the prices when those stay away", async () => {
    const s = start();
    expect(await s.tick("2027-01-05T12:55:00Z")).toBe(false); expect(await s.tick("2027-01-05T13:00:00Z")).toBe(true);
    expect(s.papers()[0].o.edition!.fresh).toBe(0); expect(s.calls[1].body.content).toContain("only jokes");
  });
  it("waits on a Monday for the blockades and the Crew League's table, but not all day", async () => {
    const s = start(); s.market("2027-01-11");
    const crews = [{ id: 1, name: "Pretend Crew", battles: 200, wins: 150, losses: 50, days: 5, seconds: 600, division: "Krakens", place: 1, move: null }];
    for (const t of ["10:05", "13:00", "15:55"]) expect(await s.tick(`2027-01-11T${t}:00Z`)).toBe(false);
    s.raw.prepare("INSERT INTO league_weeks (ocean, week, made_at, crews) VALUES ('Emerald', '2027-01-04', 1, ?)").run(JSON.stringify(crews));
    expect(await s.tick("2027-01-11T11:55:00Z")).toBe(false); expect(await s.tick("2027-01-11T16:10:00Z")).toBe(true);
    expect(s.papers()[0].o.edition!.league!.week).toBe("2027-01-04");
    s.market("2027-01-18"); expect(await s.tick("2027-01-18T17:55:00Z")).toBe(false); expect(await s.tick("2027-01-18T18:00:00Z")).toBe(true);
  });
  it("makes way for the next day's, unless the admin changed it", async () => {
    const s = start();
    await s.tick("2027-01-05T13:00:00Z"); await s.tick("2027-01-06T13:00:00Z");
    expect(s.papers().map((p) => p.o.date)).toEqual(["Wednesday, January 6"]);
    await s.say({ action: "bugle-head", id: s.papers()[0].row.code, head: "Keep me" });
    await s.tick("2027-01-07T13:00:00Z");
    expect(s.papers().map((p) => p.o.date)).toEqual(["Wednesday, January 6", "Thursday, January 7"]); expect(s.papers()[0].o.head).toBe("Keep me");
  });
  it("isn't printed when the admin already printed that ocean's paper, or for an ocean that isn't ticked", async () => {
    const s = start();
    await s.say({ action: "bugle-edition", ocean: "Emerald" }); s.raw.prepare("UPDATE bugles SET created_at = ?").run(at("2027-01-05T09:00:00Z"));
    expect(await s.tick("2027-01-05T13:00:00Z")).toBe(false);
    await s.say({ action: "bugle-daily", daily: "Cerulean" });
    expect(s.raw.prepare("SELECT ocean FROM bugle_daily").all()).toEqual([{ ocean: "Cerulean" }]);
    s.raw.prepare("UPDATE bugle_daily SET day = ''").run();
    await s.tick("2027-01-06T13:00:00Z");
    expect(s.papers().at(-1)!.o.ocean).toBe("Cerulean"); expect(s.papers()).toHaveLength(2);
    await s.say({ action: "bugle-daily" }); expect(await s.tick("2027-01-07T13:00:00Z")).toBe(false);
  });
  it("is printed all the same after a private paper", async () => {
    const s = start();
    await s.say({ action: "bugle-edition", ocean: "Emerald" }); await s.say({ action: "bugle-publish", id: s.papers()[0].row.code, private: "1" });
    s.raw.prepare("UPDATE bugles SET created_at = ?").run(at("2027-01-05T09:00:00Z"));
    expect(await s.tick("2027-01-05T13:00:00Z")).toBe(true);
  });
});

describe("the DM's buttons", () => {
  it("publish the draft, and the bot posts it", async () => {
    const s = start(); s.raw.prepare("INSERT INTO bugle_channel (id, channel, name, news) VALUES (1, ?, 'bugle', 1)").run(NEWS);
    await s.tick("2027-01-05T13:00:00Z");
    const [out] = s.buttons(), { code } = s.papers()[0].row, now = at("2027-01-05T14:00:00Z");
    expect((await s.press(out, now, "100000000000000001")).data!.content).toContain("Only the editor"); expect(s.papers()[0].o.edition!.draft).toBeTruthy();
    s.calls.length = 0;
    const said = await s.press(out, now);
    expect(said).toMatchObject({ type: 7, data: { components: [] } }); expect(said.data!.content).toContain(`https://barnacle.here/bugle/${code}`);
    expect(s.papers()[0].o.edition!.draft).toBeUndefined(); expect(s.papers()[0].row.created_at).toBe(now);
    expect(s.calls.map((c) => c.url)).toEqual([`/channels/${NEWS}/messages`, `/channels/${NEWS}/messages/${POST}/crosspost`]);
    expect((await s.press(out, now)).data!.content).toContain("already out"); expect(s.calls).toHaveLength(2);
    await s.tick("2027-01-06T13:00:00Z"); expect(s.papers()).toHaveLength(2); // a published one is never thrown away
  });
  it("tell the admin when the post failed, throw a draft away, and leave a newer one alone", async () => {
    const s = start(); s.raw.prepare("INSERT INTO bugle_channel (id, channel, name, news) VALUES (1, ?, 'bugle', 1)").run(NEWS);
    await s.tick("2027-01-05T13:00:00Z");
    const first = s.buttons();
    await s.say({ action: "bugle-again", id: s.papers()[0].row.code });
    expect((await s.press(first[0], 1)).data!.content).toContain("printed this one again"); expect(s.papers()[0].o.edition!.draft).toBeTruthy();
    await s.tick("2027-01-06T13:00:00Z");
    const [out] = s.buttons(); s.refuse[`/channels/${NEWS}`] = 403;
    await s.press(out, 1); expect(s.calls.at(-1)!.body.content).toContain("isn't in Discord yet");
    await s.tick("2027-01-07T13:00:00Z"); const n = s.papers().length;
    await s.press(s.buttons()[1], 1); expect(s.papers()).toHaveLength(n - 1); expect((await s.press(s.buttons()[1], 1)).data!.content).toContain("gone");
  });
});

describe("the admin page", () => {
  it("lists every paper that's out, a page at a time", async () => {
    const s = start();
    for (let i = 0; i < 25; i++) s.raw.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, '[]', ?)").run(`aaaa${i + 10}`, ADMIN, `edition:${i}`, JSON.stringify({ ...pressRelease("1.8", "2027-01-05"), head: `Number ${i}.` }), 1_800_000_000 - i * 100);
    const one = await s.admin(), two = await s.admin(undefined, undefined, "?papers=2");
    expect(one).toContain("Papers that are out (25)"); expect(one).toContain("Number 19."); expect(one).not.toContain("Number 20."); expect(one).toContain("papers=2#bugle-out");
    expect(two).toContain("Number 24."); expect(two).not.toContain("Number 19."); expect(two).toContain("Newer papers");
  });
  it("changes a headline, and takes a paper back without sending it twice", async () => {
    const s = start(); s.raw.prepare("INSERT INTO bugle_channel (id, channel, name, news) VALUES (1, ?, 'bugle', 1)").run(NEWS);
    await s.say({ action: "bugle-edition", ocean: "Emerald" });
    const { code } = s.papers()[0].row;
    await s.say({ action: "bugle-publish", id: code }); s.raw.prepare("UPDATE bugles SET created_at = created_at - 5000").run();
    const was = s.papers()[0].row.created_at;
    expect((await s.say({ action: "bugle-head", id: code, head: "  New [[words]] " })).text).toContain("keeps the old headline"); expect(s.papers()[0].o.head).toBe("New words");
    await s.say({ action: "bugle-back", id: code });
    expect((await s.open(`/bugle/${code}`)).status).toBe(404); expect(s.calls.at(-1)).toMatchObject({ method: "DELETE" });
    await s.say({ action: "bugle-publish", id: code });
    expect((await s.open(`/bugle/${code}`)).text).toContain("New words"); expect(s.papers()[0].row.created_at).toBe(was); expect(s.papers()[0].o.edition!.out).toBeUndefined();
    expect(await putOut(s.env.DB, s.papers()[0].row, 1)).toBeNull();
  });
});

describe("a private paper", () => {
  const everywhere = ["/emerald", "/bugle/papers", "/bugle/papers/emerald", "/bugle/feed.xml", "/bugle/emerald.xml"];
  it("opens with its link, and is nowhere else", async () => {
    const s = start(); s.raw.prepare("INSERT INTO bugle_channel (id, channel, name, news) VALUES (1, ?, 'bugle', 1)").run(NEWS);
    await s.say({ action: "bugle-edition", ocean: "Emerald", head: "Hush" }); const { code } = s.papers()[0].row, seen = async () => (await Promise.all(everywhere.map((a) => s.open(a)))).filter((r) => r.text.includes(code)).length;
    s.calls.length = 0;
    await s.say({ action: "bugle-publish", id: code, private: "1" });
    expect((await s.open(`/bugle/${code}`)).status).toBe(200); expect((await s.open(`/bugle/${code}`)).text).toContain("noindex"); expect(await seen()).toBe(0); expect(s.calls).toEqual([]);
    s.raw.prepare("INSERT INTO bugle_readers (id, kind, channel, told_at, asked_at) VALUES ('100000000000000001', 'dm', '900000000000000001', 1, 1)").run();
    const later = Math.floor(Date.now() / 1000) + 3600;
    expect(await sendPapers(s.env as never, later)).toBe(0);
    await s.say({ action: "bugle-post", id: code }); expect(s.calls).toEqual([]);
    await s.say({ action: "bugle-public", id: code }); expect(await seen()).toBe(5); expect(s.calls.map((c) => c.method)).toEqual(["POST", "POST"]);
    await s.say({ action: "bugle-private", id: code }); expect(await seen()).toBe(0); expect(s.calls.at(-1)!.method).toBe("DELETE"); expect(await s.admin()).toContain("<b>Private</b>");
    await s.say({ action: "bugle-back", id: code }); await s.say({ action: "bugle-publish", id: code }); expect(await seen()).toBe(5);
  });
});

describe("the paper about a new Barnacle", () => {
  it("is a draft first, and asks once more before it goes out", async () => {
    const s = start();
    await s.say({ action: "bugle-release", version: "1.8" });
    const { row, o } = s.papers()[0], page = (await s.open(`/bugle/${row.code}?draft=${o.edition!.draft}`)).text;
    expect(page).toContain("Get Barnacle 1.8"); expect(page).toContain("Also new aboard"); expect(page).not.toMatch(/undefined|\{\w+\}|Made from/);
    expect(await s.admin({ action: "bugle-publish", id: row.code, release: "1.8" })).toContain("Can everybody download Barnacle 1.8 now?"); expect(s.papers()[0].o.edition!.draft).toBeTruthy();
    await s.say({ action: "bugle-publish", id: row.code }); expect(s.papers()[0].o.edition!.draft).toBeTruthy();
    await s.say({ action: "bugle-publish", id: row.code, release: "1.8", sure: "1" }); expect(s.papers()[0].o.edition!.draft).toBeUndefined();
    await s.say({ action: "bugle-release", version: "constructor" }); expect(s.papers()).toHaveLength(1);
  });
  it("is short enough for the page, for each version", () => {
    for (const v of Object.keys(RELEASES)) { const o = pressRelease(v, "2027-01-05")!; expect(o.head.length).toBeLessThan(90); expect(issuePage(o, "abc234", new Set(), null)).not.toContain("undefined"); }
  });
});

describe("pieces from the leagues", () => {
  const crew = (name: string, more = {}) => ({ id: name.length, name, division: "Sharks", battles: 100, wins: 80, losses: 20, seconds: 7200, place: 1, top: 3, move: 0, ...more });
  it("say each thing once in a week", () => {
    const week = { week: "2027-01-04", crews: [crew("Pretend Crew"), crew("Bogus Bunch", { battles: 300, wins: 150, losses: 150, top: 1, place: 2 })] } as never, told = new Set<string>();
    for (let i = 0; i < 12; i++) { const some = crewNotes(desk(seeded(i), {}, new Set(), []), week, told, 2); for (const n of some) { expect(told.has(n.key)).toBe(false); expect(`${n.fact}${n.text}`).not.toMatch(/\{|undefined|NaN/); told.add(n.key); } }
    expect(told.size).toBeGreaterThan(3); expect(crewNotes(desk(seeded(1), {}, new Set(), []), week, told, 2)).toEqual([]);
  });
  it("never name a flag that asked to be left out", () => {
    const fight = (id: number, island: string) => ({ id, weekend: "2027-01-02", island, sides: [{ id: 0, name: "Shy Flag", king: false, points: 3, rounds: 3, attacker: true }, { id: 5, name: "Loud Flag", king: false, points: 0, rounds: 0, attacker: false }], winner: 0, rounds: 3 });
    const all = [fight(1, "Pretend Isle"), fight(2, "Bogus Key"), fight(3, "Pretend Isle")] as never, b = { weekend: "2027-01-02", fights: all, all, month: all, year: all } as Blockades;
    for (let i = 0; i < 10; i++) expect(JSON.stringify(blockadeNotes(desk(seeded(i), {}, new Set(), []), b, new Set(), 9))).not.toContain("Shy Flag");
  });
});

describe("search engines", () => {
  it("may list an edition that names no pirate, and nothing else", async () => {
    const s = start(), add = (code: string, run: string, o: object) => s.raw.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, '[]', ?)").run(code, ADMIN, run, JSON.stringify({ ...pressRelease("1.8", "2027-01-05"), ...o }), Math.floor(Date.now() / 1000));
    const ed = pressRelease("1.8", "2027-01-05")!.edition!;
    add("aaaaa2", "edition:1", {}); add("aaaaa3", "edition:2", { head: "[[Saltbeard]] did it" }); add("aaaaa4", "edition:3", { edition: { ...ed, draft: "0123456789abcdef" } }); add("aaaaa5", "trip-1", { edition: undefined });
    expect((await s.open("/bugle/aaaaa2")).text).toContain('<link rel="canonical" href="https://barnacle.here/bugle/aaaaa2">'); expect((await s.open("/bugle/aaaaa2")).text).not.toContain("noindex");
    for (const at of ["/bugle/aaaaa3", "/bugle/aaaaa4?draft=0123456789abcdef", "/bugle/aaaaa5", "/bugle/aaaaa2/names", "/bugle/zzzzzz"]) expect((await s.open(at)).text).toContain("noindex");
  });
});
