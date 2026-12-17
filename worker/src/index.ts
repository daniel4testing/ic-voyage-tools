import { bannedAnswer, handleAdmin, handleContact, handleReport } from "./moderation";
import { handleHandoff } from "./handoff";
import { finishLogin, getAppUser, getAppViewer, getViewer, logout, startAppLogin, startLogin, viewerCookie } from "./auth";
import * as lists from "./lists";
import { cleanupIfDue } from "./retention";
import { listActive, listVersion, type Db } from "./blocklist";
import { COMMANDS } from "./command-definitions";
import { applyChange, handleBlockCommand } from "./commands";
import { userCanViewChannel } from "./access";
import { InteractionType, ResponseType, reply, verifyDiscordRequest, type Interaction } from "./discord";
import { APP_JS, PAGE_HTML } from "./page";
import { handleHelp, isHelpHost } from "./help";
import { AGREE_BUTTON_ID, handleAgreeButton } from "./rules";

export interface Env {
  DB: Db;
  DISCORD_PUBLIC_KEY: string;
  GUILD_ID: string;
  BLOCKLIST_CHANNEL_ID: string;
  /** Admin key for the command registration link. */
  APP_API_KEY: string;
  DISCORD_APP_ID: string;
  DISCORD_CLIENT_SECRET: string;
  DISCORD_BOT_TOKEN: string;
  SESSION_SECRET: string;
  /** The help site's pages (wrangler.toml [assets]); only used on barnacle.here and helpme.ostras.net. */
  ASSETS?: Fetcher;
  /** 1.6.0: the admin's Discord user ID (a secret, so it stays out of the public repo): gets contact
   *  messages and list reports as bot DMs, and is the only account that can open /admin. */
  ADMIN_DISCORD_ID?: string;
  /** 1.6.0: the Barnacle Discord server's ID, for "Join the Barnacle server" at sign-in. */
  BARNACLE_GUILD_ID?: string;
  /** The "Barnacle User" role, given by the "I agree to the rules" button in #rules (src/rules.ts). */
  BARNACLE_MEMBER_ROLE_ID?: string;
  /** The #rules channel, where the admin page posts the message with that button. */
  BARNACLE_RULES_CHANNEL_ID?: string;
  /** #get-started, linked in the answer after pressing the button. Optional. */
  BARNACLE_GET_STARTED_CHANNEL_ID?: string;
}

const PAGE_HEADERS = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

async function handleInteraction(request: Request, env: Env): Promise<Response> {
  const body = await request.text();
  const valid = await verifyDiscordRequest(
    body,
    request.headers.get("X-Signature-Ed25519"),
    request.headers.get("X-Signature-Timestamp"),
    env.DISCORD_PUBLIC_KEY,
  );
  if (!valid) {
    console.warn("Rejected a Discord request: the signature didn't match DISCORD_PUBLIC_KEY.");
    return new Response("Bad request signature", { status: 401 });
  }

  const interaction = JSON.parse(body) as Interaction;
  if (interaction.type === InteractionType.PING) return json({ type: ResponseType.PONG });

  if (interaction.type === InteractionType.MESSAGE_COMPONENT && interaction.data?.custom_id === AGREE_BUTTON_ID) {
    return json(await handleAgreeButton(interaction, env));
  }

  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "block") {
    try {
      const response = await handleBlockCommand(
        interaction,
        env.DB,
        { guildId: env.GUILD_ID, blocklistChannelId: env.BLOCKLIST_CHANNEL_ID },
        nowSeconds(),
      );
      return json(response);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("The /block command failed:", message);
      return json(reply(`Something went wrong, so nothing was changed. Details for the admin: ${message.slice(0, 300)}`, { ephemeral: true }));
    }
  }
  return json(reply("Unknown command.", { ephemeral: true }));
}

// The desktop app's window loads from these origins, so the API must allow them (CORS).
const APP_ORIGINS = ["http://tauri.localhost", "tauri://localhost", "http://localhost:1420"];

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin") ?? "";
  if (!APP_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, If-None-Match",
    "Access-Control-Expose-Headers": "ETag, X-Refreshed-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

/**
 * What the desktop app downloads: every active entry, with an ETag so unchanged lists cost
 * almost nothing. Signed in with Discord; a refreshed token comes back in X-Refreshed-Token.
 */
async function handleBlocklistApi(request: Request, env: Env): Promise<Response> {
  const cors = corsHeaders(request);
  let viewer;
  try {
    viewer = await getAppViewer(request, env);
  } catch {
    return json({ error: "discord_unavailable" }, { status: 502, headers: cors });
  }
  if (!viewer.ok) return json({ error: viewer.status === 401 ? "signed_out" : "no_access" }, { status: viewer.status, headers: cors });

  const headers: Record<string, string> = { ...cors, "Cache-Control": "no-store" };
  if (viewer.refreshedToken) headers["X-Refreshed-Token"] = viewer.refreshedToken;
  const now = nowSeconds();
  // Entries can expire without a write, so the version also changes once a minute.
  const etag = `"${await listVersion(env.DB)}-${Math.floor(now / 60)}"`;
  headers.ETag = etag;
  // Cloudflare may turn the tag into a "weak" one (W/"…") when it compresses the response.
  const sent = (request.headers.get("If-None-Match") ?? "").replace(/^W\//, "");
  if (sent === etag) return new Response(null, { status: 304, headers });

  const entries = (await listActive(env.DB, null, now)).map(toPublic);
  return json({ generatedAt: now, viewer: viewer.session.name, entries }, { headers });
}

/** Posts a message in the blocklist channel as the bot (never pings anyone). */
async function postToChannel(env: Env, content: string): Promise<boolean> {
  try {
    const res = await fetch(`https://discord.com/api/v10/channels/${env.BLOCKLIST_CHANNEL_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    });
    if (!res.ok) console.warn(`Couldn't post to the blocklist channel: ${res.status} ${await res.text()}`);
    return res.ok;
  } catch (err) {
    console.warn("Couldn't post to the blocklist channel:", err);
    return false;
  }
}

/**
 * Changes to the blocklist from the app: add, remove, restore or change a reason. Same rules and
 * history as the /block commands. Channel access is checked with Discord on every change, and the
 * change is posted in the blocklist channel like a /block command.
 */
async function handleBlocklistChange(request: Request, env: Env): Promise<Response> {
  const viewer = await getAppViewer(request, env, nowSeconds()).catch(() => null);
  if (!viewer) return json({ ok: false, message: "Discord couldn't be reached. Try again." }, { status: 502 });
  if (!viewer.ok) return json({ ok: false, message: "Sign in again to change the blocklist." }, { status: viewer.status });
  let allowed = false;
  try {
    allowed = await userCanViewChannel(viewer.session.uid, env.GUILD_ID, env.BLOCKLIST_CHANNEL_ID, env.DISCORD_BOT_TOKEN);
  } catch {
    return json({ ok: false, message: "Discord couldn't be reached. Try again." }, { status: 502 });
  }
  if (!allowed) return json({ ok: false, message: "Your Discord account can no longer see the blocklist channel." }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ ok: false, message: "That request couldn't be read." }, { status: 400 });
  }
  if (!["add", "remove", "restore", "reason"].includes(String(body.action))) {
    return json({ ok: false, message: "Unknown blocklist change." }, { status: 400 });
  }
  const actor = { id: viewer.session.uid, name: viewer.session.name };
  const result = await applyChange(env.DB, { ...body, action: String(body.action) }, actor, nowSeconds());
  if (!result.ok) return json({ ok: false, message: result.message }, { status: 422 });
  const posted = await postToChannel(env, `${result.message}\n-# Made in Barnacle`);
  return json({ ok: true, posted, pirate: result.pirate });
}

/** A Discord API error, with Discord's own error code (e.g. 50007: the user doesn't accept DMs). */
class DiscordError extends Error {
  constructor(readonly status: number, readonly code?: number) {
    super(`Discord answered ${status}`);
  }
}

async function discord<T>(env: Env, path: string, init: { method: string; body?: unknown }): Promise<T> {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method: init.method,
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: number };
    throw new DiscordError(res.status, err.code);
  }
  return (await res.json()) as T;
}

/** Limits for one forwarded batch (the app groups lines every few seconds). */
const NOTIFY_MAX_LINES = 25;
const NOTIFY_MAX_LINE = 300;

/**
 * Chat forwarding from the app: DMs the signed-in officer (and only them) the lines their app sends,
 * e.g. tells received while they're away. Nothing is stored and the lines are never logged: they
 * go straight from the request into one Discord DM.
 */
/**
 * Lines forwarded to the officer's own DM carry text other players typed (tells, chat). Discord turns
 * "[text](https://…)" into a disguised clickable link from our bot, so that shape is broken up. The app's own
 * formatting (bold names, icons) stays. Security audit L2.
 */
export function noMaskedLinks(line: string): string {
  return line.replace(/\]\s*\(/g, "]\u200b(").replace(/<(https?:)/gi, "<\u200b$1");
}

async function handleNotify(request: Request, env: Env): Promise<Response> {
  const user = await getAppUser(request, env, nowSeconds());
  if (!user) return json({ ok: false, reason: "signin" }, { status: 401 });
  const viewer = { session: { uid: user.uid } };

  let body: { lines?: unknown };
  try {
    body = (await request.json()) as { lines?: unknown };
  } catch {
    return json({ ok: false, reason: "bad" }, { status: 400 });
  }
  const lines = Array.isArray(body.lines) ? body.lines : [];
  if (!lines.length || lines.length > NOTIFY_MAX_LINES) return json({ ok: false, reason: "bad" }, { status: 400 });
  const text = lines.map((l) => noMaskedLinks(String(l ?? "").replace(/[\r\n]+/g, " ").slice(0, NOTIFY_MAX_LINE)));

  // Split into Discord-sized messages (2,000 characters), at most 3
  const messages: string[] = [];
  let current = "";
  for (const t of text) {
    const next = current ? `${current}\n${t}` : t;
    if (next.length > 1900) { messages.push(current); current = t; } else current = next;
  }
  if (current) messages.push(current);

  try {
    const dm = await discord<{ id: string }>(env, "/users/@me/channels", { method: "POST", body: { recipient_id: viewer.session.uid } });
    for (const content of messages.slice(0, 3)) {
      // flags 4 = no link previews: a forwarded line never shows another site's card
      await discord(env, `/channels/${dm.id}/messages`, { method: "POST", body: { content, flags: 4, allowed_mentions: { parse: [] } } });
    }
  } catch (err) {
    // Only the status is logged, never the message lines
    const status = err instanceof DiscordError ? err.status : 0;
    const code = err instanceof DiscordError ? err.code : undefined;
    console.warn(`Chat forwarding DM failed (Discord ${status}${code ? `, code ${code}` : ""})`);
    if (code === 50007) return json({ ok: false, reason: "dm_closed" }, { status: 409 });
    return json({ ok: false, reason: "discord" }, { status: 502 });
  }
  return json({ ok: true, sent: text.length });
}

// ---------- Shared lists ----------

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function handleLists(request: Request, env: Env, url: URL): Promise<Response> {
  const user = await getAppUser(request, env, nowSeconds());
  if (!user) return json({ error: "Sign in with Discord first." }, { status: 401 });
  const me = { id: user.uid, name: user.name };
  const now = Date.now();
  const body = async () => ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  const parts = url.pathname.split("/").filter(Boolean); // api, lists, [id], [what]
  const [, , id, what] = parts;
  try {
    if (!id) {
      if (request.method === "GET") return json({ viewer: me.name, lists: await lists.myLists(env.DB, me, url.origin) });
      if (request.method === "POST") return json(await lists.createList(env.DB, me, await body(), url.origin, now));
    } else if (id === "join" && request.method === "POST") {
      const b = await body();
      return json(await lists.joinList(env.DB, me, b.invite, now, b.pirate));
    } else if (id === "me" && !what && request.method === "POST") {
      return json(await lists.setMyPirate(env.DB, me, await body()));
    } else if (!what) {
      if (request.method === "GET") {
        const list = await lists.getList(env.DB, me, id, now);
        const etag = `"${list.version}-${list.role}"`;
        if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
        return json(list, { headers: { ETag: etag } });
      }
      if (request.method === "DELETE") return json(await lists.deleteList(env.DB, me, id));
    } else if (what === "change" && request.method === "POST") {
      return json(await lists.changeEntry(env.DB, me, id, await body(), now));
    } else if (what === "settings" && request.method === "POST") {
      return json(await lists.updateSettings(env.DB, me, id, await body(), url.origin, now));
    } else if (what === "members") {
      if (request.method === "GET") return json({ members: await lists.members(env.DB, me, id) });
      if (request.method === "POST") return json(await lists.setMember(env.DB, me, id, await body(), now));
    } else if (what === "leave" && request.method === "POST") {
      return json(await lists.leaveList(env.DB, me, id));
    }
    return json({ error: "Not found." }, { status: 404 });
  } catch (err) {
    if (err instanceof lists.ListError) return json({ error: err.message }, { status: err.status });
    console.error("Shared list request failed:", err instanceof Error ? err.message : err);
    return json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** The page an invitation link opens: the list's name and how to join it in the app. Never its entries. */
async function handleInvitePage(env: Env, invite: string): Promise<Response> {
  const info = /^[A-Za-z0-9_-]{10,40}$/.test(invite) ? await lists.inviteInfo(env.DB, invite) : null;
  const body = info
    ? `<h1>You're invited to a blocklist</h1>
       <p><b>${escapeHtml(info.name)}</b>${info.owner ? `, shared by ${escapeHtml(info.owner)}` : ""} (${info.entries} ${info.entries === 1 ? "pirate" : "pirates"}).</p>
       <p>To join it, open <b>Barnacle</b>, go to the <b>Warnings</b> tab, choose <b>Join a list</b>, and paste this page's address.</p>
       <p class="small">Only people with this link can join. The list's contents are only shown inside the app, to its members.</p>`
    : `<h1>This invitation doesn't work</h1><p>It may have been replaced by a new link, or the list deleted. Ask the person who shared it for a new one.</p>`;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Blocklist invitation · Barnacle</title>
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;color:#1f2a2e;background:#f4f1e8}h1{font-size:1.4rem}.small{font-size:.9rem;color:#5b6a6f}</style></head><body>${body}</body></html>`,
    { status: info ? 200 : 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } });
}

const toPublic = (e: Awaited<ReturnType<typeof listActive>>[number]) => ({
  pirate: e.pirate,
  ocean: e.ocean,
  reason: e.reason,
  addedBy: e.added_by_name,
  addedAt: e.created_at,
  expiresAt: e.expires_at,
});

/** The list for the web page, for people signed in with Discord who can see the blocklist channel. */
async function handleWebBlocklist(request: Request, env: Env): Promise<Response> {
  let viewer;
  try {
    viewer = await getViewer(request, env);
  } catch {
    return json({ error: "discord_unavailable" }, { status: 502 });
  }
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  const setCookie = viewerCookie(viewer);
  if (setCookie) headers["Set-Cookie"] = setCookie;
  if (!viewer.ok) return json({ error: viewer.status === 401 ? "signed_out" : "no_access" }, { status: viewer.status, headers });
  const entries = (await listActive(env.DB, null, nowSeconds())).map(toPublic);
  return json({ viewer: viewer.session.name, entries }, { headers });
}

/**
 * Registers (or updates) the /block command in the server. Open in a browser:
 *   https://<worker-url>/admin/register-commands?key=<APP_API_KEY>
 */
async function registerCommands(request: Request, env: Env): Promise<Response> {
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!env.APP_API_KEY || !timingSafeEqual(key, env.APP_API_KEY)) return new Response("Wrong or missing key.", { status: 401 });
  const res = await fetch(`https://discord.com/api/v10/applications/${env.DISCORD_APP_ID}/guilds/${env.GUILD_ID}/commands`, {
    method: "PUT",
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(COMMANDS),
  });
  const text = res.ok ? "Done. The /block command is registered in your server." : `Discord said ${res.status}: ${await res.text()}`;
  return new Response(text, { status: res.ok ? 200 : 502, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // One address for the help site: www.barnacle.here moves to barnacle.here (sign-in returns only there)
    const u = new URL(request.url);
    if (u.hostname === "www.barnacle.here") { u.hostname = "barnacle.here"; return Response.redirect(u.toString(), 301); }
    try {
      return await route(request, env);
    } catch (err) {
      console.error(`${request.method} ${new URL(request.url).pathname} failed:`, err instanceof Error ? err.stack ?? err.message : err);
      return json({ error: "server_error" }, { status: 500 });
    }
  },
};

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  if (isHelpHost(url)) {
    // barnacle.here / helpme.ostras.net: the help pages, plus the contact form and its Discord sign-in
    if (pathname === "/contact") return handleContact(request, env, env.ASSETS);
    if (request.method === "GET" && pathname === "/auth/login") return startLogin(request, env);
    if (request.method === "GET" && pathname === "/auth/callback") return finishLogin(request, env);
    if (request.method === "GET" && pathname === "/auth/logout") return logout();
    return handleHelp(request, env.ASSETS);
  }
  // 1.6.0: accounts banned under the terms of use get no online features
  if (pathname.startsWith("/api/")) {
    const banned = await bannedAnswer(request, env);
    if (banned) return banned;
    await cleanupIfDue(env.DB, Math.floor(Date.now() / 1000)); // at most once a day; never fails the request
  }
  if (pathname === "/api/handoff") return handleHandoff(request, env, null);
  const handoffGet = pathname.match(/^\/api\/handoff\/([\w-]{8,20})$/);
  if (handoffGet) return handleHandoff(request, env, handoffGet[1]);
  const report = request.method === "POST" && pathname.match(/^\/api\/lists\/([\w-]+)\/report$/);
  if (report) return handleReport(request, env, report[1]);
  if (pathname === "/admin" || pathname.startsWith("/admin/") && pathname !== "/admin/register-commands") return handleAdmin(request, env, pathname);
  if (request.method === "POST" && pathname === "/discord/interactions") return handleInteraction(request, env);
  if (request.method === "GET" && pathname === "/api/blocklist") return handleBlocklistApi(request, env);
  if (request.method === "OPTIONS" && pathname === "/api/blocklist") return new Response(null, { status: 204, headers: corsHeaders(request) });
  if (request.method === "POST" && pathname === "/api/blocklist/change") return handleBlocklistChange(request, env);
  if (request.method === "POST" && pathname === "/api/notify") return handleNotify(request, env);
  if (pathname === "/api/lists" || pathname.startsWith("/api/lists/")) return handleLists(request, env, new URL(request.url));
  if (request.method === "GET" && pathname.startsWith("/l/")) return handleInvitePage(env, pathname.slice(3));
  if (request.method === "GET" && pathname === "/health") return json({ ok: true });
  if (request.method === "GET" && pathname === "/") {
    return new Response(PAGE_HTML, { headers: { "content-type": "text/html; charset=utf-8", ...PAGE_HEADERS } });
  }
  if (request.method === "GET" && pathname === "/app.js") {
    return new Response(APP_JS, { headers: { "content-type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
  }
  if (request.method === "GET" && pathname === "/api/web/blocklist") return handleWebBlocklist(request, env);
  if (request.method === "GET" && pathname === "/auth/login") return startLogin(request, env);
  if (request.method === "GET" && pathname === "/auth/app") return startAppLogin(request, env);
  if (request.method === "GET" && pathname === "/auth/callback") return finishLogin(request, env);
  if (request.method === "GET" && pathname === "/auth/logout") return logout();
  if (request.method === "GET" && pathname === "/admin/register-commands") return registerCommands(request, env);
  return new Response("Not found", { status: 404 });
}
