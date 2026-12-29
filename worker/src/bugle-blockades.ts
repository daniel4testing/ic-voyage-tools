// 1.8: the weekend's blockades in The Barnacle Bugle. The game keeps a finished blockade on its public list for about three
// days, so the list is read when somebody on that ocean prints an issue, at most once an hour, and the results are kept for
// a week. Nothing about the captain or the crew goes with the question. If the list doesn't answer, the issue has no
// blockades in it.
import type { Db } from "./db";

/** One finished blockade. `king`: which side was the Brigand King's fleet. */
export interface BlockadeResult { id: number; island: string; winner: string; loser: string; won: number; lost: number; held: boolean; king: "won" | "lost" | null; end: number }
/** `seen`: the list was read just now or within the hour, so an empty one means a quiet weekend. */
export interface BlockadeNews { results: BlockadeResult[]; seen: boolean }

const OCEANS = ["Emerald", "Meridian", "Cerulean"]; // the oceans with blockades, as in the app (app/src/blockades.ts)
export const NEWS_DAYS = 6; // so last weekend's are gone when the next one's come in
const LOOK = 3600, PATIENCE = 4000;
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

/** Last weekend's blockades on an ocean. Never throws and never waits long: the captain is dividing the booty. */
export async function blockadeNews(db: Db, ocean: string, now: number): Promise<BlockadeNews> {
  if (!OCEANS.includes(ocean)) return { results: [], seen: false };
  try {
    const row = await db.prepare("SELECT at, results FROM blockade_news WHERE ocean = ?").bind(ocean).first<{ at: number; results: string }>();
    const kept = (JSON.parse(row?.results ?? "[]") as BlockadeResult[]).filter((r) => r.end > now - NEWS_DAYS * 86_400);
    if (row && now - row.at < LOOK) return { results: kept, seen: true };
    // Noted before asking, so a slow answer isn't asked for twice
    const keep = (at: number, results: BlockadeResult[]) => db.prepare("INSERT INTO blockade_news (ocean, at, results) VALUES (?, ?, ?) ON CONFLICT (ocean) DO UPDATE SET at = excluded.at, results = excluded.results").bind(ocean, at, JSON.stringify(results)).run();
    await keep(now, kept);
    const res = await fetch(`https://${ocean.toLowerCase()}.puzzlepirates.com/yoweb/blockade/json.wm`, { headers: { "User-Agent": "Barnacle/1 (helper app for Puzzle Pirates; blockade results, one look an hour)" }, signal: AbortSignal.timeout(PATIENCE) }).catch(() => null);
    const got = res?.ok ? finished(await res.text()) : null;
    if (!got) return { results: kept, seen: false };
    const all = [...new Map([...kept, ...got].map((r) => [r.id, r])).values()].filter((r) => r.end > now - NEWS_DAYS * 86_400).sort((a, b) => b.end - a.end).slice(0, 40);
    await keep(now, all);
    return { results: all, seen: true };
  } catch { return { results: [], seen: false }; }
}
