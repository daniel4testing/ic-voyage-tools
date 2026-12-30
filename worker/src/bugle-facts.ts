// 1.8: the check on what the app sends for an issue of The Barnacle Bugle (bugle.ts): facts in, never sentences.
import { JOKES } from "./bugle-jokes";
import type { ExpeditionKind, Facts } from "./bugle-press";
import { isOcean, normalizePirateName } from "./names";

const KINGS = ["Azarbad the Great", "Barnabas the Pale", "Vargas the Mad", "Admiral Finius", "Brynhild Skullsplitter", "Gretchen Goldfang", "Madam Yu Jian", "The Widow Queen"];
export const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown, most: number): unknown[] => (Array.isArray(v) ? v.slice(0, most) : []);
const num = (v: unknown, most: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.round(v))) : 0);
const maybeNum = (v: unknown, most: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? num(v, most) : null);
/** A ship's or a place's name: words, so nothing that works as a web address. */
export function words(v: unknown, most = 40): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length <= most && /^[\p{L}][\p{L} '&-]*$/u.test(s) ? s : null;
}

/** Only what the Bugle prints, in the sizes a real run can have. Null: not a run. `unnamed`: "ocean/pirate" of who never wants to be named. */
export function cleanFacts(sent: unknown, unnamed: ReadonlySet<string>, now: number): Facts | null {
  const x = obj(sent), ocean = String(x.ocean ?? ""), captain = normalizePirateName(String(x.captain ?? "")), day = String(x.day ?? "");
  if (!isOcean(ocean) || !captain || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  const at = Date.parse(`${day}T12:00:00Z`);
  if (!Number.isFinite(at) || Math.abs(at / 1000 - now) > 3 * 86_400) return null;
  const pirate = (v: unknown): string | null => { const n = normalizePirateName(String(v ?? "")); return n && (unnamed.has(`${ocean}/${n}`.toLowerCase()) ? "" : n); };
  const pirates = (v: unknown) => { const all = list(v, 200).map(pirate).filter((n): n is string => n !== null); return [...new Set(all.filter(Boolean)), ...all.filter((n) => !n)]; };
  const seen = (v: unknown) => pirates(v).filter(Boolean);
  const counts = (v: unknown, most: number) => { const out: Record<string, number> = {}; for (const [k, n] of Object.entries(obj(v)).slice(0, 200)) { const p = pirate(k), c = num(n, most); if (p !== null && c) out[p] = (out[p] ?? 0) + c; } return out; };
  const crew = pirates(x.crew); if (!crew.includes(captain) && !unnamed.has(`${ocean}/${captain}`.toLowerCase())) crew.unshift(captain);
  const reg = obj(x.regular), regular = pirate(reg.name);
  const base = {
    ocean, captain, ship: words(x.ship), day, hour: num(x.hour, 23), minutes: maybeNum(x.minutes, 5_000), crew, stayed: seen(x.stayed).filter((n) => crew.includes(n)), fresh: seen(x.fresh).filter((n) => n !== captain && crew.includes(n)),
    regular: regular && crew.includes(regular) && num(reg.trips, 1000) >= 10 ? { name: regular, trips: num(reg.trips, 1000) } : null, sunk: x.sunk === true,
  };
  if (x.kind === "pillage") {
    const battles = list(x.battles, 100).map(obj).map((b) => ({ name: words(b.name) ?? "Mystery Ship", type: words(b.type, 24)?.toLowerCase() ?? null, win: b.win === true, poe: maybeNum(b.poe, 1_000_000), greedies: counts(b.greedies, 100) }));
    if (!battles.length) return null;
    const ex = list(x.ex, 12).map(obj).filter((e) => Object.hasOwn(JOKES.exp, String(e.kind))).map((e) => ({ kind: String(e.kind) as ExpeditionKind, king: KINGS.find((k) => k === e.king) ?? null, won: e.won === true, after: num(e.after, battles.length) }));
    return { ...base, kind: "pillage", battles, ex, rumOut: x.rumOut === true };
  }
  if (x.kind === "kraken") {
    const entries = list(x.entries, 40).map(obj).map((e) => ({ ink: num(e.ink, 1000), eggs: num(e.eggs, 1000), pods: num(e.pods, 1000), other: num(e.other, 1000), bombs: num(e.bombs, 500) }));
    return entries.length ? { ...base, kind: "kraken", entries, by: counts(x.by, 1000), lost: x.lost === true } : null;
  }
  if (x.kind === "atlantis") {
    const b = obj(x.boxes), boxes = { sunken: num(b.sunken, 100_000), ancient: num(b.ancient, 100_000), ante: num(b.ante, 100_000) };
    return { ...base, kind: "atlantis", place: words(x.place, 60), segments: num(x.segments, 200), citadels: num(x.citadels, 50), boxes: boxes.sunken + boxes.ancient + boxes.ante ? boxes : null };
  }
  return null;
}
