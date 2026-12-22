// The "I agree to the rules" button in the Barnacle server's #rules (src/rules.ts): pressing it
// gives the Barnacle User role; the admin page posts the message with the button.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import { signSession } from "../src/session";
import { AGREE_BUTTON_ID, AGREE_BUTTON_LABEL } from "../src/rules";
import worker from "../src/index";

const GUILD = "700000000000000001";
const ROLE = "700000000000000002";
const RULES = "700000000000000003";
const START = "700000000000000004";
const ADMIN = "100000000000000009";
const PLAYER = "100000000000000002";
const SECRET = "session-secret";
const now = () => Math.floor(Date.now() / 1000);
// One sign-in for the whole file: the form token depends on when the sign-in ends, so signing in
// again for each request failed whenever the clock moved to the next second in between.
const SIGNED_IN_UNTIL = now() + 3600;

function fakeD1(): Db {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { prepare: (sql) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } };
}

// A real Ed25519 key, so the interactions go through the same signature check as Discord's
let keys: CryptoKeyPair;
let publicKeyHex = "";
beforeAll(async () => {
  keys = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  publicKeyHex = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("hex");
});

function makeEnv(over: Record<string, string | undefined> = {}) {
  return {
    DB: fakeD1(), DISCORD_PUBLIC_KEY: publicKeyHex, GUILD_ID: "630846973439639553", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k",
    DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "cs", DISCORD_BOT_TOKEN: "bot-token", SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN,
    BARNACLE_GUILD_ID: GUILD, BARNACLE_MEMBER_ROLE_ID: ROLE, BARNACLE_RULES_CHANNEL_ID: RULES, BARNACLE_GET_STARTED_CHANNEL_ID: START,
    ...over,
  };
}

/** Discord, faked: records every call; `answer` decides what Discord says to giving the role. */
function fakeDiscord(answer: () => Response | Promise<Response> = () => new Response(null, { status: 204 })) {
  const calls: { method: string; url: string; headers: Record<string, string>; body: any }[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const call = { method: init?.method ?? "GET", url: String(url), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    if (call.url.includes("/roles/")) return answer();
    if (call.url.endsWith("/messages")) return new Response(JSON.stringify({ id: "1" }), { status: 200 });
    return new Response("{}", { status: 404 });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

const press = (opts: { guild?: string; roles?: string[]; customId?: string } = {}) => ({
  type: 3,
  guild_id: opts.guild ?? GUILD,
  channel_id: RULES,
  member: { user: { id: PLAYER, username: "ann" }, roles: opts.roles ?? [] },
  data: { custom_id: opts.customId ?? AGREE_BUTTON_ID, component_type: 2 },
});

async function sendInteraction(env: ReturnType<typeof makeEnv>, body: unknown, sign = true) {
  const text = JSON.stringify(body);
  const timestamp = String(now());
  const sig = sign ? Buffer.from(await crypto.subtle.sign("Ed25519", keys.privateKey, new TextEncoder().encode(timestamp + text))).toString("hex") : "ab".repeat(64);
  const res = await worker.fetch(new Request("https://lists.example/discord/interactions", {
    method: "POST", headers: { "X-Signature-Ed25519": sig, "X-Signature-Timestamp": timestamp, "Content-Type": "application/json" }, body: text,
  }), env as never);
  return { status: res.status, data: res.status === 200 ? await res.json() as any : await res.text() };
}

describe("pressing I agree to the rules", () => {
  it("gives the Barnacle User role and answers only the presser, with #get-started", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv(), press());
    expect(r.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("PUT");
    expect(calls[0].url).toBe(`https://discord.com/api/v10/guilds/${GUILD}/members/${PLAYER}/roles/${ROLE}`);
    expect(calls[0].headers.authorization).toBe("Bot bot-token");
    expect(calls[0].headers["x-audit-log-reason"]).toContain("rules");
    expect(r.data.type).toBe(4);
    expect(r.data.data.flags).toBe(64); // ephemeral: only the presser sees it
    expect(r.data.data.content).toContain("Welcome aboard");
    expect(r.data.data.content).toContain(`<#${START}>`);
    expect(r.data.data.allowed_mentions).toEqual({ parse: [] });
  });

  it("without a #get-started channel set, the welcome just leaves the link out", async () => {
    fakeDiscord();
    const r = await sendInteraction(makeEnv({ BARNACLE_GET_STARTED_CHANNEL_ID: undefined }), press());
    expect(r.data.data.content).toContain("Welcome aboard");
    expect(r.data.data.content).not.toContain("<#");
  });

  it("someone who already has the role isn't given it again", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv(), press({ roles: ["999999999999999999", ROLE] }));
    expect(calls).toHaveLength(0);
    expect(r.data.data.flags).toBe(64);
    expect(r.data.data.content).toContain("already agreed");
  });

  it("missing Manage Roles or the bot's role below Barnacle User: a clear answer, only to the presser", async () => {
    fakeDiscord(() => new Response(JSON.stringify({ message: "Missing Permissions", code: 50013 }), { status: 403 }));
    const r = await sendInteraction(makeEnv(), press());
    expect(r.status).toBe(200);
    expect(r.data.data.flags).toBe(64);
    expect(r.data.data.content).toContain("Manage Roles");
    expect(r.data.data.content).toContain("above **Barnacle User**");
  });

  it("a role that no longer exists, and other Discord errors", async () => {
    fakeDiscord(() => new Response(JSON.stringify({ message: "Unknown Role", code: 10011 }), { status: 404 }));
    expect((await sendInteraction(makeEnv(), press())).data.data.content).toContain("role wasn't found");
    fakeDiscord(() => new Response("{}", { status: 500 }));
    expect((await sendInteraction(makeEnv(), press())).data.data.content).toContain("press the button again");
  });

  it("Discord not answering in time: asks to press again", async () => {
    fakeDiscord(() => { throw new DOMException("timed out", "TimeoutError"); });
    const r = await sendInteraction(makeEnv(), press());
    expect(r.status).toBe(200);
    expect(r.data.data.content).toContain("press the button again");
  });

  it("not set up yet: no Discord call, and the presser is told to ask a moderator", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv({ BARNACLE_MEMBER_ROLE_ID: undefined }), press());
    expect(calls).toHaveLength(0);
    expect(r.data.data.content).toContain("isn't set up yet");
    expect(r.data.data.content).toContain("moderator");
  });

  it("a copy of the button in another server does nothing", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv(), press({ guild: "800000000000000001" }));
    expect(calls).toHaveLength(0);
    expect(r.data.data.content).toContain("only works in the Barnacle");
  });

  it("an unsigned or wrongly signed press is refused before anything happens", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv(), press(), false);
    expect(r.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it("other buttons are not taken for this one", async () => {
    const calls = fakeDiscord();
    const r = await sendInteraction(makeEnv(), press({ customId: "something-else" }));
    expect(calls).toHaveLength(0);
    expect(r.data.data.content).not.toContain("Welcome");
  });
});

describe("posting the message from the admin page", () => {
  async function adminPage(env: ReturnType<typeof makeEnv>, method: string, path: string, form?: Record<string, string>) {
    const token = await signSession({ uid: ADMIN, name: "Primer", exp: SIGNED_IN_UNTIL, checked: now(), kind: "admin" }, SECRET);
    const res = await worker.fetch(new Request(`https://lists.example${path}`, {
      method, headers: { Cookie: `ivt_session=${encodeURIComponent(token)}` }, body: form ? new URLSearchParams(form) : undefined, redirect: "manual",
    }), env as never);
    return { status: res.status, html: await res.text(), location: res.headers.get("Location") };
  }
  const formToken = (html: string) => html.match(/name="t" value="([0-9a-f]+)"/)?.[1] ?? "";

  it("posts one message in #rules with the green button, and pings no one", async () => {
    const calls = fakeDiscord();
    const env = makeEnv();
    const page = await adminPage(env, "GET", "/admin");
    expect(page.html).toContain("Discord: rules button");
    expect(page.html).toContain("Post in #rules");
    const r = await adminPage(env, "POST", "/admin/do", { t: formToken(page.html), action: "post-rules", text: "Be kind @everyone" });
    expect(r.status).toBe(303);
    expect(decodeURIComponent(r.location ?? "")).toContain("Posted the message");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`https://discord.com/api/v10/channels/${RULES}/messages`);
    expect(calls[0].body.content).toBe("Be kind @everyone");
    expect(calls[0].body.allowed_mentions).toEqual({ parse: [] });
    expect(calls[0].body.components[0].components[0]).toEqual({ type: 2, style: 3, label: AGREE_BUTTON_LABEL, custom_id: AGREE_BUTTON_ID });
  });

  it("an empty text gets the default welcome", async () => {
    const calls = fakeDiscord();
    const env = makeEnv();
    const page = await adminPage(env, "GET", "/admin");
    await adminPage(env, "POST", "/admin/do", { t: formToken(page.html), action: "post-rules", text: "  " });
    expect(calls[0].body.content).toContain("press the button below");
  });

  it("without the channel or role set, nothing is posted and the page says what's missing", async () => {
    const calls = fakeDiscord();
    const env = makeEnv({ BARNACLE_RULES_CHANNEL_ID: undefined });
    const page = await adminPage(env, "GET", "/admin");
    expect(page.html).toMatch(/BARNACLE_RULES_CHANNEL_ID<\/code>: <b[^>]*>not set/);
    const r = await adminPage(env, "POST", "/admin/do", { t: formToken(page.html), action: "post-rules", text: "x" });
    expect(r.status).toBe(400);
    expect(r.html).toContain("BARNACLE_RULES_CHANNEL_ID");
    expect(calls).toHaveLength(0);
  });

  it("only with the admin page's signed form", async () => {
    const calls = fakeDiscord();
    const r = await adminPage(makeEnv(), "POST", "/admin/do", { t: "0".repeat(64), action: "post-rules", text: "x" });
    expect(r.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
