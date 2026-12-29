// Sea monster hunt (SMH) segments. A segment is 10:30 on the game's counter; then the duty report
// (~14 s) and a 1:00 break, about 1:14 in all (measured across 145 segments in real logs). Purser
// Pete sometimes appears right at the segment end and holds the break for ~16 s more.
import { chunk } from "./pillage";

export const SEGMENT_MS = 630_000;
export const REPORT_MS = 14_000; // duty report before the break counter starts
// The game writes its treasure line when the duty report ends: about 14 s after its counter reaches
// 0, and the 1:00 break counter starts right then (measured live, Dec 14 2026: the app ran 13–15 s
// late every break when it counted the report after the line, issue #18). So a segment end seen from
// that line is placed REPORT_MS before it.
export const BREAK_MS = 60_000; // the break counter
/** How close a log line must be to the expected segment end to snap the clock to it. */
export const SNAP_MS = 25_000;

export interface HuntClock {
  segment: number; // the segment playing now (or the one that just ended, during a break)
  segEndAt: number; // when the current segment ends
  breakEndAt: number | null; // set while on the duty report or break
  lastEndAt: number | null;
  peteSince: number | null;
}

/** Synced from the game's counter while a segment is running. */
export const syncSegment = (now: number, leftMs: number, segment = 1): HuntClock =>
  ({ segment, segEndAt: now + leftMs, breakEndAt: null, lastEndAt: null, peteSince: null });

/** Synced from the game's counter during the break (the break counter, 1:00 at most). */
export const syncBreak = (now: number, leftMs: number, segment = 1): HuntClock => {
  const breakEndAt = now + leftMs;
  return { segment, segEndAt: breakEndAt + SEGMENT_MS, breakEndAt, lastEndAt: breakEndAt - BREAK_MS - REPORT_MS, peteSince: null };
};

function endSegment(c: HuntClock, at: number): HuntClock {
  const breakEndAt = at + REPORT_MS + BREAK_MS;
  return { ...c, lastEndAt: at, breakEndAt, segEndAt: breakEndAt + SEGMENT_MS };
}

/** Moves the clock on. `ended` is the segment number that just ended, if one did. */
export function tick(c: HuntClock, now: number): { clock: HuntClock; ended?: number } {
  if (c.peteSince !== null) return { clock: c }; // paused while Pete checks
  if (c.breakEndAt === null && now >= c.segEndAt) return { clock: endSegment(c, c.segEndAt), ended: c.segment };
  if (c.breakEndAt !== null && now >= c.breakEndAt) return { clock: { ...c, breakEndAt: null, segment: c.segment + 1 } };
  return { clock: c };
}

/**
 * A line the game writes at the segment end (the treasure payout or Pete starting) was seen at
 * `at`. If it's close to where we expect the end, line the clock up with the game exactly.
 */
/** Segment ends always come 10–13 minutes after the previous one (11:44 normally, 12:00 with Pete). */
const CYCLE_MIN_MS = 600_000;
const CYCLE_MAX_MS = 780_000;

export function snapToEnd(c: HuntClock, at: number): { clock: HuntClock; ended?: number } {
  const sinceLast = c.lastEndAt === null ? null : at - c.lastEndAt;
  if (c.breakEndAt === null) {
    // Segment running: end it now if the line is close to the expected end, or a full cycle
    // after the previous end (the clock had drifted). Mid-segment payouts match neither.
    const close = Math.abs(c.segEndAt - at) <= SNAP_MS;
    const aCycleLater = sinceLast !== null && sinceLast >= CYCLE_MIN_MS && sinceLast <= CYCLE_MAX_MS;
    if (close || aCycleLater) return { clock: endSegment(c, at), ended: c.segment };
    return { clock: c };
  }
  // On the duty report or break already: the game's end came a little later than predicted.
  if (c.lastEndAt !== null && sinceLast !== null && Math.abs(sinceLast) <= REPORT_MS + BREAK_MS) {
    const d = at - c.lastEndAt;
    return { clock: { ...c, lastEndAt: at, breakEndAt: c.breakEndAt + d, segEndAt: c.segEndAt + d } };
  }
  return { clock: c };
}

/**
 * The time written on a log line ("20:17:46") as a timestamp, so the clock lines up with when the
 * game wrote the line, not when the app got round to reading it (Windows slows down the timers of
 * windows that aren't in front, which made the break run up to ~20 s late). Falls back to `now`
 * if the line's time isn't within `maxSkewMs` of now (handles midnight either way).
 */
export function lineTime(time: string, now: number, maxSkewMs = 5 * 60_000): number {
  const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time);
  if (!m) return now;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
  const t = d.getTime();
  for (const c of [t, t - 86_400_000, t + 86_400_000]) if (Math.abs(now - c) <= maxSkewMs) return c;
  return now;
}

/**
 * "Segment started now": the officer saw the game's next segment begin. During the duty report or
 * break that's the next segment; while the app thinks a segment is running, it's that one.
 */
export function startedNow(c: HuntClock, now: number): HuntClock {
  const segment = c.breakEndAt === null && c.peteSince === null ? c.segment : c.segment + 1;
  return { segment, segEndAt: now + SEGMENT_MS, breakEndAt: null, lastEndAt: c.lastEndAt, peteSince: null };
}

/**
 * Is a Purser Pete line the one that comes with a segment end? Real logs: at a segment end Pete
 * appears 3 s before to 4 s after the treasure line; Pete also turns up in the middle of a break
 * (10 to 60 s after the end), and those don't move the game's clock at all.
 */
export function peteAtSegmentEnd(c: HuntClock, at: number): boolean {
  const ref = c.breakEndAt === null ? c.segEndAt : c.lastEndAt;
  if (ref === null) return false;
  const off = at - ref;
  // The segment end now sits at the game's counter 0, about REPORT_MS before the lines that follow it (#18)
  return off >= -25_000 && off <= REPORT_MS + 8_000;
}

export const peteStart = (c: HuntClock, at: number): HuntClock => (c.peteSince === null ? { ...c, peteSince: at } : c);

/**
 * "Manifest checked." The 1:00 break starts right then (no duty report after Pete). The next segment
 * end stays where the logs put it: about 12:00 after the end before Pete, against 11:44 without.
 */
export function peteEnd(c: HuntClock, at: number): HuntClock {
  if (c.peteSince === null) return c;
  const d = Math.max(0, at - c.peteSince);
  return { ...c, peteSince: null, breakEndAt: c.breakEndAt === null ? null : at + BREAK_MS, segEndAt: c.segEndAt + d };
}

export type HuntPhase = "segment" | "report" | "break" | "pete";
export function huntView(c: HuntClock, now: number): { phase: HuntPhase; leftMs: number; segment: number } {
  if (c.peteSince !== null) return { phase: "pete", leftMs: 0, segment: c.segment };
  if (c.breakEndAt === null) return { phase: "segment", leftMs: Math.max(0, c.segEndAt - now), segment: c.segment };
  const left = c.breakEndAt - now;
  return left > BREAK_MS ? { phase: "report", leftMs: left - BREAK_MS, segment: c.segment } : { phase: "break", leftMs: Math.max(0, left), segment: c.segment };
}

/** "5:12" → 312000 ms; also "5.12", "512", "0:40". */
export function parseCounter(text: string): number | null {
  const t = text.trim().replace(".", ":");
  // "40" or ":40" = 40 seconds; "512" = 5:12; "5:12" and "5.12" as written.
  const secs = /^:?(\d{1,2})$/.exec(t);
  if (secs) return Number(secs[1]) < 60 ? Number(secs[1]) * 1000 : null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m) return null;
  const s = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && s <= 630 ? s * 1000 : null;
}

export const mmss = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// ---------- Gunner pay rules ----------

/**
 * For your Discord profile: the segment, whether it's on the break after it (the duty report and Pete included), and
 * when this part ends, on the clock moved on to now. Null when that moment has passed: Pete is still checking.
 */
export function huntPart(c: HuntClock, now: number): { segment: number; onBreak: boolean; endsAt: number | null } {
  const { clock } = tick(c, now);
  const end = clock.breakEndAt ?? clock.segEndAt;
  return { segment: clock.segment, onBreak: clock.breakEndAt !== null || clock.peteSince !== null, endsAt: end > now ? end : null };
}

/** Per segment: each ticked gunner is paid at every break. Fixed: one amount each when the hunt ends. */
export type GunnerPayMode = "segment" | "fixed";
export const GUNNER_DEFAULTS = { segment: 5_000, fixed: 50_000, minSegments: 1 };
/** Soft caps like the greedy pay rules; "Allow higher pay" (the same switch) raises them. */
export const GUNNER_LIMITS = { normal: { segment: 20_000, fixed: 200_000 }, higher: { segment: 50_000, fixed: 1_000_000 } };
export const gunnerLimits = (allowHigher: boolean) => (allowHigher ? GUNNER_LIMITS.higher : GUNNER_LIMITS.normal);

/** A typed amount: whole PoE, at least 1, at most the limit. Null when it isn't a number. */
export function gunnerAmount(text: string | number, mode: GunnerPayMode, allowHigher: boolean): { value: number; clamped: boolean } | null {
  const n = Math.floor(Number(String(text).replace(/[,\s]/g, "")));
  if (!Number.isFinite(n) || n < 1) return null;
  const max = gunnerLimits(allowHigher)[mode];
  return n > max ? { value: max, clamped: true } : { value: n, clamped: false };
}

/** How many segments each pirate was ticked as a gunner for, most first. */
export function segmentsGunned(log: { gunners?: string[]; skipped?: boolean }[]): { pirate: string; segments: number }[] {
  const count = new Map<string, { pirate: string; segments: number }>();
  for (const l of log) for (const k of new Set((l.gunners ?? []).map((g) => g.toLowerCase()))) {
    const g = l.gunners!.find((x) => x.toLowerCase() === k)!;
    const c = count.get(k) ?? { pirate: g, segments: 0 };
    c.segments++;
    count.set(k, c);
  }
  return [...count.values()].sort((a, b) => b.segments - a.segments || a.pirate.localeCompare(b.pirate));
}

/** Fixed pay: who gunned at least `min` segments gets it; the rest are listed as not paid. */
export function fixedPayout(log: { gunners?: string[] }[], min: number) {
  const all = segmentsGunned(log);
  const need = Math.max(1, Math.floor(min) || 1);
  return { paid: all.filter((g) => g.segments >= need), short: all.filter((g) => g.segments < need), min: need };
}

// ---------- Paying by hand and the pay report (1.6.0) ----------

/** The command to pay a gunner by hand, exactly as the app types it (no thousands commas). */
export const payCommand = (pirate: string, amount: number) => `/pay ${pirate} ${Math.round(amount)}`;

type PaidLog = { amount: number; results: { pirate: string; ok: boolean }[]; skipped?: boolean };
/** What each gunner has been paid this hunt (confirmed payments only, by the app or by hand), most first. */
export function huntPaid(log: PaidLog[], bonus?: { amount: number; results: { pirate: string; ok: boolean }[] } | null) {
  const by = new Map<string, { pirate: string; total: number; segments: number }>();
  const add = (pirate: string, amount: number, segment: boolean) => {
    const k = pirate.toLowerCase();
    const row = by.get(k) ?? { pirate, total: 0, segments: 0 };
    row.total += amount;
    if (segment) row.segments++;
    by.set(k, row);
  };
  for (const l of log) for (const r of l.results) if (r.ok) add(r.pirate, l.amount, true);
  if (bonus) for (const r of bonus.results) if (r.ok) add(r.pirate, bonus.amount, false);
  const rows = [...by.values()].sort((a, b) => b.total - a.total || a.pirate.localeCompare(b.pirate));
  return { rows, total: rows.reduce((s, r) => s + r.total, 0), segments: log.length };
}

/** The report for vessel chat: "Gunner pay so far (6 segments): Nornirishh 30,000, …, total 65,000 PoE". */
export function huntReportLines(paid: ReturnType<typeof huntPaid>, over: boolean, max = 120): string[] {
  const seg = `${paid.segments} ${paid.segments === 1 ? "segment" : "segments"}`;
  const label = `Gunner pay ${over ? "this hunt" : "so far"} (${seg})`;
  if (!paid.rows.length) return [`${label}: nobody paid yet`];
  const n = (x: number) => x.toLocaleString("en-US");
  return chunk(label, [...paid.rows.map((r) => `${r.pirate} ${n(r.total)}`), `total ${n(paid.total)} PoE`], max);
}
