// 1.6.0: short hand-off codes. The officer handing over a pillage (signed in) uploads the app's
// long hand-off code and gets a short one, like BRN-K7Q2-M9XD, that fits game chat. The officer taking
// over types it and their app downloads the long code. Codes last 24 hours, then they're deleted.
// The Worker never reads what's inside: the app checks it the same way as a pasted long code.
import { json, requestSession, type ModEnv } from "./moderation";

export const HANDOFF_TTL = 24 * 3600; // seconds
const MAX_BYTES = 300_000;
const PER_HOUR = 20; // uploads per officer
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O or 1/I/L to misread
const nowSeconds = () => Math.floor(Date.now() / 1000);

/** 8 random characters (40 bits): too many to guess within a day. */
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return [...b].map((x) => ALPHABET[x % 32]).join("");
}
/** "brn-k7q2-m9xd", "K7Q2M9XD" → "K7Q2M9XD"; null if it isn't a short code. */
export function shortId(text: string): string | null {
  const t = text.trim().toUpperCase().replace(/^BRN/, "").replace(/[\s-]/g, "");
  return new RegExp(`^[${ALPHABET}]{8}$`).test(t) ? t : null;
}
export const showId = (id: string) => `BRN-${id.slice(0, 4)}-${id.slice(4)}`;

export async function handleHandoff(request: Request, env: ModEnv, id: string | null): Promise<Response> {
  const now = nowSeconds();
  if (request.method === "POST" && id === null) {
    const s = await requestSession(request, env.SESSION_SECRET);
    if (!s || s.kind !== "app") return json({ error: "Sign in with Discord to get a short code." }, 401);
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: "That pillage is too big for a short code. Use the long code instead." }, 413);
    let code = "";
    try { code = String((JSON.parse(text) as { code?: unknown }).code ?? ""); } catch { /* checked below */ }
    if (!code.startsWith("IVT1-")) return json({ error: "That isn't a hand-off code." }, 400);
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM handoffs WHERE owner = ? AND created_at > ?").bind(s.uid, now - 3600).first<{ n: number }>();
    if ((recent?.n ?? 0) >= PER_HOUR) return json({ error: "You've made a lot of hand-off codes this hour. Try again later." }, 429);
    await env.DB.prepare("DELETE FROM handoffs WHERE created_at < ?").bind(now - HANDOFF_TTL).run(); // expired ones go
    const newCode = newId();
    await env.DB.prepare("INSERT INTO handoffs (id, owner, data, created_at) VALUES (?, ?, ?, ?)").bind(newCode, s.uid, code, now).run();
    return json({ ok: true, id: showId(newCode), expires: now + HANDOFF_TTL });
  }
  if (request.method === "GET" && id !== null) {
    const key = shortId(id);
    const row = key && await env.DB.prepare("SELECT data FROM handoffs WHERE id = ? AND created_at > ?").bind(key, now - HANDOFF_TTL).first<{ data: string }>();
    if (!row) return json({ error: "No hand-off with that code. Check it, or ask for a new one (codes last 24 hours)." }, 404);
    return json({ ok: true, code: row.data });
  }
  return json({ error: "not_found" }, 404);
}
