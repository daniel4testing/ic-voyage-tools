// 2.0: Web Push, the browsers' own way to notify a phone (RFC 8291 and 8292). What's in a notification is encrypted for the
// phone: Google, Apple or Mozilla pass it on but can't read it. No library: it's the Worker's own cryptography.
import type { Db } from "./db";
import { b64url, fromB64url } from "./session";

export interface Phone { endpoint: string; p256dh: string; auth: string }
export interface News { title: string; body: string; /** A newer one with the same tag takes its place. */ tag: string; /** What a tap opens, on barnacle.here. */ url?: string }
export interface Keys { publicKey: string; sign: CryptoKey }

const enc = new TextEncoder(), P256 = { name: "ECDH", namedCurve: "P-256" } as const, ECDSA = { name: "ECDSA", namedCurve: "P-256" } as const;
const join = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const raw = async (key: CryptoKey) => new Uint8Array((await crypto.subtle.exportKey("raw", key)) as ArrayBuffer);

/** Only the push services of the browsers there are: the server never calls any other address it's given. */
export function isPushAddress(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && (u.hostname === "fcm.googleapis.com" || u.hostname === "updates.push.services.mozilla.com" || /^[\w-]+\.(push\.apple\.com|notify\.windows\.com)$/.test(u.hostname));
  } catch { return false; }
}

async function hkdf(secret: Uint8Array, salt: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

/** One encrypted record (RFC 8291). `ours` and `salt` are new for each notification; the test gives them to check the RFC's own example. */
export async function encrypt(text: string, phone: Phone, ours?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const pair = ours ?? ((await crypto.subtle.generateKey(P256, true, ["deriveBits"])) as CryptoKeyPair), theirs = fromB64url(phone.p256dh), mine = await raw(pair.publicKey);
  const theirKey = await crypto.subtle.importKey("raw", theirs, P256, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256));
  const secret = await hkdf(shared, fromB64url(phone.auth), join(enc.encode("WebPush: info\0"), theirs, mine), 32);
  const key = await crypto.subtle.importKey("raw", await hkdf(secret, salt, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(secret, salt, enc.encode("Content-Encoding: nonce\0"), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}

// ---------- The server's own key ----------

const lockKey = async (secret: string) => crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(`phone key|${secret}`)), "AES-GCM", false, ["encrypt", "decrypt"]);

/** Phones only take notifications from the key they were linked with. It's made once and kept, encrypted, in the database. */
export async function pushKeys(db: Db, secret: string): Promise<Keys> {
  const find = () => db.prepare("SELECT public, secret FROM phone_key WHERE id = 1").first<{ public: string; secret: string }>(), lock = await lockKey(secret);
  const open = async (row: { public: string; secret: string }): Promise<Keys> => {
    const all = fromB64url(row.secret), jwk = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, lock, all.slice(12));
    return { publicKey: row.public, sign: await crypto.subtle.importKey("jwk", JSON.parse(new TextDecoder().decode(jwk)) as JsonWebKey, ECDSA, false, ["sign"]) };
  };
  const have = await find();
  if (have) {
    try { return await open(have); } catch { /* SESSION_SECRET was changed */ }
    await db.batch([db.prepare("DELETE FROM phone_key"), db.prepare("DELETE FROM phones")]); // the phones have to be linked again: they'd refuse a new key
    await db.prepare("DELETE FROM bugle_readers WHERE kind = 'phone'").run().catch(() => {}); // migration 0023 not run yet
  }
  const pair = (await crypto.subtle.generateKey(ECDSA, true, ["sign", "verify"])) as CryptoKeyPair, iv = crypto.getRandomValues(new Uint8Array(12));
  const jwk = enc.encode(JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)));
  const locked = join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, lock, jwk)));
  await db.prepare("INSERT OR IGNORE INTO phone_key (id, public, secret) VALUES (1, ?, ?)").bind(b64url(await raw(pair.publicKey)), b64url(locked)).run();
  return open((await find())!); // somebody else's may have been first
}

/** Sends one. "gone": the phone switched notifications off or removed the page. */
export async function push(phone: Phone, news: News, keys: Keys, now: number, ttl = 86_400): Promise<"sent" | "gone" | "failed"> {
  if (!isPushAddress(phone.endpoint)) return "gone";
  try {
    const part = (v: unknown) => b64url(enc.encode(JSON.stringify(v)));
    const claim = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(phone.endpoint).origin, exp: now + 12 * 3600, sub: "https://barnacle.here" })}`;
    const sig = b64url(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.sign, enc.encode(claim))));
    const res = await fetch(phone.endpoint, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(10_000), body: await encrypt(JSON.stringify(news), phone),
      headers: { Authorization: `vapid t=${claim}.${sig}, k=${keys.publicKey}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttl), Urgency: "normal" },
    });
    if (res.ok) return "sent";
    if (res.status === 404 || res.status === 410) return "gone";
    console.warn(`A phone notification was refused: ${new URL(phone.endpoint).hostname} answered ${res.status}`);
  } catch (err) { console.warn("A phone notification failed:", err instanceof Error ? err.message : err); }
  return "failed";
}
