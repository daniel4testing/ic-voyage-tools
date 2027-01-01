// The Crew League, barnacle.here/league: which crews won the most of their battles, from Monday to Sunday. It comes only from
// the game's public pages, so it's the same for a crew with or without Barnacle and nobody can send us better numbers. The game
// shows a crew's last seven days, so each crew's page is read twice a week: every day is then seen twice, and one bad day of
// ours loses nothing. One page at a time for each ocean, five minutes apart. The admin's button that stops the market alerts
// (phone.ts) stops this too.
import type { Db } from "./db";
import { OCEANS } from "./names";

export interface DayRecord { day: string; battles: number; wins: number; losses: number; pvpWins: number; pvpLosses: number; seconds: number }
/** One crew's week. `move`: places won since last week in the same division; null: it wasn't in it. `from`: the division it came
 *  from. `top`: how many weeks in a row it's been first. */
export interface Standing { id: number; name: string; battles: number; wins: number; losses: number; days: number; seconds: number; division: Division | null; place: number; move: number | null; from?: Division; top?: number }
export interface Week { week: string; crews: Standing[] }
export type Division = "Krakens" | "Sharks" | "Crabs";
export const DIVISIONS: { name: Division; from: number; text: string }[] = [{ name: "Krakens", from: 150, text: "150 battles or more" }, { name: "Sharks", from: 50, text: "50 to 149 battles" }, { name: "Crabs", from: 10, text: "10 to 49 battles" }];
export const FEWEST = 10;

const DAY = 86_400, HOUR = 3600, PATIENCE = 20_000, LOOK_HOUR = 12; // UTC: the game's day is over, and its nightly restart too
const FORGET = 60 * DAY; // off the list for this long: no longer read
const AGENT = { "User-Agent": "Barnacle/1 (helper app for Puzzle Pirates; crew battle records, two looks a week)" };
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY * 1000).toISOString().slice(0, 10);
export const gameDay = (now: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(now * 1000));
export const mondayOf = (day: string) => addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
/** The last time a look was due on this weekday (1: Monday, 4: Thursday), in seconds. */
const lastLook = (now: number, weekday: number) => { const d = new Date(now * 1000), today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 1000 + LOOK_HOUR * HOUR, at = today - ((d.getUTCDay() - weekday + 7) % 7) * DAY; return at > now ? at - 7 * DAY : at; };
const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'").replace(/&amp;/g, "&");
/** A crew's name, without anything a page or the press would read as its own. */
const clean = (s: string) => plain(s).replace(/[\u0000-\u001f\u007f[\]{}<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 50);

/** The crews on an ocean's public fame list. Null: this isn't the list. */
export function crewList(html: string): { id: number; name: string }[] | null {
  const all = new Map<number, string>();
  for (const [, id, name] of html.matchAll(/crew\/info\.wm\?crewid=(\d{1,12})[^>]*>([^<]+)</g)) if (clean(name)) all.set(+id, clean(name));
  return all.size ? [...all].map(([id, name]) => ({ id, name })) : null;
}

/** The days on a crew's battle record. Only days with a battle are on it, so none is an answer too. Null: this isn't the page. */
export function battleDays(html: string): DayRecord[] | null {
  // A crew that hasn't fought all week has the page without the table
  if (!html.includes("Overall battle stats") && html.includes("Crew Battle Records") && html.includes("Recent PVP battles") && html.includes("Back to crew info")) return [];
  const start = html.indexOf("Overall battle stats"), table = start < 0 ? "" : html.slice(start, html.indexOf("</table>", start) + 1 || undefined);
  if (!table) return null;
  const out: DayRecord[] = [];
  for (const row of table.split(/<tr[^>]*>/i)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => plain(m[1]).replace(/\s+/g, " ").trim());
    if (cells.length < 7 || !/^\d{4}-\d\d-\d\d$/.test(cells[0])) continue;
    const n = cells.slice(1, 6).map((c) => (/^[\d,]{1,9}$/.test(c) ? +c.replace(/,/g, "") : NaN));
    if (n.some(Number.isNaN)) return null; // the page has changed: better no numbers than wrong ones
    const time = (unit: string) => +(new RegExp(`(\\d+) ${unit}`).exec(cells[6])?.[1] ?? 0);
    out.push({ day: cells[0], battles: n[0], wins: n[1], losses: n[2], pvpWins: n[3], pvpLosses: n[4], seconds: time("hour") * 3600 + time("min") * 60 + time("sec") });
  }
  return out;
}

const rate = (c: { wins: number; losses: number }) => (c.wins + c.losses ? c.wins / (c.wins + c.losses) : 0);
/** The share of its battles a crew won. Those that nobody won or lost don't count. */
export const percent = (c: { wins: number; losses: number }) => Math.round(rate(c) * 100);

/** The week's table: each crew in its division, the best share of battles won first. */
export function standings(crews: Omit<Standing, "division" | "place" | "move">[], before: Week | null): Standing[] {
  const was = new Map(before?.crews.map((c) => [c.id, c]));
  return [...DIVISIONS.map((d) => d.name), null].flatMap((division) => crews
    .filter((c) => (c.wins + c.losses ? DIVISIONS.find((d) => c.battles >= d.from)?.name ?? null : null) === division)
    .sort((a, b) => rate(b) - rate(a) || b.wins - a.wins || a.id - b.id)
    .map((c, i): Standing => {
      const old = was.get(c.id), same = !!old && old.division === division && !!division;
      return { ...c, division, place: division ? i + 1 : 0, move: same ? old.place - (i + 1) : null, ...(old?.division && division && !same ? { from: old.division } : {}), ...(division && i === 0 ? { top: same && old.place === 1 ? (old.top ?? 1) + 1 : 1 } : {}) };
    }));
}

/** From the Worker's timer, every five minutes: one page for each ocean, if one is due. */
export async function leagueLook(db: Db, now: number): Promise<void> {
  try { if (await db.prepare("SELECT 1 AS x FROM phone_market WHERE ocean = '*'").first()) return; } catch { return; }
  await Promise.all(OCEANS.map((ocean) => oceanLook(db, ocean, now).catch((err) => console.warn(`Crew League, ${ocean}:`, err instanceof Error ? err.message : err))));
}

const page = async (url: string) => { const res = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(PATIENCE) }).catch(() => null); return res?.ok ? res.text() : null; };

async function oceanLook(db: Db, ocean: string, now: number): Promise<void> {
  const monday = lastLook(now, 1), due = Math.max(monday, lastLook(now, 4)), site = `https://${ocean.toLowerCase()}.puzzlepirates.com`;
  const state = await db.prepare("SELECT since, listed_at, tried_at FROM league_oceans WHERE ocean = ?").bind(ocean).first<{ since: string; listed_at: number; tried_at: number }>();
  if ((state?.listed_at ?? 0) < due && now - (state?.tried_at ?? 0) >= HOUR) {
    // Noted before asking, so a look that the server cuts off counts too
    await db.prepare("INSERT INTO league_oceans (ocean, since, tried_at) VALUES (?, ?, ?) ON CONFLICT (ocean) DO UPDATE SET tried_at = excluded.tried_at").bind(ocean, addDays(gameDay(now), -7), now).run();
    const text = await page(`${site}/ratings/top_fame_97.html`), crews = text && crewList(text);
    if (!crews) return;
    await db.batch([
      ...crews.map((c) => db.prepare("INSERT INTO league_crews (ocean, id, name, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (ocean, id) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at").bind(ocean, c.id, c.name, now)),
      // The first list decides from which day on every battle is known: a week that starts before that gets no table
      db.prepare("UPDATE league_oceans SET listed_at = ?, since = CASE WHEN listed_at = 0 THEN ? ELSE since END WHERE ocean = ?").bind(now, addDays(gameDay(now), -7), ocean),
    ]);
    return;
  }
  const next = await db.prepare("SELECT id FROM league_crews WHERE ocean = ? AND hidden = 0 AND read_at < ? AND tried_at <= ? AND seen_at > ? ORDER BY read_at, id LIMIT 1").bind(ocean, due, now - HOUR, now - FORGET).first<{ id: number }>();
  if (next) {
    await db.prepare("UPDATE league_crews SET tried_at = ? WHERE ocean = ? AND id = ?").bind(now, ocean, next.id).run();
    const text = await page(`${site}/yoweb/crew/battleinfo.wm?crewid=${next.id}`), days = text && battleDays(text), today = gameDay(now);
    if (!days) return;
    await db.batch([
      ...days.filter((d) => d.day < today).map((d) => db.prepare("INSERT OR REPLACE INTO league_days (ocean, crew, day, battles, wins, losses, pvp_wins, pvp_losses, seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(ocean, next.id, d.day, d.battles, d.wins, d.losses, d.pvpWins, d.pvpLosses, d.seconds)),
      db.prepare("UPDATE league_crews SET read_at = ? WHERE ocean = ? AND id = ?").bind(now, ocean, next.id),
    ]);
    return;
  }
  // Every crew has been read since Monday, or a day has passed and some page still doesn't answer: last week's table
  const week = addDays(mondayOf(gameDay(monday)), -7);
  if (!state?.listed_at || state.listed_at < monday && now - monday < DAY || week < state.since) return;
  if (await db.prepare("SELECT 1 AS x FROM league_weeks WHERE ocean = ? AND week = ?").bind(ocean, week).first()) return;
  if (now - monday < DAY && (await db.prepare("SELECT 1 AS x FROM league_crews WHERE ocean = ? AND hidden = 0 AND read_at < ? AND seen_at > ? LIMIT 1").bind(ocean, monday, now - FORGET).first())) return;
  await makeWeek(db, ocean, week, now);
}

export async function makeWeek(db: Db, ocean: string, week: string, now: number): Promise<void> {
  const rows = (await db.prepare(`SELECT d.crew AS id, c.name AS name, SUM(d.battles) AS battles, SUM(d.wins) AS wins, SUM(d.losses) AS losses, COUNT(*) AS days, SUM(d.seconds * d.battles) / MAX(1, SUM(d.battles)) AS seconds
    FROM league_days d JOIN league_crews c ON c.ocean = d.ocean AND c.id = d.crew WHERE d.ocean = ? AND d.day BETWEEN ? AND ? AND d.battles > 0 AND c.hidden = 0 GROUP BY d.crew`).bind(ocean, week, addDays(week, 6)).all<Omit<Standing, "division" | "place" | "move">>()).results;
  if (!rows.length) return;
  await db.prepare("INSERT OR IGNORE INTO league_weeks (ocean, week, made_at, crews) VALUES (?, ?, ?, ?)").bind(ocean, week, now, JSON.stringify(standings(rows, await leagueWeek(db, ocean, addDays(week, -7))))).run();
}

const hiddenIn = async (db: Db, ocean: string) => new Set((await db.prepare("SELECT id FROM league_crews WHERE ocean = ? AND hidden = 1").bind(ocean).all<{ id: number }>()).results.map((r) => r.id));
/** Without the crews that asked to be left out since: the ones after them move up. */
function shown(row: { week: string; crews: string }, hidden: Set<number>): Week {
  const place = new Map<string, number>();
  return { week: row.week, crews: (JSON.parse(row.crews) as Standing[]).filter((c) => !hidden.has(c.id)).map((c) => { if (!c.division) return c; const n = (place.get(c.division) ?? 0) + 1; place.set(c.division, n); return { ...c, place: n }; }) };
}
/** An ocean's finished weeks, newest first. */
export async function leagueWeeks(db: Db, ocean: string, most: number): Promise<Week[]> {
  const hidden = await hiddenIn(db, ocean);
  return (await db.prepare("SELECT week, crews FROM league_weeks WHERE ocean = ? ORDER BY week DESC LIMIT ?").bind(ocean, most).all<{ week: string; crews: string }>()).results.map((r) => shown(r, hidden));
}
export async function leagueWeek(db: Db, ocean: string, week: string): Promise<Week | null> {
  const row = await db.prepare("SELECT week, crews FROM league_weeks WHERE ocean = ? AND week = ?").bind(ocean, week).first<{ week: string; crews: string }>();
  return row ? shown(row, await hiddenIn(db, ocean)) : null;
}
/** For the Bugle: last week's table, if there is one. Never throws. */
export async function lastWeek(db: Db, ocean: string, now: number): Promise<Week | null> {
  try { return await leagueWeek(db, ocean, addDays(mondayOf(gameDay(now)), -7)); } catch { return null; } // migration 0021 not run yet
}
export const findCrews = async (db: Db, ocean: string, name: string) => (await db.prepare("SELECT id, name FROM league_crews WHERE ocean = ? AND hidden = 0 AND instr(lower(name), lower(?)) > 0 ORDER BY lower(name) = lower(?) DESC, name LIMIT 12").bind(ocean, name, name).all<{ id: number; name: string }>()).results;
export const crewOf = (db: Db, ocean: string, id: number) => db.prepare("SELECT id, name FROM league_crews WHERE ocean = ? AND id = ? AND hidden = 0").bind(ocean, id).first<{ id: number; name: string }>();
/** A crew's year so far, from the days kept. */
export const crewYear = (db: Db, ocean: string, id: number, year: string) => db.prepare("SELECT COUNT(*) AS days, COALESCE(SUM(battles), 0) AS battles, COALESCE(SUM(wins), 0) AS wins, COALESCE(SUM(losses), 0) AS losses, MIN(day) AS first FROM league_days WHERE ocean = ? AND crew = ? AND day BETWEEN ? AND ? AND battles > 0").bind(ocean, id, `${year}-01-01`, `${year}-12-31`).first<{ days: number; battles: number; wins: number; losses: number; first: string | null }>();

export interface Award { crew: Standing; text: string }
/** The awards beside the tables: only the ones a week really has. */
export function awards(w: Week): Award[] {
  const all = w.crews.filter((c) => c.division), best = (list: Standing[], by: (c: Standing) => number) => [...list].sort((a, b) => by(b) - by(a))[0] as Standing | undefined;
  const busy = best(w.crews, (c) => c.battles), climb = climber(w), reign = best(all.filter((c) => (c.top ?? 0) > 1), (c) => c.top!), win = best(all, rate), days = best(all.filter((c) => c !== busy), (c) => c.days * 1000 + c.battles);
  return [busy && { crew: busy, text: `most battles: ${busy.battles.toLocaleString("en-US")}` }, climb ? { crew: climb, text: `biggest climb: ${climb.move} places` } : win && { crew: win, text: `best of all: ${percent(win)}% won` },
    reign ? { crew: reign, text: `longest at the top: ${reign.top} weeks` } : days && { crew: days, text: `at sea ${days.days} ${days.days === 1 ? "day" : "days"} of 7` }].filter((a): a is Award => !!a);
}
/** The crew that won the most places, at least two. */
export const climber = (w: Week): Standing | undefined => w.crews.filter((c) => (c.move ?? 0) > 1).sort((a, b) => b.move! - a.move! || a.place - b.place)[0];

// ---------- The admin page ----------

export async function leagueSection(db: Db, btn: (label: string, fields: Record<string, string>, cls?: string) => string, esc: (s: string) => string, token: string): Promise<string> {
  try {
    const back = "/admin#league", rows = (await db.prepare(`SELECT o.ocean, o.since, (SELECT COUNT(*) FROM league_crews c WHERE c.ocean = o.ocean) AS crews, (SELECT COUNT(*) FROM league_days d WHERE d.ocean = o.ocean) AS days, (SELECT MAX(day) FROM league_days d WHERE d.ocean = o.ocean) AS last, (SELECT MAX(week) FROM league_weeks w WHERE w.ocean = o.ocean) AS week FROM league_oceans o ORDER BY o.ocean`).all<{ ocean: string; since: string; crews: number; days: number; last: string | null; week: string | null }>()).results;
    const hidden = (await db.prepare("SELECT ocean, id, name FROM league_crews WHERE hidden = 1 ORDER BY ocean, name").all<{ ocean: string; id: number; name: string }>()).results;
    return `<h2 id="league">The Crew League</h2>
<p><a href="https://barnacle.here/league">barnacle.here/league</a>. Each crew's public battle record is read twice a week, and a new table comes out every Monday. "Stop market alerts" above stops this too.</p>
${rows.length ? `<table><tr><th>Ocean</th><th>Crews</th><th>Days kept</th><th>From</th><th>Newest day</th><th>Newest table, week of</th></tr>${rows.map((r) => `<tr><td>${esc(r.ocean)}</td><td>${r.crews}</td><td>${r.days}</td><td>${esc(r.since)}</td><td>${esc(r.last ?? "")}</td><td>${esc(r.week ?? "none yet")}</td></tr>`).join("")}</table>` : `<p class="quiet">Nothing read yet.</p>`}
<h3>Leave a crew out</h3><p>For a crew that asks. It goes from every table, and its battles aren't read any more.</p>
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}"><input type="hidden" name="action" value="league-hide"><p><select name="ocean" aria-label="Ocean">${OCEANS.map((o) => `<option>${o}</option>`).join("")}</select> <input name="name" maxlength="50" placeholder="The crew's whole name" required> <button>Leave it out</button></p></form>
${hidden.map((c) => `<p>${esc(c.name)} (${esc(c.ocean)}) ${btn("Put it back", { action: "league-show", ocean: c.ocean, id: String(c.id), back })}</p>`).join("")}`;
  } catch { return ""; } // migration 0021 not run yet
}
export async function leagueAction(db: Db, action: string, form: FormData): Promise<string> {
  const ocean = String(form.get("ocean") ?? "");
  if (action === "league-hide") return (await db.prepare("UPDATE league_crews SET hidden = 1 WHERE ocean = ? AND lower(name) = lower(?)").bind(ocean, String(form.get("name") ?? "").trim()).run()).meta.changes ? "The crew is left out of the league." : "Nothing changed: there's no crew with that whole name.";
  if (action === "league-show") return (await db.prepare("UPDATE league_crews SET hidden = 0 WHERE ocean = ? AND id = ?").bind(ocean, Number(form.get("id"))).run()).meta.changes ? "The crew is back in the league." : "Nothing changed.";
  return "Nothing changed.";
}
