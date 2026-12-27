// 1.8: "Remind me" on the app's Shoppes coming soon screen. The bot sends one DM at once, which shows that its DMs arrive, and
// one more when 2.0 is out. That second one only starts when the admin says so on the admin page; a timer then sends a few at a
// time, and each player's row is deleted once theirs is sent.
import type { Db } from "./db";
import { json, requestSession, type ModEnv } from "./moderation";

const nowSeconds = () => Math.floor(Date.now() / 1000);
const noTable = (err: unknown) => /no such table/i.test(err instanceof Error ? err.message : String(err));
/** How many people one run of the timer sends to. Two calls to Discord each, and it's every five minutes. */
export const EACH_RUN = 5;
export const KEPT_DAYS = 365;

const SAVED = "Ahoy! I'll send you one message here when **Barnacle 2.0** is out, with Barnacle for Business for your shoppes and stalls. Changed your mind? Open **Shoppes** in Barnacle and press **Don't remind me**.";
const OUT = "Ahoy! You asked me to remind you: **Barnacle 2.0 is out**. Barnacle for Business now looks after your shoppes and stalls: rent, orders, staff, costs and profit.\nGet it here: https://barnacle.here/download\nThat was the only reminder. I've taken you off the list.";

/** "closed": Discord doesn't let the bot reach them (their DMs are closed, or they share no server with it). "later": try again. */
type Sent = "sent" | "closed" | "later";
async function dm(env: ModEnv, uid: string, content: string): Promise<Sent> {
  const bot = (path: string, body: unknown) => fetch(`https://discord.com/api/v10${path}`, {
    method: "POST",
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  try {
    let res = await bot("/users/@me/channels", { recipient_id: uid });
    if (res.ok) res = await bot(`/channels/${((await res.json()) as { id: string }).id}/messages`, { content, flags: 4, allowed_mentions: { parse: [] } });
    if (res.ok) return "sent";
    // 403: closed DMs or no shared server. 400 and 404: an account that's gone. The rest (too fast, Discord down, a wrong bot token) passes
    return [400, 403, 404].includes(res.status) ? "closed" : "later";
  } catch { return "later"; }
}

/** /api/remind, only for the app's sign-in. GET: whether you're on the list. POST: put me on it. DELETE: take me off. */
export async function handleRemind(request: Request, env: ModEnv): Promise<Response> {
  const s = await requestSession(request, env.SESSION_SECRET);
  if (!s || s.kind !== "app") return json({ error: "Sign in with Discord first." }, 401);
  const db = env.DB;
  try {
    const on = !!(await db.prepare("SELECT 1 AS x FROM reminders WHERE user_id = ?").bind(s.uid).first());
    if (request.method === "GET") return json({ on });
    if (request.method === "DELETE") {
      if (on) await db.prepare("DELETE FROM reminders WHERE user_id = ?").bind(s.uid).run();
      return json({ on: false });
    }
    if (request.method !== "POST") return json({ error: "Not found." }, 404);
    if (on) return json({ on: true });
    const sent = await dm(env, s.uid, SAVED);
    if (sent === "closed") return json({ on: false, reason: "dm_closed", error: "Discord didn't let the bot send you a DM." }, 409);
    if (sent === "later") return json({ on: false, error: "Discord didn't answer. Try again in a little while." }, 502);
    await db.prepare("INSERT INTO reminders (user_id, asked_at) VALUES (?, ?) ON CONFLICT (user_id) DO NOTHING").bind(s.uid, nowSeconds()).run();
    return json({ on: true });
  } catch (err) {
    if (noTable(err)) return json({ error: "Reminders aren't ready yet. Try again later." }, 503); // migration 0017 not run yet
    throw err;
  }
}

const started = async (db: Db) => (await db.prepare("SELECT value FROM meta WHERE key = 'remind_go'").first<{ value: number }>())?.value ?? null;

/** The timer: nothing until the admin says 2.0 is out, then a few people each time. */
export async function sendReminders(env: ModEnv): Promise<number> {
  let sent = 0;
  try {
    if (!(await started(env.DB))) return 0;
    const next = (await env.DB.prepare("SELECT user_id FROM reminders ORDER BY asked_at LIMIT ?").bind(EACH_RUN).all<{ user_id: string }>()).results;
    for (const { user_id } of next) {
      // Somebody banned since then is only taken off
      const banned = await env.DB.prepare("SELECT 1 AS x FROM banned_users WHERE user_id = ?").bind(user_id).first();
      const done = banned ? "closed" : await dm(env, user_id, OUT);
      if (done === "later") break; // Discord wants a pause: they're first next time
      await env.DB.prepare("DELETE FROM reminders WHERE user_id = ?").bind(user_id).run();
      if (done === "sent") sent++;
    }
  } catch (err) { if (!noTable(err)) console.warn("Reminders:", err instanceof Error ? err.message : err); }
  return sent;
}

/** For the daily cleanup (retention.ts). */
export const cleanReminders = (db: Db, now: number) => db.prepare("DELETE FROM reminders WHERE asked_at < ?").bind(now - KEPT_DAYS * 86_400);

// ---------- The admin page ----------

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;
export async function remindSection(db: Db, btn: Button, when: (s: number) => string): Promise<string> {
  try {
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM reminders").first<{ n: number }>())?.n ?? 0, at = await started(db);
    const people = `${n} ${n === 1 ? "player" : "players"}`;
    return `<h2 id="remind">Reminders for 2.0 (${n})</h2>
${at ? `<p><b>2.0 is out</b>, since ${when(at)}. ${n ? `${people} still to go, about ${EACH_RUN * 12} an hour.` : "Everybody got theirs."} Anybody who asks from now on gets theirs within minutes. ${btn("Stop sending", { action: "remind-stop", back: "/admin" }, "danger")}</p>`
    : `<p>${people} asked for a Discord DM when 2.0 is out. Press this once 2.0 can be downloaded, not before. ${btn("2.0 is out: send the DMs", { action: "remind-go", back: "/admin" })}</p>`}`;
  } catch (err) {
    if (!noTable(err)) throw err;
    return `<h2 id="remind">Reminders for 2.0</h2><p>Not set up yet: the database needs <code>migrations/0017_reminders.sql</code>.</p>`;
  }
}
export async function remindAction(db: Db, action: string, now: number): Promise<string> {
  if (action === "remind-go") {
    await db.prepare("INSERT INTO meta (key, value) VALUES ('remind_go', ?) ON CONFLICT (key) DO NOTHING").bind(now).run();
    return "The DMs start going out within five minutes.";
  }
  if (action === "remind-stop") { await db.prepare("DELETE FROM meta WHERE key = 'remind_go'").run(); return "No more reminders are sent."; }
  return "Nothing changed.";
}
