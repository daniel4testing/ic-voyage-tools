// Hand-off: one pirate passes a pillage (battles, greedies, crew status, who's been paid, pay rules
// and the Crew tab's list) to the pirate taking over, as a code. The Worker keeps it for 24 hours
// and gives back a short one (BRN-XXXX-XXXX) to send. No chat.
import { parseRules, type PayRules, type Pillage } from "./pillage";
import type { CrewSnapshot } from "./crew";

export interface Handoff {
  v: 1;
  from: string; // the officer handing over (their pirate)
  at: number; // when the code was made
  pillage: Pillage;
  paid: Record<string, number>;
  rules: PayRules | null; // null: the code's pay rules weren't sensible (or used the old pot mode), so they're ignored
  crew?: CrewSnapshot; // the Crew tab's list (from 1.6.5); codes from older apps don't have it
}

/** Most greedy hits one pirate can have in one battle for a code to be believed (security audit M2). */
export const MAX_GREEDIES_PER_BATTLE = 99;

const PREFIX = "IVT1-";
const NAME = /^[A-Z][a-z]{1,18}(-(East|West))?$/; // a pirate's name
const RESULTS = new Set(["ongoing", "checking", "won", "lost", "fled", "unknown"]);

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** What the short code stands for: "IVT1-" and the hand-off, compressed. */
export async function makeHandoffCode(h: Omit<Handoff, "v">): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, ...h }));
  return PREFIX + b64url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Reads a pasted code, checking every part. Throws a plain-language error if it isn't right. */
export async function readHandoffCode(code: string): Promise<Handoff> {
  const text = code.trim().replace(/\s+/g, "");
  if (!text.startsWith(PREFIX)) throw new Error("That isn't a hand-off code (they look like BRN-K7Q2-M9XD).");
  if (text.length > 60_000) throw new Error("That code is too long.");
  let h: Handoff;
  try {
    const bytes = await pipe(fromB64url(text.slice(PREFIX.length)), new DecompressionStream("deflate-raw"));
    if (bytes.length > 400_000) throw new Error("too big");
    h = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("That code is damaged or incomplete. Ask for it again and copy all of it.");
  }
  const bad = () => new Error("That code doesn't contain a valid pillage.");
  if (h?.v !== 1 || typeof h.from !== "string" || typeof h.at !== "number") throw bad();
  const p = h.pillage;
  if (!p || !Array.isArray(p.battles) || p.battles.length > 300 || typeof p.crew !== "object" || p.crew === null) throw bad();
  const count = (n: unknown) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_GREEDIES_PER_BATTLE;
  for (const b of p.battles) {
    if (typeof b?.id !== "number" || typeof b.enemy !== "string" || b.enemy.length > 60 || !RESULTS.has(b.result)) throw bad();
    if (typeof b.greedies !== "object" || b.greedies === null) throw bad();
    for (const [name, n] of Object.entries(b.greedies)) if (!NAME.test(name) || !count(n)) throw bad();
  }
  for (const [name, st] of Object.entries(p.crew)) if (!NAME.test(name) || !["aboard", "left", "planked"].includes(st as string)) throw bad();
  if (typeof h.paid !== "object" || h.paid === null) throw bad();
  for (const [name, n] of Object.entries(h.paid)) if (!NAME.test(name) || typeof n !== "number" || n < 0 || n > 1e9) throw bad();
  if (typeof h.rules !== "object" || h.rules === null) throw bad();
  // Pay rules are checked field by field; rules that don't make sense are dropped, not trusted
  h.rules = parseRules(h.rules);
  if (h.crew !== undefined) {
    const c = h.crew;
    const time = (t: unknown) => typeof t === "string" && /^\d\d:\d\d(:\d\d)?$/.test(t);
    if (typeof c !== "object" || c === null || typeof c.members !== "object" || c.members === null || !Array.isArray(c.jobbers)) throw bad();
    if (c.vessel !== undefined && (typeof c.vessel !== "string" || c.vessel.length > 40)) throw bad();
    const members = Object.entries(c.members);
    if (members.length > 300 || c.jobbers.length > 300) throw bad();
    for (const [name, m] of members) {
      if (!NAME.test(name) || typeof m !== "object" || m === null || !["crew", "jobber"].includes(m.role) || !["aboard", "left", "planked"].includes(m.status) || !time(m.since)) throw bad();
    }
    for (const j of c.jobbers) if (typeof j !== "string" || !NAME.test(j)) throw bad();
    // only the checked fields are kept
    h.crew = { ...(c.vessel ? { vessel: c.vessel } : {}), jobbers: [...c.jobbers],
      members: Object.fromEntries(members.map(([n, m]) => [n, { role: m.role, status: m.status, since: m.since }])) };
  }
  h.from = h.from.slice(0, 40);
  return h;
}

/** "Pillage since 19:05: 4 battles, 23 greedies, 2 pirates paid" */
export function describeHandoff(h: Handoff): string {
  const greedies = h.pillage.battles.reduce((s, b) => s + Object.values(b.greedies).reduce((a, n) => a + n, 0), 0);
  const paidCount = Object.keys(h.paid).length;
  const battles = h.pillage.battles.length;
  const since = h.pillage.startedAt ? `since ${h.pillage.startedAt.slice(0, 5)}` : "";
  const onList = h.crew ? Object.keys(h.crew.members).length : 0;
  return `${h.from}'s pillage ${since}: ${battles} ${battles === 1 ? "battle" : "battles"}, ${greedies} ${greedies === 1 ? "greedy" : "greedies"}, ${paidCount} ${paidCount === 1 ? "pirate" : "pirates"} already paid${onList ? `, ${onList} ${onList === 1 ? "pirate" : "pirates"} on the crew list` : ""}${h.pillage.ended ? " (the booty has been divided)" : ""}.`.replace("  ", " ");
}

/** Payments made by either officer: the larger amount per pirate (nobody is paid twice). */
export function mergePaid(mine: Record<string, number>, theirs: Record<string, number>): Record<string, number> {
  const out = { ...mine };
  for (const [p, n] of Object.entries(theirs)) out[p] = Math.max(out[p] ?? 0, n);
  return out;
}
