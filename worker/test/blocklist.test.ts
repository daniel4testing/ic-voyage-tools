import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canViewChannel } from "../src/access";
import { addEntry, listActive, listVersion, removeEntry, restoreEntry, updateReason, type Db, type DbStatement } from "../src/blocklist";
import { SESSION_COOKIE, readSession, signSession } from "../src/session";
import { handleBlockCommand } from "../src/commands";
import { verifyDiscordRequest, type Interaction } from "../src/discord";
import worker from "../src/index";
import { normalizePirateName } from "../src/names";

/** Wraps better-sqlite3 in the same shape as Cloudflare D1. */
function fakeD1(): Db {
  const sqlite = new Database(":memory:");
  for (const file of ["0001_blocklist.sql", "0002_audit_detail.sql", "0003_list_version.sql", "0004_shared_lists.sql", "0005_list_extras.sql"]) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  }
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (sqlite.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...params) as never[] }),
    run: async () => {
      const r = sqlite.prepare(sql).run(...params);
      return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { prepare: (sql) => statement(sql) };
}

const alice = { id: "111", name: "Alice" };
const bob = { id: "222", name: "Bob" };
const T0 = 1_765_000_000;
const DAY = 86400;

describe("pirate names", () => {
  it("normalises capitalisation and suffixes", () => {
    expect(normalizePirateName("tbarry")).toBe("Tbarry");
    expect(normalizePirateName("  YASSENN-west ")).toBe("Yassenn-West");
  });
  it("rejects things that can't be pirate names", () => {
    for (const bad of ["Snotty Lynn", "Tbarry2", "Foo-North", "", "@everyone"]) {
      expect(normalizePirateName(bad)).toBeNull();
    }
  });
});

describe("blocklist rules", () => {
  let db: Db;
  beforeEach(() => (db = fakeD1()));

  it("adds, refuses duplicates and is case-insensitive", async () => {
    expect((await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "stole", expiresAt: null }, alice, T0)).ok).toBe(true);
    const dup = await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "again", expiresAt: null }, bob, T0);
    expect(dup.ok).toBe(false);
    // Same name on another ocean is a different pirate.
    expect((await addEntry(db, { pirate: "Tbarry", ocean: "Meridian", reason: "x", expiresAt: null }, bob, T0)).ok).toBe(true);
    expect(await listActive(db, "Emerald", T0)).toHaveLength(1);
  });

  it("removes and restores the same entry", async () => {
    await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "stole", expiresAt: null }, alice, T0);
    expect((await removeEntry(db, "Tbarry", "Emerald", bob, T0 + 10)).ok).toBe(true);
    expect(await listActive(db, null, T0 + 10)).toHaveLength(0);
    const restored = await restoreEntry(db, "Tbarry", "Emerald", alice, T0 + 20);
    expect(restored.ok && restored.entry.reason).toBe("stole");
    expect(await listActive(db, null, T0 + 20)).toHaveLength(1);
  });

  it("handles expiry: hidden when due, re-addable, not restorable", async () => {
    await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "temp", expiresAt: T0 + DAY }, alice, T0);
    expect(await listActive(db, null, T0 + DAY - 1)).toHaveLength(1);
    expect(await listActive(db, null, T0 + DAY)).toHaveLength(0);
    expect((await removeEntry(db, "Tbarry", "Emerald", bob, T0 + 2 * DAY)).ok).toBe(false);
    expect((await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "again", expiresAt: null }, bob, T0 + 2 * DAY)).ok).toBe(true);
  });

  it("won't restore a removal whose time has run out", async () => {
    await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "temp", expiresAt: T0 + DAY }, alice, T0);
    await removeEntry(db, "Tbarry", "Emerald", bob, T0 + 10);
    const r = await restoreEntry(db, "Tbarry", "Emerald", alice, T0 + 2 * DAY);
    expect(!r.ok && r.error).toBe("expired");
  });
});

describe("/block command", () => {
  const config = { guildId: "G", blocklistChannelId: "C" };
  const cmd = (sub: string, options: Record<string, string | number>, channel = "C"): Interaction => ({
    type: 2,
    guild_id: "G",
    channel_id: channel,
    member: { user: { id: "111", username: "alice", global_name: "Alice" } },
    data: {
      name: "block",
      options: [{ name: sub, type: 1, options: Object.entries(options).map(([name, value]) => ({ name, type: 3, value })) }],
    },
  });

  it("only works in the blocklist channel", async () => {
    const r = await handleBlockCommand(cmd("list", {}, "other"), fakeD1(), config, T0);
    expect(r.data?.flags).toBe(64);
    expect(r.data?.content).toContain("<#C>");
  });

  it("posts adds publicly with no pings, and keeps lists private", async () => {
    const db = fakeD1();
    const added = await handleBlockCommand(cmd("add", { pirate: "tbarry", ocean: "Emerald", reason: "@everyone *stole* booty" }), db, config, T0);
    expect(added.data?.flags).toBeUndefined();
    expect(added.data?.allowed_mentions.parse).toEqual([]);
    expect(added.data?.content).toContain("**Tbarry** (Emerald)");
    expect(added.data?.content).not.toContain("@everyone");

    const list = await handleBlockCommand(cmd("list", {}), db, config, T0);
    expect(list.data?.flags).toBe(64);
    expect(list.data?.content).toContain("Blocklist** (1)");
  });

  it("validates names and days", async () => {
    const db = fakeD1();
    expect((await handleBlockCommand(cmd("add", { pirate: "Snotty Lynn", ocean: "Emerald", reason: "x" }), db, config, T0)).data?.content)
      .toContain("doesn't look like a pirate name");
    expect((await handleBlockCommand(cmd("add", { pirate: "Tbarry", ocean: "Emerald", reason: "x", days: 0 }), db, config, T0)).data?.content)
      .toContain("Days must be");
  });
});

describe("Discord signature check", () => {
  it("accepts Discord's signature and rejects tampering", async () => {
    const keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("hex");
    const body = JSON.stringify({ type: 1 });
    const sig = Buffer.from(await crypto.subtle.sign("Ed25519", keys.privateKey, new TextEncoder().encode("123" + body))).toString("hex");
    expect(await verifyDiscordRequest(body, sig, "123", pub)).toBe(true);
    expect(await verifyDiscordRequest(body + " ", sig, "123", pub)).toBe(false);
    expect(await verifyDiscordRequest(body, null, "123", pub)).toBe(false);
  });
});

describe("app endpoint", () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "secret",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "session-secret",
  });
  const now = () => Math.floor(Date.now() / 1000);
  const appToken = (kind: "app" | "web", checked = now()) =>
    signSession({ uid: "u", name: "Alice", exp: now() + 3600, checked, kind }, "session-secret");
  const get = (headers: Record<string, string>) => new Request("https://x/api/blocklist", { headers: { Origin: "http://tauri.localhost", ...headers } });

  it("needs an app sign-in token, not a web cookie or the admin key", async () => {
    const e = env();
    expect((await worker.fetch(get({}), e)).status).toBe(401);
    expect((await worker.fetch(get({ Authorization: "Bearer secret" }), e)).status).toBe(401);
    expect((await worker.fetch(get({ Authorization: `Bearer ${await appToken("web")}` }), e)).status).toBe(401);
  });

  it("returns the list with CORS for the app and supports If-None-Match", async () => {
    const e = env();
    await addEntry(e.DB, { pirate: "Tbarry", ocean: "Emerald", reason: "stole", expiresAt: null }, alice, now());
    const auth = { Authorization: `Bearer ${await appToken("app")}` };
    const first = await worker.fetch(get(auth), e);
    expect(first.status).toBe(200);
    expect(first.headers.get("Access-Control-Allow-Origin")).toBe("http://tauri.localhost");
    expect(await first.json()).toMatchObject({ viewer: "Alice", entries: [{ pirate: "Tbarry", ocean: "Emerald" }] });
    const again = await worker.fetch(get({ ...auth, "If-None-Match": first.headers.get("ETag")! }), e);
    expect(again.status).toBe(304);
  });

  it("answers the browser's CORS preflight", async () => {
    const res = await worker.fetch(new Request("https://x/api/blocklist", { method: "OPTIONS", headers: { Origin: "http://tauri.localhost" } }), env());
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
  });

  it("re-checks old app tokens and hands back a fresh one", async () => {
    const VIEW = String(1 << 10);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const body = url.includes("/members/") ? { roles: [] }
        : url.includes("/channels/") ? { permission_overwrites: [] }
        : { owner_id: "owner", roles: [{ id: "G", permissions: VIEW }] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const res = await worker.fetch(get({ Authorization: `Bearer ${await appToken("app", now() - 3600)}` }), env());
    expect(res.status).toBe(200);
    const fresh = await readSession(res.headers.get("X-Refreshed-Token")!, "session-secret", now());
    expect(fresh?.kind).toBe("app");
    expect(now() - fresh!.checked).toBeLessThan(5);
  });
});

describe("app sign-in", () => {
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "s",
  });

  it("sends the app to Discord and remembers where to return", async () => {
    const res = await worker.fetch(new Request("https://x/auth/app?port=51234&state=abcdef123456"), env());
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toContain("discord.com/oauth2/authorize");
    expect(res.headers.get("Set-Cookie")).toContain("ivt_app_return=51234%3Aabcdef123456");
  });

  it("rejects broken ports and states", async () => {
    for (const q of ["port=80&state=abcdef123456", "port=51234&state=short", "port=x&state=abcdef123456"]) {
      expect((await worker.fetch(new Request(`https://x/auth/app?${q}`), env())).status).toBe(400);
    }
  });

  it("returns failures to the app's local address", async () => {
    const res = await worker.fetch(
      new Request("https://x/auth/callback?code=c&state=wrong", { headers: { Cookie: "ivt_oauth_state=right; ivt_app_return=51234%3Aabcdef123456" } }),
      env(),
    );
    expect(res.headers.get("Location")).toBe("http://127.0.0.1:51234/callback?error=login_failed&state=abcdef123456");
  });
});

describe("reason edits", () => {
  it("changes the reason and keeps the old one in the audit log", async () => {
    const db = fakeD1();
    await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "old", expiresAt: null }, alice, T0);
    const r = await updateReason(db, "tbarry", "Emerald", "new reason", bob, T0 + 5);
    expect(r.ok && r.previous).toBe("old");
    expect((await listActive(db, null, T0 + 5))[0].reason).toBe("new reason");
    const audit = await db.prepare("SELECT action, detail FROM blocklist_audit ORDER BY id").all<{ action: string; detail: string | null }>();
    expect(audit.results.at(-1)).toEqual({ action: "edit_reason", detail: "old" });
    expect((await updateReason(db, "Nobody", "Emerald", "x", bob, T0)).ok).toBe(false);
  });
});

describe("channel access", () => {
  const VIEW = String(1 << 10);
  const base = { guildId: "G", ownerId: "owner", userId: "u", memberRoleIds: [] as string[], rolePermissions: { G: VIEW }, overwrites: [] as never[] };

  it("follows Discord's order: @everyone, then roles, then the member", () => {
    const hidden = { ...base, overwrites: [{ id: "G", type: 0, allow: "0", deny: VIEW }] };
    expect(canViewChannel(base)).toBe(true);
    expect(canViewChannel(hidden as never)).toBe(false);
    const officers = { ...hidden, memberRoleIds: ["off"], overwrites: [...hidden.overwrites, { id: "off", type: 0, allow: VIEW, deny: "0" }] };
    expect(canViewChannel(officers as never)).toBe(true);
    const banned = { ...officers, overwrites: [...officers.overwrites, { id: "u", type: 1, allow: "0", deny: VIEW }] };
    expect(canViewChannel(banned as never)).toBe(false);
  });

  it("lets owners and administrators through", () => {
    const hidden = { ...base, overwrites: [{ id: "G", type: 0, allow: "0", deny: VIEW }] };
    expect(canViewChannel({ ...hidden, userId: "owner" } as never)).toBe(true);
    expect(canViewChannel({ ...hidden, memberRoleIds: ["adm"], rolePermissions: { G: "0", adm: String(1 << 3) } } as never)).toBe(true);
  });
});

describe("sessions", () => {
  it("rejects tampered or expired cookies", async () => {
    const token = await signSession({ uid: "1", name: "A", exp: T0 + 100, checked: T0 }, "s");
    expect(await readSession(token, "s", T0)).toMatchObject({ uid: "1" });
    expect(await readSession(token, "other", T0)).toBeNull();
    expect(await readSession(token, "s", T0 + 100)).toBeNull();
    const [payload, sig] = token.split(".");
    const forged = btoa(JSON.stringify({ uid: "2", name: "B", exp: T0 + 100, checked: T0 })).replace(/=+$/, "");
    expect(await readSession(`${forged}.${sig}`, "s", T0)).toBeNull();
    expect(payload).toBeTruthy();
  });
});

describe("web page API", () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "session-secret",
  });
  const now = () => Math.floor(Date.now() / 1000);
  const withSession = async (checked: number) =>
    new Request("https://x/api/web/blocklist", {
      headers: { Cookie: `${SESSION_COOKIE}=${await signSession({ uid: "u", name: "Alice", exp: now() + 3600, checked }, "session-secret")}` },
    });

  it("asks people to sign in", async () => {
    expect((await worker.fetch(new Request("https://x/api/web/blocklist"), env())).status).toBe(401);
  });

  it("shows the list to a recently checked session without calling Discord", async () => {
    const e = env();
    await addEntry(e.DB, { pirate: "Tbarry", ocean: "Emerald", reason: "stole", expiresAt: null }, alice, now());
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await worker.fetch(await withSession(now()), e);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ viewer: "Alice", entries: [{ pirate: "Tbarry", reason: "stole" }] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("re-checks old sessions and locks out people who lost channel access", async () => {
    const VIEW = String(1 << 10);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const body = url.includes("/members/") ? { roles: [] }
        : url.includes("/channels/") ? { permission_overwrites: [{ id: "G", type: 0, allow: "0", deny: VIEW }] }
        : { owner_id: "owner", roles: [{ id: "G", permissions: VIEW }] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const res = await worker.fetch(await withSession(now() - 3600), env());
    expect(res.status).toBe(403);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("serves the page with a strict content policy", async () => {
    const res = await worker.fetch(new Request("https://x/"), env());
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
  });
});

describe("command registration link", () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "s",
  });

  it("needs the key and sends the /block definition to Discord", async () => {
    const spy = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", spy);
    expect((await worker.fetch(new Request("https://x/admin/register-commands?key=bad"), env())).status).toBe(401);
    const res = await worker.fetch(new Request("https://x/admin/register-commands?key=k"), env());
    expect(res.status).toBe(200);
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://discord.com/api/v10/applications/A/guilds/G/commands");
    const body = JSON.parse(String(init.body));
    expect(body[0].options.map((o: { name: string }) => o.name)).toEqual(["add", "remove", "restore", "reason", "info", "list"]);
  });
});

describe("robustness", () => {
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "session-secret",
  });

  it("treats a weak If-None-Match as a match", async () => {
    const e = env();
    const now = Math.floor(Date.now() / 1000);
    const token = await signSession({ uid: "u", name: "A", exp: now + 3600, checked: now, kind: "app" }, "session-secret");
    const first = await worker.fetch(new Request("https://x/api/blocklist", { headers: { Authorization: `Bearer ${token}` } }), e);
    const weak = `W/${first.headers.get("ETag")}`;
    const again = await worker.fetch(new Request("https://x/api/blocklist", { headers: { Authorization: `Bearer ${token}`, "If-None-Match": weak } }), e);
    expect(again.status).toBe(304);
  });

  it("answers a failing /block command instead of timing out", async () => {
    const broken = { prepare: () => { throw new Error("no such table: blocklist_audit"); } } as unknown as Db;
    const interaction = {
      type: 2, guild_id: "G", channel_id: "C",
      member: { user: { id: "1", username: "a" } },
      data: { name: "block", options: [{ name: "list", type: 1, options: [] }] },
    };
    const keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("hex");
    const body = JSON.stringify(interaction);
    const sig = Buffer.from(await crypto.subtle.sign("Ed25519", keys.privateKey, new TextEncoder().encode("1" + body))).toString("hex");
    const res = await worker.fetch(
      new Request("https://x/discord/interactions", { method: "POST", body, headers: { "X-Signature-Ed25519": sig, "X-Signature-Timestamp": "1" } }),
      { ...env(), DB: broken, DISCORD_PUBLIC_KEY: pub },
    );
    const data = (await res.json()) as { data: { content: string; flags: number } };
    expect(data.data.content).toContain("no such table");
    expect(data.data.flags).toBe(64);
  });
});

describe("list version", () => {
  it("changes on every kind of change and reads a single row", async () => {
    const db = fakeD1();
    const versions = [await listVersion(db)];
    await addEntry(db, { pirate: "Tbarry", ocean: "Emerald", reason: "a", expiresAt: null }, alice, T0);
    versions.push(await listVersion(db));
    await updateReason(db, "Tbarry", "Emerald", "b", bob, T0 + 1);
    versions.push(await listVersion(db));
    await removeEntry(db, "Tbarry", "Emerald", bob, T0 + 2);
    versions.push(await listVersion(db));
    await restoreEntry(db, "Tbarry", "Emerald", bob, T0 + 3);
    versions.push(await listVersion(db));
    expect(new Set(versions).size).toBe(5);
    expect(versions[0]).toMatch(/^v/);
  });

  it("still works before migration 0003 is applied", async () => {
    const sqlite = new Database(":memory:");
    for (const file of ["0001_blocklist.sql", "0002_audit_detail.sql"]) {
      sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
    }
    const stmt = (sql: string, params: unknown[] = []): DbStatement => ({
      bind: (...v) => stmt(sql, v),
      first: async () => (sqlite.prepare(sql).get(...params) as never) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...params) as never[] }),
      run: async () => { const r = sqlite.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
    });
    const old: Db = { prepare: (sql) => stmt(sql) };
    await addEntry(old, { pirate: "Tbarry", ocean: "Emerald", reason: "a", expiresAt: null }, alice, T0);
    expect(await listVersion(old)).toBe(`${T0}-1`);
  });
});

describe("blocklist changes from the app", () => {
  afterEach(() => vi.unstubAllGlobals());
  const VIEW = String(1 << 10);
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "session-secret",
  });
  const now = () => Math.floor(Date.now() / 1000);
  const token = (kind: "app" | "web" = "app") => signSession({ uid: "42", name: "Officer", exp: now() + 3600, checked: now(), kind }, "session-secret");
  const posts: { url: string; body: { content: string; allowed_mentions: unknown } }[] = [];
  function discord(canSee: boolean) {
    posts.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") { posts.push({ url, body: JSON.parse(String(init.body)) }); return new Response("{}", { status: 200 }); }
      const body = url.includes("/members/") ? { roles: [] }
        : url.includes("/channels/") ? { permission_overwrites: canSee ? [] : [{ id: "G", type: 0, allow: "0", deny: VIEW }] }
        : { owner_id: "owner", roles: [{ id: "G", permissions: VIEW }] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
  }
  const change = async (e: ReturnType<typeof env>, body: unknown, kind: "app" | "web" = "app") =>
    worker.fetch(new Request("https://x/api/blocklist/change", {
      method: "POST", headers: { Authorization: `Bearer ${await token(kind)}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
    }), e);

  it("adds with the same rules as /block, records who did it, and posts in the channel", async () => {
    discord(true);
    const e = env();
    const res = await change(e, { action: "add", pirate: "saltbeard", ocean: "Emerald", reason: "stole @everyone" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, posted: true, pirate: "Saltbeard" });
    const [entry] = await listActive(e.DB, null, now());
    expect(entry).toMatchObject({ pirate: "Saltbeard", added_by_id: "42", added_by_name: "Officer" });
    expect(posts[0].url).toContain("/channels/C/messages");
    expect(posts[0].body.allowed_mentions).toEqual({ parse: [] });
    expect(posts[0].body.content).toContain("Made in IC's Voyage Tools");
    expect(posts[0].body.content).not.toContain("@everyone");
  });

  it("removes, restores and edits reasons; explains refusals", async () => {
    discord(true);
    const e = env();
    await change(e, { action: "add", pirate: "Saltbeard", ocean: "Emerald", reason: "a" });
    expect((await (await change(e, { action: "add", pirate: "Saltbeard", ocean: "Emerald", reason: "b" })).json()).message).toContain("already on the list");
    expect((await change(e, { action: "reason", pirate: "Saltbeard", ocean: "Emerald", reason: "b" })).status).toBe(200);
    expect((await change(e, { action: "remove", pirate: "Saltbeard", ocean: "Emerald" })).status).toBe(200);
    expect((await change(e, { action: "restore", pirate: "Saltbeard", ocean: "Emerald" })).status).toBe(200);
    expect((await listActive(e.DB, null, now()))[0].reason).toBe("b");
    expect((await change(e, { action: "add", pirate: "Two Words", ocean: "Emerald", reason: "x" })).status).toBe(422);
    expect((await change(e, { action: "delete-everything" })).status).toBe(400);
  });

  it("refuses people who lost channel access, web cookies and the admin key", async () => {
    discord(false);
    const e = env();
    expect((await change(e, { action: "add", pirate: "Saltbeard", ocean: "Emerald", reason: "a" })).status).toBe(403);
    expect((await change(e, { action: "add", pirate: "Saltbeard", ocean: "Emerald", reason: "a" }, "web")).status).toBe(401);
    const keyed = await worker.fetch(new Request("https://x/api/blocklist/change", { method: "POST", headers: { Authorization: "Bearer k" }, body: "{}" }), e);
    expect(keyed.status).toBe(401);
    expect(await listActive(e.DB, null, now())).toHaveLength(0);
  });
});

describe("chat forwarding to Discord DMs", () => {
  afterEach(() => vi.unstubAllGlobals());
  const env = () => ({
    DB: fakeD1(), DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: "session-secret",
  });
  const now = () => Math.floor(Date.now() / 1000);
  const token = (kind: "app" | "web" = "app") => signSession({ uid: "42", name: "Officer", exp: now() + 3600, checked: now(), kind }, "session-secret");
  const sent: { url: string; body: any }[] = [];
  function discordFake(closed = false) {
    sent.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      sent.push({ url, body });
      if (url.endsWith("/users/@me/channels")) return new Response(JSON.stringify({ id: "dm1" }), { status: 200 });
      if (closed) return new Response(JSON.stringify({ code: 50007, message: "Cannot send messages to this user" }), { status: 403 });
      return new Response("{}", { status: 200 });
    }));
  }
  const notify = async (e: ReturnType<typeof env>, lines: unknown, kind: "app" | "web" = "app") =>
    worker.fetch(new Request("https://x/api/notify", { method: "POST", headers: { Authorization: `Bearer ${await token(kind)}`, "Content-Type": "application/json" }, body: JSON.stringify({ lines }) }), e);

  it("DMs the signed-in officer, and only them, with pings switched off", async () => {
    discordFake();
    const log = vi.spyOn(console, "warn"); const info = vi.spyOn(console, "log");
    const res = await notify(env(), ['💬 Tange tells ye: "are you running @everyone?"', "⚓ Quillfin applied for the job"]);
    expect(res.status).toBe(200);
    expect(sent[0].body).toEqual({ recipient_id: "42" });
    expect(sent[1].body.content).toContain("Tange tells ye");
    expect(sent[1].body.allowed_mentions).toEqual({ parse: [] });
    // Nothing about the messages is written to the logs
    expect([...log.mock.calls, ...info.mock.calls].flat().join(" ")).not.toContain("Tange");
    log.mockRestore(); info.mockRestore();
  });

  it("says when the officer doesn't accept DMs, without logging the lines", async () => {
    discordFake(true);
    const log = vi.spyOn(console, "warn");
    const res = await notify(env(), ["secret line"]);
    expect(await res.json()).toEqual({ ok: false, reason: "dm_closed" });
    expect(log.mock.calls.flat().join(" ")).not.toContain("secret line");
    log.mockRestore();
  });

  it("refuses web cookies, oversized batches and nonsense", async () => {
    discordFake();
    expect((await notify(env(), ["x"], "web")).status).toBe(401);
    expect((await notify(env(), Array(26).fill("x"))).status).toBe(400);
    expect((await notify(env(), [])).status).toBe(400);
    expect((await notify(env(), "not a list")).status).toBe(400);
  });

  it("splits long batches into Discord-sized messages", async () => {
    discordFake();
    await notify(env(), Array.from({ length: 20 }, (_, i) => `${i} ${"x".repeat(280)}`));
    const dms = sent.filter((x) => x.url.includes("/channels/dm1/messages"));
    expect(dms.length).toBe(3);
    for (const d of dms) expect(d.body.content.length).toBeLessThanOrEqual(2000);
  });
});
