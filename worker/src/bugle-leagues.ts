// Short pieces about the Crew League and the Blockade League for the Bugle's ocean edition. The first paper after a new table
// has the whole table; the papers after it each bring something else that's true about that week, and nothing twice. When
// there's nothing left, there's nothing: a paper every day shouldn't repeat itself.
import { addDays, climber, gameDay, percent, type Standing, type Week } from "./crew-league";
import { bestVictory, busiest, fightsOf, islands, ranked, roundsTable, taken, type Fight } from "./blockade-league";
import { NOTES as N } from "./bugle-leagues-jokes";
import { n0, shuffled, type Desk } from "./bugle-press";
import type { Db } from "./db";

/** `key`: what it's about, so that the next papers leave it out. `fact` is true, `text` is Barney. */
export interface Note { key: string; head: string; fact: string; text: string }
/** The last weekend with blockades, its month and its year so far. */
export interface Blockades { weekend: string; fights: Fight[]; all: Fight[]; month: Fight[]; year: Fight[] }

const some = (d: Desk, all: Note[], told: ReadonlySet<string>, most: number) => shuffled(d, all.filter((n) => !told.has(n.key))).slice(0, most);
const and = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const times = (n: number) => (n === 2 ? "twice" : `${n} times`);

/** What the award boxes beside the tables already say. */
export const inAwards = (w: Week) => ["busy", climber(w) ? "climb" : "rate", w.crews.some((c) => c.division && (c.top ?? 0) > 1) ? "reign" : "days"].map((k) => `league:${w.week}:${k}`);
export function crewNotes(d: Desk, w: Week, told: ReadonlySet<string>, most: number): Note[] {
  const all: Note[] = [], best = (list: Standing[], by: (c: Standing) => number) => [...list].sort((a, b) => by(b) - by(a))[0] as Standing | undefined, inTable = w.crews.filter((c) => c.division);
  const add = (kind: keyof typeof N, head: string, fact: string, f: Record<string, string | number> = {}) => all.push({ key: `league:${w.week}:${kind}`, head, fact, text: d.pick(N[kind], f) });
  const busy = best(w.crews, (c) => c.battles), climb = climber(w), reign = best(inTable.filter((c) => (c.top ?? 0) > 1), (c) => c.top!), rate = best(inTable, (c) => c.wins / Math.max(1, c.wins + c.losses)), long = best(w.crews, (c) => c.seconds);
  if (busy) add("busy", busy.name, `${n0(busy.battles)} battles in a week, more than anybody`, { crew: busy.name });
  if (climb) add("climb", climb.name, `Up ${climb.move} places among the ${climb.division}`, { crew: climb.name });
  if (reign) add("reign", reign.name, `First among the ${reign.division} for ${reign.top} weeks`, { crew: reign.name });
  if (rate) add("rate", rate.name, `Won ${percent(rate)}% of ${n0(rate.battles)} battles, the best of all`, { crew: rate.name });
  if (long && long.seconds >= 3600) add("hours", long.name, `${n0(Math.round(long.seconds / 3600))} hours of battles in a week`, { crew: long.name });
  const grown = inTable.find((c) => c.from && ["Crabs", "Sharks", "Krakens"].indexOf(c.division!) > ["Crabs", "Sharks", "Krakens"].indexOf(c.from));
  if (grown) add("grown", grown.name, `From the ${grown.from} to the ${grown.division}, with ${n0(grown.battles)} battles`, { crew: grown.name });
  const race = (["Krakens", "Sharks", "Crabs"] as const).flatMap((v) => { const [a, b] = inTable.filter((c) => c.division === v); return a && b && percent(a) - percent(b) <= 1 ? [[a, b] as const] : []; })[0];
  if (race) add("race", `${race[0].name} and ${race[1].name}`, `First and second among the ${race[0].division}, ${percent(race[0])}% and ${percent(race[1])}% won`, { crew: race[1].name });
  const battles = w.crews.reduce((n, c) => n + c.battles, 0);
  if (battles > 99) add("total", "The whole ocean", `${n0(w.crews.length)} crews fought ${n0(battles)} battles last week`);
  return some(d, all, told, most);
}

export async function blockadesOf(db: Db, ocean: string, now: number): Promise<Blockades | null> {
  try {
    const today = gameDay(now), year = await fightsOf(db, ocean, today.slice(0, 4)), before = today.slice(5) < "01-08" ? await fightsOf(db, ocean, String(Number(today.slice(0, 4)) - 1)) : null;
    const every = [...(before?.all ?? []), ...year.all.filter((f) => !before?.all.some((b) => b.id === f.id))], weekend = every.reduce((w, f) => (f.weekend > w ? f.weekend : w), "");
    // A weekend is news until the next one's over
    if (!weekend || weekend < addDays(today, -8)) return null;
    return { weekend, all: every, fights: every.filter((f) => f.weekend === weekend), month: every.filter((f) => f.weekend.startsWith(weekend.slice(0, 7))), year: every.filter((f) => f.weekend.startsWith(weekend.slice(0, 4))) };
  } catch { return null; } // migration 0022 not run yet
}
export function blockadeNotes(d: Desk, b: Blockades, told: ReadonlySet<string>, most: number): Note[] {
  const all: Note[] = [], month = new Date(`${b.weekend}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }), year = b.weekend.slice(0, 4);
  // A flag that asked to be left out has id 0 and no name of its own: no piece is about it
  const out = new Set(b.all.flatMap((f) => f.sides.filter((s) => !s.king && !s.id).map((s) => s.name)));
  const add = (kind: keyof typeof N, names: string[], head: string, fact: string, f: Record<string, string | number> = {}) => { if (!names.some((n) => out.has(n))) all.push({ key: `blockades:${b.weekend}:${kind}`, head, fact, text: d.pick(N[kind], f) }); };
  const v = bestVictory(b.fights, b.all);
  if (v && !v.winner.king) add("victory", [v.winner.name, v.loser.name], v.winner.name, `The weekend's best victory: ${taken(v.fight) ? "took" : "kept"} ${v.fight.island} against ${v.loser.name}${v.form ? `, who had won ${v.form} ${v.form === 1 ? "blockade" : "blockades"} in ten weeks` : ""}`, { flag: v.winner.name, island: v.fight.island });
  for (const [kind, attacks] of [["attackers", true], ["defenders", false]] as const) {
    const x = busiest(b.fights, attacks);
    if (x && x.n > 1 && x.names.length < 3) add(kind, x.names, and(x.names), `${attacks ? "Attacked" : "Defended"} ${times(x.n)} last weekend, the most of all${x.names.length > 1 ? ", both of them" : ""}`, { flag: x.names[0] });
  }
  const lead = <T extends { place: number }>(rows: T[]) => (rows[0] && rows[1]?.place !== 1 ? rows[0] : null); // not when two share the first place
  const took = lead(ranked(b.month, "attacks")), kept = lead(ranked(b.month, "defenses")), rounds = lead(roundsTable(b.year, "won")), isle = islands(b.year);
  if (took && took.won > 1) add("took", [took.name], took.name, `Took ${took.won} islands in ${month} so far, more than any other flag`, { flag: took.name });
  if (kept && kept.won > 1) add("kept", [kept.name], kept.name, `Kept its islands ${times(kept.won)} in ${month} so far, more than any other flag`, { flag: kept.name });
  if (rounds && rounds.won > 5) add("rounds", [rounds.name], rounds.name, `${rounds.won} rounds won in ${year} so far, the most of all flags`, { flag: rounds.name });
  if (isle[0]?.n > 2 && isle[1]?.place !== 1) add("isle", [], isle[0].name, `Blockaded ${isle[0].n} times in ${year} so far. It changed hands ${isle[0].changed === 1 ? "once" : isle[0].changed ? times(isle[0].changed) : "not once"}`, { island: isle[0].name });
  return some(d, all, told, most);
}
