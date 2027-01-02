// 1.7: Barnacle on your Discord profile, the way games show up ("Playing Barnacle"). This decides what it says;
// the native side (src-tauri/src/discord.rs) passes it to the Discord app on this PC.
// Never a pirate, ship, crew, flag or island name: only what you're doing and, if you choose, the ocean and the count.

/** How much to show: only "Playing Barnacle", also what you're doing, or also the ocean, counts and time. */
export type PresenceLevel = "name" | "doing" | "all";
export const presenceLevel = (v: string | null): PresenceLevel => (v === "doing" || v === "all" ? v : "name");

export interface PresenceNow {
  ocean: string | null;
  /** The pillage going on now, if any: when it began on the game's clock ("20:05:10"), battles won and lost. */
  pillage: { startedAt: string | null; won: number; lost: number } | null;
  /** The sea monster hunt going on now, if any: the segment or the break after it, and when that part ends (null if not known). */
  hunt: { startedAt: number | null; segment: number; onBreak: boolean; endsAt: number | null } | null;
  /** The Kraken Hunt going on now, if any: when its first entry began, when the one going on ends (null between entries), and how often the kraken was sunk. */
  kraken: { startedAt: number; endsAt: number | null; sunk: number } | null;
  /** The main window is on Shoppes: since when, and how many of yours are on this ocean. Never their names, money or stock. */
  shoppes: { since: number; count: number } | null;
  /** Blockades being played on your ocean, if any: when they began (0 if not known), and how many. */
  blockade: { start: number; count: number } | null;
}

export interface Activity {
  details: string | null;
  state: string | null;
  start: number | null; // seconds since 1970; Discord counts up from it
  end: number | null;   // the same, but Discord counts down to it; it then leaves out the start
  slot: "usual" | "blockade" | "kraken" | "shoppe"; // which Barney; the site picks the picture (the admin page's schedule)
  stamp: string;              // this PC's date and time, in the picture's address: a new one makes Discord look again
}

/** "2026-12-25-1405", to the last 5 minutes (the native side makes it hourly, except in betas). */
export function pictureStamp(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(Math.floor(d.getMinutes() / 5) * 5)}`;
}

/** A time from the game's log as a moment: the last time the clock showed it (yesterday's, just after midnight). */
export function lastTimeAt(time: string | null, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(time ?? "");
  if (!m) return null;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
  if (d.getTime() > now + 60_000) d.setDate(d.getDate() - 1);
  return d.getTime();
}

const battles = (n: number) => `${n} ${n === 1 ? "battle" : "battles"}`;
function battleText(won: number, lost: number): string | null {
  if (won && lost) return `${battles(won)} won, ${lost} lost`;
  if (won) return `${battles(won)} won`;
  return lost ? `${battles(lost)} lost` : null;
}

/** What to show on Discord now. A hunt or pillage you're on comes before shoppes, and those before a blockade that's only being watched. */
export function presenceFor(level: PresenceLevel, now: PresenceNow, at: number): Activity {
  const usual = { end: null, slot: "usual", stamp: pictureStamp(at) } as const;
  if (level === "name") return { details: null, state: null, start: null, ...usual };
  const all = level === "all";
  const on = all && now.ocean ? ` on ${now.ocean}` : "";
  const secs = (ms: number | null) => (all && ms ? Math.floor(ms / 1000) : null);
  // A countdown when the game has one, or else how long it's been going
  const timer = (startedAt: number | null, endsAt: number | null) => {
    const end = secs(endsAt);
    return { start: end === null ? secs(startedAt) : null, end };
  };
  if (now.kraken) {
    const { startedAt, endsAt, sunk } = now.kraken;
    const where = [now.ocean, endsAt === null ? "between entries" : null].filter(Boolean).join(", ");
    return { details: all && sunk ? `Kraken Hunt: ${sunk} sunk` : "Kraken Hunt", state: all && where ? where[0].toUpperCase() + where.slice(1) : null, ...timer(startedAt, endsAt), slot: "kraken", stamp: usual.stamp };
  }
  if (now.hunt) {
    const { startedAt, segment, onBreak, endsAt } = now.hunt;
    return { details: `SMH${on}`, state: all ? `${onBreak ? "Break after segment" : "Segment"} ${segment}` : null, ...usual, ...timer(startedAt, endsAt) };
  }
  if (now.pillage) {
    const p = now.pillage;
    return { details: `Pillaging${on}`, state: all ? battleText(p.won, p.lost) : null, start: secs(lastTimeAt(p.startedAt, at)), ...usual };
  }
  if (now.shoppes?.count) {
    const { since, count } = now.shoppes;
    return { details: all ? `Minding ${count} ${count === 1 ? "shoppe" : "shoppes"}` : "Minding shoppes", state: all ? now.ocean : null, start: secs(since), ...usual, slot: "shoppe" };
  }
  if (now.blockade) {
    const many = now.blockade.count > 1;
    return { details: many ? "Watching blockades" : "Watching a blockade", state: all ? now.ocean : null, start: secs(now.blockade.start), ...usual, slot: "blockade" };
  }
  return { details: null, state: null, start: null, ...usual };
}
