import { handleBugle, handleBugleApi } from "./bugle";
import { handleBugleButton, handleBugleNews, isBugleButton, sendPapers } from "./bugle-news";
import { mondayLook } from "./bugle-blockades";
import { dailyDraft, handleDraftButton, isDraftButton } from "./bugle-daily";
import { marketLook } from "./bugle-market";
import { handleMarket } from "./market-view";
import { SPOT, handleOceanLog, newestLines } from "./ocean-log-view";
import { leagueLook } from "./crew-league";
import { handleLeague } from "./crew-league-view";
import { handleLimited } from "./limited";
import { apiGate, handleAdmin, handleContact, handleReport } from "./moderation";
import { handlePages, handlePiratePage } from "./pages";
import { handleJoinPage, handleShoppesApi } from "./shared-shoppes";
import { DAY_TIMER, handlePhoneApi, handlePhonePage, phoneTimer } from "./phone";
import { handlePlayPage } from "./play";
import { handleLiveApi, handleLivePage, type LiveEnv } from "./live";
import { handleHandoff } from "./handoff";
import { finishLogin, getAppUser, logout, startAppLogin, startLogin } from "./auth";
import { signOutEverywhere, type LimitEnv } from "./gate";
import * as lists from "./lists";
import { cleanupIfDue } from "./retention";
import { handleRemind, sendReminders } from "./remind";
import type { Db } from "./db";
import { InteractionType, ResponseType, reply, verifyDiscordRequest, type Interaction } from "./discord";
import { handleHelp, isHelpHost } from "./help";
import { handleBarney } from "./barneys";
import { AGREE_BUTTON_ID, handleAgreeButton } from "./rules";

export { LiveRoom } from "./live"; // 1.9: Cloudflare looks for it here (wrangler.toml)

export interface Env extends LimitEnv, LiveEnv {
  DB: Db;
  DISCORD_PUBLIC_KEY: string;
  /** No longer used (1.6.0): the old Imperial Coalition flag blocklist and its /block command are gone. */
  GUILD_ID?: string;
  BLOCKLIST_CHANNEL_ID?: string;
  /** No longer used (1.7): removing the old /block command is a button on the admin page now. */
  APP_API_KEY?: string;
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

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });

const nowSeconds = () => Math.floor(Date.now() / 1000);

async function handleInteraction(request: Request, env: Env, later: (work: Promise<unknown>) => void): Promise<Response> {
  const body = await request.text();
  const valid = await verifyDiscordRequest(
    body,
    request.headers.get("X-Signature-Ed25519"),
    request.headers.get("X-Signature-Timestamp"),
    env.DISCORD_PUBLIC_KEY,
  );
  if (!valid) {
    console.warn("Rejected a Discord request: the signature didn't match DISCORD_PUBLIC_KEY, or it was over 5 minutes old.");
    return new Response("Bad request signature", { status: 401 });
  }

  const interaction = JSON.parse(body) as Interaction;
  if (interaction.type === InteractionType.PING) return json({ type: ResponseType.PONG });

  if (interaction.type === InteractionType.MESSAGE_COMPONENT && interaction.data?.custom_id === AGREE_BUTTON_ID) {
    return json(await handleAgreeButton(interaction, env));
  }

  if (interaction.type === InteractionType.MESSAGE_COMPONENT && isBugleButton(interaction.data?.custom_id)) {
    return json(await handleBugleButton(interaction, env));
  }

  if (interaction.type === InteractionType.MESSAGE_COMPONENT && isDraftButton(interaction.data?.custom_id)) {
    return json(await handleDraftButton(interaction, env, later, nowSeconds()));
  }

  // 1.6.0: the old /block command is retired; blocklists live in the Barnacle app now
  if (interaction.type === InteractionType.APPLICATION_COMMAND && interaction.data?.name === "block") {
    return json(reply("The /block command is retired. Blocklists are kept in the Barnacle app now: https://barnacle.here", { ephemeral: true }));
  }
  return json(reply("Unknown command.", { ephemeral: true }));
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
    } else if (id === "check" && !what && request.method === "POST") {
      return json(await lists.checkLists(env.DB, me, await body()));
    } else if (id === "me" && !what && request.method === "POST") {
      return json(await lists.setMyPirate(env.DB, me, await body()));
    } else if (!what) {
      if (request.method === "GET") {
        // "Nothing changed" is answered from the list's own row, before its entries are read (D1 counts every row read)
        const etag = await lists.listTag(env.DB, me, id);
        if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
        return json(await lists.getList(env.DB, me, id, now), { headers: { ETag: etag } });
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
       <p><b>${escapeHtml(info.name)}</b>${info.owner ? `, shared by someone who says they're ${escapeHtml(info.owner)}` : ""} (${info.entries} ${info.entries === 1 ? "pirate" : "pirates"}).</p>
       <p>To join it, open <b>Barnacle</b>, go to the <b>Warnings</b> tab, choose <b>Join a list</b>, and paste this page's address.</p>
       <p class="small">Only people with this link can join. The list's contents are only shown inside the app, to its members.${info.owner ? " Barnacle can't check pirate names, so only join if you trust whoever sent you the link." : ""}</p>`
    : `<h1>This invitation doesn't work</h1><p>It may have been replaced by a new link, or the list deleted. Ask the person who shared it for a new one.</p>`;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Blocklist invitation · Barnacle</title>
<style>body{font:17px/1.5 system-ui,sans-serif;max-width:34rem;margin:3rem auto;padding:0 1rem;color:#1f2a2e;background:#f4f1e8}h1{font-size:1.4rem}.small{font-size:.9rem;color:#5b6a6f}</style></head><body>${body}</body></html>`,
    { status: info ? 200 : 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } });
}

/** 1.7: the app's "Sign out everywhere": every sign-in this account has made until now stops working. */
async function handleSignOutEverywhere(request: Request, env: Env): Promise<Response> {
  const user = await getAppUser(request, env, nowSeconds());
  if (!user) return json({ error: "Sign in with Discord first." }, { status: 401 });
  await signOutEverywhere(env.DB, user.uid, nowSeconds());
  return json({ ok: true });
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    // One address for the help site: www.barnacle.here moves to barnacle.here (sign-in returns only there)
    const u = new URL(request.url);
    if (u.hostname === "www.barnacle.here") { u.hostname = "barnacle.here"; return Response.redirect(u.toString(), 301); }
    try {
      return await route(request, env, (work) => ctx?.waitUntil(work));
    } catch (err) {
      console.error(`${request.method} ${new URL(request.url).pathname} failed:`, err instanceof Error ? err.stack ?? err.message : err);
      return json({ error: "server_error" }, { status: 500 });
    }
  },
  /** Phone notifications (2.0) have two timers, and the first also sends the reminders for 2.0. A failure there never touches a request. */
  async scheduled(event: { cron: string; scheduledTime: number }, env: Env): Promise<void> {
    await phoneTimer(env, event.cron, event.scheduledTime);
    if (event.cron === DAY_TIMER) { 
      const now = Math.floor(event.scheduledTime / 1000);
      await sendReminders(env);
      // The draft only when no paper is being sent, so one run never makes too many calls. It uses the prices an earlier run read
      if (!(await sendPapers(env, now))) await dailyDraft(env, now);
      await mondayLook(env.DB, now); await marketLook(env.DB, now); await leagueLook(env.DB, now);
    }
  },
};

async function route(request: Request, env: Env, later: (work: Promise<unknown>) => void): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  if (isHelpHost(url)) {
    // barnacle.here / helpme.ostras.net: the help pages, plus the contact form and its Discord sign-in
    // helpme.barnacle.here (1.6.0) is pages only: the contact form and sign-in live on barnacle.here, the address Discord
    // sends people back to, so they move there (query kept).
    if (url.hostname === "helpme.barnacle.here" && (pathname === "/contact" || pathname.startsWith("/auth/"))) {
      url.hostname = "barnacle.here";
      return Response.redirect(url.toString(), 302);
    }
    if (pathname === "/contact") return handleContact(request, env, env.ASSETS);
    if (request.method === "GET" && pathname === "/auth/login") return startLogin(request, env);
    if (request.method === "GET" && pathname === "/auth/callback") return finishLogin(request, env);
    if (request.method === "POST" && pathname === "/auth/logout") return logout(request, "/contact");
    // 1.7: Barney on players' Discord profiles (loaded by Discord, not by the app)
    if (pathname.startsWith("/barney/")) {
      const barney = await handleBarney(request, env.DB, env.ASSETS);
      if (barney) return barney;
    }
    // 2.0: pirate pages, barnacle.here/<ocean>/<pirate>
    if (url.hostname === "barnacle.here") {
      const phone = await handlePhonePage(request, env); // 2.0: barnacle.here/phone
      if (phone) return phone;
      const live = await handleLivePage(request, env); // 1.9: barnacle.here/live, the pillage on a phone or tablet
      if (live) return live;
      const join = await handleJoinPage(request, env); // 2.0: barnacle.here/join, for an invite to a shared shoppe, and /supply, a Supply run on the phone
      if (join) return join;
      const play = await handlePlayPage(request, env); // barnacle.here/play and /wait: Barney's games
      if (play) return play;
      const papers = await handleBugleNews(request, env); // barnacle.here/bugle/papers, the feeds, and getting each new one
      if (papers) return papers;
      const bugle = await handleBugle(request, env.DB); // 1.8: barnacle.here/bugle/<code>
      if (bugle) return bugle;
      const league = await handleLeague(request, env.DB); // barnacle.here/league: the Crew League
      if (league) return league;
      const market = await handleMarket(request, env.DB); // barnacle.here/market: prices by island and day
      if (market) return market;
      const log = await handleOceanLog(request, env.DB); // barnacle.here/emerald: the ship's log of an ocean
      if (log) return log;
      const page = await handlePiratePage(request, env.DB);
      if (page) return page;
      if (request.method === "GET" && pathname === "/") { // the front page, with each ocean's newest line
        const front = await handleHelp(request, env.ASSETS), lines = front.status === 200 ? await newestLines(env.DB, Math.floor(Date.now() / 1000)).catch(() => "") : "";
        if (!lines) return front;
        const headers = new Headers(front.headers);
        for (const h of ["ETag", "Last-Modified", "Content-Length"]) headers.delete(h); // they're the file's, not this page's
        headers.set("Cache-Control", "public, max-age=300");
        return new Response((await front.text()).replace(SPOT, () => lines), { status: 200, headers });
      }
    } else if (/^\/(league|market|bugle|emerald|meridian|cerulean|obsidian)(\/|$)/i.test(pathname) && pathname !== "/bugle") {
      // The help pages are also on the old helpme addresses, and their menu leads to the tools, which are only here
      return Response.redirect(`https://barnacle.here${pathname}${url.search}`, 302);
    }
    return handleHelp(request, env.ASSETS);
  }
  // 1.6.0: accounts banned under the terms of use get no online features. 1.7: nor do sign-ins ended with
  // "Sign out everywhere", and nobody can call too fast
  if (pathname.startsWith("/api/")) {
    const refused = await apiGate(request, env, pathname);
    if (refused) return refused;
    await cleanupIfDue(env.DB, Math.floor(Date.now() / 1000)); // at most once a day; never fails the request
  }
  if (request.method === "POST" && pathname === "/api/signout-everywhere") return handleSignOutEverywhere(request, env);
  if (pathname === "/api/pages" || pathname.startsWith("/api/pages/")) return handlePages(request, env, pathname);
  if (pathname === "/api/bugle" || pathname.startsWith("/api/bugle/")) return handleBugleApi(request, env, pathname);
  if (pathname === "/api/phone" || pathname.startsWith("/api/phone/")) return handlePhoneApi(request, env, pathname);
  if (pathname === "/api/live") return handleLiveApi(request, env);
  if (pathname === "/api/shoppes" || pathname.startsWith("/api/shoppes/")) return handleShoppesApi(request, env, pathname);
  if (pathname === "/api/remind") return handleRemind(request, env);
  if (pathname === "/api/limited") return handleLimited(request, env.DB);
  if (pathname === "/api/handoff") return handleHandoff(request, env, null);
  const handoffGet = pathname.match(/^\/api\/handoff\/([\w-]{8,20})$/);
  if (handoffGet) return handleHandoff(request, env, handoffGet[1]);
  const report = request.method === "POST" && pathname.match(/^\/api\/lists\/([\w-]+)\/report$/);
  if (report) return handleReport(request, env, report[1]);
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return handleAdmin(request, env, pathname);
  if (request.method === "POST" && pathname === "/discord/interactions") return handleInteraction(request, env, later);
  if (request.method === "POST" && pathname === "/api/notify") return handleNotify(request, env);
  if (pathname === "/api/lists" || pathname.startsWith("/api/lists/")) return handleLists(request, env, new URL(request.url));
  if (request.method === "GET" && pathname.startsWith("/l/")) return handleInvitePage(env, pathname.slice(3));
  if (request.method === "GET" && pathname === "/health") return json({ ok: true });
  // 1.6.0: the old flag blocklist page is gone; the lists address sends people to the help site
  if (request.method === "GET" && pathname === "/") return Response.redirect("https://barnacle.here/", 302);
  if (request.method === "GET" && pathname === "/auth/login") return startLogin(request, env);
  if (request.method === "GET" && pathname === "/auth/app") return startAppLogin(request, env);
  if (request.method === "GET" && pathname === "/auth/callback") return finishLogin(request, env);
  if (request.method === "POST" && pathname === "/auth/logout") return logout(request, "/admin");
  return new Response("Not found", { status: 404 });
}
