// 1.6.0 moderation: bans, list reports, the contact form and the admin page.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import { signSession, type Session } from "../src/session";
import worker from "../src/index";

const ADMIN = "100000000000000009";
const SECRET = "session-secret";
const now = () => Math.floor(Date.now() / 1000);
const people = { owner: { id: "100000000000000001", name: "Pengybr" }, ann: { id: "100000000000000002", name: "Ann" }, bob: { id: "100000000000000003", name: "Bob" }, admin: { id: ADMIN, name: "Primer" } };

function fakeD1(): { db: Db; raw: Database.Database } {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { db: { prepare: (sql) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } }, raw };
}

const contactHtml = readFileSync(new URL("../help-site/contact.html", import.meta.url), "utf8");
const ASSETS = { fetch: async (r: Request) => new URL(r.url).pathname === "/contact" ? new Response(contactHtml, { headers: { "content-type": "text/html" } }) : new Response("nope", { status: 404 }) };

/** Discord, faked: records every message the bot sends. */
function fakeDiscord() {
  const sent: { channel: string; content: string; allowed_mentions: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (u.endsWith("/users/@me/channels")) return new Response(JSON.stringify({ id: `dm-${body.recipient_id}` }), { status: 200 });
    const m = u.match(/\/channels\/([^/]+)\/messages$/);
    if (m) { sent.push({ channel: m[1], content: body.content, allowed_mentions: body.allowed_mentions }); return new Response(JSON.stringify({ id: "1" }), { status: 200 }); }
    return new Response("{}", { status: 404 });
  });
  return sent;
}

function setup(adminId: string | null = ADMIN) {
  const { db, raw } = fakeD1();
  const env = { DB: db, DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "admin-key", DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: SECRET, ASSETS, ADMIN_DISCORD_ID: adminId ?? undefined };
  const tok = (p: { id: string; name: string }, kind: Session["kind"]) => signSession({ uid: p.id, name: p.name, exp: now() + 3600, checked: now(), kind }, SECRET);
  const fetchW = (req: Request) => worker.fetch(req, env as never);
  const api = async (who: { id: string; name: string } | null, method: string, path: string, body?: unknown) => {
    const res = await fetchW(new Request(`https://lists.example${path}`, {
      method, headers: { ...(who ? { Authorization: `Bearer ${await tok(who, "app")}` } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
    const text = await res.text();
    let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
  };
  const cookies: Record<string, Promise<string>> = {};
  const page = async (host: string, who: { id: string; name: string } | null, kind: Session["kind"], method: string, path: string, form?: Record<string, string>) => {
    const headers: Record<string, string> = {};
    // Like a browser: one sign-in per person and kind, kept across requests (a new one each time could
    // land on the next second and no longer match the form it was given)
    if (who) headers.Cookie = `ivt_session=${encodeURIComponent(await (cookies[`${who.id}:${kind}`] ??= tok(who, kind)))}`;
    const res = await fetchW(new Request(`https://${host}${path}`, { method, headers, body: form ? new URLSearchParams(form) : undefined, redirect: "manual" }));
    return { status: res.status, html: await res.text(), location: res.headers.get("Location"), csp: res.headers.get("Content-Security-Policy") };
  };
  const formToken = (html: string) => html.match(/name="t" value="([0-9a-f]+)"/)?.[1] ?? "";
  return { env, raw, api, page, formToken };
}

afterEach(() => vi.unstubAllGlobals());

async function aSharedList(api: ReturnType<typeof setup>["api"]) {
  const made = await api(people.owner, "POST", "/api/lists", { name: "Pengy's list", entries: [{ pirate: "Saltbeard", ocean: "Emerald", reason: "Left mid-pillage" }] });
  await api(people.ann, "POST", "/api/lists/join", { invite: made.data.invite });
  return made.data.id as string;
}

describe("bans", () => {
  it("a banned account gets no online features; lifting the ban brings them back", async () => {
    fakeDiscord();
    const { api, raw } = setup();
    const id = await aSharedList(api);
    raw.prepare("INSERT INTO banned_users (user_id, name, reason, banned_at) VALUES (?, ?, ?, ?)").run(people.ann.id, "Ann", "test", now());
    for (const [m, p, b] of [["GET", `/api/lists/${id}`], ["GET", "/api/lists"], ["POST", "/api/notify", { lines: ["hi"] }]] as const) {
      const r = await api(people.ann, m, p, b);
      expect(r.status, p).toBe(403);
      expect(r.data.error).toBe("banned");
    }
    expect((await api(people.owner, "GET", `/api/lists/${id}`)).status).toBe(200); // others are fine
    raw.prepare("DELETE FROM banned_users").run();
    expect((await api(people.ann, "GET", `/api/lists/${id}`)).status).toBe(200);
  });
});

describe("list reports", () => {
  it("a member reports a list: stored once, and the admin gets a DM", async () => {
    const sent = fakeDiscord();
    const { api, raw } = setup();
    const id = await aSharedList(api);
    expect((await api(people.bob, "POST", `/api/lists/${id}/report`, { note: "x" })).status).toBe(403); // not in the list
    const r = await api(people.ann, "POST", `/api/lists/${id}/report`, { note: "Calls people names in the reasons @everyone" });
    expect(r.data.ok).toBe(true);
    expect((await api(people.ann, "POST", `/api/lists/${id}/report`, { note: "again" })).data.already).toBe(true);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM list_reports").get()).toEqual({ n: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0].channel).toBe(`dm-${ADMIN}`);
    expect(sent[0].content).toContain("Pengy's list");
    expect(sent[0].content).not.toContain("@everyone");
    expect(sent[0].allowed_mentions).toEqual({ parse: [] });
  });
});

describe("contact form (help site)", () => {
  it("signed out: a Discord sign-in link, on the help site's own page", async () => {
    const { page } = setup();
    const r = await page("barnacle.here", null, undefined, "GET", "/contact");
    expect(r.status).toBe(200);
    expect(r.html).toContain('href="/auth/login?for=contact"');
    expect(r.html).toContain("Contact us"); // the built page around it
    expect(r.html).not.toContain("CONTACT-FORM-HERE");
    expect(r.csp).toContain("form-action 'self'");
  });

  it("sends to the admin as a DM, keeps no text, and limits how often", async () => {
    const sent = fakeDiscord();
    const { page, formToken, raw } = setup();
    const form = await page("barnacle.here", people.bob, "contact", "GET", "/contact");
    expect(form.html).toContain("Signed in as <b>Bob</b>");
    const t = formToken(form.html);
    // Without the form's token: refused
    expect((await page("barnacle.here", people.bob, "contact", "POST", "/contact", { topic: "bug", message: "Hello there" })).status).toBe(400);
    const r = await page("barnacle.here", people.bob, "contact", "POST", "/contact", { t, topic: "unfair", pirate: "Bobbins, Emerald", message: "I'm on [a list](https://evil.example) for no reason" });
    expect(r.status).toBe(303);
    expect(r.location).toBe("/contact?sent=1");
    expect(sent).toHaveLength(1);
    expect(sent[0].channel).toBe(`dm-${ADMIN}`);
    expect(sent[0].content).toContain("I think I'm on a list unfairly");
    expect(sent[0].content).toContain("Bobbins, Emerald");
    expect(sent[0].content).toContain("a list (https://evil.example)"); // no masked links
    expect(sent[0].content).toContain(`<@${people.bob.id}>`);
    expect(JSON.stringify(raw.prepare("SELECT * FROM contact_sent").all())).not.toContain("reason"); // only when, never what
    // 3 an hour
    for (let i = 0; i < 2; i++) expect((await page("barnacle.here", people.bob, "contact", "POST", "/contact", { t, topic: "idea", message: `Idea number ${i}` })).status).toBe(303);
    const limited = await page("barnacle.here", people.bob, "contact", "POST", "/contact", { t, topic: "idea", message: "One more idea" });
    expect(limited.status).toBe(429);
    expect(limited.html).toContain("One more idea"); // what they typed isn't lost
    expect(sent).toHaveLength(3);
  });

  it("banned accounts and an unset admin ID", async () => {
    fakeDiscord();
    const { page, raw } = setup();
    raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, ?)").run(people.bob.id, now());
    expect((await page("barnacle.here", people.bob, "contact", "GET", "/contact")).status).toBe(403);
    const none = setup(null);
    expect((await none.page("barnacle.here", people.bob, "contact", "GET", "/contact")).status).toBe(503);
  });

  it("an app or web session doesn't count as a contact sign-in", async () => {
    const { page } = setup();
    expect((await page("barnacle.here", people.bob, "app", "GET", "/contact")).html).toContain("for=contact");
  });
});

describe("admin page", () => {
  it("only the admin's account, signed in for the admin page", async () => {
    const { page } = setup();
    expect((await page("lists.example", null, undefined, "GET", "/admin")).html).toContain("/auth/login?for=admin");
    expect((await page("lists.example", people.owner, "admin", "GET", "/admin")).status).toBe(403);
    expect((await page("lists.example", people.admin, "web", "GET", "/admin")).status).toBe(401); // a web blocklist session isn't enough
    expect((await page("lists.example", people.admin, "admin", "GET", "/admin")).status).toBe(200);
    expect((await page("lists.example", people.admin, "admin", "GET", "/admin/import-flag-list")).status).toBe(404);
  });

  it("lists, a list in full with reasons, reports, deleting (asks first) and banning", async () => {
    fakeDiscord();
    const { api, page, formToken, raw } = setup();
    const id = await aSharedList(api);
    await api(people.ann, "POST", `/api/lists/${id}/report`, { note: "Rude reasons" });
    let r = await page("lists.example", people.admin, "admin", "GET", "/admin");
    expect(r.html).toContain("Open reports (1)");
    expect(r.html).toContain("Rude reasons");
    expect(r.html).toContain(`href="/admin/list/${id}"`);
    expect(r.csp).toContain("default-src 'none'");
    r = await page("lists.example", people.admin, "admin", "GET", `/admin/list/${id}`);
    expect(r.html).toContain("Left mid-pillage"); // reasons are visible to the admin
    expect(r.html).toContain("Ann");
    const t = formToken(r.html);
    // Wrong token: refused
    expect((await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t: "0".repeat(32), action: "delete-list", id })).status).toBe(400);
    // Delete asks first, then deletes and closes its reports
    r = await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t, action: "delete-list", id, back: "/admin" });
    expect(r.status).toBe(200);
    expect(r.html).toContain("Yes, delete it");
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_lists").get()).toEqual({ n: 1 });
    r = await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t, action: "delete-list", id, back: "/admin", sure: "1" });
    expect(r.status).toBe(303);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_lists").get()).toEqual({ n: 0 });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_list_entries").get()).toEqual({ n: 0 });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM list_reports WHERE resolved_at IS NULL").get()).toEqual({ n: 0 });
    // Ban by ID (asks first), then lift it
    await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t, action: "ban", id: people.owner.id, name: "Pengybr", reason: "test", sure: "1" });
    expect((await api(people.owner, "GET", "/api/lists")).data.error).toBe("banned");
    expect((await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t, action: "ban", id: ADMIN, sure: "1" })).status).toBe(400); // not yourself
    await page("lists.example", people.admin, "admin", "POST", "/admin/do", { t, action: "unban", id: people.owner.id });
    expect((await api(people.owner, "GET", "/api/lists")).status).toBe(200);
  });

  it("everything typed by players is escaped on the admin page", async () => {
    fakeDiscord();
    const { api, page } = setup();
    const made = await api(people.owner, "POST", "/api/lists", { name: "<script>x</script>", entries: [{ pirate: "Saltbeard", ocean: "Emerald", reason: "<img src=x onerror=alert(1)>" }] });
    const r = await page("lists.example", people.admin, "admin", "GET", `/admin/list/${made.data.id}`);
    expect(r.html).not.toContain("<script>x");
    expect(r.html).not.toContain("<img src=x");
    expect(r.html).toContain("&lt;img src=x");
  });
});

describe("sign-in for the contact form and the admin page", () => {
  function fakeOAuth(user: { id: string; name: string }) {
    vi.stubGlobal("fetch", async (url: string) => {
      const u = String(url);
      if (u.endsWith("/oauth2/token")) return new Response(JSON.stringify({ access_token: "at" }));
      if (u.endsWith("/users/@me")) return new Response(JSON.stringify({ id: user.id, username: user.name }));
      return new Response("{}", { status: 403 }); // no channel access for anyone
    });
  }
  const back = async (env: any, host: string, purpose: string) => {
    const res = await worker.fetch(new Request(`https://${host}/auth/callback?code=c&state=s`, { headers: { Cookie: `ivt_oauth_state=s; ivt_purpose=${purpose}` }, redirect: "manual" }), env);
    return { location: res.headers.get("Location"), cookie: res.headers.getSetCookie?.().join("\n") ?? res.headers.get("Set-Cookie") ?? "" };
  };

  it("contact: any Discord account, no flag channel needed; banned accounts are turned away", async () => {
    const { env, raw } = setup();
    fakeOAuth(people.bob);
    let r = await back(env, "barnacle.here", "contact");
    expect(r.location).toBe("/contact");
    expect(r.cookie).toContain("ivt_session=");
    raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, ?)").run(people.bob.id, now());
    r = await back(env, "barnacle.here", "contact");
    expect(r.location).toBe("/contact?error=banned");
  });

  it("admin: only the admin's account", async () => {
    const { env } = setup();
    fakeOAuth(people.bob);
    expect((await back(env, "lists.example", "admin")).location).toBe("/admin?error=no_access");
    fakeOAuth(people.admin);
    expect((await back(env, "lists.example", "admin")).location).toBe("/admin");
  });
});

describe("join the Barnacle server at sign-in (1.6.0)", () => {
  const GUILD = "1582787124758061119";
  const withGuild = () => { const s = setup(); (s.env as any).BARNACLE_GUILD_ID = GUILD; return s; };

  it("asks Discord for guilds.join only when the tickbox is ticked", async () => {
    const { env } = withGuild();
    const start = async (q: string) => {
      const res = await worker.fetch(new Request(`https://lists.example/auth/app?port=5000&state=abcdefgh12${q}`, { redirect: "manual" }), env as never);
      return new URL(res.headers.get("Location")!).searchParams.get("scope");
    };
    expect(await start("&join=1")).toBe("identify guilds.join");
    expect(await start("")).toBe("identify");
  });

  it("adds the player with the one-time token and tells the app how it went", async () => {
    const { env } = withGuild();
    let put: { url: string; body: any; auth: string | null } | null = null;
    let memberStatus = 201;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/oauth2/token")) return new Response(JSON.stringify({ access_token: "one-time" }));
      if (u.endsWith("/users/@me")) return new Response(JSON.stringify({ id: people.bob.id, username: "Bob" }));
      if (u.includes(`/guilds/${GUILD}/members/`)) {
        put = { url: u, body: JSON.parse(String(init?.body)), auth: new Headers(init?.headers).get("Authorization") };
        return new Response(memberStatus === 201 ? "{}" : null, { status: memberStatus });
      }
      return new Response("{}", { status: 404 }); // not in IC's server: Discord says 404
    });
    const back = async (join: boolean) => {
      const res = await worker.fetch(new Request("https://lists.example/auth/callback?code=c&state=s", {
        headers: { Cookie: `ivt_oauth_state=s; ivt_app_return=5000:abcdefgh12${join ? "; ivt_join=1" : ""}` }, redirect: "manual" }), env as never);
      return new URL(res.headers.get("Location")!).searchParams;
    };
    let q = await back(true);
    expect(q.get("token")).toBeTruthy();
    expect(q.get("joined")).toBe("joined");
    expect(put!.url).toBe(`https://discord.com/api/v10/guilds/${GUILD}/members/${people.bob.id}`);
    expect(put!.body).toEqual({ access_token: "one-time" });
    expect(put!.auth).toBe("Bot bt");
    memberStatus = 204;
    expect((await back(true)).get("joined")).toBe("already");
    memberStatus = 403;
    q = await back(true);
    expect(q.get("joined")).toBe("failed");
    expect(q.get("token")).toBeTruthy(); // signed in anyway
    put = null;
    expect((await back(false)).get("joined")).toBeNull();
    expect(put).toBeNull();
  });
});
