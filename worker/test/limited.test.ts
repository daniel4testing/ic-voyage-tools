// 2.0: limited edition ships and paints, switched on and off on the admin page, and the list the app asks for.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { parseMaterials } from "../src/limited";
import type { LimitedList } from "../src/limited-data";
import { signSession } from "../src/session";

const ADMIN = "100000000000000009", SECRET = "session-secret", YULE = "Limited Edition: Sloop (Yuletide Class)", ALICE = "Limited Edition: Sloop (Alice Class)";
const secs = () => Math.floor(Date.now() / 1000);
function setup(migrated = true) {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) if (migrated || !f.startsWith("0016")) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...v) => statement(sql, v),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { raw.prepare(sql).run(...params); return { meta: {} }; },
  });
  const env = { DB: { prepare: (sql: string) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } } as Db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async () => new Response("", { status: 404 }) } };
  const at = secs(); // one sign-in: a form only works for the one it was shown to
  const admin = async (path: string, form?: [string, string][], uid = ADMIN) => {
    const c = await signSession({ uid, name: "Primer", exp: at + 3600, checked: at, kind: "admin" }, SECRET);
    let body: FormData | undefined;
    if (form) { body = new FormData(); for (const [k, v] of form) body.append(k, v); }
    return worker.fetch(new Request(`https://lists.example${path}`, { method: form ? "POST" : "GET", headers: { Cookie: `ivt_session=${encodeURIComponent(c)}` }, body, redirect: "manual" }), env as never);
  };
  const page = async (path = "/admin") => (await admin(path)).text();
  const act = async (...form: [string, string][]) => admin("/admin/do", [["t", (await page()).match(/name="t" value="([0-9a-f]+)"/)![1]], ...form]);
  const ask = (method = "GET") => worker.fetch(new Request("https://lists.example/api/limited", { method }), env as never);
  return { admin, page, act, ask, list: async () => (await (await ask()).json()) as LimitedList };
}
const recipe = (item: string, materials: string, ...more: [string, string][]): [string, string][] => [["action", "limited-recipe"], ["item", item], ["materials", materials], ["basic", "1"], ["skilled", "1"], ["expert", "1"], ...more];

describe("the list the app asks for", () => {
  it("starts with December's, needs no sign-in, and only answers questions", async () => {
    const s = setup();
    expect(await s.list()).toEqual({ on: ["Cranberry paint", YULE], recipes: [] });
    expect((await s.ask("POST")).status).toBe(405);
  });
  it("before its table exists, the app goes by the month and the admin page still opens", async () => {
    const s = setup(false);
    expect((await s.ask()).status).toBe(503);
    expect(await s.page()).toContain("0016_limited.sql");
  });
});

describe("the admin page", () => {
  it("ticks ships without touching the paints, and the other way round", async () => {
    const s = setup();
    expect((await s.act(["action", "limited-save"], ["kind", "ship"], ["on", ALICE])).status).toBe(303);
    expect((await s.list()).on).toEqual(["Cranberry paint", ALICE]);
    await s.act(["action", "limited-save"], ["kind", "paint"], ["on", "Plum paint"], ["on", "Wine paint"], ["on", "Nonsense paint"]);
    expect((await s.list()).on).toEqual([ALICE, "Plum paint"]); // wine has no recipe yet
    const page = await s.page();
    expect(page).toContain(`value="${ALICE}" checked`);
    expect(page).not.toContain(`value="${YULE}" checked`);
    expect(page).toMatch(/value="Wine paint" disabled/);
  });
  it("a recipe is written there, fixed and taken back", async () => {
    const s = setup();
    await s.act(...recipe("Wine paint", "12 hemp oil\n2 Madder, 1 thorianite"));
    expect((await s.list()).recipes).toEqual([["Wine paint", { "Hemp oil": 12, Madder: 2, Thorianite: 1 }, 1, 1, 1]]);
    await s.act(["action", "limited-save"], ["kind", "paint"], ["on", "Wine paint"]);
    expect((await s.list()).on).toContain("Wine paint");
    expect(await s.page("/admin?fix=Wine%20paint")).toContain("12 Hemp oil\n2 Madder\n1 Thorianite");
    await s.act(...recipe(YULE, "50 Iron"));
    expect((await s.list()).recipes.length).toBe(2);
    await s.act(["action", "limited-forget"], ["item", YULE]);
    await s.act(["action", "limited-forget"], ["item", "Wine paint"]);
    expect(await s.list()).toEqual({ on: [YULE], recipes: [] });
  });
  it("says what's wrong instead of saving it", async () => {
    const s = setup();
    const said = async (...f: [string, string][]) => (await s.act(...f)).text();
    expect(await said(...recipe("yule sloop", "1 Iron"))).toContain("the way the game does");
    expect(await said(...recipe("Wine paint", "Madder"))).toContain("isn&#39;t written like");
    expect(await said(...recipe("Wine paint", "2 Mader"))).toContain("Check the spelling");
    expect((await s.list()).recipes).toEqual([]);
    expect((await s.act(...recipe("Wine paint", "2 Grapes", ["anyway", "1"]))).status).toBe(303);
    expect(parseMaterials("0 Iron")).toBe("How many Iron?");
  });
  it("is only for the admin", async () => {
    const s = setup();
    expect((await s.admin("/admin/do", recipe("Wine paint", "2 Madder"), "100000000000000001")).status).toBe(403);
    expect((await s.admin("/admin/do", recipe("Wine paint", "2 Madder"))).status).toBe(400); // no form token
    expect((await s.list()).recipes).toEqual([]);
  });
});
