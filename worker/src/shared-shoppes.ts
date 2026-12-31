// 2.0: a shoppe that several people run together. Everybody's app keeps its own copy, and this keeps the one they meet at.
// What's in it is locked in the app (AES-GCM) before it's sent, and the key is only in the invite code, which never comes here:
// this server knows which Discord accounts share something, how big it is and when it changed, and can't read the rest.
import type { Db } from "./db";
import { json, requestSession, type ModEnv } from "./moderation";

const MOST_BYTES = 390_000, MOST_SHARED = 30, MOST_JOINED = 60, INVITE_SECONDS = 7 * 86_400;
/** The owner, five managers, and some room for the accounts of people who help. */
const MOST_PEOPLE = 10;
export const IDLE_SHOPPE_DAYS = 365;
const PARTS = ["shoppe", "ledger"];
const nowSeconds = () => Math.floor(Date.now() / 1000);
/** Something locked by the app: letters only, whatever it is. */
const locked = (v: unknown, most: number): string | null => (typeof v === "string" && v.length >= 20 && v.length <= most && /^[A-Za-z0-9+/=]+$/.test(v) ? v : null);

interface ShoppeRow { id: string; owner: string; created_at: number; last_used: number }
interface PersonRow { shoppe_id: string; user_id: string; id: string; name: string; joined_at: number }

const TABLES = ["shared_shoppe_parts", "shared_shoppe_people", "shared_shoppe_invites"];
const erase = (db: Db, id: string) => db.batch([...TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE shoppe_id = ?`).bind(id)), db.prepare("DELETE FROM shared_shoppes WHERE id = ?").bind(id)]);
/** The same letters for the same account, without saying which one it is: the app notices when somebody else signs in. */
async function fingerprint(uid: string, secret: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`shoppes:${secret}:${uid}`)));
  return [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** /api/shoppes…: only for the app's sign-in. */
export async function handleShoppesApi(request: Request, env: ModEnv, pathname: string): Promise<Response> {
  const s = await requestSession(request, env.SESSION_SECRET);
  if (!s || s.kind !== "app") return json({ error: "Sign in with Discord first." }, 401);
  const db = env.DB, now = nowSeconds(), [, , , first = "", what = ""] = pathname.split("/");
  const none = () => json({ error: "This shoppe isn't shared with you any more.", gone: true }, 404);

  if (request.method === "GET" && !first) {
    const mine = (await db.prepare("SELECT s.* FROM shared_shoppes s JOIN shared_shoppe_people p ON p.shoppe_id = s.id WHERE p.user_id = ?").bind(s.uid).all<ShoppeRow>()).results;
    const people = (await db.prepare("SELECT * FROM shared_shoppe_people WHERE shoppe_id IN (SELECT shoppe_id FROM shared_shoppe_people WHERE user_id = ?) ORDER BY joined_at").bind(s.uid).all<PersonRow>()).results;
    const parts = (await db.prepare("SELECT shoppe_id, part, version FROM shared_shoppe_parts WHERE shoppe_id IN (SELECT shoppe_id FROM shared_shoppe_people WHERE user_id = ?)").bind(s.uid).all<{ shoppe_id: string; part: string; version: number }>()).results;
    // "Used" is noted once a day: it only says when to delete what nobody opens any more
    if (mine.some((x) => now - x.last_used > 86_400)) await db.prepare("UPDATE shared_shoppes SET last_used = ? WHERE id IN (SELECT shoppe_id FROM shared_shoppe_people WHERE user_id = ?)").bind(now, s.uid).run();
    return json({
      account: await fingerprint(s.uid, env.SESSION_SECRET),
      shoppes: mine.map((x) => ({
        id: x.id, owner: x.owner === s.uid, versions: Object.fromEntries(parts.filter((p) => p.shoppe_id === x.id).map((p) => [p.part, p.version])),
        people: people.filter((p) => p.shoppe_id === x.id).map((p) => ({ id: p.id, name: p.name, owner: p.user_id === x.owner, you: p.user_id === s.uid, joinedAt: p.joined_at })),
      })),
    });
  }
  const text = request.method === "POST" ? await request.text() : "";
  if (text.length > MOST_BYTES + 1000) return json({ error: "That's too much to share." }, 413);
  let body: Record<string, unknown> = {};
  try { if (text) body = (JSON.parse(text) ?? {}) as Record<string, unknown>; } catch { return json({ error: "That couldn't be read." }, 400); }
  const count = async (sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).first<{ n: number }>())?.n ?? 0;
  const person = (id: string, name: string) => db.prepare("INSERT INTO shared_shoppe_people (shoppe_id, user_id, id, name, joined_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (shoppe_id, user_id) DO UPDATE SET name = excluded.name")
    .bind(id, s.uid, crypto.randomUUID().slice(0, 13), name, now);

  if (request.method === "POST" && first === "new" && !what) {
    const name = locked(body.name, 400), data = locked(body.data, MOST_BYTES);
    if (!name || !data) return json({ error: "That couldn't be read." }, 400);
    if ((await count("SELECT COUNT(*) AS n FROM shared_shoppes WHERE owner = ?", s.uid)) >= MOST_SHARED) return json({ error: `You can share ${MOST_SHARED} shoppes.` }, 409);
    const id = crypto.randomUUID();
    await db.batch([db.prepare("INSERT INTO shared_shoppes (id, owner, created_at, last_used) VALUES (?, ?, ?, ?)").bind(id, s.uid, now, now), person(id, name),
      db.prepare("INSERT INTO shared_shoppe_parts (shoppe_id, part, version, data) VALUES (?, 'shoppe', 1, ?)").bind(id, data)]);
    return json({ id });
  }
  if (request.method === "POST" && first === "join" && !what) {
    const code = String(body.code ?? ""), name = locked(body.name, 400);
    if (!/^[0-9a-f]{32}$/.test(code)) return json({ error: "That isn't an invite code." }, 400);
    const invite = await db.prepare("SELECT * FROM shared_shoppe_invites WHERE code = ? AND expires_at > ?").bind(code, now).first<{ shoppe_id: string; key: string }>();
    if (!invite) return json({ error: "That invite isn't right, was already used, or has run out. Ask for a new one." }, 404);
    // First only a look: the app needs the key before it can lock the name, and to see which shoppe it is
    if (!name) return json({ id: invite.shoppe_id, key: invite.key });
    const here = await db.prepare("SELECT 1 AS n FROM shared_shoppe_people WHERE shoppe_id = ? AND user_id = ?").bind(invite.shoppe_id, s.uid).first();
    if (!here) {
      if ((await count("SELECT COUNT(*) AS n FROM shared_shoppe_people WHERE shoppe_id = ?", invite.shoppe_id)) >= MOST_PEOPLE) return json({ error: `${MOST_PEOPLE} people share this shoppe already.` }, 409);
      if ((await count("SELECT COUNT(*) AS n FROM shared_shoppe_people WHERE user_id = ?", s.uid)) >= MOST_JOINED) return json({ error: `You can be in ${MOST_JOINED} shared shoppes.` }, 409);
    }
    // It works once: two people with the same code can't both get in
    const used = await db.prepare("DELETE FROM shared_shoppe_invites WHERE code = ?").bind(code).run();
    if (!used.meta.changes) return json({ error: "Somebody just used that invite. Ask for a new one." }, 409);
    await person(invite.shoppe_id, name).run();
    return json({ id: invite.shoppe_id, key: invite.key });
  }

  // Everything else is about one shoppe, and only for the people in it
  const x = /^[0-9a-f-]{36}$/.test(first) ? await db.prepare("SELECT s.* FROM shared_shoppes s JOIN shared_shoppe_people p ON p.shoppe_id = s.id WHERE s.id = ? AND p.user_id = ?").bind(first, s.uid).first<ShoppeRow>() : null;
  if (!x) return none();
  const owner = x.owner === s.uid;
  if (request.method === "GET" && PARTS.includes(what)) {
    const row = await db.prepare("SELECT version, data FROM shared_shoppe_parts WHERE shoppe_id = ? AND part = ?").bind(x.id, what).first<{ version: number; data: string }>();
    return json(row ?? { version: 0, data: null });
  }
  if (request.method !== "POST") return json({ error: "not_found" }, 404);
  if (what === "save") {
    const part = String(body.part), data = locked(body.data, MOST_BYTES), version = Number(body.version);
    if (!PARTS.includes(part) || !data || !Number.isSafeInteger(version) || version < 0) return json({ error: "That couldn't be read." }, 400);
    // Only on top of what the app has seen: otherwise somebody was first, and it looks again before it sends
    const done = version === 0
      ? await db.prepare("INSERT INTO shared_shoppe_parts (shoppe_id, part, version, data) VALUES (?, ?, 1, ?) ON CONFLICT (shoppe_id, part) DO NOTHING").bind(x.id, part, data).run()
      : await db.prepare("UPDATE shared_shoppe_parts SET data = ?, version = version + 1 WHERE shoppe_id = ? AND part = ? AND version = ?").bind(data, x.id, part, version).run();
    return done.meta.changes ? json({ version: version + 1 }) : json({ error: "Somebody else saved first.", again: true }, 409);
  }
  if (what === "name") {
    const name = locked(body.name, 400);
    if (!name) return json({ error: "That couldn't be read." }, 400);
    await db.prepare("UPDATE shared_shoppe_people SET name = ? WHERE shoppe_id = ? AND user_id = ?").bind(name, x.id, s.uid).run();
    return json({ ok: true });
  }
  if (what === "leave") {
    if (owner) await erase(db, x.id); // whoever shares it stops sharing it
    else await db.prepare("DELETE FROM shared_shoppe_people WHERE shoppe_id = ? AND user_id = ?").bind(x.id, s.uid).run();
    return json({ ok: true });
  }
  if (!owner) return json({ error: "Only the one who shares this shoppe can do that." }, 403);
  if (what === "invite") {
    const code = String(body.code ?? ""), key = locked(body.key, 400);
    if (!/^[0-9a-f]{32}$/.test(code) || !key) return json({ error: "That couldn't be read." }, 400);
    await db.prepare("INSERT OR REPLACE INTO shared_shoppe_invites (code, shoppe_id, key, expires_at) VALUES (?, ?, ?, ?)").bind(code, x.id, key, now + INVITE_SECONDS).run();
    return json({ until: now + INVITE_SECONDS });
  }
  if (what === "remove") {
    await db.prepare("DELETE FROM shared_shoppe_people WHERE shoppe_id = ? AND id = ? AND user_id <> ?").bind(x.id, String(body.id ?? ""), s.uid).run();
    // An invite that's still out there could let them back in
    await db.prepare("DELETE FROM shared_shoppe_invites WHERE shoppe_id = ?").bind(x.id).run();
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}

/** For the daily cleanup (retention.ts): invites that ran out, and shoppes nobody has opened for a year. */
export const cleanShoppes = (db: Db, now: number) => {
  const old = now - IDLE_SHOPPE_DAYS * 86_400;
  return [db.prepare("DELETE FROM shared_shoppe_invites WHERE expires_at < ?").bind(now),
    ...TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE shoppe_id IN (SELECT id FROM shared_shoppes WHERE last_used < ?)`).bind(old)), db.prepare("DELETE FROM shared_shoppes WHERE last_used < ?").bind(old)];
};

// ---------- barnacle.here/join: what an invite link opens, and /supply: a Supply run on the phone ----------

const JOIN_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
};
/** The code, or the list, is after the # of the link, which a browser never sends: the page's own script shows it, and it can't connect to anything. */
export async function handleJoinPage(request: Request, env: { ASSETS?: Fetcher }): Promise<Response | null> {
  const url = new URL(request.url), file = ({ "/join": "/join/page", "/join/": "/join/page", "/join/page.js": "/join/page.js", "/join/page.css": "/join/page.css",
    "/supply": "/supply/page", "/supply/": "/supply/page", "/supply/page.js": "/supply/page.js", "/supply/page.css": "/supply/page.css" } as Record<string, string>)[url.pathname];
  if (!file || !env.ASSETS || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const res = await env.ASSETS.fetch(new Request(`${url.origin}${file}`)), out = new Response(res.body, res);
  for (const [k, v] of Object.entries(JOIN_HEADERS)) out.headers.set(k, v);
  return out;
}

// ---------- The admin page ----------

export async function sharedShoppesSection(db: Db, token: string): Promise<string> {
  try {
    const count = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())?.n ?? 0;
    const n = await count("SELECT COUNT(*) AS n FROM shared_shoppes"), people = await count("SELECT COUNT(DISTINCT user_id) AS n FROM shared_shoppe_people");
    return `<h2 id="shoppes">Shared shoppes (${n})</h2>
<p>${people} ${people === 1 ? "account shares" : "accounts share"} them. <span class="quiet small">What's in them is locked in the app, so it can't be read here either.</span></p>
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="shoppes-delete"><input type="hidden" name="back" value="/admin">
<p>Delete every shoppe somebody shares, and take them out of the others: <input name="id" placeholder="Discord user ID" aria-label="Discord user ID" pattern="\\d{15,22}" required> <button class="danger">Delete</button></p></form>`;
  } catch { return ""; } // migration 0015 not run yet
}
export async function shoppesAction(db: Db, action: string, id: string): Promise<string> {
  if (action !== "shoppes-delete") return "Nothing changed.";
  const own = (await db.prepare("SELECT id FROM shared_shoppes WHERE owner = ?").bind(id).all<{ id: string }>()).results;
  for (const x of own) await erase(db, x.id);
  await db.prepare("DELETE FROM shared_shoppe_people WHERE user_id = ?").bind(id).run();
  return "Their shared shoppes are deleted from the server. Everybody keeps the copy on their own PC.";
}
