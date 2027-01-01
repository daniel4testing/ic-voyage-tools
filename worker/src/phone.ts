// 2.0: shoppe notifications on a phone. The app sends the dates (never coffers, prices or orders), a phone is linked with a code
// at barnacle.here/phone, and two timers do the rest: one sends each player their notification for the day, one looks once an
// hour at each ocean's public market list, for everybody who asked at once. All of it stands apart from the rest of the server.
import type { Db } from "./db";
import { tooFast, type LimitEnv } from "./gate";
import { isBanned, json, requestSession, esc, type ModEnv } from "./moderation";
import { OCEANS } from "./names";
import { cleanData, dayNews, isZone, marketNews, nextAt, offersOn, there, type PhoneData, type Seen } from "./phone-news";
import { isPushAddress, push, pushKeys, type News, type Phone } from "./push";

const CODE_SECONDS = 600, MOST_PHONES = 5, MOST_TOLD = 20, MOST_BYTES = 100_000;
export const IDLE_DAYS = 180;
/** How many people one run of the timer sends to: it's every five minutes, so the rest are next. */
const EACH_RUN = 8;
const nowSeconds = () => Math.floor(Date.now() / 1000);
const read = <T>(text: string | null): T | null => { try { return text ? (JSON.parse(text) as T) : null; } catch { return null; } };

interface PersonRow { user_id: string; data: string; market: string | null; oceans: string; hour: number; tz: string; next_at: number; told_day: string | null; told: number; updated_at: number }
interface PhoneRow extends Phone { id: string; user_id: string; label: string; tested_at: number; added_at: number }

const personOf = (db: Db, uid: string) => db.prepare("SELECT * FROM phone_people WHERE user_id = ?").bind(uid).first<PersonRow>();
const phonesOf = async (db: Db, uid: string) => (await db.prepare("SELECT * FROM phones WHERE user_id = ? ORDER BY added_at").bind(uid).all<PhoneRow>()).results;
const forget = (db: Db, uid: string) => db.batch(["phones", "phone_codes", "phone_people"].map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(uid)));

/** To all of somebody's phones. A phone that's gone is forgotten. How many it reached. */
async function tell(env: ModEnv, phones: PhoneRow[], news: News, now: number, ttl?: number): Promise<number> {
  if (!phones.length) return 0;
  const keys = await pushKeys(env.DB, env.SESSION_SECRET), done = await Promise.all(phones.map((p) => push(p, news, keys, now, ttl)));
  for (const [i, r] of done.entries()) if (r === "gone") await env.DB.prepare("DELETE FROM phones WHERE id = ?").bind(phones[i].id).run();
  return done.filter((r) => r === "sent").length;
}

/** /api/phone…: only for the app's sign-in. */
export async function handlePhoneApi(request: Request, env: ModEnv, pathname: string): Promise<Response> {
  const s = await requestSession(request, env.SESSION_SECRET);
  if (!s || s.kind !== "app") return json({ error: "Sign in with Discord first." }, 401);
  const db = env.DB, now = nowSeconds(), what = pathname.slice("/api/phone".length);
  if (what === "" && request.method === "GET") {
    const phones = (await phonesOf(db, s.uid)).map((p) => ({ id: p.id, label: p.label, addedAt: p.added_at }));
    return json({ on: !!(await personOf(db, s.uid)), phones });
  }
  if (request.method !== "POST") return json({ error: "not_found" }, 404);
  const text = await request.text();
  if (text.length > MOST_BYTES) return json({ error: "That's too much to keep." }, 413);
  const body = read<Record<string, unknown>>(text) ?? {}, person = await personOf(db, s.uid);

  if (what === "/save") {
    // Switched off on another PC: this one doesn't bring it back by itself
    if (!person && body.start !== true) return json({ gone: true });
    const data = cleanData(body.data), hour = Math.min(22, Math.max(6, Math.round(Number(body.hour)) || 9)), tz = isZone(String(body.tz)) ? String(body.tz) : "UTC";
    const oceans = data.sold || data.cheaper ? [...new Set(data.watch.map((w) => w.ocean))].map((o) => `,${o},`).join("") : "";
    const next = person && person.hour === hour && person.tz === tz ? person.next_at : nextAt(now, hour, tz);
    await db.prepare("INSERT INTO phone_people (user_id, data, oceans, hour, tz, next_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, oceans = excluded.oceans, hour = excluded.hour, tz = excluded.tz, next_at = excluded.next_at, market = CASE WHEN excluded.oceans = '' THEN NULL ELSE phone_people.market END, updated_at = excluded.updated_at")
      .bind(s.uid, JSON.stringify(data), oceans, hour, tz, next, now).run();
    return json({ ok: true });
  }
  if (what === "/delete") { await forget(db, s.uid); return json({ ok: true }); }
  if (!person) return json({ error: "Switch phone notifications on first." }, 409);
  if (what === "/code") {
    const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", code = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => chars[x % 32]).join("");
    await db.prepare("INSERT OR REPLACE INTO phone_codes (user_id, code, expires_at) VALUES (?, ?, ?)").bind(s.uid, code, now + CODE_SECONDS).run();
    return json({ code: `${code.slice(0, 4)}-${code.slice(4)}`, seconds: CODE_SECONDS });
  }
  if (what === "/remove") { await db.prepare("DELETE FROM phones WHERE id = ? AND user_id = ?").bind(String(body.id ?? ""), s.uid).run(); return json({ ok: true }); }
  if (what === "/tell") {
    // Something Barnacle saw on the PC. The words come from the player's own app and go only to their own phones
    const today = there(now, person.tz).day, told = person.told_day === today ? person.told : 0, line = (v: unknown, most: number) => String(v ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").trim().slice(0, most);
    const title = line(body.title, 80), words = line(body.body, 400);
    if (!title) return json({ error: "There's nothing in it." }, 400);
    if (told >= MOST_TOLD) return json({ error: "That's enough for today." }, 429);
    await db.prepare("UPDATE phone_people SET told_day = ?, told = ? WHERE user_id = ?").bind(today, told + 1, s.uid).run();
    return json({ ok: true, sent: await tell(env, await phonesOf(db, s.uid), { title, body: words, tag: "now" }, now, 6 * 3600) });
  }
  return json({ error: "not_found" }, 404);
}

// ---------- The phone's side: barnacle.here/phone ----------

const PAGE_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
};
const FILES: Record<string, string> = { "/phone": "/phone/app", "/phone/": "/phone/app", "/phone/app.js": "/phone/app.js", "/phone/app.css": "/phone/app.css", "/phone/sw.js": "/phone/sw.js", "/phone/app.webmanifest": "/phone/app.webmanifest", "/phone/icon-180.png": "/phone/icon-180.png", "/phone/icon-192.png": "/phone/icon-192.png", "/phone/icon-512.png": "/phone/icon-512.png" };

/** What kind of phone it is, for the list on the PC. The rest of what a browser says about itself isn't kept. */
const labelOf = (agent: string) => (/iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) ? "iPad" : /Android/.test(agent) ? "Android phone" : "Computer");

/** Null: the address isn't one of the phone page's. A phone has no sign-in: its own push address, which only it and the server know, says which one it is. */
export async function handlePhonePage(request: Request, env: ModEnv & LimitEnv & { ASSETS?: Fetcher }): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname;
  if (path !== "/phone" && !path.startsWith("/phone/")) return null;
  if (!path.startsWith("/phone/api/")) {
    const file = FILES[path];
    if (!file || !env.ASSETS || (request.method !== "GET" && request.method !== "HEAD")) return null;
    const res = await env.ASSETS.fetch(new Request(`${url.origin}${file}`)), out = new Response(res.body, res);
    for (const [k, v] of Object.entries(PAGE_HEADERS)) out.headers.set(k, v);
    if (file.endsWith("sw.js")) out.headers.set("Service-Worker-Allowed", "/phone");
    return out;
  }
  const db = env.DB, now = nowSeconds(), what = path.slice("/phone/api".length);
  try {
    if (what === "/key" && request.method === "GET") return json({ key: (await pushKeys(db, env.SESSION_SECRET)).publicKey });
    if (request.method !== "POST" || request.headers.get("Origin") !== url.origin) return json({ error: "not_found" }, 404);
    const text = await request.text(), body = text.length < 4000 ? read<Record<string, unknown>>(text) ?? {} : {}, endpoint = String(body.endpoint ?? "");
    if (!isPushAddress(endpoint) || endpoint.length > 1000) return json({ error: "This browser's notifications don't work with Barnacle." }, 400);
    const phone = await db.prepare("SELECT * FROM phones WHERE endpoint = ?").bind(endpoint).first<PhoneRow>();
    if (what === "/status") return json({ linked: !!phone });
    if (what === "/off") { await db.prepare("DELETE FROM phones WHERE endpoint = ?").bind(endpoint).run(); return json({ ok: true }); }
    if (what === "/link") {
      // Guessing codes: 20 tries a minute from one connection. Cloudflare counts them in memory, and nothing is stored
      if (await tooFast(env, "/api/notify", `phone:${request.headers.get("CF-Connecting-IP") ?? ""}`)) return json({ error: "Too many tries. Wait a minute." }, 429);
      const code = String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""), p256dh = String(body.p256dh ?? ""), auth = String(body.auth ?? "");
      if (!/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth)) return json({ error: "This browser's notifications don't work with Barnacle." }, 400);
      const asked = await db.prepare("SELECT user_id FROM phone_codes WHERE code = ? AND expires_at > ?").bind(code, now).first<{ user_id: string }>();
      if (!asked || (await isBanned(db, asked.user_id))) return json({ error: "That code isn't right, or it has run out. Get a new one in Barnacle on your PC." }, 400);
      if ((await phonesOf(db, asked.user_id)).filter((p) => p.endpoint !== endpoint).length >= MOST_PHONES) return json({ error: `You can link ${MOST_PHONES} phones. Remove one in Barnacle first.` }, 409);
      const row: PhoneRow = { id: crypto.randomUUID().slice(0, 13), user_id: asked.user_id, endpoint, p256dh, auth, label: labelOf(request.headers.get("User-Agent") ?? ""), tested_at: now, added_at: now };
      await db.batch([db.prepare("DELETE FROM phone_codes WHERE user_id = ?").bind(asked.user_id), db.prepare("DELETE FROM phones WHERE endpoint = ?").bind(endpoint),
        db.prepare("INSERT INTO phones (id, user_id, endpoint, p256dh, auth, label, tested_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(row.id, row.user_id, endpoint, p256dh, auth, row.label, now, now)]);
      await tell(env, [row], { title: "This phone is linked", body: "I'll knock when your shoppes need you.", tag: "test" }, now, 600);
      return json({ ok: true });
    }
    if (what === "/test") {
      if (!phone) return json({ error: "This phone isn't linked any more." }, 404);
      if (now - phone.tested_at < 20) return json({ error: "One's on its way. Give it a few seconds." }, 429);
      await db.prepare("UPDATE phones SET tested_at = ? WHERE id = ?").bind(now, phone.id).run();
      return (await tell(env, [phone], { title: "Knock, knock", body: "It works. Back to the counter with me.", tag: "test" }, now, 600)) ? json({ ok: true }) : json({ error: "It couldn't be sent. Unlink this phone and link it again." }, 502);
    }
  } catch (err) {
    console.warn("Phone page:", err instanceof Error ? err.message : err);
    return json({ error: "Phone notifications aren't working right now. Try again later." }, 503);
  }
  return json({ error: "not_found" }, 404);
}

// ---------- The timers (wrangler.toml, [triggers]) ----------

/** Everybody whose hour has come gets the day's notification, if there's something to say. */
export async function sendDue(env: ModEnv, now: number): Promise<void> {
  const db = env.DB, due = (await db.prepare("SELECT * FROM phone_people WHERE next_at <= ? ORDER BY next_at LIMIT ?").bind(now, EACH_RUN).all<PersonRow>()).results;
  for (const p of due) {
    try {
      // Taken first, so that nobody gets it twice when something fails or two runs overlap
      const mine = await db.prepare("UPDATE phone_people SET next_at = ? WHERE user_id = ? AND next_at = ?").bind(nextAt(now, p.hour, p.tz), p.user_id, p.next_at).run();
      const local = there(now, p.tz);
      if (!mine.meta.changes || local.minute < p.hour * 60) continue; // before its hour: the clocks changed, and it comes again in an hour
      const data = read<PhoneData>(p.data), news = data && dayNews(data, local.day);
      if (news && !(await isBanned(db, p.user_id))) await tell(env, await phonesOf(db, p.user_id), { ...news, tag: "day" }, now, 12 * 3600);
    } catch (err) { console.warn("A day's notification failed:", err instanceof Error ? err.message : err); }
  }
}

const LIST = (ocean: string) => `https://${ocean}.puzzlepirates.com/yoweb/econ/buysell.wm`;
/** One ocean's public market list, once for everybody who asked. Nobody asked, or the admin stopped it: it isn't read at all. */
export async function lookAtMarket(env: ModEnv, ocean: string, now: number): Promise<void> {
  const db = env.DB, people = (await db.prepare("SELECT * FROM phone_people WHERE oceans LIKE ? LIMIT 200").bind(`%,${ocean},%`).all<PersonRow>()).results;
  const last = (await db.prepare("SELECT ocean, at FROM phone_market WHERE ocean IN (?, '*')").bind(ocean).all<{ ocean: string; at: number }>()).results;
  if (last.some((l) => l.ocean === "*") || last.some((l) => l.ocean === ocean && now - l.at < 50 * 60)) return;
  // At night nothing is sent, so there's nothing to look for: the change is still there in the morning
  const awake = people.filter((p) => { const m = there(now, p.tz).minute; return m >= p.hour * 60 && m < 22 * 60; });
  if (!awake.length) return;
  const note = (text: string) => db.prepare("INSERT INTO phone_market (ocean, at, note) VALUES (?, ?, ?) ON CONFLICT (ocean) DO UPDATE SET at = excluded.at, note = excluded.note").bind(ocean, now, text).run();
  await note("Started, and didn't finish"); // stays there if the server cuts it off
  const res = await fetch(LIST(ocean), { headers: { "User-Agent": "Barnacle/2 (helper app for Puzzle Pirates; one look an hour)" }, signal: AbortSignal.timeout(25_000) }).catch(() => null);
  if (!res?.ok) { await note(`The game's website answered ${res?.status ?? "nothing"}`); return; }
  const datas = awake.map((p) => ({ p, data: read<PhoneData>(p.data) })).filter((x): x is { p: PersonRow; data: PhoneData } => !!x.data);
  const offers = offersOn(await res.text(), [...new Set(datas.flatMap((x) => x.data.watch.filter((w) => w.ocean === ocean).map((w) => w.island)))]);
  if (!offers) { await note("That wasn't the market list"); return; }
  let sent = 0;
  for (const { p, data } of datas) {
    const was = read<Seen>(p.market) ?? {}, { lines, seen } = marketNews(data, ocean, offers, was, there(now, p.tz).day), next = JSON.stringify(seen);
    if (next !== p.market) await db.prepare("UPDATE phone_people SET market = ? WHERE user_id = ?").bind(next, p.user_id).run();
    if (!lines.length || (await isBanned(db, p.user_id))) continue;
    const more = lines.length > 3 ? `\nand ${lines.length - 3} more` : "";
    sent += await tell(env, await phonesOf(db, p.user_id), { title: lines.length === 1 ? "News from the market" : `${lines.length} things at the market`, body: lines.slice(0, 3).join("\n") + more, tag: `market-${ocean}` }, now, 6 * 3600);
  }
  await note(`Read for ${datas.length} ${datas.length === 1 ? "player" : "players"}, ${sent} sent`);
}

export const DAY_TIMER = "*/5 * * * *";
export async function phoneTimer(env: ModEnv, cron: string, at: number): Promise<void> {
  try {
    if (cron === DAY_TIMER) return await sendDue(env, Math.floor(at / 1000));
    // Four times an hour, one ocean each time
    await lookAtMarket(env, OCEANS[Math.floor(new Date(at).getUTCMinutes() / 15)].toLowerCase(), Math.floor(at / 1000));
  } catch (err) { console.warn("Phone timer:", err instanceof Error ? err.message : err); } // migration 0014 not run yet
}

/** For the daily cleanup (retention.ts): codes that ran out, and everything of an app that hasn't been in touch for 180 days. */
export const cleanPhones = (db: Db, now: number) => {
  const old = now - IDLE_DAYS * 86_400;
  return [db.prepare("DELETE FROM phones WHERE user_id IN (SELECT user_id FROM phone_people WHERE updated_at < ?)").bind(old), db.prepare("DELETE FROM phone_people WHERE updated_at < ?").bind(old), db.prepare("DELETE FROM phone_codes WHERE expires_at < ?").bind(now)];
};

// ---------- The admin page ----------

export async function phonesSection(db: Db, btn: (label: string, fields: Record<string, string>, cls?: string) => string, when: (s: number) => string, token: string): Promise<string> {
  try {
    const count = async (t: string) => (await db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())?.n ?? 0;
    const people = await count("phone_people"), phones = await count("phones"), looks = (await db.prepare("SELECT * FROM phone_market ORDER BY ocean").all<{ ocean: string; at: number; note: string }>()).results, stopped = looks.some((l) => l.ocean === "*");
    return `<h2 id="phones">Phone notifications (${people})</h2>
<p>${people} ${people === 1 ? "player has" : "players have"} them on, on ${phones} ${phones === 1 ? "phone" : "phones"}.</p>
<h3>Market alerts</h3>
<p>${stopped ? `<b>Stopped.</b> ${btn("Start them again", { action: "phone-market-start", back: "/admin" })}` : `On. ${btn("Stop them for everyone", { action: "phone-market-stop", back: "/admin" }, "danger")}`} <span class="quiet small">Barnacle reads each ocean's public market list at most once an hour, once for everybody, and only if somebody there asked. For the Bugle's market news it also reads each list once a day, and for the Crew League each crew's public battle record twice a week. If Grey Havens ever objects, stop all of it here. The date reminders go on.</span></p>
${looks.filter((l) => l.ocean !== "*").length ? `<table><tr><th>Ocean</th><th>Last look</th><th></th></tr>${looks.filter((l) => l.ocean !== "*").map((l) => `<tr><td>${esc(l.ocean)}</td><td>${when(l.at)}</td><td>${esc(l.note)}</td></tr>`).join("")}</table>` : ""}
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="phone-delete"><input type="hidden" name="back" value="/admin">
<p>Delete what's kept for somebody's phone: <input name="id" placeholder="Discord user ID" aria-label="Discord user ID" pattern="\\d{15,22}" required> <button class="danger">Delete</button></p></form>`;
  } catch { return ""; } // migration 0014 not run yet
}
export async function phoneAction(db: Db, action: string, id: string, now: number): Promise<string> {
  if (action === "phone-market-stop") { await db.prepare("INSERT OR REPLACE INTO phone_market (ocean, at, note) VALUES ('*', ?, 'stopped')").bind(now).run(); return "Market alerts are stopped for everyone."; }
  if (action === "phone-market-start") { await db.prepare("DELETE FROM phone_market WHERE ocean = '*'").run(); return "Market alerts are on again."; }
  if (action === "phone-delete") { await forget(db, id); return "Everything kept for that account's phones is deleted."; }
  return "Nothing changed.";
}
