// The ship's log of an ocean, barnacle.here/<ocean>: what happened there, newest first, from every ocean tool: the Bugle's papers,
// the Crew League's tables, the blockades and the market's prices. It only reads what those already keep, so it asks the game for
// nothing and keeps nothing itself. A tool that can't answer is left out, and the rest of the log still shows.
import { bestVictory, fightsOf, loserOf, taken, weekends, BLOCKADE_OCEANS } from "./blockade-league";
import { papers } from "./bugle-news";
import { EDITION_DAYS } from "./bugle-shared";
import { addDays, gameDay, leagueWeeks, mondayOf, percent, type Standing } from "./crew-league";
import type { Db } from "./db";
import { leagueAddress } from "./league-shell";
import { goodsBetween, movesOf, slugOf } from "./market";
import type { Ocean } from "./names";

export type Tool = "Bugle" | "Market" | "Crews" | "Blockades";
/** One thing that happened. `day`: by the game's own days. `everywhere`: a special paper, which is in every ocean's log. */
export interface Entry { day: string; tool: Tool; title: string; text: string; link: string; picture?: string; everywhere?: true }
export interface Ahead { day: string; tool: Tool; title: string; text: string }

const MANY = 14; // market days, papers and weekends looked at for one page
const n0 = (x: number) => x.toLocaleString("en-US");
const plural = (n: number, one: string) => `${n0(n)} ${one}${n === 1 ? "" : "s"}`;
export const say = (day: string, how: Intl.DateTimeFormatOptions = { month: "long", day: "numeric" }) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...how, timeZone: "UTC" });
const both = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
const query = (to: string, q: string) => `${to}?${q}`;

async function fromBugle(db: Db, o: Ocean, before: string, now: number, most: number): Promise<Entry[]> {
  // Headlines without pirates' names: search engines may list this page. A day later than `before`, then cut by the game's day
  const until = Math.min(now + 60, Date.parse(`${addDays(before, 1)}T00:00:00Z`) / 1000);
  return (await papers(db, o, until, now - EDITION_DAYS * 86_400, most * 2)).map((p) => ({ day: gameDay(p.at), tool: "Bugle", title: p.open, text: p.openSub, link: `/bugle/${p.code}`, picture: p.scene, ...(p.ocean ? {} : { everywhere: true as const }) }));
}

async function fromMarket(db: Db, o: Ocean, before: string, most: number): Promise<Entry[]> {
  const days = (await db.prepare("SELECT day FROM market_days WHERE ocean = ? AND goods <> '' AND day < ? ORDER BY day DESC LIMIT ?").bind(o, before, most + 1).all<{ day: string }>()).results.map((r) => r.day);
  if (days.length < 2) return [];
  const rows = await goodsBetween(db, o, days[days.length - 1], days[0]), out: Entry[] = [];
  for (let i = 1; i < rows.length; i++) {
    const { moves } = movesOf(o, [rows[i - 1], rows[i]]), [m, ...rest] = moves, day = rows[i].day;
    if (!m) continue;
    const since = addDays(rows[i - 1].day, 1) === day ? "the day before" : say(rows[i - 1].day), word = (x: typeof m) => `${x.item.toLowerCase()} ${x.pct}% ${x.up ? "up" : "down"}`;
    out.push({ day, tool: "Market", title: `${m.item} went ${m.up ? "up" : "down"} ${m.pct}%`, text: `From ${n0(m.was)} PoE ${since === "the day before" ? since : `on ${since}`} to ${n0(m.now)}.${rest.length ? ` Also ${both(rest.slice(0, 2).map(word))}.` : ""}`, link: query(`/market/${o.toLowerCase()}/${slugOf(m.item)}`, `at=${day}`) });
  }
  return out;
}

async function fromCrews(db: Db, o: Ocean, before: string, most: number): Promise<Entry[]> {
  return (await leagueWeeks(db, o, most)).flatMap((w, i): Entry[] => {
    const day = addDays(w.week, 7), firsts = w.crews.filter((c) => c.division && c.place === 1), [a, ...rest] = firsts;
    if (day >= before || !a) return [];
    const of = (c: Standing) => `${c.name} of the ${c.division}`;
    return [{ day, tool: "Crews", title: `${a.name} won ${percent(a)}% of its battles`, text: `First of the ${a.division} last week.${rest.length ? ` Also first: ${both(rest.map(of))}.` : ""}`, link: i ? query(leagueAddress("crews", o), `week=${w.week}`) : leagueAddress("crews", o) }];
  });
}

async function fromBlockades(db: Db, o: Ocean, before: string, most: number): Promise<Entry[]> {
  // The day it ended: a weekend's Sunday
  const mine = (await weekends(db, o)).filter((w) => addDays(w, 1) < before).slice(0, most);
  if (!mine.length) return [];
  const years = most === 1 ? mine : [...new Set(mine.map((w) => w.slice(0, 4)))], all = (await Promise.all(years.map((y) => fightsOf(db, o, y)))).flatMap((x) => x.all), known = [...new Map(all.map((f) => [f.id, f])).values()];
  return mine.map((w) => {
    const fights = known.filter((f) => f.weekend === w), changed = fights.filter(taken).length, v = bestVictory(fights, known), sum = `${plural(fights.length, "blockade")} that weekend, and ${changed ? `${plural(changed, "island")} changed hands` : "no island changed hands"}.`;
    const link = query(leagueAddress("blockades", o), `at=${w}`), day = addDays(w, 1);
    if (!v) return { day, tool: "Blockades" as const, title: `${plural(fights.length, "blockade")} fought`, text: sum, link, picture: "battle" };
    const lost = loserOf(v.fight), rounds = v.winner.rounds !== null && lost && lost.rounds !== null ? `, ${plural(v.winner.rounds, "round")} to ${lost.rounds}` : "";
    return { day, tool: "Blockades" as const, title: `${v.winner.name} ${v.winner.attacks ? "took" : "kept"} ${v.fight.island}`, text: `They beat ${v.loser.name}${rounds}. ${sum}`, link, picture: "battle" };
  });
}

/** Everything before this day (not that day itself), newest first. Within a day the paper comes first. `most`: how far back each
 *  tool is asked. 1 costs 9 questions to the database, which counts on the front page (Cloudflare allows 50 in one visit). */
export async function entriesBefore(db: Db, o: Ocean, before: string, now: number, most = MANY): Promise<Entry[]> {
  const order: Tool[] = ["Bugle", "Blockades", "Crews", "Market"], what = [fromBugle(db, o, before, now, most), fromMarket(db, o, before, most), fromCrews(db, o, before, most), ...((BLOCKADE_OCEANS as readonly string[]).includes(o) ? [fromBlockades(db, o, before, most)] : [])];
  const all = (await Promise.all(what.map((p) => p.catch((err) => { console.warn(`The log of ${o}:`, err instanceof Error ? err.message : err); return [] as Entry[]; })))).flat();
  return all.filter((e) => e.day < before).sort((a, b) => b.day.localeCompare(a.day) || order.indexOf(a.tool) - order.indexOf(b.tool));
}

/** Saturdays without blockades: the game closes them around Christmas (YPPedia, Official:Policy, "Blockade Closings"). */
const CLOSED = ["2026-12-26", "2027-01-02", "2027-12-25", "2028-01-01"];
/** What's sure to come: the next table and the next weekend of blockades. */
export async function ahead(db: Db, o: Ocean, now: number): Promise<Ahead[]> {
  const today = gameDay(now), monday = mondayOf(today), out: Ahead[] = [];
  const last = await db.prepare("SELECT week FROM league_weeks WHERE ocean = ? ORDER BY week DESC LIMIT 1").bind(o).first<{ week: string }>().catch(() => null);
  // On a Monday the table takes some hours: until it's there, it's still to come
  const next = today === monday && last?.week !== addDays(monday, -7) ? monday : addDays(monday, 7);
  out.push({ day: next, tool: "Crews", title: last ? "A new Crew League table" : "The first Crew League table", text: "Every battle from Monday to Sunday, counted." });
  if ((BLOCKADE_OCEANS as readonly string[]).includes(o)) {
    let sat = addDays(today, (6 - new Date(`${today}T12:00:00Z`).getUTCDay() + 7) % 7), closed = false;
    while (CLOSED.includes(sat)) { sat = addDays(sat, 7); closed = true; }
    out.push({ day: sat, tool: "Blockades", title: closed || CLOSED.includes(addDays(sat, -7)) ? "Blockades are back" : "A weekend for blockades", text: "From Saturday noon to Sunday noon, game time, if a flag bids for an island." });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
