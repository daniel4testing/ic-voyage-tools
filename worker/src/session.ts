// Sessions live in a signed cookie, so there's no session table to manage.

export interface Session {
  uid: string; // Discord user id
  name: string;
  exp: number; // Unix seconds
  checked: number; // when they signed in ("Sign out everywhere" refuses the ones from before it)
  kind?: "web" | "app" | "contact" | "admin"; // browser cookie, desktop app token, contact form (help site), admin page
}

export const SESSION_COOKIE = "ivt_session";
export const SESSION_TTL = 12 * 3600;
/** Desktop app sign-ins last longer; access is still re-checked every 15 minutes. */
export const APP_TOKEN_TTL = 30 * 86400;
/** How often to re-confirm with Discord that the person can still see the channel. */
export const RECHECK_AFTER = 15 * 60;

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function signSession(session: Session, secret: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(session)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(payload)));
  return `${payload}.${b64url(sig)}`;
}

export async function readSession(token: string | undefined, secret: string, now: number): Promise<Session | null> {
  if (!token || !secret) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const session = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as Session;
    return session.exp > now ? session : null;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    // A malformed value (e.g. "%E0%A4%A") would throw and crash sign-in: skip it (security audit L5)
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignore a bad cookie */ }
  }
  return out;
}

export function cookie(name: string, value: string, opts: { maxAge: number; path?: string }): string {
  return `${name}=${encodeURIComponent(value)}; Path=${opts.path ?? "/"}; Max-Age=${opts.maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
