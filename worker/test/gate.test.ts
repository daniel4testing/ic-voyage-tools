// Security audit, 1.7: "Sign out everywhere", speed limits, old Discord requests, and signing out only from our own pages.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import { MAX_REQUEST_AGE, verifyDiscordRequest } from "../src/discord";
import { cleanup } from "../src/retention";
import { signSession } from "../src/session";
import worker from "../src/index";

const SECRET = "session-secret";
const ADMIN = "100000000000000009";
const ANN = "100000000000000002";
const BOB = "100000000000000003";
const now = () => Math.floor(Date.now() / 1000);

function fakeD1(skip = "") {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) if (!skip || !f.startsWith(skip)) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { raw, db: { prepare: (sql: string) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } } as Db };
}
/** Like Cloudflare's limiter: `limit` calls per key, then no more. */
const limiter = (limit: number) => { const n: Record<string, number> = {}; return { limit: async ({ key }: { key: string }) => ({ success: (n[key] = (n[key] ?? 0) + 1) <= limit }) }; };

function setup(over: Record<string, unknown> = {}, skip = "") {
  const { raw, db } = fakeD1(skip);
  const env = { DB: db, DISCORD_PUBLIC_KEY: "", GUILD_ID: "700000000000000009", DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ...over };
  const send = (path: string, init: RequestInit = {}, host = "lists.example") => worker.fetch(new Request(`https://${host}${path}`, { redirect: "manual", ...init }), env as never);
  const api = (token: string, method: string, path: string, body?: unknown) => send(path, { method, headers: { Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { raw, db, send, api };
}
const signIn = (uid: string, ago = 60, kind: "app" | "admin" | "contact" = "app") => signSession({ uid, name: "Ann", checked: now() - ago, exp: now() + 3600, kind }, SECRET);
afterEach(() => vi.unstubAllGlobals());

describe("Sign out everywhere", () => {
  it("ends every sign-in made before it, not later ones or other people's", async () => {
    const { api, send } = setup();
    const thisPc = await signIn(ANN), stolen = await signIn(ANN, 86400), bob = await signIn(BOB), contact = await signIn(ANN, 60, "contact");
    expect((await api(stolen, "GET", "/api/lists")).status).toBe(200);
    expect((await api(thisPc, "POST", "/api/signout-everywhere")).status).toBe(200);
    for (const [m, p, b] of [["GET", "/api/lists"], ["POST", "/api/notify", { lines: ["hi"] }], ["POST", "/api/handoff", { code: "IVT1-x" }], ["POST", "/api/lists/x/report", {}]] as const) {
      const r = await api(stolen, m, p, b);
      expect(r.status, p).toBe(401);
      expect(((await r.json()) as { reason: string }).reason).toBe("signin");
    }
    expect((await api(thisPc, "GET", "/api/lists")).status).toBe(401);
    expect((await api(bob, "GET", "/api/lists")).status).toBe(200);
    const page = await send("/contact", { headers: { Cookie: `ivt_session=${encodeURIComponent(contact)}` } }, "barnacle.here");
    expect(await page.text()).toContain("/auth/login?for=contact");
    expect((await api(await signIn(ANN, -1), "GET", "/api/lists")).status).toBe(200); // signed in again
    expect((await api(stolen, "GET", "/api/handoff/BRN-K7Q2-M9XD")).status).toBe(404); // needs no sign-in: only "no such code"
  });

  it("needs a sign-in, and is forgotten after 30 days", async () => {
    const { send, raw, db, api } = setup();
    expect((await send("/api/signout-everywhere", { method: "POST" })).status).toBe(401);
    await api(await signIn(ANN), "POST", "/api/signout-everywhere");
    await cleanup(db, now() + 29 * 86400);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM sign_outs").get()).toEqual({ n: 1 });
    await cleanup(db, now() + 31 * 86400);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM sign_outs").get()).toEqual({ n: 0 });
  });

  it("before its table exists, everything else keeps working", async () => {
    const { api, db } = setup({}, "0012");
    expect((await api(await signIn(ANN), "GET", "/api/lists")).status).toBe(200);
    await cleanup(db, now());
  });
});

describe("speed limits", () => {
  it("are per account, separate for Discord DMs and the rest, and never block when Cloudflare's limiter fails", async () => {
    const { api } = setup({ API_LIMIT: limiter(2), NOTIFY_LIMIT: limiter(1) });
    const ann = await signIn(ANN), bob = await signIn(BOB);
    for (const want of [200, 200, 429]) expect((await api(ann, "GET", "/api/lists")).status).toBe(want);
    expect((await api(bob, "GET", "/api/lists")).status).toBe(200);
    expect((await api(ann, "POST", "/api/notify", {})).status).toBe(400); // reached, only empty
    const r = await api(ann, "POST", "/api/notify", {});
    expect([r.status, ((await r.json()) as { reason: string }).reason]).toEqual([429, "too_fast"]);
    const broken = setup({ API_LIMIT: { limit: async () => { throw new Error("down"); } } });
    expect((await broken.api(ann, "GET", "/api/lists")).status).toBe(200);
  });
});

describe("requests from Discord", () => {
  it("are refused when signed over 5 minutes ago, or without a real time", async () => {
    const keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("hex");
    const check = async (stamp: string) => verifyDiscordRequest("{}", Buffer.from(await crypto.subtle.sign("Ed25519", keys.privateKey, new TextEncoder().encode(`${stamp}{}`))).toString("hex"), stamp, pub, 1_000_000);
    expect(await check("1000000")).toBe(true);
    expect(await check(String(1_000_000 - MAX_REQUEST_AGE))).toBe(true);
    expect(await check(String(1_000_000 - MAX_REQUEST_AGE - 1))).toBe(false);
    expect(await check(String(1_000_000 + MAX_REQUEST_AGE + 1))).toBe(false);
    expect(await check("soon")).toBe(false);
  });
});

describe("web pages", () => {
  it("sign out only with the button on our own pages", async () => {
    const { send } = setup();
    const out = (method: string, host: string, origin?: string) => send("/auth/logout", { method, headers: origin ? { Origin: origin } : {} }, host);
    for (const [host, back] of [["lists.example", "/admin"], ["barnacle.here", "/contact"]]) {
      expect((await out("GET", host)).headers.get("Set-Cookie")).toBeNull();
      for (const origin of [undefined, "null", "https://evil.example"]) {
        const r = await out("POST", host, origin);
        expect([r.status, r.headers.get("Set-Cookie")]).toEqual([403, null]);
      }
      const r = await out("POST", host, `https://${host}`);
      expect([r.status, r.headers.get("Location")]).toEqual([303, back]);
      expect(r.headers.get("Set-Cookie")).toContain("ivt_session=; Path=/; Max-Age=0");
    }
  });

  it("removing /block is a button on the admin page, and the link with a key is gone", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response("[]"); });
    const { send } = setup({ APP_API_KEY: "k" });
    expect((await send("/admin/register-commands?key=k")).status).toBe(404);
    expect(calls).toHaveLength(0);
    const headers = { Cookie: `ivt_session=${encodeURIComponent(await signIn(ADMIN, 60, "admin"))}` };
    const html = await (await send("/admin", { headers })).text();
    const t = /name="t" value="([0-9a-f]+)"/.exec(html)![1];
    expect((await send("/admin/do", { method: "POST", headers, body: new URLSearchParams({ t: "x", action: "remove-block" }) })).status).toBe(400);
    expect((await send("/admin/do", { method: "POST", headers, body: new URLSearchParams({ t, action: "remove-block" }) })).status).toBe(303);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://discord.com/api/v10/applications/A/guilds/700000000000000009/commands");
    expect([calls[0].init.method, calls[0].init.body]).toEqual(["PUT", "[]"]);
  });
});
