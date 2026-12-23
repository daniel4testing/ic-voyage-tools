// 2.0: pirate pages. A player signed in with Discord says a Barney phrase in the game as their pirate; the app finds it in the
// chat log, and barnacle.here/<ocean>/<pirate> is theirs. A chat log is a file on the player's own PC, so this stops casual
// name-taking and no more: pages never say that a name is verified. When two people claim one pirate the page is paused until
// the admin settles it (that pirate sends the admin a /tell in the game).
import type { Db } from "./db";
import { dmAdmin, esc, isBanned, json, requestSession, type ModEnv } from "./moderation";
import { isOcean, normalizePirateName, type Ocean } from "./names";
import { PAGE_CSS, cleanContent, cleanLook, joinContent, pageBody, type Content, type Tab } from "./page-view";
import { PHRASE_SECONDS, newPhrase, wordsOf } from "./phrases";

const MOST_PAGES = 12; // for each account
const MOST_CLAIMS = 2; // waiting on other people's pages, for each account
const MOST_BYTES = 60_000;
const nowSeconds = () => Math.floor(Date.now() / 1000);

export interface PageRow { key: string; ocean: string; pirate: string; owner: string; owner_name: string; is_on: number; paused: number; settled: number; taken_down: number; look: string | null; content: string | null; created_at: number; updated_at: number }

function pirateOf(ocean: unknown, pirate: unknown): { key: string; ocean: Ocean; pirate: string } | null {
  const o = String(ocean ?? ""), named = normalizePirateName(String(pirate ?? "")), cased = o.charAt(0).toUpperCase() + o.slice(1).toLowerCase();
  return named && isOcean(cased) ? { key: `${cased}/${named}`.toLowerCase(), ocean: cased, pirate: named } : null;
}
const pageOf = (db: Db, key: string) => db.prepare("SELECT * FROM pirate_pages WHERE key = ?").bind(key).first<PageRow>();
const read = <T>(text: string | null): T | null => { try { return text ? (JSON.parse(text) as T) : null; } catch { return null; } };
const mine = (p: PageRow) => ({ key: p.key, ocean: p.ocean, pirate: p.pirate, on: !!p.is_on, paused: !!p.paused, takenDown: !!p.taken_down, look: read(p.look), content: read(p.content), updatedAt: p.updated_at });

/** /api/pages…: only for the app's sign-in, and only your own pages. */
export async function handlePages(request: Request, env: ModEnv, pathname: string): Promise<Response> {
  const s = await requestSession(request, env.SESSION_SECRET);
  if (!s || s.kind !== "app") return json({ error: "Sign in with Discord first." }, 401);
  const db = env.DB, now = nowSeconds(), what = pathname.slice("/api/pages".length);
  if (what === "" && request.method === "GET") {
    const pages = (await db.prepare("SELECT * FROM pirate_pages WHERE owner = ? ORDER BY key").bind(s.uid).all<PageRow>()).results.map(mine);
    const waiting = (await db.prepare("SELECT key FROM pirate_page_claims WHERE user_id = ?").bind(s.uid).all<{ key: string }>()).results.map((c) => c.key);
    return json({ pages, waiting });
  }
  if (request.method !== "POST") return json({ error: "not_found" }, 404);
  const text = await request.text();
  if (text.length > MOST_BYTES) return json({ error: "That page is too big." }, 413);
  const body = read<Record<string, unknown>>(text) ?? {}, who = pirateOf(body.ocean, body.pirate);
  if (!who) return json({ error: "That isn't a pirate's name." }, 400);
  const page = await pageOf(db, who.key);

  if (what === "/phrase") {
    if (page?.owner === s.uid) return json({ error: "That page is already yours." }, 409);
    if (page?.settled) return json({ error: "That pirate's page belongs to someone else, and it was settled in the game. If that's wrong, use the contact form on barnacle.here." }, 409);
    const phrase = newPhrase(), expires = now + PHRASE_SECONDS;
    await db.prepare("INSERT OR REPLACE INTO pirate_page_phrases (user_id, key, phrase, expires_at) VALUES (?, ?, ?, ?)").bind(s.uid, who.key, phrase, expires).run();
    return json({ phrase, seconds: PHRASE_SECONDS });
  }
  if (what === "/claim") {
    const asked = await db.prepare("SELECT key, phrase, expires_at FROM pirate_page_phrases WHERE user_id = ?").bind(s.uid).first<{ key: string; phrase: string; expires_at: number }>();
    if (!asked || asked.key !== who.key || asked.expires_at < now) return json({ error: "That phrase has run out. Get another one." }, 410);
    if (wordsOf(String(body.said ?? "")) !== wordsOf(asked.phrase)) return json({ error: "Those weren't the words of the phrase." }, 400);
    await db.prepare("DELETE FROM pirate_page_phrases WHERE user_id = ?").bind(s.uid).run(); // it works once
    if (page?.owner === s.uid) return json({ ok: true, page: mine(page) });
    if (page?.settled) return json({ error: "That pirate's page belongs to someone else." }, 409);
    if (!page) {
      const has = await db.prepare("SELECT COUNT(*) AS n FROM pirate_pages WHERE owner = ?").bind(s.uid).first<{ n: number }>();
      if ((has?.n ?? 0) >= MOST_PAGES) return json({ error: `One account can have ${MOST_PAGES} pirate pages.` }, 409);
      await db.prepare("INSERT OR IGNORE INTO pirate_pages (key, ocean, pirate, owner, owner_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(who.key, who.ocean, who.pirate, s.uid, s.name, now, now).run();
      const made = await pageOf(db, who.key);
      if (made?.owner === s.uid) return json({ ok: true, page: mine(made) });
    }
    const waits = await db.prepare("SELECT COUNT(*) AS n FROM pirate_page_claims WHERE user_id = ? AND key != ?").bind(s.uid, who.key).first<{ n: number }>();
    if ((waits?.n ?? 0) >= MOST_CLAIMS) return json({ error: "You already have claims waiting to be settled. Settle those first." }, 409);
    // Someone else has it: nobody's page shows until it's settled
    const fresh = await db.prepare("INSERT OR IGNORE INTO pirate_page_claims (key, user_id, name, claimed_at) VALUES (?, ?, ?, ?)").bind(who.key, s.uid, s.name, now).run();
    await db.prepare("UPDATE pirate_pages SET paused = 1 WHERE key = ?").bind(who.key).run();
    if (fresh.meta.changes) await dmAdmin(env, `🏴‍☠️ **Two people claim ${who.pirate} (${who.ocean}).** The page is paused until ${who.pirate} sends you a /tell in the game.\nSettle it on the admin page.`).catch(() => false);
    return json({ ok: true, waiting: true });
  }

  if (!page || page.owner !== s.uid) return json({ error: "That page isn't yours." }, 403);
  if (what === "/save") {
    const look = cleanLook(body.look);
    if (!look) return json({ error: "The motto can't have a web address in it." }, 400);
    const on = body.on === true;
    if (on && page.taken_down) return json({ error: "This page was taken down for breaking the terms of use. Use the contact form on barnacle.here if you think that's wrong." }, 403);
    const sent = on ? cleanContent(body.content, look.on) : null;
    if (on && !sent) return json({ error: "A shoppe's name or line can't have a web address in it." }, 400);
    // Off: the layout stays and everything that was shown is deleted
    const content = sent ? joinContent(read<Content>(page.content), sent) : null;
    await db.prepare("UPDATE pirate_pages SET is_on = ?, look = ?, content = ?, owner_name = ?, updated_at = ? WHERE key = ? AND owner = ?")
      .bind(on ? 1 : 0, JSON.stringify(look), content && JSON.stringify(content), s.name, now, page.key, s.uid).run();
    return json({ ok: true, page: mine((await pageOf(db, page.key))!) });
  }
  if (what === "/delete") {
    // A paused page can't be deleted from under the other claim: the claim would win by itself
    if (page.paused) return json({ error: "This page is paused until the two claims are settled." }, 409);
    // One that was taken down keeps its row, so it can't come back under a new claim; everything on it goes
    if (page.taken_down) await db.prepare("UPDATE pirate_pages SET is_on = 0, look = NULL, content = NULL, updated_at = ? WHERE key = ?").bind(now, page.key).run();
    else await db.prepare("DELETE FROM pirate_pages WHERE key = ? AND owner = ?").bind(page.key, s.uid).run();
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}

// ---------- The page people see ----------

const HEADERS = {
  "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const html = (title: string, about: string, body: string, status = 200) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<meta property="og:site_name" content="Barnacle"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/pirate.css"></head><body>${body}</body></html>`, { status, headers: HEADERS });

/** barnacle.here/emerald/pengybr. Null: the address isn't a pirate page's. */
export async function handlePiratePage(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === "/pirate.css") return new Response(`@font-face{font-family:"Bree Serif";src:url(/fonts/bree-serif.woff2) format("woff2");font-display:swap}body{margin:0;background:#142f3d}\n${PAGE_CSS}`, { headers: { "content-type": "text/css; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } });
  const m = /^\/([a-z]+)\/([a-z-]+)\/?$/i.exec(url.pathname), who = m && pirateOf(m[1], m[2]);
  if (!who) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  if (url.pathname !== `/${who.key}`) return Response.redirect(`${url.origin}/${who.key}${url.search}`, 302);
  let page: PageRow | null = null;
  try { page = await pageOf(db, who.key); } catch { /* migration 0013 not run yet: there are no pages */ }
  const look = cleanLook(read(page?.look ?? null)), content = page && look ? cleanContent(read(page.content), look.on) : null;
  // One answer for every reason, so it doesn't tell who has a page that's off
  if (!page || !page.is_on || page.paused || page.taken_down || !look || !content || (await isBanned(db, page.owner)))
    return html("No page here · Barnacle", "The free helper for Puzzle Pirates.", `<div class="pf c-sea"><div class="in"><section><h1>There's no page here</h1><p class="none">This pirate has no Barnacle page, or it's switched off for now.</p><p><a class="button" href="/">What's Barnacle?</a></p></section></div></div>`, 404);
  const tab = url.searchParams.get("tab") as Tab | null;
  return html(`${page.pirate} on the ${page.ocean} ocean`, look.motto || "Pillages, sea monsters and shoppes, from Barnacle.",
    pageBody({ ocean: page.ocean, pirate: page.pirate, look, content, tab, pic: (f) => `/img/pirate/${f}`, link: (t) => `/${who.key}${t === "pillages" ? "" : `?tab=${t}`}` }));
}

// ---------- The admin page ----------

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;
export async function pagesSection(db: Db, btn: Button, when: (s: number) => string): Promise<string> {
  try {
    const claims = (await db.prepare("SELECT c.*, p.pirate, p.ocean, p.owner, p.owner_name FROM pirate_page_claims c JOIN pirate_pages p ON p.key = c.key ORDER BY c.claimed_at").all<{ key: string; user_id: string; name: string; claimed_at: number; pirate: string; ocean: string; owner: string; owner_name: string }>()).results;
    const pages = (await db.prepare("SELECT key, owner, owner_name, is_on, paused, settled, taken_down, updated_at FROM pirate_pages ORDER BY updated_at DESC LIMIT 200").all<PageRow>()).results;
    const who = (name: string, id: string) => `${esc(name)} <span class="quiet small">${esc(id)}</span>`;
    return `<h2 id="pages">Pirate pages (${pages.length})</h2>
${claims.length ? `<p>Two people claim these pirates. Settle one when the pirate has sent you a /tell in the game.</p><table><tr><th>Pirate</th><th>Has it now</th><th>Also claims it</th><th></th></tr>${claims.map((c) => `<tr><td>${esc(c.pirate)} (${esc(c.ocean)})</td><td>${who(c.owner_name, c.owner)}<br>${btn("It's theirs", { action: "page-settle", id: c.key, user: c.owner, back: "/admin" })}</td><td>${who(c.name, c.user_id)}<br>${btn("It's theirs", { action: "page-settle", id: c.key, user: c.user_id, back: "/admin" })}</td><td>${when(c.claimed_at)}</td></tr>`).join("")}</table>` : ""}
${pages.length ? `<table><tr><th>Page</th><th>Owner</th><th>Now</th><th>Changed</th><th></th></tr>${pages.map((p) => `<tr><td><a href="https://barnacle.here/${esc(p.key)}">${esc(p.key)}</a></td><td>${who(p.owner_name, p.owner)}</td><td>${p.taken_down ? "Taken down" : p.paused ? "Paused" : p.is_on ? "On" : "Off"}${p.settled ? ", settled" : ""}</td><td>${when(p.updated_at)}</td><td>${p.taken_down ? btn("Allow it again", { action: "page-allow", id: p.key, back: "/admin" }) : btn("Take down", { action: "page-down", id: p.key, name: p.key, back: "/admin" }, "danger")}</td></tr>`).join("")}</table>` : `<p class="quiet">None yet.</p>`}`;
  } catch { return ""; } // migration 0013 not run yet
}

/** What was done, or null when it isn't an action for pages. */
export async function pageAction(db: Db, action: string, key: string, user: string, now: number): Promise<string | null> {
  if (action === "page-down") {
    await db.prepare("UPDATE pirate_pages SET taken_down = 1, is_on = 0, content = NULL, updated_at = ? WHERE key = ?").bind(now, key).run();
    return "Page taken down. What it showed is deleted.";
  }
  if (action === "page-allow") {
    await db.prepare("UPDATE pirate_pages SET taken_down = 0 WHERE key = ?").bind(key).run();
    return "The owner can switch the page on again.";
  }
  if (action === "page-settle") {
    const page = await pageOf(db, key), claim = await db.prepare("SELECT name FROM pirate_page_claims WHERE key = ? AND user_id = ?").bind(key, user).first<{ name: string }>();
    if (!page || (page.owner !== user && !claim)) return "Nothing changed: that claim isn't there any more.";
    // Someone new starts with an empty page: what the other one wrote or showed isn't theirs
    if (page.owner !== user) await db.prepare("UPDATE pirate_pages SET owner = ?, owner_name = ?, is_on = 0, look = NULL, content = NULL, taken_down = 0 WHERE key = ?").bind(user, claim!.name, key).run();
    await db.batch([db.prepare("UPDATE pirate_pages SET paused = 0, settled = 1, updated_at = ? WHERE key = ?").bind(now, key), db.prepare("DELETE FROM pirate_page_claims WHERE key = ?").bind(key)]);
    return "Settled. The address is locked to its owner now.";
  }
  return null;
}
