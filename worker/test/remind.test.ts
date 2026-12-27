// 1.8: "Remind me" for 2.0: one DM at once to check that DMs arrive, one when the admin says 2.0 is out, then nothing is kept.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { EACH_RUN } from "../src/remind";
import { cleanup } from "../src/retention";
import { signSession } from "../src/session";

const ADMIN = "100000000000000009", MATE = "100000000000000001", SECRET = "session-secret";
const secs = () => Math.floor(Date.now() / 1000);
afterEach(() => vi.unstubAllGlobals());

function setup(migrated = true) {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) if (migrated || !f.startsWith("0017")) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...v) => statement(sql, v),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { raw.prepare(sql).run(...params); return { meta: {} }; },
  });
  const db = { prepare: (sql: string) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } } as Db;
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, DISCORD_BOT_TOKEN: "bot", ASSETS: { fetch: async () => new Response("", { status: 404 }) } };
  // A stand-in for Discord: who got what, and what it answers for somebody
  const dms: { to: string; text: string }[] = [], answers: Record<string, number> = {};
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    if (url.endsWith("/users/@me/channels")) return Response.json({ id: `dm-${body.recipient_id}` });
    const to = url.match(/channels\/dm-(\d+)\/messages$/)![1];
    if (answers[to]) return Response.json({ code: 50007 }, { status: answers[to] });
    dms.push({ to, text: body.content });
    return Response.json({ id: "1" });
  });
  const at = secs();
  const ask = async (method: string, uid: string | null = MATE) => {
    const headers: Record<string, string> = uid ? { Authorization: `Bearer ${await signSession({ uid, name: "Mate", exp: at + 3600, checked: at, kind: "app" }, SECRET)}` } : {};
    const res = await worker.fetch(new Request("https://lists.example/api/remind", { method, headers }), env as never);
    return { status: res.status, data: (await res.json()) as { on?: boolean; reason?: string } };
  };
  const admin = async (path: string, form?: Record<string, string>) => {
    const c = await signSession({ uid: ADMIN, name: "Primer", exp: at + 3600, checked: at, kind: "admin" }, SECRET);
    let body: FormData | undefined;
    if (form) { body = new FormData(); for (const [k, v] of Object.entries(form)) body.append(k, v); }
    return worker.fetch(new Request(`https://lists.example${path}`, { method: form ? "POST" : "GET", headers: { Cookie: `ivt_session=${encodeURIComponent(c)}` }, body, redirect: "manual" }), env as never);
  };
  const page = async () => (await admin("/admin")).text();
  const act = async (form: Record<string, string>) => admin("/admin/do", { t: (await page()).match(/name="t" value="([0-9a-f]+)"/)![1], ...form });
  const tick = (cron = "*/5 * * * *") => worker.scheduled({ cron, scheduledTime: Date.now() }, env as never);
  const waiting = () => (raw.prepare("SELECT user_id FROM reminders ORDER BY asked_at, user_id").all() as { user_id: string }[]).map((r) => r.user_id);
  const add = (uid: string, when = at) => raw.prepare("INSERT INTO reminders (user_id, asked_at) VALUES (?, ?)").run(uid, when);
  return { db, raw, dms, answers, ask, page, act, tick, waiting, add };
}

describe("asking for it", () => {
  it("needs the app's sign-in", async () => {
    const s = setup();
    expect((await s.ask("POST", null)).status).toBe(401);
    expect(s.dms).toEqual([]);
  });
  it("sends one DM to show it works, remembers it once, and can be taken back", async () => {
    const s = setup();
    expect((await s.ask("GET")).data).toEqual({ on: false });
    expect((await s.ask("POST")).data).toEqual({ on: true });
    expect((await s.ask("POST")).data).toEqual({ on: true });
    expect(s.dms.map((d) => d.to)).toEqual([MATE]);
    expect(s.waiting()).toEqual([MATE]);
    expect((await s.ask("GET")).data).toEqual({ on: true });
    expect((await s.ask("DELETE")).data).toEqual({ on: false });
    expect(s.waiting()).toEqual([]);
  });
  it("never says yes to somebody the bot can't reach", async () => {
    const s = setup();
    s.answers[MATE] = 403;
    expect(await s.ask("POST")).toMatchObject({ status: 409, data: { on: false, reason: "dm_closed" } });
    s.answers[MATE] = 429;
    expect((await s.ask("POST")).status).toBe(502);
    expect(s.waiting()).toEqual([]);
  });
  it("before its table exists it says so, and the admin page, timer and cleanup go on", async () => {
    const s = setup(false);
    expect((await s.ask("POST")).status).toBe(503);
    expect(await s.page()).toContain("0017_reminders.sql");
    await s.tick();
    await cleanup(s.db, secs());
    expect(s.dms).toEqual([]);
  });
});

describe("when 2.0 is out", () => {
  it("nothing goes out before the admin says so, and that takes a second yes", async () => {
    const s = setup();
    s.add(MATE);
    await s.tick();
    expect(await (await s.act({ action: "remind-go" })).text()).toContain("can't be taken back");
    await s.tick();
    expect(s.dms).toEqual([]);
    expect((await s.act({ action: "remind-go", sure: "1" })).status).toBe(303);
    await s.tick("7,22,37,52 * * * *");
    expect(s.dms).toEqual([]);
    await s.tick();
    expect(s.dms).toHaveLength(1);
    expect(s.dms[0].text).toContain("Barnacle 2.0 is out");
    expect(s.waiting()).toEqual([]); // nothing is kept
    await s.tick();
    expect(s.dms).toHaveLength(1);
  });
  it("goes a few at a time, skips who can't be reached or is banned, and waits when Discord asks for it", async () => {
    const s = setup(), who = Array.from({ length: EACH_RUN + 2 }, (_, i) => `20000000000000000${i}`);
    who.forEach((u, i) => s.add(u, 1000 + i));
    s.answers[who[1]] = 403;
    s.raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, 1)").run(who[2]);
    await s.act({ action: "remind-go", sure: "1" });
    await s.tick();
    expect(s.dms.map((d) => d.to)).toEqual([who[0], who[3], who[4]]);
    s.answers[who[5]] = 429;
    await s.tick();
    expect(s.waiting()).toEqual(who.slice(5));
    delete s.answers[who[5]];
    await s.act({ action: "remind-stop" });
    await s.tick();
    expect(s.waiting()).toEqual(who.slice(5));
    await s.act({ action: "remind-go", sure: "1" });
    await s.tick();
    expect(s.waiting()).toEqual([]);
    expect(await s.page()).toContain("Everybody got theirs");
  });
  it("one nobody sent is gone after a year", async () => {
    const s = setup();
    s.add(MATE, secs() - 366 * 86_400); s.add(ADMIN);
    await cleanup(s.db, secs());
    expect(s.waiting()).toEqual([ADMIN]);
  });
});
