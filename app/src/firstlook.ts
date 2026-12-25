// The first thing a new person sees from their own chat log (1.8): their last pillage, right after the log is found.
// It only reads what's already in the file, shows it, and keeps nothing.
import { parseLine } from "./logparse";
import { splitLines } from "./matcher";
import { PillageTracker, type Pillage } from "./pillage";

export interface FirstLook {
  /** Chat lines read ("[21:04:12] …"). */
  lines: number;
  /** The day the last line was written, "2026-12-22", when the log says. */
  lastDay: string | null;
  pillage: { day: string | null; vessel: string | null; battles: number; won: number; lost: number; greedies: number; top: { pirate: string; greedies: number }[] } | null;
}

/** How much of the log's end is read: weeks of play for most people, and quick to go through. */
export const FIRST_LOOK_BYTES = 4 * 1024 * 1024;

export function firstLook(text: string): FirstLook {
  const tracker = new PillageTracker();
  let day: string | null = null;
  let lines = 0;
  let hunting = false; // on a sea monster hunt: its fights aren't a pillage's
  let last: Pillage | null = null;
  let lastDay: string | null = null;
  for (const line of splitLines(text)) {
    const date = /^={4,} (\d{4})\/(\d{1,2})\/(\d{1,2}) ={4,}$/.exec(line);
    if (date) day = `${date[1]}-${date[2].padStart(2, "0")}-${date[3].padStart(2, "0")}`;
    else if (/^\[\d\d:\d\d:\d\d\] /.test(line)) lines++;
    const event = parseLine(line);
    if (event?.kind === "huntStart") hunting = true;
    else if (event?.kind === "pillageStart" || event?.kind === "voyageChange" || event?.kind === "goingAboard") hunting = false;
    if (hunting && (event?.kind === "battleStart" || event?.kind === "melee" || event?.kind === "greedy")) continue;
    tracker.line(event);
    if (tracker.pillage.battles.length && tracker.pillage !== last) { last = tracker.pillage; lastDay = day; }
  }
  if (!last) return { lines, lastDay: day, pillage: null };
  const greedies: Record<string, number> = {};
  for (const b of last.battles) for (const [pirate, n] of Object.entries(b.greedies)) greedies[pirate] = (greedies[pirate] ?? 0) + n;
  const top = Object.entries(greedies).map(([pirate, n]) => ({ pirate, greedies: n }))
    .sort((a, b) => b.greedies - a.greedies || a.pirate.localeCompare(b.pirate));
  return {
    lines, lastDay: day,
    pillage: {
      day: lastDay, vessel: last.vessel ?? null, battles: last.battles.length,
      won: last.battles.filter((b) => b.result === "won").length,
      lost: last.battles.filter((b) => b.result === "lost" || b.result === "sunk").length,
      greedies: top.reduce((sum, t) => sum + t.greedies, 0), top: top.slice(0, 3),
    },
  };
}

// ---------- "Is this you?" ----------

const OCEANS = ["Cerulean", "Emerald", "Meridian", "Obsidian"];

export interface FoundLog { path: string; place: string; modified_ms: number }
export interface Candidate extends FoundLog { pirate: string; ocean: string }

/** "Pengybr_emerald_peng" → Pengybr on Emerald. The game names every chat log this way. */
export function whoseLog(path: string): { pirate: string; ocean: string } | null {
  const m = /^([A-Za-z]+)(-(?:East|West))?_([A-Za-z]+)_/i.exec(path.split(/[\\/]/).pop() ?? "");
  const ocean = OCEANS.find((o) => o.toLowerCase() === m?.[3].toLowerCase());
  if (!m || !ocean) return null;
  const capital = (word: string) => word[0].toUpperCase() + word.slice(1).toLowerCase();
  return { pirate: capital(m[1]) + (m[2] ? `-${capital(m[2].slice(1))}` : ""), ocean };
}

/** One entry for each pirate, with their newest log (the list comes newest first). */
export function candidates(found: FoundLog[]): Candidate[] {
  const out: Candidate[] = [];
  for (const f of found) {
    const who = whoseLog(f.path);
    if (who && !out.some((c) => c.pirate === who.pirate && c.ocean === who.ocean)) out.push({ ...f, ...who });
  }
  return out;
}

/** "today", "yesterday" or "Dec 22". */
export function dayText(day: Date, now = new Date()): string {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(day)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return day.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(day.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
/** The same for a day from the log, "2026-12-22". */
export const logDayText = (day: string, now = new Date()) => dayText(new Date(`${day}T12:00:00`), now);
