// The Blockade League, barnacle.here/league/blockades: which flags took and kept the most islands, by weekend, month and year.
// It comes only from the game's public list of blockades, which the Bugle already reads every Monday (bugle-blockades.ts), so
// the game isn't asked for anything more. Every finished blockade is kept. Event blockades don't count: governors hold them on
// their own islands, often against nobody.
import type { Db } from "./db";
import { addDays, gameDay } from "./crew-league";

/** One flag in a blockade. `rounds` and `points` (in the last round): null when the game didn't say. `king`: the Brigand King. */
export interface Side { id: number; name: string; attacks: boolean; rounds: number | null; points: number | null; king?: true }
/** `winner`: which of the sides. `weekend`: its Saturday. */
export interface Fight { id: number; island: string; islandId: number; weekend: string; end: number; winner: number; sides: Side[] }
/** A flag's row in a table. Flags that did equally well share a place. */
export interface Ranked { id: number; name: string; won: number; tried: number; lost: number; place: number }
/** A flag's rounds, won and lost, in all its blockades. */
export interface Rounds { id: number; name: string; won: number; lost: number; place: number }
export type Table = "attacks" | "defenses" | "wins";

export const BLOCKADE_OCEANS = ["Cerulean", "Emerald", "Meridian"] as const; // Obsidian has none (app/src/blockades.ts)
export type BlockadeOcean = (typeof BLOCKADE_OCEANS)[number];
export const FORM_DAYS = 70; // the ten weeks before a blockade: how well its loser was doing
const LEFT_OUT = "a flag that isn't shown";

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const clean = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f[\]{}<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 50);
const count = (v: unknown, most: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.floor(v))) : null);
/** The Saturday of the weekend a blockade belongs to. */
export const saturdayOf = (end: number) => { const day = gameDay(end); return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 1) % 7)); };

/** The finished blockades in the game's JSON, without events. Null: that isn't the list. */
export function fightsIn(text: string): Fight[] | null {
  let data: { blockades?: unknown };
  try { data = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(data?.blockades)) return null;
  const out: Fight[] = [];
  for (const b of list(data.blockades)) {
    const id = Number(b.blockadeId), end = Math.floor(Number(b.roundTime) / 1000), island = clean(b.island).replace(/ Island$/, "");
    if (b.event !== false || b.state !== "completed" || !Number.isInteger(id) || !(end > 0) || !island) continue;
    const teams = list(b.teams), winner = teams.findIndex((t) => t.teamId === b.winner), held = teams.some((t) => t.role === "defender");
    // The Brigand King has a role of his own: he defends when nobody else does
    const sides = teams.map((t): Side => { const king = t.role === "brigand_king"; return { id: Number(t.flagId) || 0, name: king ? "the Brigand King" : clean(t.name), attacks: king ? held : t.role !== "defender", rounds: count(t.roundsWon, 9), points: count(t.points, 1e6), ...(king ? { king } : {}) }; });
    if (winner < 0 || !sides.some((s) => s.attacks) || sides.some((s) => !s.name)) continue;
    out.push({ id, island, islandId: Number(b.islandId) || 0, weekend: saturdayOf(end), end, winner, sides });
  }
  return out;
}

/** Keeps what's on the game's list. Never throws: the Bugle's own reading goes on without it. */
export async function keepFights(db: Db, ocean: string, text: string): Promise<void> {
  try {
    const all = fightsIn(text);
    if (all?.length) await db.batch(all.map((f) => db.prepare("INSERT OR REPLACE INTO blockades (ocean, id, weekend, ended_at, island, island_id, winner, flags, sides) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(ocean, f.id, f.weekend, f.end, f.island, f.islandId, f.winner, `,${f.sides.filter((s) => !s.king).map((s) => s.id).join(",")},`, JSON.stringify(f.sides))));
  } catch (err) { console.warn(`Blockade League, ${ocean}:`, err instanceof Error ? err.message : err); } // migration 0022 not run yet
}

// ---------- Counting ----------

export const taken = (f: Fight) => f.sides[f.winner].attacks;
const counts = (s: Side) => !s.king && s.id > 0;

/** The rounds a side lost: those the others won. */
const roundsLost = (f: Fight, s: Side) => f.sides.reduce((n, o) => n + (o === s ? 0 : o.rounds ?? 0), 0);
/** Who did best: the most won, then in fewer tries, then with fewer rounds lost. Only flags that won something. */
export function ranked(fights: Fight[], table: Table): Ranked[] {
  const all = new Map<number, Omit<Ranked, "place">>();
  for (const f of fights) f.sides.forEach((s, i) => {
    if (!counts(s) || (table !== "wins" && s.attacks !== (table === "attacks"))) return;
    const r = all.get(s.id) ?? { id: s.id, name: s.name, won: 0, tried: 0, lost: 0 };
    all.set(s.id, { ...r, name: s.name, tried: r.tried + 1, lost: r.lost + roundsLost(f, s), won: r.won + (i === f.winner ? 1 : 0) });
  });
  const rows = [...all.values()].filter((r) => r.won).sort((a, b) => b.won - a.won || a.tried - b.tried || a.lost - b.lost || a.name.localeCompare(b.name)), out: Ranked[] = [];
  rows.forEach((r, i) => { const up = out[i - 1]; out.push({ ...r, place: up && up.won === r.won && up.tried === r.tried && up.lost === r.lost ? up.place : i + 1 }); });
  return out;
}
/** The most rounds won, or the most lost. In a draw the flag with fewer of the other kind is first. */
export function roundsTable(fights: Fight[], by: "won" | "lost"): Rounds[] {
  const all = new Map<number, Omit<Rounds, "place">>(), other = by === "won" ? "lost" : "won";
  for (const f of fights) for (const s of f.sides) if (counts(s)) { const r = all.get(s.id); all.set(s.id, { id: s.id, name: s.name, won: (r?.won ?? 0) + (s.rounds ?? 0), lost: (r?.lost ?? 0) + roundsLost(f, s) }); }
  const rows = [...all.values()].filter((r) => r[by]).sort((a, b) => b[by] - a[by] || a[other] - b[other] || a.name.localeCompare(b.name)), out: Rounds[] = [];
  rows.forEach((r, i) => { const up = out[i - 1]; out.push({ ...r, place: up && up.won === r.won && up.lost === r.lost ? up.place : i + 1 }); });
  return out;
}
/** Who attacked or had to defend the most, won or not. More than one when it's a draw. */
export function busiest(fights: Fight[], attacks: boolean): { names: string[]; n: number } | null {
  const all = new Map<number, { name: string; n: number }>();
  for (const f of fights) for (const s of f.sides) if (counts(s) && s.attacks === attacks) all.set(s.id, { name: s.name, n: (all.get(s.id)?.n ?? 0) + 1 });
  const n = Math.max(0, ...[...all.values()].map((x) => x.n));
  return n ? { n, names: [...all.values()].filter((x) => x.n === n).map((x) => x.name).sort() } : null;
}
/** The islands by how often they were blockaded, then by how often they changed hands. */
export function islands(fights: Fight[]): { name: string; n: number; changed: number; place: number }[] {
  const all = new Map<string, { name: string; n: number; changed: number }>();
  for (const f of fights) { const r = all.get(f.island) ?? { name: f.island, n: 0, changed: 0 }; r.n++; if (taken(f)) r.changed++; all.set(f.island, r); }
  const rows = [...all.values()].sort((a, b) => b.n - a.n || b.changed - a.changed || a.name.localeCompare(b.name)), out: { name: string; n: number; changed: number; place: number }[] = [];
  rows.forEach((r, i) => { const up = out[i - 1]; out.push({ ...r, place: up && up.n === r.n && up.changed === r.changed ? up.place : i + 1 }); });
  return out;
}
/** The side that lost, or the best of them. Null: nobody was there to lose. */
export const loserOf = (f: Fight): Side | null => f.sides.filter((_, i) => i !== f.winner).sort((a, b) => (b.rounds ?? 0) - (a.rounds ?? 0) || (b.points ?? 0) - (a.points ?? 0))[0] ?? null;

export interface Victory { fight: Fight; winner: Side; loser: Side; form: number }
/** The best victory: over the flag that had won the most blockades in the ten weeks before, then by rounds, then by points in the last one. `all` also has those weeks. */
export function bestVictory(fights: Fight[], all: Fight[]): Victory | null {
  const lead = (v: Victory, by: "rounds" | "points") => (v.winner[by] ?? 0) - (v.loser[by] ?? 0);
  return fights.flatMap((f): Victory[] => {
    const winner = f.sides[f.winner], loser = loserOf(f);
    if (!counts(winner) || !loser || (!loser.king && !counts(loser))) return [];
    const from = addDays(f.weekend, -FORM_DAYS), form = loser.king ? 0 : all.filter((o) => o.weekend < f.weekend && o.weekend >= from && !o.sides[o.winner].king && o.sides[o.winner].id === loser.id).length;
    return [{ fight: f, winner, loser, form }];
  }).sort((a, b) => b.form - a.form || lead(b, "rounds") - lead(a, "rounds") || lead(b, "points") - lead(a, "points") || a.fight.id - b.fight.id)[0] ?? null;
}

// ---------- Reading them back ----------

interface Row { id: number; weekend: string; ended_at: number; island: string; island_id: number; winner: number; sides: string }
/** Each flag under the newest name it has here, and without those that asked to be left out. */
function unpack(rows: Row[], hidden: Set<number>): Fight[] {
  const names = new Map<number, string>(), all = rows.map((r): Fight => ({ id: r.id, island: r.island, islandId: r.island_id, weekend: r.weekend, end: r.ended_at, winner: r.winner, sides: JSON.parse(r.sides) as Side[] })).sort((a, b) => a.end - b.end || a.id - b.id);
  for (const f of all) for (const s of f.sides) if (!s.king) names.set(s.id, s.name);
  return all.map((f) => ({ ...f, sides: f.sides.map((s) => (s.king ? s : hidden.has(s.id) ? { ...s, id: 0, name: LEFT_OUT } : { ...s, name: names.get(s.id)! })) }));
}
const COLUMNS = "id, weekend, ended_at, island, island_id, winner, sides";
const hiddenIn = async (db: Db, ocean: string) => new Set((await db.prepare("SELECT flag FROM blockade_hidden WHERE ocean = ?").bind(ocean).all<{ flag: number }>()).results.map((r) => r.flag));

/** The weekends that had blockades, newest first. */
export const weekends = async (db: Db, ocean: string) => (await db.prepare("SELECT DISTINCT weekend FROM blockades WHERE ocean = ? ORDER BY weekend DESC").bind(ocean).all<{ weekend: string }>()).results.map((r) => r.weekend);
/** The blockades of a weekend (2027-01-30), a month (2027-01) or a year (2027), and in `all` those of the ten weeks before too. */
export async function fightsOf(db: Db, ocean: string, at: string): Promise<{ fights: Fight[]; all: Fight[] }> {
  const from = addDays(`${at}-01-01`.slice(0, 10), -FORM_DAYS);
  const all = unpack((await db.prepare(`SELECT ${COLUMNS} FROM blockades WHERE ocean = ? AND weekend >= ? AND weekend <= ?`).bind(ocean, from, `${at}~`).all<Row>()).results, await hiddenIn(db, ocean));
  return { all, fights: all.filter((f) => f.weekend.startsWith(at)) };
}
/** Every blockade a flag was in, and its name now. Null: we don't know it, or it asked to be left out. */
export async function flagOf(db: Db, ocean: string, id: number): Promise<{ id: number; name: string; fights: Fight[] } | null> {
  const hidden = await hiddenIn(db, ocean);
  if (hidden.has(id)) return null;
  const fights = unpack((await db.prepare(`SELECT ${COLUMNS} FROM blockades WHERE ocean = ? AND flags LIKE ?`).bind(ocean, `%,${id},%`).all<Row>()).results, hidden), last = fights.at(-1)?.sides.find((s) => s.id === id && !s.king);
  return last ? { id, name: last.name, fights } : null;
}
export async function findFlags(db: Db, ocean: string, name: string): Promise<{ id: number; name: string }[]> {
  const all = new Map<number, string>(), wanted = name.toLowerCase();
  for (const f of unpack((await db.prepare(`SELECT ${COLUMNS} FROM blockades WHERE ocean = ? ORDER BY ended_at DESC LIMIT 1000`).bind(ocean).all<Row>()).results, await hiddenIn(db, ocean))) for (const s of f.sides) if (counts(s)) all.set(s.id, s.name);
  return [...all].map(([id, n]) => ({ id, name: n })).filter((f) => f.name.toLowerCase().includes(wanted)).sort((a, b) => +(b.name.toLowerCase() === wanted) - +(a.name.toLowerCase() === wanted) || a.name.localeCompare(b.name)).slice(0, 12);
}

// ---------- The admin page ----------

export async function blockadeSection(db: Db, btn: (label: string, fields: Record<string, string>, cls?: string) => string, esc: (s: string) => string, token: string): Promise<string> {
  try {
    const back = "/admin#blockades", rows = (await db.prepare("SELECT ocean, COUNT(*) AS n, MIN(weekend) AS first, MAX(weekend) AS last FROM blockades GROUP BY ocean ORDER BY ocean").all<{ ocean: string; n: number; first: string; last: string }>()).results;
    const hidden = (await db.prepare("SELECT ocean, flag, name FROM blockade_hidden ORDER BY ocean, name").all<{ ocean: string; flag: number; name: string }>()).results;
    return `<h2 id="blockades">The Blockade League</h2>
<p><a href="https://barnacle.here/league/blockades">barnacle.here/league/blockades</a>. Every Monday, from the same list the Bugle reads.</p>
${rows.length ? `<table><tr><th>Ocean</th><th>Blockades kept</th><th>First weekend</th><th>Newest weekend</th></tr>${rows.map((r) => `<tr><td>${esc(r.ocean)}</td><td>${r.n}</td><td>${esc(r.first)}</td><td>${esc(r.last)}</td></tr>`).join("")}</table>` : `<p class="quiet">None yet.</p>`}
<h3>Leave a flag out</h3><p>For a flag that asks. Its blockades stay, without its name and without a place in the tables.</p>
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}"><input type="hidden" name="action" value="blockade-hide"><p><select name="ocean" aria-label="Ocean">${BLOCKADE_OCEANS.map((o) => `<option${o === "Emerald" ? " selected" : ""}>${o}</option>`).join("")}</select> <input name="name" maxlength="50" placeholder="The flag's whole name" required> <button>Leave it out</button></p></form>
${hidden.map((f) => `<p>${esc(f.name)} (${esc(f.ocean)}) ${btn("Put it back", { action: "blockade-show", ocean: f.ocean, id: String(f.flag), back })}</p>`).join("")}`;
  } catch { return ""; } // migration 0022 not run yet
}
export async function blockadeAction(db: Db, action: string, form: FormData): Promise<string> {
  const ocean = String(form.get("ocean") ?? "");
  if (action === "blockade-hide") {
    const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim(), flag = name ? (await findFlags(db, ocean, name))[0] : undefined;
    if (flag?.name.toLowerCase() !== name.toLowerCase() || !flag) return "Nothing changed: there's no flag with that whole name.";
    await db.prepare("INSERT OR REPLACE INTO blockade_hidden (ocean, flag, name) VALUES (?, ?, ?)").bind(ocean, flag.id, flag.name).run();
    return "The flag is left out of the Blockade League.";
  }
  if (action === "blockade-show") return (await db.prepare("DELETE FROM blockade_hidden WHERE ocean = ? AND flag = ?").bind(ocean, Number(form.get("id"))).run()).meta.changes ? "The flag is back in the Blockade League." : "Nothing changed.";
  return "Nothing changed.";
}
