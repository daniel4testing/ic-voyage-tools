// 1.6.5: blockade warnings. The game's own public list of an ocean's blockades
// (https://<ocean>.puzzlepirates.com/yoweb/blockade/json.wm, read by the native side), turned into a warning
// 35 minutes before each blockade starts: 5 minutes before jobbing opens (30 minutes before the start).
// Blockades that start together share one card. Event blockades are left out. Design: docs/design/blockade-card.md.

/** The oceans with blockades (Obsidian isn't active). */
export const BLOCKADE_OCEANS = ["Emerald", "Meridian", "Cerulean"] as const;
export const hasBlockades = (ocean: string | null): boolean => !!ocean && (BLOCKADE_OCEANS as readonly string[]).includes(ocean);

export const JOBBING_LEAD_MS = 30 * 60_000; // jobbing opens 30 minutes before the start
export const WARN_LEAD_MS = 35 * 60_000;    // the warning: 5 minutes before that

export interface Blockade {
  id: number;
  island: string;
  start: number;          // the first round's start, ms
  attacker: string;       // a flag's name, or "Brigand King"
  defender: string;
  attackerKing: boolean;  // the Brigand King's fleet, on either side
  defenderKing: boolean;
}

interface RawTeam { name?: unknown; role?: unknown }
interface RawBlockade { blockadeId?: unknown; island?: unknown; event?: unknown; state?: unknown; roundTime?: unknown; teams?: unknown }

const KING = "Brigand King";

/** The upcoming, non-event blockades in the game's JSON. Anything unexpected is skipped, never thrown. */
export function parseBlockades(json: string): Blockade[] {
  let data: { blockades?: unknown };
  try { data = JSON.parse(json); } catch { return []; }
  const list = Array.isArray(data?.blockades) ? (data.blockades as RawBlockade[]) : [];
  const out: Blockade[] = [];
  for (const b of list) {
    if (!b || b.event === true || b.state !== "pending") continue;
    const start = Number(b.roundTime);
    if (!Number.isFinite(start) || start <= 0 || typeof b.island !== "string") continue;
    const teams = Array.isArray(b.teams) ? (b.teams as RawTeam[]) : [];
    const side = (want: "attacker" | "defender") => {
      const t = teams.find((x) => x.role === want) ?? (teams.find((x) => x.role === "brigand_king")
        && !teams.some((x) => x.role === want) ? teams.find((x) => x.role === "brigand_king") : undefined);
      if (!t) return null;
      return t.role === "brigand_king" ? { name: KING, king: true } : { name: String(t.name ?? "?"), king: false };
    };
    const att = side("attacker"), def = side("defender");
    if (!att || !def) continue;
    out.push({ id: Number(b.blockadeId) || 0, island: b.island, start, attacker: att.name, defender: def.name, attackerKing: att.king, defenderKing: def.king });
  }
  return out.sort((a, b) => a.start - b.start || a.island.localeCompare(b.island));
}

export interface BlockadeGroup { key: string; start: number; blockades: Blockade[] }

/** The blockades to warn about now: from 35 minutes before their start until it, one group per start time. */
export function dueGroups(list: Blockade[], ocean: string, now: number, closed: Set<string>): BlockadeGroup[] {
  const groups = new Map<number, Blockade[]>();
  for (const b of list) if (now >= b.start - WARN_LEAD_MS && now < b.start) groups.set(b.start, [...(groups.get(b.start) ?? []), b]);
  return [...groups].map(([start, blockades]) => ({ key: `${ocean}:${start}`, start, blockades }))
    .filter((g) => !closed.has(g.key)).sort((a, b) => a.start - b.start);
}

/** When to read the list again: every 20 minutes on Fridays around the declarations, otherwise every 2 hours. */
export function nextCheckIn(now: number): number {
  const d = new Date(now);
  const friday = d.getUTCDay() === 5 && d.getUTCHours() >= 18;
  return friday ? 20 * 60_000 : 2 * 60 * 60_000;
}

/** The card's headline. */
export function headline(g: BlockadeGroup, now: number): string {
  const n = g.blockades.length;
  const what = n === 1 ? "Blockade" : `${n} blockades`;
  const toJobs = g.start - JOBBING_LEAD_MS - now;
  if (toJobs > 0) {
    const m = Math.max(1, Math.ceil(toJobs / 60_000));
    return `${what}: jobbing opens in ${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  const m = Math.max(1, Math.ceil((g.start - now) / 60_000));
  return `${what}: jobbing is open, ${n === 1 ? "it starts" : "they start"} in ${m} ${m === 1 ? "minute" : "minutes"}`;
}

/** A time of day in game time (Pacific), as the game shows it: "14:30". */
export function gameClock(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
}

/** One line per blockade, for a Discord DM: "Kasidim Island: Just Good Business vs United Armada" (attacker first). */
export const dmLine = (b: Blockade) => `${b.island}: ${b.attacker} vs ${b.defender}`;
