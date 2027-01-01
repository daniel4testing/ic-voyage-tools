// For the tests of the Bugle's papers from the admin page: a database, the admin page with its buttons, and the site.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import type { Content, Look } from "../src/page-view";
import { signSession } from "../src/session";

const SECRET = "session-secret";
export const ADMIN = "100000000000000009", now = () => Math.floor(Date.now() / 1000);

export function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async () => new Response("nope", { status: 404 }) } };
  const page = (pirate: string, l: Look, c: Content, more: { on?: number; ocean?: string; down?: number } = {}) => raw.prepare("INSERT INTO pirate_pages (key, address, ocean, pirate, owner, owner_name, is_on, taken_down, look, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'Secretdiscord', ?, ?, ?, ?, 1, ?)")
    .run(`${more.ocean ?? "Emerald"}/${pirate}`.toLowerCase(), `${more.ocean ?? "Emerald"}/${pirate}`.toLowerCase(), more.ocean ?? "Emerald", pirate, `1000000000000000${pirate.length + 10}`, more.on ?? 1, more.down ?? 0, JSON.stringify(l), JSON.stringify(c), now());
  const since = now(); // one sign-in for the whole test: the form's token belongs to it, so a new one each second would refuse a press now and then
  const cookie = async (uid: string) => `ivt_session=${await signSession({ uid, name: "Admin", exp: since + 3600, checked: since, kind: "admin" }, SECRET)}`;
  const admin = async (form?: Record<string, string> | [string, string][], uid = ADMIN, query = "") => {
    const headers = { Cookie: await cookie(uid) };
    const text = await (await worker.fetch(new Request(`https://lists.barnacle.here/admin${query}`, { headers }), env as never)).text();
    if (!form) return text;
    const t = /name="t" value="([^"]+)"/.exec(text)?.[1] ?? "";
    const res = await worker.fetch(new Request("https://lists.barnacle.here/admin/do", { method: "POST", headers, body: new URLSearchParams([["t", t], ...(Array.isArray(form) ? form : Object.entries(form))]) }), env as never);
    return res.text();
  };
  /** Presses a button and follows it back to the page: where it goes, and that page. */
  const say = async (form: Record<string, string>) => {
    const headers = { Cookie: await cookie(ADMIN) }, t = /name="t" value="([^"]+)"/.exec(await admin())?.[1] ?? "";
    const res = await worker.fetch(new Request("https://lists.barnacle.here/admin/do", { method: "POST", headers, body: new URLSearchParams({ t, ...form }) }), env as never), where = res.headers.get("Location") ?? "";
    return { where, text: await (await worker.fetch(new Request(`https://lists.barnacle.here${where}`, { headers }), env as never)).text() };
  };
  const open = async (path: string, form?: Record<string, string>) => { const res = await worker.fetch(new Request(`https://barnacle.here${path}`, form ? { method: "POST", body: new URLSearchParams(form) } : {}), env as never); return { status: res.status, text: await res.text() }; };
  return { raw, admin, say, open, page, env, worker };
}
