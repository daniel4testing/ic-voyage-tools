// The Blockade League's pages: barnacle.here/league/blockades (Emerald), /league/blockades/<ocean>, and a flag's own page and
// card at /league/blockades/<ocean>/<the game's number for the flag>. `?at=` is a weekend (2027-01-30), a month (2027-01) or a
// year (2027). They share their frame and look with the Crew League (league-shell.ts). Nothing about a visitor is kept.
import { BLOCKADE_OCEANS, bestVictory, busiest, fightsOf, findFlags, flagOf, islands, loserOf, ranked, roundsTable, taken, weekends, type BlockadeOcean, type Fight, type Ranked, type Rounds, type Side, type Table } from "./blockade-league";
import { discord } from "./bugle-view";
import { addDays, gameDay } from "./crew-league";
import { awardBoxes, n0, nth, plural } from "./crew-league-table";
import type { Db } from "./db";
import { SITE, copyLink, dates, finder, leagueAddress, leagueHtml, row } from "./league-shell";
import { esc } from "./moderation";

const TOP = 5, MOST = 40, KINDS = [["Weekend", 10], ["Month", 7], ["Year", 4]] as const;
const AT = /^\d{4}(-\d\d(-\d\d)?)?$/;
const say = (day: string, how: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...how, timeZone: "UTC" });
/** "January 30 and 31, 2027", "January 2027" or "2027" */
export function when(at: string): string {
  if (at.length === 4) return at;
  if (at.length === 7) return say(`${at}-01`, { month: "long", year: "numeric" });
  const next = addDays(at, 1), same = at.slice(0, 7) === next.slice(0, 7), year = at.slice(0, 4) === next.slice(0, 4);
  return `${say(at, { month: "long", day: "numeric", ...(year ? {} : { year: "numeric" }) })} and ${say(next, same ? { day: "numeric" } : { month: "long", day: "numeric" })}, ${next.slice(0, 4)}`;
}
const onOrIn = (at: string) => `${at.length === 10 ? "on" : "in"} ${when(at)}`;
const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
const base = (o: BlockadeOcean) => leagueAddress("blockades", o);
const flagLink = (o: BlockadeOcean, id: number, at: string) => `/league/blockades/${o.toLowerCase()}/${id}?at=${at.slice(0, 7)}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The rounds, winner's first: "2 - 0". Empty when the game didn't say. */
const score = (f: Fight) => { const l = loserOf(f), w = f.sides[f.winner]; return l && w.rounds !== null && l.rounds !== null ? `${w.rounds} - ${l.rounds}` : ""; };

/** Weekend, Month and Year, each going to the newest one inside what's shown now. */
const kinds = (o: string, at: string, all: string[], from: 0 | 1 = 0) => `<nav class="per" aria-label="How long">${KINDS.slice(from).map(([name, n]) => { const to = at.length >= n ? at.slice(0, n) : all.find((w) => w.startsWith(at))?.slice(0, n) ?? at; return `<a href="${esc(`${o}${o.includes("?") ? "&" : "?"}at=${to}`)}"${at.length === n ? ' aria-current="page"' : ""}>${name}</a>`; }).join("")}</nav>`;
/** The arrows: the ones before and after that had blockades. */
function around(o: string, at: string, all: string[], note: string): string {
  const keys = [...new Set(all.map((w) => w.slice(0, at.length)))], to = (k: string | undefined) => (k ? `${o}${o.includes("?") ? "&" : "?"}at=${k}` : null);
  return dates(when(at), to(keys.find((k) => k < at)), to(keys.filter((k) => k > at).at(-1)), note);
}

const box = (title: string, what: string, rows: string[], none: string) => `<div><h4>${title}</h4><small>${what}</small>${rows.length ? `<table><tbody>${rows.join("")}</tbody></table>` : `<p>${none}</p>`}</div>`;
const line = (place: number, name: string, small: string, n: number) => `<tr><td class="p">${place}</td><td>${name}<small>${small}</small></td><td class="n">${n}</td></tr>`;
function boxes(fights: Fight[], o: BlockadeOcean, at: string): string {
  const flags = (t: Table, one: string) => ranked(fights, t).slice(0, TOP).map((r) => line(r.place, `<a href="${flagLink(o, r.id, at)}">${esc(r.name)}</a>`, `of ${plural(r.tried, one)}`, r.won));
  const rounds = (by: "won" | "lost") => roundsTable(fights, by).slice(0, TOP).map((r) => line(r.place, `<a href="${flagLink(o, r.id, at)}">${esc(r.name)}</a>`, by === "won" ? `and lost ${r.lost}` : `and won ${r.won}`, r[by]));
  return `<div class="lg">${box("Best attackers", "Islands taken", flags("attacks", "attack"), "Nobody took an island.")}${box("Best defenders", "Islands kept", flags("defenses", "defense"), "Nobody kept theirs.")}${box("Most fought over", "Times blockaded", islands(fights).slice(0, TOP).map((i) => line(i.place, esc(i.name), i.changed ? `changed hands ${times(i.changed)}` : "never changed hands", i.n)), "")}</div>
<div class="lg duo">${box("Most rounds won", "In all their blockades", rounds("won"), "The game didn't say.")}${box("Most rounds lost", "In all their blockades", rounds("lost"), "The game didn't say.")}</div>`;
}
const named = (x: { names: string[] }) => (x.names.length < 3 ? x.names.join(" and ") : `${x.names.length} flags`);
function awards(fights: Fight[]): string {
  const a = busiest(fights, true), d = busiest(fights, false), changed = fights.filter(taken).length;
  return awardBoxes([...(a ? [[named(a), `attacked the most: ${times(a.n)}${a.names.length > 1 ? " each" : ""}`] as [string, string]] : []), ...(d ? [[named(d), `defended the most: ${times(d.n)}${d.names.length > 1 ? " each" : ""}`] as [string, string]] : []), [`${changed} of ${fights.length}`, "ended with a new owner"]]);
}
function victory(fights: Fight[], all: Fight[], at: string): string {
  const v = bestVictory(fights, all);
  if (!v) return "";
  const kind = KINDS.find(([, n]) => n === at.length)![0].toLowerCase(), { fight: f, winner: w, loser: l, form } = v, rounds = score(f);
  const last = w.points !== null && l.points !== null && w.points > l.points ? `, with ${n0(w.points)} to ${n0(l.points)} points in the last round` : "";
  return `<section class="vic"><div><p class="k">Victory of the ${kind}</p><h3>${esc(w.name)} ${w.attacks ? "took" : "kept"} ${esc(f.island)}</h3><p>They beat ${esc(l.name)}${form ? `, who had won ${plural(form, "blockade")} in the ten weeks before` : ""}.${rounds ? ` It ended ${rounds}${last}.` : ""}</p></div><img src="/bugle/battle.svg" alt="" width="1000" height="480"></section>`;
}
/** Every blockade: who attacked, who defended and who has the island now. `me`: a flag's own list, with the dates. */
function results(fights: Fight[], o: BlockadeOcean, at: string, me?: number): string {
  const flag = (f: Fight, s: Side) => { const won = f.sides[f.winner] === s, name = s.king || !s.id || s.id === me ? esc(capital(s.name)) : `<a href="${flagLink(o, s.id, at)}">${esc(s.name)}</a>`; return won ? `<b>${name}</b><small>${s.attacks ? "took it" : "kept it"}</small>` : name; };
  const side = (f: Fight, attacks: boolean) => f.sides.filter((s) => s.attacks === attacks).map((s) => `<div>${flag(f, s)}</div>`).join("") || "Nobody";
  return `<div class="scroll"><table class="past res"><thead><tr><th>Island</th><th>Attacker</th><th>Defender</th><th>Rounds</th></tr></thead><tbody>${fights.map((f) => `<tr><td>${esc(f.island)}${me ? `<small><a href="${base(o)}?at=${f.weekend}">${say(f.weekend, { month: "short", day: "numeric" })}</a></small>` : ""}</td><td data-l="Attacker">${side(f, true)}</td><td data-l="Defender">${side(f, false)}</td><td>${score(f) || "not known"}</td></tr>`).join("")}</tbody></table></div>`;
}
/** Inside a month its weekends, inside a year its months: how many blockades each. */
function inside(fights: Fight[], o: BlockadeOcean, at: string): string {
  const n = at.length === 4 ? 7 : 10, keys = [...new Set(fights.map((f) => f.weekend.slice(0, n)))].sort().reverse();
  return `<h2>${n === 7 ? "Month by month" : "Weekend by weekend"}</h2><div class="scroll"><table class="past"><thead><tr><th>${n === 7 ? "Month" : "Weekend"}</th><th>Blockades</th><th>Changed hands</th></tr></thead><tbody>${keys.map((k) => { const mine = fights.filter((f) => f.weekend.startsWith(k)); return `<tr><td><a href="${base(o)}?at=${k}">${when(k)}</a></td><td>${mine.length}</td><td>${mine.filter(taken).length}</td></tr>`; }).join("")}</tbody></table></div>`;
}

const search = (o: BlockadeOcean, said: string, value: string) => `<section class="look"${said ? ' id="found"' : ""}>${finder(`/league/blockades/${o.toLowerCase()}#found`, "flag", value)}${said}</section>`;
const empty = (o: BlockadeOcean) => leagueHtml({ league: "blockades", ocean: o, title: `The Blockade League, ${o} Ocean`, about: "Which Puzzle Pirates flags take and keep the most islands? New results every Monday.", address: base(o),
  body: `<h2>No blockades yet</h2><p>The first results come on the Monday after the next blockades. Barney has a good seat and a bag of nuts.</p>` });

async function leaguePage(db: Db, o: BlockadeOcean, asked: string | null, looked: string, said: string, now: number): Promise<Response> {
  const all = await weekends(db, o);
  if (!all.length) return empty(o);
  const at = asked && all.some((w) => w.startsWith(asked)) ? asked : all[0].slice(0, 7), { fights, all: near } = await fightsOf(db, o, at);
  const n = new Set(fights.map((f) => f.weekend)).size, changed = fights.filter(taken).length, sum = plural(fights.length, "blockade");
  const running = fights.some((f) => f.weekend === all[0]) && gameDay(now) < addDays(all[0], 2) ? " so far" : ""; // on a weekend that isn't over
  const note = at.length === 10 ? `${sum}${running}, ${changed} ${changed === 1 ? "island" : "islands"} changed hands` : `${sum} on ${plural(n, "weekend")}${running}`;
  const best = ranked(fights, "attacks")[0], address = at === all[0].slice(0, 7) ? base(o) : `${base(o)}?at=${at}`;
  return leagueHtml({ league: "blockades", ocean: o, title: `The Blockade League, ${o} Ocean, ${when(at)}`, about: `${sum} ${onOrIn(at)}, and ${changed} changed hands.${best ? ` ${best.name} took ${plural(best.won, "island")}.` : ""}`, address, index: address === base(o),
    body: `${row(around(base(o), at, all, note), kinds(base(o), at, all))}${victory(fights, near, at)}${at.length === 10 ? results([...fights].reverse(), o, at) : `${boxes(fights, o, at)}${awards(fights)}${inside(fights, o, at)}`}${search(o, said, looked)}` });
}

// ---------- A flag's own page ----------

const BRAGS: Record<Table, [button: string, what: string, place: string]> = { attacks: ["Attacks", "islands taken", "attacker"], defenses: ["Defenses", "islands kept", "defender"], wins: ["All wins", "blockades won", "flag"] };
const TABLES = Object.keys(BRAGS) as Table[];
export interface FlagWeek { at: string; name: string; brag: Table; of: Record<Table, { won: number; tried: number }>; rank: Ranked | null; outOf: number; rounds: Pick<Rounds, "won" | "lost"> }
/** "of 5 attackers": everybody who tried, won or not. */
const roundsOf = (x: FlagWeek) => `Rounds: ${x.rounds.won} won, ${x.rounds.lost} lost`;
const among = (x: FlagWeek) => `of ${plural(x.outOf, BRAGS[x.brag][2])}`;
/** A flag's month or year. `rank`: null when it won nothing of what the card brags about. */
export function flagWeek(fights: Fight[], id: number, name: string, at: string, asked: Table | null): FlagWeek {
  const tried = (t: Table) => { let won = 0, n = 0; for (const f of fights) f.sides.forEach((s, i) => { if (s.id === id && !s.king && (t === "wins" || s.attacks === (t === "attacks"))) { n++; if (i === f.winner) won++; } }); return { won, tried: n }; };
  const of = { attacks: tried("attacks"), defenses: tried("defenses"), wins: tried("wins") };
  // Unless somebody picked: what it did best
  const places = TABLES.map((t) => [t, ranked(fights, t).find((r) => r.id === id)?.place ?? Infinity] as const), brag = asked ?? [...places].sort((a, b) => a[1] - b[1])[0][0], table = ranked(fights, brag);
  const r = roundsTable(fights, "won").find((x) => x.id === id) ?? roundsTable(fights, "lost").find((x) => x.id === id);
  return { at, name, brag, of, rounds: { won: r?.won ?? 0, lost: r?.lost ?? 0 }, rank: table.find((r) => r.id === id) ?? null, outOf: new Set(fights.flatMap((f) => f.sides.filter((s) => s.id > 0 && !s.king && (brag === "wins" || s.attacks === (brag === "attacks"))).map((s) => s.id))).size };
}
const fact = (x: FlagWeek, t: Table) => (t === "wins" || !x.of[t].tried ? n0(x.of[t].won) : `${x.of[t].won} of ${x.of[t].tried}`);

/** Discord's card under a link to a flag's month or year (see bugle-view.ts). */
export function flagCard(o: string, x: FlagWeek, address: string): string {
  const text = (content: string) => ({ type: 10, content }), link = (label: string, url: string) => ({ type: 2, style: 5, label, url });
  return JSON.stringify({ component: { type: 17, accent_color: 0xd1b82a, components: [
    { type: 9, components: [text(`-# The Blockade League · ${o} · ${when(x.at)}`), text(`## ${discord(x.name)}`), text(x.rank ? `**${nth(x.rank.place)}** ${among(x)}` : `${plural(x.of.wins.tried, "blockade")} fought`)], accessory: { type: 11, media: { url: `${SITE}/img/barnacle-icon.png` } } },
    { type: 12, items: [{ media: { url: `${SITE}/bugle/battle.png` } }] }, text([x.brag, ...TABLES.filter((t) => t !== x.brag)].map((t) => `**${fact(x, t)}** ${BRAGS[t][1]}`).join("  ·  ") + `\n${roundsOf(x)}`), { type: 14 },
    { type: 1, components: [link("See the flag", address), link("See the whole league", `${SITE}${leagueAddress("blockades", o as BlockadeOcean)}`)] },
  ] } }).replace(/</g, "\\u003c");
}

async function flagPage(db: Db, o: BlockadeOcean, flag: { id: number; name: string; fights: Fight[] }, asked: string | null, brag: Table | null): Promise<Response> {
  const all = [...new Set(flag.fights.map((f) => f.weekend))].sort().reverse(), wanted = asked?.slice(0, 7), at = wanted && all.some((w) => w.startsWith(wanted)) ? wanted : all[0].slice(0, 7);
  const x = flagWeek((await fightsOf(db, o, at)).fights, flag.id, flag.name, at, brag), path = `/league/blockades/${o.toLowerCase()}/${flag.id}`, to = (t: Table) => `${path}?brag=${t}&at=${at}`, address = `${SITE}${to(x.brag)}`;
  const mine = flag.fights.filter((f) => f.weekend.startsWith(at)).reverse(), wins = x.of.wins;
  const card = `<section class="card"><p class="k">The Blockade League · ${o} · ${when(at)}</p><h2>${esc(flag.name)}</h2>${x.rank ? `<p class="pl"><b>${nth(x.rank.place)}</b><span>${among(x)}<br><em>won ${x.rank.won} of ${x.rank.tried}</em></span></p>` : `<p class="few">${plural(wins.tried, "blockade")} fought. Next time, me hearties.</p>`}<ul class="facts">${TABLES.map((t) => `<li${t === x.brag ? ' class="on"' : ""}><b>${fact(x, t)}</b>${BRAGS[t][1]}</li>`).join("")}</ul><p class="rounds">${roundsOf(x)}</p><img src="/bugle/battle.svg" alt="" width="1000" height="480"><p class="f">barnacle.here/league</p></section>`;
  return leagueHtml({ league: "blockades", ocean: o, title: `${flag.name} in the Blockade League`, about: `${o} Ocean, ${when(at)}. Won ${wins.won} of ${plural(wins.tried, "blockade")}.`, address: `${path}?at=${at}`, card: flagCard(o, x, address),
    body: `<p class="back"><a href="${base(o)}?at=${at}">The whole league</a></p>${row(around(path, at, all, `${plural(mine.length, "blockade")}`), kinds(path, at, all, 1))}<div class="two">${card}<section class="share"><h3>Share the card</h3><p>Brag about</p><p class="sw">${TABLES.map((t) => (t === x.brag ? `<b aria-current="true">${BRAGS[t][0]}</b>` : `<a href="${esc(to(t))}">${BRAGS[t][0]}</a>`)).join("")}</p>${copyLink(address)}<p class="small">Bookmark <a href="${path}">this page</a>: it always opens on yer flag's newest month.</p></section></div><h2>Its blockades</h2>${results(mine.slice(0, MOST), o, at, flag.id)}` });
}

/** barnacle.here/league/blockades and everything under it. Null: not its address. */
export async function handleBlockades(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), m = /^\/league\/blockades(?:\/([a-z]+)(?:\/(\d{1,12}))?)?\/?$/i.exec(url.pathname);
  if (!m) return null;
  // Obsidian has no blockades, but the tab is there on every ocean
  if (m[1]?.toLowerCase() === "obsidian" && !m[2] && (request.method === "GET" || request.method === "HEAD")) return leagueHtml({ league: "blockades", ocean: "Obsidian", title: "The Blockade League, Obsidian Ocean", about: "There are no blockades on Obsidian.", address: leagueAddress("blockades", "Obsidian"), body: `<h2>No blockades on Obsidian</h2><p>Its islands stay where they are. Pick another ocean above to see who's fighting.</p>` });
  const o = BLOCKADE_OCEANS.find((x) => x.toLowerCase() === (m[1] ?? "Emerald").toLowerCase());
  if (!o) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const q = url.searchParams, at = AT.test(q.get("at") ?? "") ? q.get("at") : null, brag = TABLES.find((t) => t === q.get("brag")) ?? null;
  try {
    if (m[2]) {
      const flag = await flagOf(db, o, +m[2]);
      return flag ? await flagPage(db, o, flag, at, brag) : leagueHtml({ league: "blockades", ocean: o, title: "No such flag · The Blockade League", about: "New results every Monday.", address: base(o), status: 404, body: `<h1>That flag isn't here</h1><p>Look for it by name, or <a href="${base(o)}">see the whole league</a>.</p>${finder(`/league/blockades/${o.toLowerCase()}#found`, "flag")}` });
    }
    const looked = (q.get("flag") ?? "").replace(/\s+/g, " ").trim().slice(0, 50), found = looked ? await findFlags(db, o, looked) : [];
    if (found.length && (found.length === 1 || found[0].name.toLowerCase() === looked.toLowerCase())) return Response.redirect(`${url.origin}/league/blockades/${o.toLowerCase()}/${found[0].id}`, 302);
    const said = !looked ? "" : found.length ? `<ul class="found">${found.map((f) => `<li><a href="/league/blockades/${o.toLowerCase()}/${f.id}">${esc(f.name)}</a></li>`).join("")}</ul>` : `<p role="status">No flag called "${esc(looked)}" has fought a blockade on ${o} since we started counting.</p>`;
    return await leaguePage(db, o, at, looked, said, Math.floor(Date.now() / 1000));
  } catch (err) {
    console.warn("Blockade League page:", err instanceof Error ? err.message : err); // migration 0022 not run yet
    return empty(o);
  }
}
