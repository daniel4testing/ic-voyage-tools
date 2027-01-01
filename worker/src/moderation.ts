// 1.6.0 moderation, for the public release and its terms of use:
// - bans: Discord accounts blocked from the online features (sign-in, shared lists, Discord DMs);
// - reports: members flag a shared list from the app;
// - the contact form on the help site (barnacle.here/contact), delivered to the admin as a bot DM;
// - the admin page (/admin on the lists address), for the admin's Discord account only.
// Nothing here is shown to anyone but the admin. Contact messages are never stored.
import { LIMITED_CSS, limitedAction, limitedSection } from "./limited";
import { BARNEY_CSS, barneyAction, barneyPreview, barneySection } from "./barneys";
import type { Db } from "./db";
import { isSignedOut, tooFast, type LimitEnv } from "./gate";
import { phoneAction, phonesSection } from "./phone";
import { remindAction, remindSection } from "./remind";
import { sharedShoppesSection, shoppesAction } from "./shared-shoppes";
import { blockadeAction, blockadeSection } from "./blockade-league";
import { leagueAction, leagueSection } from "./crew-league";
import { bugleAction, buglesSection } from "./bugle-desk";
import { listChannels } from "./bugle-news";
import { managePage, pageAction, pagesSection } from "./pages";
import { DEFAULT_RULES_TEXT, postRulesMessage, type RulesEnv } from "./rules";
import { SESSION_COOKIE, parseCookies, readSession, type Session } from "./session";

export interface ModEnv extends RulesEnv, LimitEnv {
  DB: Db;
  SESSION_SECRET: string;
  DISCORD_BOT_TOKEN: string;
  DISCORD_APP_ID?: string;
  /** The Imperial Coalition server, where the old /block command was. */
  GUILD_ID?: string;
  /** The admin's Discord user ID: gets contact messages and reports, and can open /admin. */
  ADMIN_DISCORD_ID?: string;
  /** The site's files, for the built-in Barneys' pictures. */
  ASSETS?: Fetcher;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "Cache-Control": "no-store" } });

// ---------- Bans ----------

export async function isBanned(db: Db, uid: string): Promise<boolean> {
  try {
    return !!(await db.prepare("SELECT 1 AS x FROM banned_users WHERE user_id = ?").bind(uid).first());
  } catch {
    return false; // the table isn't there yet (migration not run): nobody is banned
  }
}

/** The signed-in person behind a request, from the app's token or a page's cookie. */
export async function requestSession(request: Request, secret: string): Promise<Session | null> {
  const auth = request.headers.get("Authorization") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
  return (await readSession(bearer, secret, nowSeconds()))
    ?? (await readSession(parseCookies(request.headers.get("Cookie"))[SESSION_COOKIE], secret, nowSeconds()));
}

/**
 * For every /api/ call, before it's handled; null lets it through. A banned account gets a plain "banned" answer
 * the app can explain. 1.7: a sign-in ended with "Sign out everywhere" counts as signed out, and an account
 * calling too fast is told to wait.
 */
export async function apiGate(request: Request, env: ModEnv, pathname: string): Promise<Response | null> {
  const session = await requestSession(request, env.SESSION_SECRET);
  if (!session) return null; // not signed in: each address decides
  if (await tooFast(env, pathname, session.uid)) return json({ error: "That's a lot of requests at once. Wait a minute and try again.", ok: false, reason: "too_fast" }, 429);
  if (await isBanned(env.DB, session.uid)) return json({ error: "banned", ok: false, reason: "banned" }, 403);
  // Opening a hand-off code needs no sign-in, so an ended one doesn't stop it
  const open = request.method === "GET" && pathname.startsWith("/api/handoff/");
  if (!open && (await isSignedOut(env.DB, session))) return json({ error: "You were signed out. Sign in with Discord again.", ok: false, reason: "signin" }, 401);
  return null;
}

// ---------- Bot DMs to the admin ----------

export async function dmAdmin(env: ModEnv, content: string, components?: unknown[]): Promise<boolean> {
  if (!env.ADMIN_DISCORD_ID) return false;
  const bot = (path: string, body: unknown) => fetch(`https://discord.com/api/v10${path}`, {
    method: "POST",
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const ch = await bot("/users/@me/channels", { recipient_id: env.ADMIN_DISCORD_ID });
  if (!ch.ok) return false;
  const { id } = (await ch.json()) as { id: string };
  const sent = await bot(`/channels/${id}/messages`, { content: content.slice(0, 1990), allowed_mentions: { parse: [] }, ...(components ? { components } : {}) });
  return sent.ok;
}

/** No masked links, no pings, no code-block breakouts in text someone else typed. */
const plain = (s: string, max: number) =>
  s.replace(/\r/g, "").replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1 ($2)").replace(/@(everyone|here)/gi, "@​$1").replace(/```/g, "'''").trim().slice(0, max);

// ---------- Reports (app, members of a shared list) ----------

export async function handleReport(request: Request, env: ModEnv, listId: string): Promise<Response> {
  const session = await requestSession(request, env.SESSION_SECRET);
  if (!session || session.kind !== "app") return json({ error: "Sign in first." }, 401);
  const list = await env.DB.prepare("SELECT id, name, owner, owner_name, owner_pirate FROM shared_lists WHERE id = ?").bind(listId)
    .first<{ id: string; name: string; owner: string; owner_name: string; owner_pirate: string | null }>();
  const member = list && await env.DB.prepare("SELECT 1 AS x FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(listId, session.uid).first();
  if (!list || !member) return json({ error: "You can only report a list you're in." }, 403);
  let note = "";
  try { note = plain(String(((await request.json()) as { note?: unknown }).note ?? ""), 500); } catch { /* no note */ }
  // One open report per person and list
  const open = await env.DB.prepare("SELECT id FROM list_reports WHERE list_id = ? AND reporter_id = ? AND resolved_at IS NULL").bind(listId, session.uid).first();
  if (open) return json({ ok: true, already: true });
  await env.DB.prepare("INSERT INTO list_reports (list_id, reporter_id, reporter_name, note, reported_at) VALUES (?, ?, ?, ?, ?)")
    .bind(listId, session.uid, session.name, note || null, nowSeconds()).run();
  await dmAdmin(env, `🚩 **Shared list reported:** "${plain(list.name, 60)}" (owner ${plain(list.owner_pirate ?? list.owner_name, 40)})\nBy ${plain(session.name, 40)}${note ? `: ${note}` : ""}\nReview it on the admin page.`).catch(() => false);
  return json({ ok: true });
}

// ---------- Signed form tokens (contact and admin forms) ----------

async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return [...sig.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const formToken = (env: ModEnv, s: Session) => hmacHex(env.SESSION_SECRET, `form:${s.kind}:${s.uid}:${s.exp}`);
async function formTokenOk(env: ModEnv, s: Session, given: unknown): Promise<boolean> {
  const want = await formToken(env, s);
  const got = String(given ?? "");
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

const cookieSession = async (request: Request, env: ModEnv, kind: Session["kind"]) => {
  const s = await readSession(parseCookies(request.headers.get("Cookie"))[SESSION_COOKIE], env.SESSION_SECRET, nowSeconds());
  return s && s.kind === kind && !(await isSignedOut(env.DB, s)) ? s : null;
};

// ---------- Contact form (help site) ----------

export const CONTACT_TOPICS: Record<string, string> = {
  bug: "A bug or a problem with the app",
  list: "Report a shared list",
  page: "Report a pirate page",
  unfair: "I think I'm on a list unfairly",
  idea: "An idea or a question",
  other: "Something else",
};
/** At most this many messages a person can send per hour, and per day. */
const CONTACT_PER_HOUR = 3;
const CONTACT_PER_DAY = 10;

const CONTACT_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'self' https://discord.com; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

/** The help site's contact page (built from docs/help/contact.md) with the form put in its place. */
async function contactPage(request: Request, assets: Fetcher | undefined, inner: string, status = 200): Promise<Response> {
  const url = new URL(request.url);
  let page = `<!doctype html><meta charset="utf-8"><title>Contact · Barnacle</title><main>CONTACT-FORM-HERE</main>`;
  if (assets) {
    const res = await assets.fetch(new Request(`${url.origin}/contact`, { method: "GET" }));
    if (res.ok) page = await res.text();
  }
  const html = page.replace(/<p>\s*CONTACT-FORM-HERE\s*<\/p>|CONTACT-FORM-HERE/, inner);
  return new Response(html, { status, headers: CONTACT_HEADERS });
}

function contactForm(s: Session, token: string, values: Record<string, string> = {}, error = ""): string {
  const opts = Object.entries(CONTACT_TOPICS).map(([k, v]) => `<option value="${k}"${values.topic === k ? " selected" : ""}>${esc(v)}</option>`).join("");
  return `<form method="post" action="/auth/logout" id="signout"></form>
<form method="post" action="/contact" class="contact">
<p class="who">Signed in as <b>${esc(s.name)}</b>. Your message goes to the maintainer as a Discord message, so they can reply to you there. <button type="submit" form="signout" class="link" formnovalidate>Sign out</button></p>
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
<input type="hidden" name="t" value="${token}">
<label>What is it about?<select name="topic">${opts}</select></label>
<label>Your pirate name and ocean (optional)<input name="pirate" maxlength="60" value="${esc(values.pirate ?? "")}" placeholder="Pengybr, Emerald"></label>
<label>Your message<textarea name="message" rows="7" maxlength="1500" required>${esc(values.message ?? "")}</textarea></label>
<p class="small">For a shared list, say its name and what's wrong. Messages aren't stored: they're only sent on.</p>
<button type="submit">Send</button>
</form>`;
}

/** "Report this page" on a pirate page opens the form with the page's address in it. */
function contactStart(request: Request): Record<string, string> {
  const page = new URL(request.url).searchParams.get("page") ?? "";
  return /^[a-z]+\/[a-z0-9-]{1,40}$/.test(page) ? { topic: "page", message: `The page barnacle.here/${page}: ` } : {};
}

export async function handleContact(request: Request, env: ModEnv, assets: Fetcher | undefined): Promise<Response> {
  if (!env.ADMIN_DISCORD_ID) return contactPage(request, assets, `<p>The contact form isn't set up yet. Please open an issue on GitHub instead.</p>`, 503);
  const s = await cookieSession(request, env, "contact");
  if (!s) {
    return contactPage(request, assets, `<p class="signin">To send a message, sign in with Discord. It stops spam bots, and lets us reply to you on Discord.</p>
<p><a class="button" href="/auth/login?for=contact">Sign in with Discord</a></p>`);
  }
  if (await isBanned(env.DB, s.uid)) return contactPage(request, assets, `<p>This Discord account can't use Barnacle's online features.</p>`, 403);
  const token = await formToken(env, s);
  if (request.method === "GET") {
    const sent = new URL(request.url).searchParams.get("sent") === "1";
    return contactPage(request, assets, (sent ? `<p class="sent" role="status">Thanks, your message was sent. You'll get a reply on Discord.</p>` : "") + contactForm(s, token, contactStart(request)));
  }
  if (request.method !== "POST") return new Response("Not allowed", { status: 405 });

  const form = await request.formData();
  const values = { topic: String(form.get("topic") ?? ""), pirate: String(form.get("pirate") ?? ""), message: String(form.get("message") ?? "") };
  if (!(await formTokenOk(env, s, form.get("t")))) return contactPage(request, assets, contactForm(s, token, values, "That form was out of date. Please send it again."), 400);
  if (!CONTACT_TOPICS[values.topic]) values.topic = "other";
  const message = plain(values.message, 1500);
  if (message.length < 5) return contactPage(request, assets, contactForm(s, token, values, "Please write a message first."), 400);

  const now = nowSeconds();
  await env.DB.prepare("DELETE FROM contact_sent WHERE sent_at < ?").bind(now - 86400).run();
  const counts = await env.DB.prepare("SELECT SUM(sent_at > ?) AS hour, COUNT(*) AS day FROM contact_sent WHERE user_id = ?").bind(now - 3600, s.uid).first<{ hour: number | null; day: number }>();
  if ((counts?.hour ?? 0) >= CONTACT_PER_HOUR || (counts?.day ?? 0) >= CONTACT_PER_DAY) {
    return contactPage(request, assets, contactForm(s, token, values, "You've sent a few messages already. Please wait a while before sending another."), 429);
  }
  const pirate = plain(values.pirate, 60);
  const ok = await dmAdmin(env, `📬 **Contact form: ${CONTACT_TOPICS[values.topic]}**\nFrom ${plain(s.name, 40)} (<@${s.uid}>)${pirate ? ` · ${pirate}` : ""}\n\n${message}`).catch(() => false);
  if (!ok) return contactPage(request, assets, contactForm(s, token, values, "Sorry, the message couldn't be sent just now. Please try again in a little while."), 502);
  await env.DB.prepare("INSERT INTO contact_sent (user_id, sent_at) VALUES (?, ?)").bind(s.uid, now).run();
  return new Response(null, { status: 303, headers: { Location: "/contact?sent=1" } });
}

// ---------- Admin page (/admin on the lists address) ----------

const ADMIN_CSS = `
body{margin:0;background:#0f2531;color:#e6ecee;font:15px/1.45 Tahoma,Verdana,"Segoe UI",sans-serif}
main{max-width:980px;margin:0 auto;padding:24px}
h1{font:400 28px "Bree Serif",Georgia,serif;margin:0 0 4px}h2{font:400 20px "Bree Serif",Georgia,serif;margin:28px 0 8px;color:#f0d64a}h3{font:400 16px "Bree Serif",Georgia,serif;margin:20px 0 4px}
a{color:#7cc0ea}table{width:100%;border-collapse:collapse;margin:6px 0}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #2b4a5a;vertical-align:top}
th{color:#d1b82a;font-weight:700}td.reason{max-width:26rem;overflow-wrap:anywhere}.quiet{color:#9fb3bb}.small{font-size:13px}
form.inline{display:inline}button{font:inherit;padding:4px 12px;border-radius:12px;border:1px solid #7f7442;background:#2b5670;color:#e6ecee;cursor:pointer}
button.danger{background:#7a2e2e;border-color:#b55}input{font:inherit;padding:4px 8px;border-radius:6px;border:1px solid #2b4a5a;background:#16384a;color:#e6ecee}
.flash{background:#1f4a30;border:1px solid #3c8a5a;padding:8px 12px;border-radius:8px;position:sticky;top:8px;z-index:1}h2[id]{scroll-margin-top:72px}.top{display:flex;justify-content:space-between;align-items:baseline;gap:12px}
${BARNEY_CSS}${LIMITED_CSS}`;
const ADMIN_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};
const adminPage = (body: string, status = 200) => new Response(
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Barnacle admin</title><style>${ADMIN_CSS}</style></head><body><main>${body}</main></body></html>`,
  { status, headers: ADMIN_HEADERS });
const when = (sec: number | null | undefined) => sec ? new Date(sec * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
const whenMs = (ms: number | null | undefined) => ms ? new Date(ms).toISOString().slice(0, 10) : "";

interface ListRow { id: string; name: string; owner: string; owner_name: string; owner_pirate: string | null; created_at: number; show_reasons: number }

export async function handleAdmin(request: Request, env: ModEnv, pathname: string): Promise<Response> {
  if (!/^\/admin(\/do|\/list\/[\w-]+|\/page\/[a-z]+\/[a-z-]+|\/barney\/\w+\.gif)?$/.test(pathname)) return new Response("Not found", { status: 404 });
  if (!env.ADMIN_DISCORD_ID) return adminPage(`<h1>Barnacle admin</h1><p>Not set up: the Worker needs the ADMIN_DISCORD_ID setting.</p>`, 503);
  const s = await cookieSession(request, env, "admin");
  if (!s) return adminPage(`<h1>Barnacle admin</h1><p><a href="/auth/login?for=admin">Sign in with Discord</a> (the admin's account only).</p>`, 401);
  if (s.uid !== env.ADMIN_DISCORD_ID) return adminPage(`<h1>Barnacle admin</h1><p>This page is only for the admin's account.</p>`, 403);
  const token = await formToken(env, s);
  const btn = (label: string, fields: Record<string, string>, cls = "", confirmText = "") =>
    `<form class="inline" method="post" action="/admin/do"><input type="hidden" name="t" value="${token}">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("")}${confirmText ? `<input type="hidden" name="confirm" value="${esc(confirmText)}">` : ""}<button class="${cls}">${esc(label)}</button></form>`;

  if (request.method === "POST" && pathname === "/admin/do") {
    const form = await request.formData();
    if (!(await formTokenOk(env, s, form.get("t")))) return adminPage(`<p>That form was out of date. <a href="/admin">Back</a></p>`, 400);
    const action = String(form.get("action") ?? "");
    const id = String(form.get("id") ?? "");
    const now = nowSeconds();
    // Deleting, banning and changing every profile ask once more, on a page of their own (no scripts on this page)
    const ask: Record<string, [string, string]> = {
      "delete-list": ["Delete this list for everyone? Its entries and members are removed and it can't be undone.", "Yes, delete it"],
      "page-down": [`Take down barnacle.here/${esc(form.get("name") || id)}? What it shows is deleted, and its owner can't switch it on until you allow it.`, "Yes, take it down"],
      "page-delete": [`Delete barnacle.here/${esc(form.get("name") || id)} and everything kept about it? It can't be undone.`, "Yes, delete it"],
      "bugle-delete": [`Delete the Bugle issue ${esc(id)}? Its link stops working, and it can't be undone.`, "Yes, delete it"],
      ...(form.get("release") ? { "bugle-publish": [`Can everybody download Barnacle ${esc(form.get("release"))} now? This paper says so${form.get("private") ? "" : ", and it goes to every reader"}.`, "Yes, publish it"] as [string, string] } : {}),
      "phone-delete": [`Delete the shoppe dates and phones kept for ${esc(id)}? It can't be undone.`, "Yes, delete them"],
      "shoppes-delete": [`Delete the shoppes ${esc(id)} shares, for everyone in them? It can't be undone.`, "Yes, delete them"],
      "remind-go": ["Is 2.0 out for everybody, on GitHub and in the Microsoft Store? This sends a Discord DM to everyone who asked, and a DM can't be taken back.", "Yes, send the DMs"],
      ban: [`Ban ${esc(form.get("name") || id)} from Barnacle's online features?`, "Yes, ban"],
      "barney-all": [`Show ${esc(form.get("name") || "this Barney")} on every player's Discord profile, until you stop it?`, "Yes, show it"],
      "barney-delete": [`Delete ${esc(form.get("name") || "this Barney")}? It also leaves the schedule, and it can't be undone.`, "Yes, delete it"],
    };
    if (Object.hasOwn(ask, action) && form.get("sure") !== "1") {
      const fields = Object.fromEntries([...form.entries()].filter(([k]) => k !== "t").map(([k, v]) => [k, String(v)]));
      const [what, yes] = ask[action];
      return adminPage(`<h1>Barnacle admin</h1><p>${what}</p><p>${btn(yes, { ...fields, sure: "1" }, "danger")} <a href="${esc(String(form.get("back") ?? "/admin"))}">Cancel</a></p>`);
    }
    let done = "";
    if (action === "resolve") {
      await env.DB.prepare("UPDATE list_reports SET resolved_at = ? WHERE id = ?").bind(now, Number(id)).run();
      done = "Report marked as dealt with.";
    } else if (action === "delete-list") {
      for (const t of ["shared_list_entries", "shared_list_members", "shared_list_removed"]) await env.DB.prepare(`DELETE FROM ${t} WHERE list_id = ?`).bind(id).run();
      await env.DB.prepare("DELETE FROM shared_lists WHERE id = ?").bind(id).run();
      await env.DB.prepare("UPDATE list_reports SET resolved_at = ? WHERE list_id = ? AND resolved_at IS NULL").bind(now, id).run();
      done = "List deleted for everyone.";
    } else if (action === "ban") {
      if (!/^\d{15,22}$/.test(id)) return adminPage(`<p>That isn't a Discord user ID. <a href="/admin">Back</a></p>`, 400);
      if (id === env.ADMIN_DISCORD_ID) return adminPage(`<p>You can't ban yourself. <a href="/admin">Back</a></p>`, 400);
      const name = String(form.get("name") ?? "").slice(0, 60);
      const reason = String(form.get("reason") ?? "").slice(0, 300);
      await env.DB.prepare("INSERT OR REPLACE INTO banned_users (user_id, name, reason, banned_at) VALUES (?, ?, ?, ?)").bind(id, name || null, reason || null, now).run();
      done = "Account banned from the online features.";
    } else if (action === "post-rules") {
      const posted = await postRulesMessage(env, String(form.get("text") ?? ""));
      if (!posted.ok) return adminPage(`<p>Nothing was posted. ${esc(posted.message)} <a href="/admin">Back</a></p>`, 400);
      done = "Posted the message with the button in #rules. If an older one is there, delete it in Discord.";
    } else if (action === "remove-block") {
      const problem = await removeBlockCommand(env);
      if (problem) return adminPage(`<p>${esc(problem)} <a href="/admin">Back</a></p>`, 502);
      done = "The old /block command is removed from the server.";
    } else if (action === "unban") {
      await env.DB.prepare("DELETE FROM banned_users WHERE user_id = ?").bind(id).run();
      done = "Ban lifted.";
    } else if (action.startsWith("page-")) {
      done = (await pageAction(env.DB, action, form, now)) ?? "Nothing changed.";
    } else if (action.startsWith("bugle-")) {
      done = await bugleAction(env, action, form, s.uid, now);
    } else if (action.startsWith("league-")) {
      done = await leagueAction(env.DB, action, form);
    } else if (action.startsWith("blockade-")) {
      done = await blockadeAction(env.DB, action, form);
    } else if (action.startsWith("remind-")) {
      done = await remindAction(env.DB, action, now);
    } else if (action.startsWith("phone-")) {
      done = await phoneAction(env.DB, action, id, now);
    } else if (action.startsWith("shoppes-")) {
      done = await shoppesAction(env.DB, action, id);
    } else if (action.startsWith("barney-")) {
      const r = await barneyAction(env.DB, action, form, now);
      if (r.error) return adminPage(`<h1>Barnacle admin</h1><p>${esc(r.error)} <a href="/admin#barneys">Back</a></p>`, 400);
      done = r.done!;
    } else if (action.startsWith("limited-")) {
      const r = await limitedAction(env.DB, action, form, now);
      if (r.error) return adminPage(`<h1>Barnacle admin</h1><p>${esc(r.error)} Use your browser's Back button to change it, or <a href="/admin#limited">start again</a>.</p>`, 400);
      done = r.done!;
    } else {
      return adminPage(`<p>Unknown action. <a href="/admin">Back</a></p>`, 400);
    }
    const back = String(form.get("back") ?? "/admin");
    const [path, part] = (back.startsWith("/admin") ? back : "/admin").split("#"); // what was done goes before the #, or the page never sees it
    return new Response(null, { status: 303, headers: { Location: `${path}${path.includes("?") ? "&" : "?"}done=${encodeURIComponent(done)}${part ? `#${part}` : ""}` } });
  }
  if (request.method !== "GET") return new Response("Not allowed", { status: 405 });

  const preview = pathname.match(/^\/admin\/barney\/(\w+)\.gif$/);
  if (preview) return barneyPreview(env.DB, env.ASSETS, new URL(request.url).origin, preview[1]);

  const flash = new URL(request.url).searchParams.get("done");
  const flashHtml = flash ? `<p class="flash" role="status">${esc(flash)}</p>` : "";
  const head = `<div class="top"><h1>Barnacle admin</h1><span class="quiet small">Signed in as ${esc(s.name)} · <form class="inline" method="post" action="/auth/logout"><button>Sign out</button></form></span></div>${flashHtml}`;

  // One list, in full
  const one = pathname.match(/^\/admin\/list\/([\w-]+)$/);
  if (one) {
    const list = await env.DB.prepare("SELECT * FROM shared_lists WHERE id = ?").bind(one[1]).first<ListRow>();
    if (!list) return adminPage(`${head}<p>That list doesn't exist (any more). <a href="/admin">Back</a></p>`, 404);
    const entries = (await env.DB.prepare("SELECT pirate, ocean, reason, added_by_pirate, added_by_name, added_at, expires_at FROM shared_list_entries WHERE list_id = ? ORDER BY pirate_key").bind(list.id)
      .all<{ pirate: string; ocean: string; reason: string; added_by_pirate: string | null; added_by_name: string; added_at: number; expires_at: number | null }>()).results;
    const members = (await env.DB.prepare("SELECT user_id, name, pirate, role, joined_at FROM shared_list_members WHERE list_id = ? ORDER BY joined_at").bind(list.id)
      .all<{ user_id: string; name: string; pirate: string | null; role: string; joined_at: number }>()).results;
    const reports = (await env.DB.prepare("SELECT * FROM list_reports WHERE list_id = ? ORDER BY reported_at DESC").bind(list.id)
      .all<{ id: number; reporter_name: string; note: string | null; reported_at: number; resolved_at: number | null }>()).results;
    const back = `/admin/list/${list.id}`;
    return adminPage(`${head}<p><a href="/admin">← All lists</a></p>
<h2>${esc(list.name)}</h2>
<p>Owner: <b>${esc(list.owner_pirate ?? "")}</b> <span class="quiet">(Discord: ${esc(list.owner_name)}, ${esc(list.owner)})</span> · shared ${when(list.created_at)} · reasons ${list.show_reasons ? "shown to members" : "hidden from members"}</p>
<p>${btn("Delete this list", { action: "delete-list", id: list.id, back: "/admin" }, "danger")} ${btn("Ban the owner", { action: "ban", id: list.owner, name: list.owner_name, reason: `Shared list "${list.name}"`, back }, "danger")}</p>
${reports.length ? `<h2>Reports</h2><table><tr><th>When</th><th>By</th><th>Note</th><th></th></tr>${reports.map((r) => `<tr><td>${when(r.reported_at)}</td><td>${esc(r.reporter_name)}</td><td class="reason">${esc(r.note ?? "")}</td><td>${r.resolved_at ? `<span class="quiet">dealt with</span>` : btn("Mark dealt with", { action: "resolve", id: String(r.id), back })}</td></tr>`).join("")}</table>` : ""}
<h2>Entries (${entries.length})</h2>
<table><tr><th>Pirate</th><th>Ocean</th><th>Reason</th><th>Added by</th><th>Added</th><th>Ends</th></tr>${entries.map((e) => `<tr><td>${esc(e.pirate)}</td><td>${esc(e.ocean)}</td><td class="reason">${esc(e.reason)}</td><td>${esc(e.added_by_pirate ?? "")} <span class="quiet small">${esc(e.added_by_name)}</span></td><td>${whenMs(e.added_at)}</td><td>${whenMs(e.expires_at)}</td></tr>`).join("")}</table>
<h2>Members (${members.length})</h2>
<table><tr><th>Pirate</th><th>Discord</th><th>Role</th><th>Joined</th><th></th></tr>${members.map((m) => `<tr><td>${esc(m.pirate ?? "")}</td><td>${esc(m.name)} <span class="quiet small">${esc(m.user_id)}</span></td><td>${esc(m.role)}</td><td>${when(m.joined_at)}</td><td>${btn("Ban", { action: "ban", id: m.user_id, name: m.name, reason: `Member of "${list.name}"`, back }, "danger")}</td></tr>`).join("")}</table>`);
  }

  // One pirate page
  const pirate = pathname.match(/^\/admin\/page\/([a-z]+\/[a-z-]+)$/);
  if (pirate) {
    const body = await managePage(env.DB, pirate[1], btn, when, token);
    return adminPage(`${head}${body ?? `<p>That page doesn't exist (any more). <a href="/admin#pages">Back</a></p>`}`, body ? 200 : 404);
  }

  if (pathname !== "/admin") return adminPage(`${head}<p>Not found. <a href="/admin">Back</a></p>`, 404);
  const reports = (await env.DB.prepare(`SELECT r.id, r.list_id, r.reporter_name, r.note, r.reported_at, l.name AS list_name FROM list_reports r LEFT JOIN shared_lists l ON l.id = r.list_id WHERE r.resolved_at IS NULL ORDER BY r.reported_at DESC`)
    .all<{ id: number; list_id: string; reporter_name: string; note: string | null; reported_at: number; list_name: string | null }>()).results;
  const lists = (await env.DB.prepare(`SELECT l.id, l.name, l.owner, l.owner_name, l.owner_pirate, l.created_at,
      (SELECT COUNT(*) FROM shared_list_members m WHERE m.list_id = l.id) AS members,
      (SELECT COUNT(*) FROM shared_list_entries e WHERE e.list_id = l.id) AS entries,
      (SELECT COUNT(*) FROM list_reports r WHERE r.list_id = l.id AND r.resolved_at IS NULL) AS open_reports
    FROM shared_lists l ORDER BY open_reports DESC, l.created_at DESC`)
    .all<ListRow & { members: number; entries: number; open_reports: number }>()).results;
  const bans = (await env.DB.prepare("SELECT * FROM banned_users ORDER BY banned_at DESC").all<{ user_id: string; name: string | null; reason: string | null; banned_at: number }>()).results;
  return adminPage(`${head}
<h2>Open reports (${reports.length})</h2>
${reports.length ? `<table><tr><th>When</th><th>List</th><th>By</th><th>Note</th><th></th></tr>${reports.map((r) => `<tr><td>${when(r.reported_at)}</td><td>${r.list_name ? `<a href="/admin/list/${esc(r.list_id)}">${esc(r.list_name)}</a>` : `<span class="quiet">deleted</span>`}</td><td>${esc(r.reporter_name)}</td><td class="reason">${esc(r.note ?? "")}</td><td>${btn("Mark dealt with", { action: "resolve", id: String(r.id) })}</td></tr>`).join("")}</table>` : `<p class="quiet">None.</p>`}
<h2>Shared lists (${lists.length})</h2>
${lists.length ? `<table><tr><th>List</th><th>Owner</th><th>Members</th><th>Entries</th><th>Shared</th></tr>${lists.map((l) => `<tr><td><a href="/admin/list/${esc(l.id)}">${esc(l.name)}</a>${l.open_reports ? ` <b style="color:#f4a492">· ${l.open_reports} report${l.open_reports > 1 ? "s" : ""}</b>` : ""}</td><td>${esc(l.owner_pirate ?? "")} <span class="quiet small">${esc(l.owner_name)}</span></td><td>${l.members}</td><td>${l.entries}</td><td>${when(l.created_at)}</td></tr>`).join("")}</table>` : `<p class="quiet">None yet.</p>`}
<h2>Banned accounts (${bans.length})</h2>
${bans.length ? `<table><tr><th>Discord</th><th>Note</th><th>Since</th><th></th></tr>${bans.map((b) => `<tr><td>${esc(b.name ?? "")} <span class="quiet small">${esc(b.user_id)}</span></td><td class="reason">${esc(b.reason ?? "")}</td><td>${when(b.banned_at)}</td><td>${btn("Lift the ban", { action: "unban", id: b.user_id })}</td></tr>`).join("")}</table>` : `<p class="quiet">None.</p>`}
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="ban">
<p>Ban a Discord account by ID: <input name="id" placeholder="Discord user ID" pattern="\\d{15,22}" required> <input name="name" placeholder="Name (for you)"> <input name="reason" placeholder="Why (only you see this)"> <button class="danger">Ban</button></p></form>
<p class="quiet small">A ban blocks sign-in, shared lists and Discord DMs for that account. The app keeps working on their PC without the online features.</p>
${await pagesSection(env.DB, btn, when, token, new URL(request.url).searchParams.get("find") ?? "")}
${await buglesSection(env.DB, btn, when, token, { channels: new URL(request.url).searchParams.has("channels") ? () => listChannels(env) : null, page: Number(new URL(request.url).searchParams.get("papers")) })}
${await leagueSection(env.DB, btn, esc, token)}
${await blockadeSection(env.DB, btn, esc, token)}
${await remindSection(env.DB, btn, when)}
${await phonesSection(env.DB, btn, when, token)}
${await sharedShoppesSection(env.DB, token)}
${await barneySection(env.DB, token, btn, esc, nowSeconds())}
${await limitedSection(env.DB, token, btn, esc, (new URL(request.url).searchParams.get("fix") ?? "").slice(0, 80))}
${rulesSection(env, token)}
<h2>Discord: old /block command</h2>
<p class="quiet small">Retired in 1.6. If it still shows in the Imperial Coalition server, this removes it. Pressing it again does no harm.</p>
<p>${btn("Remove /block", { action: "remove-block" })}</p>`);
}

/** Removes the retired /block command (it gives Discord an empty command list). What went wrong, or null. */
async function removeBlockCommand(env: ModEnv): Promise<string | null> {
  if (!env.GUILD_ID || !env.DISCORD_APP_ID) return "GUILD_ID or DISCORD_APP_ID isn't set on the Worker.";
  const res = await fetch(`https://discord.com/api/v10/applications/${env.DISCORD_APP_ID}/guilds/${env.GUILD_ID}/commands`, {
    method: "PUT",
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: "[]",
  }).catch(() => null);
  if (!res) return "Discord couldn't be reached. Try again.";
  return res.ok ? null : `Discord answered ${res.status}, so nothing changed.`;
}

/** Admin page: post the "I agree to the rules" message in the Barnacle server's #rules (src/rules.ts). */
function rulesSection(env: ModEnv, token: string): string {
  const setting = (name: string, value: string | undefined, optional = false) =>
    `<li><code>${name}</code>: ${value && /^\d{15,22}$/.test(value) ? "set" : `<b style="color:#f4a492">${optional ? "not set (optional)" : "not set"}</b>`}</li>`;
  return `<h2>Discord: rules button</h2>
<p>Posts a message in #rules with an <b>I agree to the rules</b> button. Pressing it gives the Barnacle User role. Each press of <b>Post</b> makes a new message, so delete an older one in Discord.</p>
<ul class="small">${setting("BARNACLE_GUILD_ID", env.BARNACLE_GUILD_ID)}${setting("BARNACLE_MEMBER_ROLE_ID", env.BARNACLE_MEMBER_ROLE_ID)}${setting("BARNACLE_RULES_CHANNEL_ID", env.BARNACLE_RULES_CHANNEL_ID)}${setting("BARNACLE_GET_STARTED_CHANNEL_ID", env.BARNACLE_GET_STARTED_CHANNEL_ID, true)}</ul>
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="post-rules">
<p><textarea name="text" rows="5" maxlength="1900" style="width:100%;font:inherit;padding:6px 8px;border-radius:6px;border:1px solid #2b4a5a;background:#16384a;color:#e6ecee">${esc(DEFAULT_RULES_TEXT)}</textarea></p>
<p><button>Post in #rules</button> <span class="quiet small">The text above the button. Discord formatting works; it never pings anyone.</span></p></form>`;
}
