// 2.0: shoppes several people run together: who may do what, invites that work once, and saving on top of each other.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { cleanup } from "../src/retention";
import { signSession } from "../src/session";

const SECRET = "session-secret", ADMIN = "100000000000000009", now = () => Math.floor(Date.now() / 1000);
const ann = "100000000000000002", bob = "100000000000000003", cat = "100000000000000004";
const DATA = "bG9ja2VkIHNob3BwZSBkYXRh", NAME = "bG9ja2VkIG5hbWUgb2YgYSBwaXJhdGU=", KEY = "bG9ja2VkIGtleSBvZiB0aGUgc2hvcHBl", CODE = "0123456789abcdef0123456789abcdef";

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values), first: async () => (raw.prepare(sql).get(...params) as never) ?? null, all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) } } as never;
  const api = async (uid: string | null, path: string, body?: unknown, kind: "app" | undefined = "app") => {
    const token = uid && await signSession({ uid, name: "x", exp: now() + 3600, checked: now(), ...(kind ? { kind } : {}) } as never, SECRET);
    const res = await worker.fetch(new Request(`https://lists.barnacle.here/api/shoppes${path}`, { method: body === undefined ? "GET" : "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    return { status: res.status, data: (await res.json()) as any };
  };
  const share = async (uid = ann) => (await api(uid, "/new", { name: NAME, data: DATA })).data.id as string;
  const join = async (id: string, uid: string) => { await api(ann, `/${id}/invite`, { code: CODE, key: KEY }); return api(uid, "/join", { code: CODE, name: NAME }); };
  return { raw, db, env, api, share, join };
}

describe("sharing a shoppe", () => {
  it("needs the app's sign-in, and only takes what was locked", async () => {
    const o = setup();
    expect((await o.api(null, "")).status).toBe(401);
    expect((await o.api(ann, "/new", { name: "Pengybr is my name, readable", data: DATA })).status).toBe(400);
    expect((await o.api(ann, "/new", { name: NAME, data: '{"coffers":120000,"name":"x"}' })).status).toBe(400);
    const id = await o.share(), { data } = await o.api(ann, "");
    expect(data.shoppes).toEqual([{ id, owner: true, versions: { shoppe: 1 }, people: [expect.objectContaining({ name: NAME, owner: true, you: true })] }]);
    expect(JSON.stringify(data)).not.toContain(ann); // nobody's Discord ID leaves the server
    expect((await o.api(bob, "")).data.account).not.toBe(data.account);
  });
  it("lets somebody in once with a code, and nobody without one", async () => {
    const o = setup(), id = await o.share();
    for (const what of ["shoppe", "ledger"]) expect((await o.api(bob, `/${id}/${what}`)).status).toBe(404);
    expect((await o.api(bob, `/${id}/save`, { part: "shoppe", version: 1, data: DATA })).status).toBe(404);
    expect((await o.api(bob, `/${id}/invite`, { code: CODE, key: KEY })).status).toBe(404);
    await o.api(ann, `/${id}/invite`, { code: CODE, key: KEY });
    expect((await o.api(bob, "/join", { code: "f".repeat(32), name: NAME })).status).toBe(404);
    expect((await o.api(bob, "/join", { code: CODE })).data).toEqual({ id, key: KEY }); // a look first
    expect((await o.api(bob, `/${id}/shoppe`)).status).toBe(404);
    expect((await o.api(bob, "/join", { code: CODE, name: NAME })).data).toEqual({ id, key: KEY });
    expect((await o.api(bob, `/${id}/shoppe`)).data).toEqual({ version: 1, data: DATA });
    expect((await o.api(cat, "/join", { code: CODE, name: NAME })).status).toBe(404); // used
    expect((await o.api(bob, `/${id}/invite`, { code: CODE, key: KEY })).status).toBe(403);
    expect((await o.api(bob, "")).data.shoppes[0].people).toHaveLength(2);
  });
  it("an old invite and a replaced one don't work", async () => {
    const o = setup(), id = await o.share();
    await o.api(ann, `/${id}/invite`, { code: CODE, key: KEY });
    await o.api(ann, `/${id}/invite`, { code: "a".repeat(32), key: KEY });
    expect((await o.api(bob, "/join", { code: CODE })).status).toBe(404);
    o.raw.prepare("UPDATE shared_shoppe_invites SET expires_at = ?").run(now() - 1);
    expect((await o.api(bob, "/join", { code: "a".repeat(32) })).status).toBe(404);
  });
  it("never saves over what somebody hasn't seen", async () => {
    const o = setup(), id = await o.share(), save = (uid: string, part: string, version: number) => o.api(uid, `/${id}/save`, { part, version, data: DATA });
    await o.join(id, bob);
    expect((await save(ann, "shoppe", 1)).data).toEqual({ version: 2 });
    expect((await save(bob, "shoppe", 1))).toMatchObject({ status: 409, data: { again: true } });
    expect((await save(bob, "shoppe", 2)).data).toEqual({ version: 3 });
    expect((await save(bob, "ledger", 0)).data).toEqual({ version: 1 });
    expect((await save(ann, "ledger", 0)).status).toBe(409);
    expect((await save(ann, "somewhere", 0)).status).toBe(400);
  });
  it("only its owner takes people out; whoever is out sees nothing more", async () => {
    const o = setup(), id = await o.share();
    await o.join(id, bob); await o.join(id, cat);
    const people = (await o.api(ann, "")).data.shoppes[0].people as { id: string; owner: boolean; you: boolean }[], them = people[1], me = people[0];
    expect((await o.api(cat, `/${id}/remove`, { id: them.id })).status).toBe(403);
    await o.api(ann, `/${id}/invite`, { code: CODE, key: KEY });
    await o.api(ann, `/${id}/remove`, { id: them.id }); await o.api(ann, `/${id}/remove`, { id: me.id }); // not yourself
    expect((await o.api(bob, `/${id}/shoppe`)).data.gone).toBe(true);
    expect((await o.api(bob, "/join", { code: CODE })).status).toBe(404); // the open invite went with them
    expect((await o.api(ann, "")).data.shoppes[0].people).toHaveLength(2);
    await o.api(cat, `/${id}/leave`, {});
    expect((await o.api(cat, "")).data.shoppes).toEqual([]);
    await o.api(ann, `/${id}/leave`, {});
    for (const t of ["shared_shoppes", "shared_shoppe_parts", "shared_shoppe_people", "shared_shoppe_invites"]) expect(o.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()).toEqual({ n: 0 });
  });
  it("is deleted after a year nobody opened it", async () => {
    const o = setup(), old = await o.share(), kept = await o.share();
    o.raw.prepare("UPDATE shared_shoppes SET last_used = ? WHERE id = ?").run(now() - 366 * 86_400, old);
    await cleanup(o.db, now());
    expect(o.raw.prepare("SELECT id FROM shared_shoppes").all()).toEqual([{ id: kept }]);
    expect(o.raw.prepare("SELECT DISTINCT shoppe_id AS id FROM shared_shoppe_parts").all()).toEqual([{ id: kept }]);
  });
  it.each(["join", "supply"])("the page of /%s can't send what's in its link anywhere", async (name) => {
    const o = setup(), get = (p: string) => worker.fetch(new Request(`https://barnacle.here${p}`), o.env);
    const page = await get(`/${name}`);
    expect(await page.text()).toBe(`/${name}/page`);
    expect(page.headers.get("Content-Security-Policy")).toContain("connect-src 'none'");
    expect(page.headers.get("Referrer-Policy")).toBe("no-referrer");
    const script = readFileSync(new URL(`../../docs/site/${name}/page.js`, import.meta.url), "utf8");
    expect(script).not.toMatch(/fetch|XMLHttp|sendBeacon|\.src = [^"`]/);
  });
});
