// 1.6.5: blockade warnings. The game's own public list of an ocean's blockades
// (https://<ocean>.puzzlepirates.com/yoweb/blockade/json.wm, read by the native side), turned into a warning
// 35 minutes before each blockade starts: 5 minutes before jobbing opens (30 minutes before the start).
// Blockades that start together share one card, which stays up with the rounds and score until they are over.
// Event blockades are left out. Design: docs/design/blockade-card.md.

/** The oceans with blockades (Obsidian isn't active). */
export const BLOCKADE_OCEANS = ["Emerald", "Meridian", "Cerulean"] as const;
export const hasBlockades = (ocean: string | null): boolean => !!ocean && (BLOCKADE_OCEANS as readonly string[]).includes(ocean);

export const JOBBING_LEAD_MS = 30 * 60_000; // jobbing opens 30 minutes before the start
export const WARN_LEAD_MS = 35 * 60_000;    // the warning: 5 minutes before that

/** "pending": before the first round; "round": a round being played; "break": between rounds; "over": finished. */
export type BlockadePhase = "pending" | "round" | "break" | "over";

export interface Blockade {
  id: number;
  island: string;
  start: number;          // the first round's start, ms (0 when the app first saw it already live and doesn't know)
  attacker: string;       // a flag's name, or "Brigand King"
  defender: string;
  attackerKing: boolean;  // the Brigand King's fleet, on either side
  defenderKing: boolean;
  phase: BlockadePhase;
  round: number;          // the round being played (1, 2, 3), or the last one played; 0 before the start
  next: number;           // the game's roundTime: the first round's start before, this round's start during one,
                          // the next round's start during a break
  attackerRounds: number; // rounds won
  defenderRounds: number;
  attackerPoints: number; // this round's points
  defenderPoints: number;
}

interface RawTeam { teamId?: unknown; name?: unknown; role?: unknown; roundsWon?: unknown; points?: unknown }
interface RawBlockade { blockadeId?: unknown; island?: unknown; event?: unknown; state?: unknown; round?: unknown; roundStarted?: unknown; roundTime?: unknown; winner?: unknown; teams?: unknown }

const KING = "Brigand King";
const FINISHED = new Set(["completed", "complete", "finished", "ended", "over", "cancelled", "canceled"]);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * The non-event blockades in the game's JSON that are coming up, being played, or just finished.
 * `starts` remembers each blockade's first-round start (by id) from before it began, because during a blockade
 * the game's roundTime is the next round's start. Anything unexpected is skipped, never thrown.
 */
export function parseBlockades(json: string, starts: Map<number, number> = new Map()): Blockade[] {
  let data: { blockades?: unknown };
  try { data = JSON.parse(json); } catch { return []; }
  const list = Array.isArray(data?.blockades) ? (data.blockades as RawBlockade[]) : [];
  const out: Blockade[] = [];
  for (const b of list) {
    if (!b || b.event === true || typeof b.island !== "string") continue;
    const id = Number(b.blockadeId) || 0;
    const state = String(b.state ?? "").toLowerCase();
    const round = num(b.round);
    const started = b.roundStarted === true;
    const roundTime = Number(b.roundTime);
    const pending = state === "pending" && !started;
    if (pending && (!Number.isFinite(roundTime) || roundTime <= 0)) continue;
    const teams = Array.isArray(b.teams) ? (b.teams as RawTeam[]) : [];
    const side = (want: "attacker" | "defender") => {
      const t = teams.find((x) => x.role === want) ?? (teams.find((x) => x.role === "brigand_king")
        && !teams.some((x) => x.role === want) ? teams.find((x) => x.role === "brigand_king") : undefined);
      if (!t) return null;
      return { name: t.role === "brigand_king" ? KING : String(t.name ?? "?"), king: t.role === "brigand_king", rounds: num(t.roundsWon), points: num(t.points) };
    };
    const att = side("attacker"), def = side("defender");
    if (!att || !def) continue;
    let phase: BlockadePhase;
    if (pending) phase = "pending";
    else if (FINISHED.has(state) || round < 0 || Math.max(att.rounds, def.rounds) >= 2) phase = "over"; // best of 3 rounds
    else phase = started ? "round" : "break";
    // Only blockades we saw coming are kept once finished (to show the result next to ones still being played)
    if (phase === "over" && !starts.has(id)) continue;
    // The game counts rounds from 0 ("round": 0 is the first round, seen live on Dec 19, 2026). During the first
    // round its roundTime is the blockade's start.
    const start = pending ? roundTime : starts.get(id) ?? (round === 0 && started && roundTime > 0 ? roundTime : 0);
    out.push({ id, island: b.island, start, attacker: att.name, defender: def.name, attackerKing: att.king, defenderKing: def.king,
      phase, round: pending || round < 0 ? 0 : round + 1, next: Number.isFinite(roundTime) ? roundTime : 0,
      attackerRounds: att.rounds, defenderRounds: def.rounds, attackerPoints: att.points, defenderPoints: def.points });
  }
  return out.sort((a, b) => a.start - b.start || a.island.localeCompare(b.island));
}

/** Notes the first-round start of each blockade not yet begun, so its card stays together once it's live. */
export function rememberStarts(list: Blockade[], starts: Map<number, number>): Map<number, number> {
  for (const b of list) if (b.phase === "pending" && b.id) starts.set(b.id, b.start);
  return starts;
}

export interface BlockadeGroup { key: string; start: number; blockades: Blockade[] }

/** How long after its start a blockade still counts as "about to start" while the list hasn't shown it live yet. */
export const START_GRACE_MS = 15 * 60_000;
/** A blockade is never shown for longer than this after its start, in case the list stops answering. */
export const LONGEST_MS = 4 * 60 * 60_000;

const live = (b: Blockade) => b.phase === "round" || b.phase === "break";

/**
 * The blockades to show now, one group per start time: from 35 minutes before the start until every blockade in the
 * group is over (not when the first round starts). Closed (✕) groups stay closed.
 */
export function dueGroups(list: Blockade[], ocean: string, now: number, closed: Set<string>): BlockadeGroup[] {
  const groups = new Map<string, { start: number; blockades: Blockade[] }>();
  for (const b of list) {
    const key = b.start ? `${ocean}:${b.start}` : `${ocean}:live:${b.id}`;
    groups.set(key, { start: b.start, blockades: [...(groups.get(key)?.blockades ?? []), b] });
  }
  const show = (g: { start: number; blockades: Blockade[] }) => {
    if (g.start && now >= g.start + LONGEST_MS) return false;
    if (g.blockades.some(live)) return true;
    return g.blockades.some((b) => b.phase === "pending" && now >= b.start - WARN_LEAD_MS && now < b.start + START_GRACE_MS);
  };
  return [...groups].filter(([key, g]) => show(g) && !closed.has(key))
    .map(([key, g]) => ({ key, start: g.start, blockades: g.blockades }))
    .sort((a, b) => (a.start || Infinity) - (b.start || Infinity));
}

/**
 * What the one card shows. A warning for blockades about to start comes first (it's the alarm), with every blockade
 * still being played listed under it (`alsoLive`), so a live one never disappears. Otherwise every blockade being
 * played on the ocean. `keys` are the groups it covers, so ✕ closes them all.
 */
export function cardGroup(groups: BlockadeGroup[]): (BlockadeGroup & { keys: string[]; alsoLive?: Blockade[] }) | undefined {
  const soon = groups.find((g) => !isLive(g));
  const live = groups.filter(isLive);
  if (soon) return { ...soon, keys: [soon.key, ...live.map((g) => g.key)], ...(live.length ? { alsoLive: live.flatMap((g) => g.blockades) } : {}) };
  if (!groups.length) return undefined;
  return { key: groups.map((g) => g.key).join("|"), keys: groups.map((g) => g.key), start: groups[0].start, blockades: groups.flatMap((g) => g.blockades) };
}

/** True once any blockade in the group has begun (the card then shows rounds and scores). */
export const isLive = (g: BlockadeGroup) => g.blockades.some((b) => b.phase !== "pending");

/**
 * When to read the list again. While a blockade is being played: every minute during a round, every 5 minutes in a
 * break (every minute just before the next round). Around a start: every minute, and never a wait that runs past a
 * blockade's start. Otherwise every 20 minutes on Fridays around the declarations, and every 2 hours the rest of the week.
 */
export function nextCheckIn(now: number, list: Blockade[] = []): number {
  const MIN = 60_000;
  let wait = Infinity;
  for (const b of list) {
    if (b.phase === "round") wait = Math.min(wait, MIN);
    else if (b.phase === "break") wait = Math.min(wait, b.next && b.next - now <= 3 * MIN ? MIN : 5 * MIN);
    else if (b.phase === "pending") {
      const to = b.start - now;
      if (to <= MIN && to > -LONGEST_MS) wait = Math.min(wait, MIN);                 // starting now: catch the first round
      else if (to > 0) wait = Math.min(wait, to - MIN);                               // never sleep past a start (beta.2 did)
    }
  }
  if (wait < Infinity) return wait;
  const d = new Date(now);
  const friday = d.getUTCDay() === 5 && d.getUTCHours() >= 18;
  return friday ? 20 * MIN : 2 * 60 * MIN;
}

/** The card's headline. */
export function headline(g: BlockadeGroup, now: number): string {
  const n = g.blockades.length;
  const what = n === 1 ? "Blockade" : `${n} blockades`;
  if (isLive(g)) {
    const playing = g.blockades.filter(live).length;
    if (!playing) return n === 1 ? "Blockade over" : "Blockades over";
    if (n === 1) return "Blockade under way";
    return playing === n ? `${n} blockades under way` : `${playing} of ${n} blockades still under way`;
  }
  if (now >= g.start) return n === 1 ? "Blockade: starting now" : `${what}: starting now`;
  const toJobs = g.start - JOBBING_LEAD_MS - now;
  if (toJobs > 0) {
    const m = Math.max(1, Math.ceil(toJobs / 60_000));
    return `${what}: jobbing opens in ${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  const m = Math.max(1, Math.ceil((g.start - now) / 60_000));
  return `${what}: jobbing is open, ${n === 1 ? "it starts" : "they start"} in ${m} ${m === 1 ? "minute" : "minutes"}`;
}

/**
 * A time of day on the player's own computer clock, in its own style ("15:30" or "3:30 PM"). The time zone can be
 * given for tests; the app leaves it to Windows.
 */
export function localClock(ms: number, timeZone?: string): string {
  return new Intl.DateTimeFormat(undefined, { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

/** The score while live, attacker first like the card: "1–0". */
export const roundsScore = (b: Blockade) => `${b.attackerRounds}–${b.defenderRounds}`;

/** Who won a finished blockade, if the rounds say so. */
export function winnerOf(b: Blockade): string | null {
  if (b.attackerRounds === b.defenderRounds) return null;
  return b.attackerRounds > b.defenderRounds ? b.attacker : b.defender;
}

/** The short status for the collapsed card: "Round 2 · 1–0", "Break · 1–1", "Over · 2–1". */
export function shortStatus(b: Blockade): string {
  if (b.phase === "round") return `Round ${b.round} · ${roundsScore(b)}`;
  if (b.phase === "break") return `Break · ${roundsScore(b)}`;
  if (b.phase === "over") return `Over · ${roundsScore(b)}`;
  return "";
}

/** One line per blockade, for a Discord DM: "Kasidim Island: Just Good Business vs United Armada" (attacker first). */
export const dmLine = (b: Blockade) => `${b.island}: ${b.attacker} vs ${b.defender}`;
