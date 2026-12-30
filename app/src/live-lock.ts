// 1.9: what goes between Barnacle and a phone or tablet (barnacle.here/live): how it's locked, and what each side says.
// The server hands it over and can't read it. docs/site/live/app.js does the same on the phone's side: change both together.

const CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", enc = new TextEncoder();
const to64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
const from64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export const newRoom = () => hex(random(16));
export const newPhoneId = () => hex(random(8));
export const newLiveKey = () => to64(random(32));
/** 100 random bits, good for one phone. */
export const newLinkCode = () => Array.from(random(20), (x) => CHARS[x % 32]).join("").match(/.{4}/g)!.join("-");
/** After the #, so the browser doesn't send it to the server. */
export const linkAddress = (code: string) => `https://barnacle.here/live#${code}`;
/** Where the two meet to link, and the lock for that. Neither tells anything about the code. */
export const linkRoom = async (code: string) => hex((await digest(`barnacle live room ${code}`)).subarray(0, 16));
export const linkKey = async (code: string) => to64(await digest(`barnacle live key ${code}`));

const aes = (key: string, use: KeyUsage) => crypto.subtle.importKey("raw", from64(key), "AES-GCM", false, [use]);
/** `what` says who it's for ("pc>phone-id" or "phone-id>pc"), so nothing can be sent back as something else. */
export async function lockLive(key: string, what: string, value: unknown): Promise<string> {
  const iv = random(12), locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(what) }, await aes(key, "encrypt"), enc.encode(JSON.stringify(value))));
  const all = new Uint8Array(12 + locked.length);
  all.set(iv); all.set(locked, 12);
  return to64(all);
}
export async function unlockLive<T>(key: string, what: string, text: string): Promise<T> {
  const all = from64(text);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12), additionalData: enc.encode(what) }, await aes(key, "decrypt"), all.subarray(12)))) as T;
}

// ---------- What the phone shows ----------

export interface LiveRow { pirate: string; greedies: number; live: number; owed: number; note: string; state: "" | "paid" | "sending" | "failed" | "offline" }
export interface LiveWarning { id: number; pirate: string; reason: string; aboard: boolean; time: string; plank: string; canPlank: boolean }
export interface LiveView {
  pirate: string; ship: string; aboard: number; mode: "pillage" | "smh";
  /** The pillage as the Pillage tab has it. `minutes`: since when, so the phone counts by itself. */
  pillage: { since: number | null; ended: boolean; won: number; lost: number; battles: { enemy: string; result: string; kind: string; greedies: number }[]; now: string | null };
  rows: LiveRow[]; paying: boolean; warnings: LiveWarning[];
}
/** What a tap asks for. It never says a name or an amount of its own: only what the phone was showing. */
export type LiveTap = { do: "pay"; who: [pirate: string, owed: number][] } | { do: "stop" } | { do: "greedies" } | { do: "score" } | { do: "say"; text: string } | { do: "plank"; id: number };
export interface LiveDone { ok: boolean; text: string }

/** Curly quotes, dashes and accents, as a phone's keyboard writes them, in the letters the game's chat takes. */
export const plainChat = (text: string) => text.replace(/[‘’‚`´]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
export const MOST_SAID = 120;
/** Why it can't be said, or null. A slash first would make it another command. The native side checks the same. */
export function cantSay(text: string): string | null {
  if (!text) return "There's nothing to say yet.";
  if (text.length > MOST_SAID) return `That's too long: ${MOST_SAID} letters at most.`;
  if (text.startsWith("/")) return "It can't start with a slash.";
  return /^[\x20-\x7e]+$/.test(text) ? null : "The game's chat can't show some of those letters. Emoji don't work there.";
}

/** A tap is good for this long, by the PC's clock: one that got stuck on the way isn't done later. */
export const TAP_GOOD_MS = 12_000;
export interface Tapped { s: string; at: number; k: string; tap: LiveTap }
/** Whether a tap is one to do: from this run of Barnacle, new, and not from a while ago. `seen` remembers those done. */
export function freshTap(t: Tapped, session: string, now: number, seen: Map<string, number>): boolean {
  for (const [k, at] of seen) if (now - at > 5 * TAP_GOOD_MS) seen.delete(k);
  if (!t || t.s !== session || typeof t.at !== "number" || Math.abs(now - t.at) > TAP_GOOD_MS || typeof t.k !== "string" || seen.has(t.k)) return false;
  seen.set(t.k, now);
  return true;
}
/** Pays only what's owed right now: null when a name or an amount isn't what the PC has. */
export function stillOwed(asked: unknown, owed: { pirate: string; amount: number }[]): { pirate: string; amount: number }[] | null {
  if (!Array.isArray(asked) || !asked.length) return null;
  const rows = asked.map((a) => (Array.isArray(a) ? owed.find((o) => o.pirate === a[0] && o.amount === a[1]) : undefined));
  return rows.every((r) => !!r) && new Set(rows).size === rows.length ? (rows as { pirate: string; amount: number }[]) : null;
}
