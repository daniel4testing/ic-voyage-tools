// Shared blocklists: invitation-only, owner/editor/member roles, reasons optional, owner can delete.
import Database from "better-sqlite3";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import { signSession } from "../src/session";
import worker from "../src/index";

function fakeD1(): { db: Db; raw: Database.Database } {
  const raw = new Database(":memory:");
  for (const f of ["0001_blocklist.sql", "0002_audit_detail.sql", "0003_list_version.sql", "0004_shared_lists.sql", "0005_list_extras.sql", "0006_list_removed.sql", "0007_moderation.sql", "0008_handoffs.sql", "0009_retention.sql", "0010_drop_flag_blocklist.sql", "0011_barneys.sql", "0012_sign_outs.sql", "0013_pirate_pages.sql"]) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  const batch = async (all: DbStatement[]) => { // all or nothing, like D1's
    raw.exec("BEGIN");
    try { for (const s of all) await s.run(); raw.exec("COMMIT"); } catch (e) { raw.exec("ROLLBACK"); throw e; }
  };
  return { db: { prepare: (sql) => statement(sql), batch }, raw };
}

const SECRET = "session-secret";
const now = () => Math.floor(Date.now() / 1000);
const people = { owner: { id: "100000000000000001", name: "Pengybr" }, ann: { id: "100000000000000002", name: "Ann" }, bob: { id: "100000000000000003", name: "Bob" } };
const token = (p: { id: string; name: string }, checked = now()) => signSession({ uid: p.id, name: p.name, exp: now() + 3600, checked, kind: "app" }, SECRET);

function setup() {
  const { db, raw } = fakeD1();
  const env = { DB: db, DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "admin-key", DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bt", SESSION_SECRET: SECRET };
  const call = async (who: { id: string; name: string } | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await worker.fetch(new Request(`https://lists.example${path}`, {
      method, headers: { ...(who ? { Authorization: `Bearer ${await token(who)}` } : {}), "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), env as never);
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : null, etag: res.headers.get("ETag") };
  };
  return { env, raw, call };
}

afterEach(() => vi.unstubAllGlobals());

describe("shared blocklists", () => {
  const many = Array.from({ length: 2000 }, (_, i) => ({ pirate: "Pir" + [...String(i).padStart(4, "0")].map((d) => "abcdefghij"[Number(d)]).join(""), ocean: "Emerald", reason: "x" }));

  it("1.7: a full list of 2,000 is shared in one go, well under Cloudflare's 50 queries a request", async () => {
    const { env, call } = setup();
    let queries = 0;
    const real = env.DB;
    const count = (s: DbStatement): DbStatement => ({ ...s, bind: (...v) => ({ ...count(s.bind(...v)) }), first: (...a) => (queries++, s.first(...a)) as never, all: (...a) => (queries++, s.all(...a)) as never, run: () => (queries++, s.run()) });
    env.DB = { prepare: (sql) => count(real.prepare(sql)), batch: (all) => { const before = queries; return real.batch(all).finally(() => { queries = before + 1; }); } };
    const made = await call(people.owner, "POST", "/api/lists", { name: "Big", entries: many });
    expect(made.status).toBe(200);
    expect(queries).toBeLessThan(10);
    expect((await call(people.owner, "GET", `/api/lists/${made.data.id}`)).data.entries).toHaveLength(2000);
  });

  it("1.7: if saving fails partway, no half list is left behind", async () => {
    const { raw, call } = setup();
    raw.exec("CREATE TRIGGER fail BEFORE INSERT ON shared_list_entries WHEN NEW.pirate_key = 'pirabjj' BEGIN SELECT RAISE(ABORT, 'stopped'); END");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await call(people.owner, "POST", "/api/lists", { name: "Big", entries: many })).status).toBe(500);
    for (const t of ["shared_lists", "shared_list_entries"]) expect(raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()).toEqual({ n: 0 });
  });

  it("1.6.1: one check for all your lists says same, changed or gone", async () => {
    const { call } = setup();
    const a = (await call(people.owner, "POST", "/api/lists", { name: "A", entries: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "x" }] })).data;
    const b = (await call(people.owner, "POST", "/api/lists", { name: "B", entries: [] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: a.invite });
    await call(people.ann, "POST", "/api/lists/join", { invite: b.invite });
    const ea = (await call(people.ann, "GET", `/api/lists/${a.id}`)).etag!;
    const eb = (await call(people.ann, "GET", `/api/lists/${b.id}`)).etag!;
    let r = await call(people.ann, "POST", "/api/lists/check", { lists: { [a.id]: ea, [b.id]: eb, nope: null } });
    expect(r.status).toBe(200);
    expect(r.data.lists).toEqual({ [a.id]: "same", [b.id]: "same", nope: "gone" });
    await call(people.owner, "POST", `/api/lists/${b.id}/change`, { action: "add", pirate: "Grimbilge", ocean: "Emerald", reason: "y" });
    r = await call(people.ann, "POST", "/api/lists/check", { lists: { [a.id]: ea, [b.id]: eb } });
    expect(r.data.lists).toEqual({ [a.id]: "same", [b.id]: "changed" });
    expect((await call(people.bob, "POST", "/api/lists/check", { lists: { [a.id]: ea } })).data.lists).toEqual({ [a.id]: "gone" });
    // the ETag of a full fetch matches what the check compares
    expect((await call(people.ann, "GET", `/api/lists/${b.id}`, undefined, { "If-None-Match": eb })).status).toBe(200);
  });

  it("share, join by invitation, and use: reasons hidden if the owner wants, members can't edit", async () => {
    const { call } = setup();
    let r = await call(people.owner, "POST", "/api/lists", { name: "Pengy's list", entries: [
      { pirate: "saltbilge", ocean: "Emerald", reason: "Left mid-pillage" },
      { pirate: "SALTBILGE", ocean: "Emerald", reason: "duplicate" }, // same pirate: one entry
      { pirate: "Tidewalker", ocean: "Cerulean", reason: "Spams vessel chat" },
    ] });
    expect(r.status).toBe(200);
    const { id, invite } = r.data;
    expect(invite).toMatch(/^https:\/\/lists\.example\/l\/[A-Za-z0-9_-]{20,}$/);
    // Ann joins with the link; Bob without it can't see anything
    expect((await call(people.bob, "GET", `/api/lists/${id}`)).status).toBe(403);
    r = await call(people.ann, "POST", "/api/lists/join", { invite });
    expect(r.data.name).toBe("Pengy's list");
    r = await call(people.ann, "GET", `/api/lists/${id}`);
    expect(r.data.entries.map((e: any) => [e.pirate, e.ocean, e.reason])).toEqual([["Saltbilge", "Emerald", "duplicate"], ["Tidewalker", "Cerulean", "Spams vessel chat"]]);
    // Nothing changed: a quick "not modified"
    expect((await call(people.ann, "GET", `/api/lists/${id}`, undefined, { "If-None-Match": r.etag! })).status).toBe(304);
    // Names only, if the owner wants
    await call(people.owner, "POST", `/api/lists/${id}/settings`, { showReasons: false });
    r = await call(people.ann, "GET", `/api/lists/${id}`);
    expect(r.data.entries[0]).toEqual({ pirate: "Saltbilge", ocean: "Emerald", addedAt: expect.any(Number), expiresAt: null });
    expect((await call(people.owner, "GET", `/api/lists/${id}`)).data.entries[0].reason).toBe("duplicate"); // the owner still sees them
    // Members can't edit; editors can
    expect((await call(people.ann, "POST", `/api/lists/${id}/change`, { action: "add", pirate: "Grimbilge", ocean: "Emerald", reason: "x" })).status).toBe(403);
    await call(people.owner, "POST", `/api/lists/${id}/members`, { userId: people.ann.id, role: "editor" });
    expect((await call(people.ann, "POST", `/api/lists/${id}/change`, { action: "add", pirate: "grimbilge", ocean: "Emerald", reason: "Steals from the hold", by: "Annabelle" })).status).toBe(200);
    expect((await call(people.ann, "POST", `/api/lists/${id}/change`, { action: "remove", pirate: "Tidewalker", ocean: "Cerulean" })).status).toBe(200);
    r = await call(people.owner, "GET", `/api/lists/${id}`);
    // "by" is the pirate name the app sent; Discord names are never sent with entries
    expect(r.data.entries.map((e: any) => [e.pirate, e.by, e.addedBy])).toEqual([["Grimbilge", "Annabelle", undefined], ["Saltbilge", undefined, undefined]]);
    // Bad input is explained
    expect((await call(people.owner, "POST", `/api/lists/${id}/change`, { action: "add", pirate: "not a name!", ocean: "Emerald", reason: "x" })).data.error).toContain("isn't a pirate name");
    expect((await call(people.owner, "POST", `/api/lists/${id}/change`, { action: "add", pirate: "Foo", ocean: "Emerald", reason: "" })).data.error).toContain("reason is required");
  });

  it("my lists, a new link, leaving and deleting", async () => {
    const { call, raw } = setup();
    const { id, invite } = (await call(people.owner, "POST", "/api/lists", { name: "Flag list", ownerPirate: "pengybr", entries: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "x" }] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: invite.split("/l/")[1] }); // just the code works too
    let mine = (await call(people.ann, "GET", "/api/lists")).data.lists;
    expect(mine).toEqual([expect.objectContaining({ id, name: "Flag list", role: "member", owner: "Pengybr", entries: 1 })]);
    expect(mine[0].invite).toBeUndefined(); // only the owner gets the link
    expect((await call(people.owner, "GET", "/api/lists")).data.lists[0]).toMatchObject({ role: "owner", members: 1, invite });
    // A new link: the old one stops working for new people; Ann stays in
    const fresh = (await call(people.owner, "POST", `/api/lists/${id}/settings`, { newInvite: true })).data.invite;
    expect(fresh).not.toBe(invite);
    expect((await call(people.bob, "POST", "/api/lists/join", { invite })).status).toBe(404);
    expect((await call(people.ann, "GET", `/api/lists/${id}`)).status).toBe(200);
    // Leave
    await call(people.ann, "POST", `/api/lists/${id}/leave`);
    expect((await call(people.ann, "GET", "/api/lists")).data.lists).toEqual([]);
    expect((await call(people.owner, "POST", `/api/lists/${id}/leave`)).status).toBe(409); // owners delete instead
    // Delete: everything goes
    await call(people.bob, "POST", "/api/lists/join", { invite: fresh });
    expect((await call(people.bob, "DELETE", `/api/lists/${id}`)).status).toBe(403);
    expect((await call(people.owner, "DELETE", `/api/lists/${id}`)).status).toBe(200);
    for (const t of ["shared_lists", "shared_list_entries", "shared_list_members"]) expect((raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as any).n).toBe(0);
    expect((await call(people.bob, "GET", `/api/lists/${id}`)).status).toBe(404);
  });

  it("the invitation page shows the list's name, never its entries", async () => {
    const { call, env } = setup();
    const { invite } = (await call(people.owner, "POST", "/api/lists", { name: "Pengy's <list>", entries: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Secret reason" }] })).data;
    const page = await (await worker.fetch(new Request(invite), env as never)).text();
    expect(page).toContain("Pengy&#39;s &lt;list&gt;");
    expect(page).toContain("1 pirate");
    expect(page).not.toContain("Saltbilge");
    expect(page).not.toContain("Secret reason");
    const bad = await worker.fetch(new Request("https://lists.example/l/nope-nope-nope"), env as never);
    expect(bad.status).toBe(404);
  });

  it("signed out, or with a web cookie: no access", async () => {
    const { call } = setup();
    expect((await call(null, "GET", "/api/lists")).status).toBe(401);
  });

  it("anyone can sign in for lists; the old flag blocklist, its page and its /block command are gone (1.6.0)", async () => {
    const { env } = setup();
    const outsider = { id: "100000000000000009", name: "Stranger" };
    const t = await token(outsider, 0);
    for (const [method, path] of [["GET", "/api/blocklist"], ["POST", "/api/blocklist/change"], ["GET", "/api/web/blocklist"], ["GET", "/app.js"]]) {
      const res = await worker.fetch(new Request(`https://lists.example${path}`, { method, headers: { Authorization: `Bearer ${t}` } }), env as never);
      expect(res.status, path).toBe(404);
    }
    // the lists address sends people to the help site
    const home = await worker.fetch(new Request("https://lists.example/"), env as never);
    expect(home.status).toBe(302);
    expect(home.headers.get("Location")).toBe("https://barnacle.here/");
    // …and shared lists work for anyone signed in
    const res = await worker.fetch(new Request("https://lists.example/api/lists", { headers: { Authorization: `Bearer ${t}` } }), env as never);
    expect(res.status).toBe(200);
  });

  it("the one-time import address from 1.5 is gone (it took the app key in the web address)", async () => {
    const { env } = setup();
    const res = await worker.fetch(new Request("https://lists.example/admin/import-flag-list?key=admin-key&owner=123456789012345678&owner_name=X"), env as never);
    expect(res.status).toBe(404);
  });

  it("temporary entries: days on add, kept when the reason is edited, gone once they end", async () => {
    const { call, raw } = setup();
    const made = (await call(people.owner, "POST", "/api/lists", { name: "Temp", entries: [
      { pirate: "Keeper", ocean: "Emerald", reason: "stays", by: "Pengybr" },
      { pirate: "Ended", ocean: "Emerald", reason: "old", expiresAt: Date.now() - 1000 },
      { pirate: "Later", ocean: "Emerald", reason: "soon", expiresAt: Date.now() + 86_400_000 },
    ] })).data;
    let list = (await call(people.owner, "GET", `/api/lists/${made.id}`)).data;
    expect(list.entries.map((e: any) => e.pirate)).toEqual(["Keeper", "Later"]); // an already-ended one isn't shared
    expect(list.entries[0]).toMatchObject({ by: "Pengybr", expiresAt: null });
    // Add for 3 days, as pirate Pengybr
    let r = await call(people.owner, "POST", `/api/lists/${made.id}/change`, { action: "add", pirate: "tidewalker", ocean: "Emerald", reason: "Spam", days: 3, by: "pengybr" });
    expect(r.status).toBe(200);
    list = (await call(people.owner, "GET", `/api/lists/${made.id}`)).data;
    const tide = list.entries.find((e: any) => e.pirate === "Tidewalker");
    expect(tide.by).toBe("Pengybr");
    expect(Math.abs(tide.expiresAt - (Date.now() + 3 * 86_400_000))).toBeLessThan(60_000);
    // Editing the reason (no "days") keeps the end; another editor doesn't take over "by"
    await call(people.owner, "POST", `/api/lists/${made.id}/change`, { action: "edit", pirate: "Tidewalker", ocean: "Emerald", reason: "Spam and theft", by: "Other" });
    list = (await call(people.owner, "GET", `/api/lists/${made.id}`)).data;
    expect(list.entries.find((e: any) => e.pirate === "Tidewalker")).toMatchObject({ reason: "Spam and theft", by: "Pengybr", expiresAt: tide.expiresAt });
    // Re-adding with days: null makes it permanent
    await call(people.owner, "POST", `/api/lists/${made.id}/change`, { action: "add", pirate: "Tidewalker", ocean: "Emerald", reason: "Spam", days: null });
    list = (await call(people.owner, "GET", `/api/lists/${made.id}`)).data;
    expect(list.entries.find((e: any) => e.pirate === "Tidewalker").expiresAt).toBeNull();
    // Bad days are refused
    for (const days of [0, 366, 2.5, "x"]) {
      r = await call(people.owner, "POST", `/api/lists/${made.id}/change`, { action: "add", pirate: "Bad", ocean: "Emerald", reason: "x", days });
      expect(r.status).toBe(400);
    }
    // Once it ends it isn't sent, and the next change deletes it
    raw.prepare("UPDATE shared_list_entries SET expires_at = ? WHERE pirate = 'Later'").run(Date.now() - 1);
    list = (await call(people.owner, "GET", `/api/lists/${made.id}`)).data;
    expect(list.entries.map((e: any) => e.pirate)).not.toContain("Later");
    await call(people.owner, "POST", `/api/lists/${made.id}/change`, { action: "add", pirate: "Another", ocean: "Emerald", reason: "x" });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM shared_list_entries WHERE pirate = 'Later'").get()).toEqual({ n: 0 });
  });

  it("owners and members by pirate name only: Discord names never reach the app or the invitation page", async () => {
    const { call, raw, env } = setup();
    // A list made before 1.5.1 (no pirate names yet), owned by Discord user "Primer", with Ann as a member
    const D = { id: "100000000000000009", name: "Primer" };
    const made = (await call(D, "POST", "/api/lists", { name: "IC blocklist", entries: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "x" }] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: made.invite });
    let ann = (await call(people.ann, "GET", "/api/lists")).data.lists[0];
    expect(ann.owner).toBeNull(); // not known yet: nothing rather than a Discord name
    let page = await (await worker.fetch(new Request(made.invite), env as never)).text();
    expect(page).toContain("IC blocklist");
    expect(page).not.toContain("Primer");
    // The owner's app says which pirate they play: everyone now sees it
    expect((await call(D, "POST", "/api/lists/me", { pirate: "pengybr" })).data).toEqual({ ok: true, pirate: "Pengybr" });
    ann = (await call(people.ann, "GET", "/api/lists")).data.lists[0];
    expect(ann.owner).toBe("Pengybr");
    expect((await call(people.ann, "GET", `/api/lists/${made.id}`)).data.owner).toBe("Pengybr");
    page = await (await worker.fetch(new Request(made.invite), env as never)).text();
    expect(page).toContain("shared by someone who says they're Pengybr");
    // The first pirate given stays (playing an alt doesn't rename you)
    await call(D, "POST", "/api/lists/me", { pirate: "Altpirate" });
    expect((await call(people.ann, "GET", "/api/lists")).data.lists[0].owner).toBe("Pengybr");
    // Members: unknown until their app says, then by pirate name; joining from 1.5.1 sends it straight away
    let members = (await call(D, "GET", `/api/lists/${made.id}/members`)).data.members;
    expect(members).toEqual([expect.objectContaining({ id: people.ann.id, name: null })]);
    await call(people.ann, "POST", "/api/lists/me", { pirate: "Mollybilge" });
    await call(people.bob, "POST", "/api/lists/join", { invite: made.invite, pirate: "starrybilge" });
    members = (await call(D, "GET", `/api/lists/${made.id}/members`)).data.members;
    expect(members.map((m: any) => m.name)).toEqual(["Mollybilge", "Starrybilge"]);
    expect(JSON.stringify(members)).not.toMatch(/"Ann"|"Bob"/);
    expect((await call(D, "POST", "/api/lists/me", { pirate: "not a pirate!" })).status).toBe(400);
    expect(raw.prepare("SELECT owner_name FROM shared_lists").get()).toEqual({ owner_name: "Primer" }); // kept on the server only
  });

  it("members get the end date even when reasons and names are hidden", async () => {
    const { call } = setup();
    const made = (await call(people.owner, "POST", "/api/lists", { name: "Hidden", showReasons: false, entries: [
      { pirate: "Later", ocean: "Emerald", reason: "soon", by: "Pengybr", expiresAt: Date.now() + 86_400_000 }] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: made.invite });
    const e = (await call(people.ann, "GET", `/api/lists/${made.id}`)).data.entries[0];
    expect(e.reason).toBeUndefined();
    expect(e.by).toBeUndefined();
    expect(e.expiresAt).toBeGreaterThan(Date.now());
  });
});

describe("security audit fixes (1.5.6)", () => {
  it("M1: someone the owner removed can't rejoin with the same link until the owner lets them back in", async () => {
    const { call } = setup();
    const made = (await call(people.owner, "POST", "/api/lists", { name: "Flag list", entries: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Leaks" }] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: made.invite, pirate: "Leakykeel" });
    expect((await call(people.owner, "POST", `/api/lists/${made.id}/members`, { userId: people.ann.id, role: "remove" })).status).toBe(200);
    expect((await call(people.ann, "GET", `/api/lists/${made.id}`)).status).toBe(403);
    // Phil's test: the same invite link straight away
    const again = await call(people.ann, "POST", "/api/lists/join", { invite: made.invite, pirate: "Leakykeel" });
    expect(again.status).toBe(403);
    expect(again.data.error ?? again.data.reason ?? JSON.stringify(again.data)).toMatch(/removed you/);
    expect((await call(people.ann, "GET", `/api/lists/${made.id}`)).status).toBe(403);
    // The owner sees them as removed, by pirate name
    const members = (await call(people.owner, "GET", `/api/lists/${made.id}/members`)).data.members;
    expect(members).toEqual([expect.objectContaining({ id: people.ann.id, name: "Leakykeel", role: "removed" })]);
    // Others still join fine
    expect((await call(people.bob, "POST", "/api/lists/join", { invite: made.invite })).status).toBe(200);
    // Removing someone who isn't in the list is refused (nothing to remember)
    expect((await call(people.owner, "POST", `/api/lists/${made.id}/members`, { userId: "100000000000000099", role: "remove" })).status).toBe(404);
    // Only the owner can let someone back in
    expect((await call(people.bob, "POST", `/api/lists/${made.id}/members`, { userId: people.ann.id, role: "allow" })).status).toBe(403);
    expect((await call(people.owner, "POST", `/api/lists/${made.id}/members`, { userId: people.ann.id, role: "allow" })).status).toBe(200);
    expect((await call(people.ann, "POST", "/api/lists/join", { invite: made.invite })).status).toBe(200);
    expect((await call(people.ann, "GET", `/api/lists/${made.id}`)).status).toBe(200);
  });

  it("M1: deleting a list also forgets who was removed from it", async () => {
    const { call, raw } = setup();
    const made = (await call(people.owner, "POST", "/api/lists", { name: "Gone", entries: [] })).data;
    await call(people.ann, "POST", "/api/lists/join", { invite: made.invite });
    await call(people.owner, "POST", `/api/lists/${made.id}/members`, { userId: people.ann.id, role: "remove" });
    await call(people.owner, "DELETE", `/api/lists/${made.id}`);
    expect((raw.prepare("SELECT COUNT(*) AS n FROM shared_list_removed").get() as any).n).toBe(0);
  });

  it("L2: forwarded lines can't carry disguised links, and link previews are off", async () => {
    const { noMaskedLinks } = await import("../src/index");
    expect(noMaskedLinks("💬 **Evil** tells ye: [Official IC page](https://evil.example/x)")).toBe("💬 **Evil** tells ye: [Official IC page]​(https://evil.example/x)");
    expect(noMaskedLinks("see <https://evil.example>")).not.toMatch(/<https:/);
    expect(noMaskedLinks("💬 **Ann** tells ye: hi (back soon)")).toBe("💬 **Ann** tells ye: hi (back soon)");
  });

  it("L5: a malformed cookie doesn't crash anything", async () => {
    const { parseCookies } = await import("../src/session");
    expect(parseCookies("bad=%E0%A4%A; good=yes")).toEqual({ good: "yes" });
    const { call } = setup();
    const r = await call(null, "GET", "/auth/callback?code=x&state=y", undefined, { Cookie: "ivt_state=%E0%A4%A" });
    expect(r.status).not.toBe(500);
  });
});

describe("short hand-off codes (1.6.0)", () => {
  const long = "IVT1-" + "x".repeat(5000);
  it("a signed-in officer gets a short code; anyone with it gets the long code back", async () => {
    const { call } = setup();
    expect((await call(null, "POST", "/api/handoff", { code: long })).status).toBe(401);
    const made = await call(people.owner, "POST", "/api/handoff", { code: long });
    expect(made.status).toBe(200);
    expect(made.data.id).toMatch(/^BRN-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    const got = await call(null, "GET", `/api/handoff/${made.data.id.toLowerCase()}`);
    expect(got.status).toBe(200);
    expect(got.data.code).toBe(long);
    expect((await call(null, "GET", "/api/handoff/BRN-2222-2222")).status).toBe(404);
  });
  it("only hand-off codes, not too big, a limited number an hour, and gone after 24 hours", async () => {
    const { call, raw } = setup();
    expect((await call(people.ann, "POST", "/api/handoff", { code: "hello" })).status).toBe(400);
    expect((await call(people.ann, "POST", "/api/handoff", { code: "IVT1-" + "x".repeat(300_000) })).status).toBe(413);
    let last: any;
    for (let i = 0; i < 20; i++) last = await call(people.ann, "POST", "/api/handoff", { code: long });
    expect(last.status).toBe(200);
    expect((await call(people.ann, "POST", "/api/handoff", { code: long })).status).toBe(429);
    raw.prepare("UPDATE handoffs SET created_at = created_at - 90000").run();
    expect((await call(null, "GET", `/api/handoff/${last.data.id}`)).status).toBe(404);
    expect((await call(people.ann, "POST", "/api/handoff", { code: long })).status).toBe(200); // the hour passed too
    expect((raw.prepare("SELECT COUNT(*) AS n FROM handoffs").get() as { n: number }).n).toBe(1); // expired ones deleted
  });
});
