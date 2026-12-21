// 1.7: Barnacle on your Discord profile, the way games show up ("Playing Barnacle"). This decides what it says;
// the native side (src-tauri/src/discord.rs) passes it to the Discord app on this PC.
// Never a pirate, ship, crew, flag or island name: only what you're doing and, if you choose, the ocean and the count.

/** How much to show: only "Playing Barnacle", also what you're doing, or also the ocean, battles and time. */
export type PresenceLevel = "name" | "doing" | "all";
export const presenceLevel = (v: string | null): PresenceLevel => (v === "doing" || v === "all" ? v : "name");

export interface PresenceNow {
  ocean: string | null;
  /** The pillage going on now, if any: when it began on the game's clock ("20:05:10"), battles won and lost. */
  pillage: { startedAt: string | null; won: number; lost: number } | null;
  /** The sea monster hunt going on now, if any. */
  hunt: { startedAt: number | null; segment: number } | null;
  /** Blockades being played on your ocean, if any: when they began (0 if not known), and how many. */
  blockade: { start: number; count: number } | null;
  santa: boolean;
}

export interface Activity {
  details: string | null;
  state: string | null;
  start: number | null; // seconds since 1970; Discord counts up from it
  picture: "calm" | "santa" | "cannon";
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

/** What to show on Discord now. A hunt or pillage you're on comes before a blockade that's only being watched. */
export function presenceFor(level: PresenceLevel, now: PresenceNow, at: number): Activity {
  const calm = now.santa ? "santa" : "calm";
  if (level === "name") return { details: null, state: null, start: null, picture: calm };
  const all = level === "all";
  const on = all && now.ocean ? ` on ${now.ocean}` : "";
  const secs = (ms: number | null) => (all && ms ? Math.floor(ms / 1000) : null);
  if (now.hunt) {
    return { details: `SMH${on}`, state: all ? `Segment ${now.hunt.segment}` : null, start: secs(now.hunt.startedAt), picture: calm };
  }
  if (now.pillage) {
    const p = now.pillage;
    return { details: `Pillaging${on}`, state: all ? battleText(p.won, p.lost) : null, start: secs(lastTimeAt(p.startedAt, at)), picture: calm };
  }
  if (now.blockade) {
    const many = now.blockade.count > 1;
    return { details: many ? "Watching blockades" : "Watching a blockade", state: all ? now.ocean : null, start: secs(now.blockade.start), picture: "cannon" };
  }
  return { details: null, state: null, start: null, picture: calm };
}
