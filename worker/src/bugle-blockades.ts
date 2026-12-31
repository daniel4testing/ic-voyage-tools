// 1.8: the weekend's blockades in The Barnacle Bugle. The game keeps a finished blockade on its public list for about three
// days. The list is read once every Monday for each ocean, and when somebody there prints an issue, at most once an hour.
// The results are kept for ten weeks, for the runs: the same island attacked again and again, a flag that keeps losing.
// Only public results: nothing about a captain or a crew goes with the question or is kept with them. If the list doesn't
// answer, the issue has no blockades in it.
import { keepFights } from "./blockade-league";
import type { Db } from "./db";

/** One finished blockade. `king`: which side was the Brigand King's fleet. */
export interface BlockadeResult { id: number; island: string; winner: string; loser: string; won: number; lost: number; held: boolean; king: "won" | "lost" | null; end: number }
/** `seen`: the list was read just now or within the hour, so an empty one means a quiet weekend. `runs`: by blockade. */
export interface BlockadeNews { results: BlockadeResult[]; seen: boolean; runs?: Record<number, Run> }
/**
 * What happened again and again, up to this blockade. `siege`: the same flag kept the island for `n` weekends in a row.
 * `again`: and it was the same attacker each time. `hands`: the island was taken in `n` weekends in a row. `losing` and
 * `winning`: the loser's last `n` blockades were lost, the winner's last `n` were won.
 */
export interface Run { kind: "siege" | "again" | "hands" | "losing" | "winning"; n: number }
/** What's kept for an ocean. `whole`: the weekends whose results are all here. Without those no run is counted across them. */
interface Kept { whole: number[]; list: BlockadeResult[] }

const OCEANS = ["Emerald", "Meridian", "Cerulean"]; // the oceans with blockades, as in the app (app/src/blockades.ts)
export const NEWS_DAYS = 6; // so last weekend's are gone when the next one's come in
const LOOK = 3600, PATIENCE = 4000, WEEKS_KEPT = 10, DAY = 86_400;
/** The week a moment is in, by number. Weeks turn on Tuesday 20:00 UTC, so a weekend and the Monday after are in the same one. */
const TURN = 5 * DAY + 20 * 3600;
export const weekOf = (at: number) => Math.floor((at - TURN) / (7 * DAY));
/** From Monday 12:00 UTC every blockade of the weekend is over, and the first ones are still on the list. */
const mondayOf = (week: number) => (week + 1) * 7 * DAY + TURN - 32 * 3600;
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
/** A name from the game, without anything the press or the page would read as its own. */
const clean = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f[\]{}<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);

/** The finished blockades in the game's JSON. Events and anything unexpected are left out. Null: that isn't the list. */
export function finished(text: string): BlockadeResult[] | null {
  let data: { blockades?: unknown };
  try { data = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(data?.blockades)) return null;
  const out: BlockadeResult[] = [];
  for (const b of list(data.blockades)) {
    const id = Number(b.blockadeId), end = Math.floor(Number(b.roundTime) / 1000), island = clean(b.island).replace(/ Island$/, "");
    if (b.event !== false || b.state !== "completed" || !Number.isInteger(id) || !(end > 0) || !island) continue;
    const teams = list(b.teams), winner = teams.find((t) => t.teamId === b.winner), rounds = (t: Record<string, unknown>) => Math.max(0, Math.min(9, Math.floor(Number(t.roundsWon)) || 0));
    const loser = teams.filter((t) => t !== winner).sort((x, y) => rounds(y) - rounds(x))[0];
    if (!winner || !loser) continue;
    const royal = (t: Record<string, unknown>) => t.role === "brigand_king", name = (t: Record<string, unknown>) => (royal(t) ? "the Brigand King" : clean(t.name));
    if (!name(winner) || !name(loser) || rounds(winner) <= rounds(loser)) continue;
    out.push({ id, island, winner: name(winner), loser: name(loser), won: rounds(winner), lost: rounds(loser), held: winner.role === "defender", king: royal(winner) ? "won" : royal(loser) ? "lost" : null, end });
  }
  return out;
}

/** The runs that each of these results is the newest part of. The best one for each. */
export function runsOf(kept: Kept, results: BlockadeResult[]): Record<number, Run> {
  const whole = new Set(kept.whole), old = [...kept.list].sort((a, b) => b.end - a.end), out: Record<number, Run> = {};
  /** How many of a flag's last blockades went the same way, back from this one, as long as no weekend is missing. */
  const inARow = (flag: string, from: BlockadeResult, won: boolean) => {
    let n = 0;
    for (const r of old) {
      if (r.end > from.end || (r.winner !== flag && r.loser !== flag)) continue;
      for (let w = weekOf(r.end); w < weekOf(from.end); w++) if (!whole.has(w)) return n;
      if ((r.winner === flag) !== won) return n;
      n++;
    }
    return n;
  };
  for (const r of results) {
    const week = weekOf(r.end), here = (w: number) => old.filter((o) => o.island === r.island && weekOf(o.end) === w);
    const weekends = (same: (o: BlockadeResult) => boolean) => { let n = 1; for (let w = week - 1; whole.has(w); w--, n++) { const then = here(w); if (!then.length || !then.every(same)) break; } return n; };
    const runs: Run[] = [];
    if (r.held && !r.king) {
      const kept_ = weekends((o) => o.held && o.winner === r.winner), again = weekends((o) => o.held && o.winner === r.winner && o.loser === r.loser);
      if (again > 1) runs.push({ kind: "again", n: again }); // the better joke, even if the siege is longer
      else if (kept_ > 1) runs.push({ kind: "siege", n: kept_ });
    } else if (r.held && weekends((o) => o.held && o.winner === r.winner) > 1) runs.push({ kind: "siege", n: weekends((o) => o.held && o.winner === r.winner) });
    if (!r.held && !r.king) { const n = weekends((o) => !o.held && !o.king); if (n > 1) runs.push({ kind: "hands", n }); }
    if (r.king !== "lost") { const n = inARow(r.loser, r, false); if (n > 2) runs.push({ kind: "losing", n }); }
    if (r.king !== "won") { const n = inARow(r.winner, r, true); if (n > 2) runs.push({ kind: "winning", n }); }
    if (runs.length) out[r.id] = runs.sort((a, b) => b.n - a.n)[0];
  }
  return out;
}

const read = (text: string | undefined): Kept => { const v = JSON.parse(text || "[]") as Kept | BlockadeResult[]; return Array.isArray(v) ? { whole: [], list: v } : v; };

/** Reads an ocean's list and keeps what's new. Null: it didn't answer. */
async function look(db: Db, ocean: string, now: number, kept: Kept): Promise<Kept | null> {
  const keep = (k: Kept) => db.prepare("INSERT INTO blockade_news (ocean, at, results) VALUES (?, ?, ?) ON CONFLICT (ocean) DO UPDATE SET at = excluded.at, results = excluded.results").bind(ocean, now, JSON.stringify(k)).run();
  await keep(kept); // noted before asking, so a slow answer isn't asked for twice
  const res = await fetch(`https://${ocean.toLowerCase()}.puzzlepirates.com/yoweb/blockade/json.wm`, { headers: { "User-Agent": "Barnacle/1 (helper app for Puzzle Pirates; blockade results, at most one look an hour)" }, signal: AbortSignal.timeout(PATIENCE) }).catch(() => null);
  const text = res?.ok ? await res.text() : "", got = finished(text);
  if (!got) return null;
  await keepFights(db, ocean, text); // for the Blockade League, which keeps them for good
  const week = weekOf(now), first = week - WEEKS_KEPT;
  const all: Kept = {
    whole: [...new Set([...kept.whole, ...(now >= mondayOf(week) ? [week] : [])])].filter((w) => w > first),
    list: [...new Map([...kept.list, ...got].map((r) => [r.id, r])).values()].filter((r) => weekOf(r.end) > first).sort((a, b) => b.end - a.end).slice(0, 250),
  };
  await keep(all);
  return all;
}

/** Last weekend's blockades on an ocean. Never throws and never waits long: the captain is dividing the booty. */
export async function blockadeNews(db: Db, ocean: string, now: number): Promise<BlockadeNews> {
  if (!OCEANS.includes(ocean)) return { results: [], seen: false };
  try {
    const row = await db.prepare("SELECT at, results FROM blockade_news WHERE ocean = ?").bind(ocean).first<{ at: number; results: string }>();
    const before = read(row?.results), fresh = !!row && now - row.at < LOOK, got = fresh ? before : await look(db, ocean, now, before), kept = got ?? before;
    const results = kept.list.filter((r) => r.end > now - NEWS_DAYS * DAY);
    return { results, seen: !!got, runs: runsOf(kept, results) };
  } catch { return { results: [], seen: false }; }
}

/** From the Worker's timer: one look at each ocean on a Monday, so no weekend is missed when nobody prints an issue. */
export async function mondayLook(db: Db, now: number): Promise<void> {
  if (now < mondayOf(weekOf(now))) return;
  for (const ocean of OCEANS) {
    try {
      const row = await db.prepare("SELECT at, results FROM blockade_news WHERE ocean = ?").bind(ocean).first<{ at: number; results: string }>(), kept = read(row?.results);
      if (!kept.whole.includes(weekOf(now)) && !(row && now - row.at < LOOK)) await look(db, ocean, now, kept);
    } catch { /* migration 0018 not run yet, or it's tried again in an hour */ }
  }
}
