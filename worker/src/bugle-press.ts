// 1.8: The Barnacle Bugle's press: turns one run's facts into one issue. A line is only printed when every fact it needs is
// known, and lines this captain's last issues used wait their turn. Pirates' names stay marked in the text ("[[Name]]"), so
// a pirate who takes their name off later is gone from every line of it (bugle-view.ts).
import type { BlockadeNews, BlockadeResult } from "./bugle-blockades";
import type { Edition } from "./bugle-edition";
import { JOKES as P } from "./bugle-jokes";

export type ExpeditionKind = keyof typeof P.exp;
export interface BattleFact { name: string; type: string | null; win: boolean; poe: number | null; greedies: Record<string, number> }
export interface ExpeditionFact { kind: ExpeditionKind; king: string | null; won: boolean; after: number }
export interface EntryFact { ink: number; eggs: number; pods: number; other: number; bombs: number }
interface CommonFacts {
  ocean: string; captain: string; ship: string | null;
  /** The captain's own date and hour: "2026-12-29", 0 to 23. */
  day: string; hour: number; minutes: number | null;
  /** Everybody who sailed, the captain too. A pirate who asked never to be named is "" everywhere. `stayed`: aboard when the booty was divided. */
  crew: string[]; stayed: string[]; fresh: string[]; regular: { name: string; trips: number } | null;
  sunk: boolean;
}
export interface PillageFacts extends CommonFacts { kind: "pillage"; battles: BattleFact[]; ex: ExpeditionFact[]; rumOut: boolean }
export interface KrakenFacts extends CommonFacts { kind: "kraken"; entries: EntryFact[]; by: Record<string, number>; lost: boolean }
export interface AtlantisFacts extends CommonFacts { kind: "atlantis"; place: string | null; segments: number; citadels: number; boxes: { sunken: number; ancient: number; ante: number } | null }
export type Facts = PillageFacts | KrakenFacts | AtlantisFacts;

export type Icon = "swords" | "skull" | "pirate" | "star" | "bottle" | "compass" | "scroll" | "anchor" | "book" | "ball" | "coin" | "chest" | "kraken";
export interface Stop { a: string; b: string; v: string; k: "" | "top" | "lost" | "ex" }
export interface Issue {
  title: string; scene: string; tag: string; price: string; head: string; sub: string; caption: string; storyhead: string; quote: string; closing: string;
  date: string; ocean: string; captain: string;
  nums: [string, string][]; story: string[]; ex: { icon: string; label: string; story: string }[];
  stops: Stop[]; haul: [string, string][]; wanted: [Icon, string, string][]; notices: [string, string][];
  stop: { rare: boolean; label: string; head: string; text: string } | null; legend: string | null;
  /** Mondays: the weekend's blockades, [island, what happened]. */
  blockades?: { intro: string; list: Pair[] };
  /** The paper about a whole ocean, made on the admin page (bugle-edition.ts). */
  edition?: Edition;
}

/** mulberry32: numbers that look random and are the same for the same seed. */
export const seeded = (s: number) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const n0 = (x: number) => x.toLocaleString("en-US");
export const mark = (name: string) => `[[${name}]]`;
/** The text as people read it. `hidden`: lower-case names that don't want to be in it. */
export function named(text: string, hidden: ReadonlySet<string>): string {
  const s = text.replace(/\[\[([^\]]*)\]\]/g, (_, n: string) => (hidden.has(n.toLowerCase()) ? "a shy pirate" : n));
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const isNamed = (text: string, hidden: ReadonlySet<string>) => [...text.matchAll(/\[\[([^\]]*)\]\]/g)].some((m) => hidden.has(m[1].toLowerCase()));

type Fields = Record<string, string | number | undefined>;
type Pair = [string, string];
const ONE: Record<string, string> = { ships: "ship", losses: "loss", wins: "win", battles: "battle", greedies: "greedy", trips: "trip", times: "time", eggs: "egg", entries: "entry", hauls: "haul", chests: "chest", pirates: "pirate" };

export interface Desk { R: () => number; f: Fields; used: Set<string>; keys: string[]; pick(a: string[], more?: Fields): string; pair(a: Pair[], more?: Fields): Pair; maybe(a: string[], more?: Fields): string | null; fill(s: string, more?: Fields): string }
export function desk(R: () => number, f: Fields, used: Set<string>, keys: string[]): Desk {
  const ok = (s: string, F: Fields) => [...s.matchAll(/\{(\w+)\}/g)].every((m) => F[m[1]] !== undefined);
  const fill = (s: string, more: Fields = {}) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(more[k] ?? f[k] ?? ""))
    .replace(/\b1 (ships|losses|wins|battles|greedies|trips|times|eggs|entries|hauls|chests|pirates)\b/g, (_, x: string) => `1 ${ONE[x]}`);
  const choose = <T extends string | Pair>(a: T[], more: Fields): T | null => {
    const F = { ...f, ...more }, words = (x: T): string[] => (typeof x === "string" ? [x] : [...(x as Pair)]), key = (x: T) => words(x).join("|");
    const can = a.filter((x) => words(x).every((s) => ok(s, F)));
    if (!can.length) return null;
    const fresh = can.filter((x) => !used.has(key(x))), pool = fresh.length ? fresh : can;
    const c = pool[Math.floor(R() * pool.length)];
    used.add(key(c)); keys.push(key(c));
    return c;
  };
  const maybe = (a: string[], more: Fields = {}) => { const c = choose(a, more); return c === null ? null : fill(c, more); };
  return {
    R, f, used, keys, fill, maybe,
    pick: (a, more) => maybe(a, more) ?? "",
    pair: (a, more = {}) => { const c = choose(a, more); return c ? [fill(c[0], more), fill(c[1], more)] : ["", ""]; },
  };
}

const dateOf = (day: string) => new Date(`${day}T12:00:00Z`);
export const longDate = (day: string) => dateOf(day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const weekday = (day: string) => dateOf(day).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
const lasted = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

function common(x: Facts): Fields {
  const f: Fields = { captain: mark(x.captain), ocean: x.ocean, day: weekday(x.day), hour: `${x.hour % 12 || 12} o'clock` };
  if (x.ship) f.ship = x.ship, f.shipcaps = x.ship.toUpperCase();
  if (x.crew.length > 1) f.aboard = x.crew.length;
  if (x.minutes !== null) f.time = x.minutes >= 60 ? lasted(x.minutes) : `${x.minutes} minutes`;
  return f;
}
/** What the poster lines may say about somebody without a number. */
function posters(d: Desk) {
  const on = new Set<string>(), wanted: Issue["wanted"] = [];
  const post = (icon: Icon, name: string | undefined, list: string[], more: Fields = {}) => {
    if (!name || on.has(name) || wanted.length > 3) return;
    const s = d.maybe(list, more);
    if (s) on.add(name), wanted.push([icon, mark(name), s]);
  };
  return { on, wanted, post };
}
const sortedBy = (by: Record<string, number>) => Object.entries(by).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
export function shuffled<T>(d: Desk, a: T[]): T[] { const out = [...a]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(d.R() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }
export function scraps(d: Desk, n: number): Pair[] {
  return shuffled<() => Pair>(d, [() => d.pair(P.ads), () => ["Weather", d.pick(P.weather)], () => ["Correction", d.pick(P.corrections)], () => d.pair(P.lost), () => ["Letters", d.pick(P.letters)], () => ["Yer stars", d.pick(P.stars)], () => ["Handy tip", d.pick(P.tips)], () => ["Sport", d.pick(P.sport)]])
    .slice(0, n).map((make) => make());
}

const LEGEND_CAPTION: Record<string, string> = { kevin: "Kevin, editor.", blank: "A photograph of nothing happening.", thanks: "Barney, off duty.", golden: "Far off, something winked.", reverse: "The attack, as seen by the victims.", future: "Barney, tomorrow." };
export type Luck = "real" | "plain" | "rare" | "legend";
/** Stop press: coincidences and special days always, a Barney File 1 in 10, a legendary front page 1 in 200. */
function extras(o: Issue, d: Desk, x: Facts, odd: Pair[], luck: Luck) {
  const at = dateOf(x.day), md = x.day.slice(5), day = P.dates[md] ? md : at.getUTCDay() === 5 && at.getUTCDate() === 13 ? "fri13" : null;
  const z = d.R(), first = Math.floor(d.R() * P.rare.length), one = d.R();
  if (luck === "rare" || (luck === "real" && z >= 0.005 && z < 0.105)) {
    let k = first;
    while (d.used.has(`file${k}`) && (k + 1) % P.rare.length !== first) k = (k + 1) % P.rare.length;
    d.keys.push(`file${k}`);
    o.stop = { rare: true, label: `Barney File ${k + 1} of ${P.rare.length}`, head: P.rare[k][0], text: P.rare[k][1] };
  } else if (day) o.stop = { rare: false, label: "Stop press", head: d.fill(P.dates[day][0]), text: d.fill(P.dates[day][1]) };
  else if (odd.length) { const c = odd[Math.floor(one * odd.length)]; o.stop = { rare: false, label: "Stop press", head: c[0], text: c[1] }; }
  if (luck === "legend" || (luck === "real" && z < 0.005)) {
    const can = P.legend.filter(([k]) => x.kind === "pillage" || (k !== "reverse" && k !== "kevin"));
    const [k, h, t] = can[Math.floor(one * can.length)], more = { ship: d.f.ship ?? "ship", shipcaps: d.f.shipcaps ?? "SHIP", top: d.f.top ?? d.f.captain };
    Object.assign(o, { legend: k, head: d.fill(h, more), sub: "", story: [d.fill(t, more)], stop: null, scene: `l-${k}`, caption: LEGEND_CAPTION[k] ?? o.caption });
    if (k === "reverse") o.title = "The Brigand Bugle";
    if (k === "kevin") o.title = "The Kevin Bugle", o.tag = "KEVIN KEVIN KEVIN.";
    if (k === "future") o.date = "Tomorrow";
  }
}

const KIND_STOP: Record<ExpeditionKind, Pair> = { king: ["Brigand", "King"], viking: ["Viking", "raid"], yeti: ["A", "yeti"], wreck: ["Sunken", "ship"], buried: ["Buried", "treasure"], black: ["The Black", "Ship"], vampire: ["Vampirate", "ship"], merchant: ["Merchant", "galleon"], forage: ["Foraging", "trip"] };
const split = (name: string): Pair => { const [a, ...b] = name.split(" "); return [a, b.join(" ")]; };

function pillage(x: PillageFacts, R: () => number, used: Set<string>, luck: Luck): { issue: Issue; keys: string[] } {
  const w = x.battles.filter((b) => b.win), l = x.battles.filter((b) => !b.win), W = w.length, L = l.length;
  // Every win's cut, or no totals at all: a sum with one missing would be wrong
  const cuts = w.every((b) => b.poe !== null) && W > 0, total = cuts ? w.reduce((s, b) => s + b.poe!, 0) : 0;
  const rich = cuts && total > 0 ? [...w].sort((a, b) => b.poe! - a.poe!)[0] : null;
  const count: Record<string, number> = {}, wins: Record<string, number> = {}, burst: Record<string, number> = {};
  for (const b of w) for (const [n, k] of Object.entries(b.greedies)) if (k > 0) count[n] = (count[n] ?? 0) + k, wins[n] = (wins[n] ?? 0) + 1, burst[n] = Math.max(burst[n] ?? 0, k);
  const all = sortedBy(count), gt = all.reduce((s, [, n]) => s + n, 0), g = all.filter(([n]) => n), f = common(x), keys: string[] = [];
  f.battles = W + L;
  if (W) f.wins = W;
  if (total) f.poe = n0(total);
  if (rich) { f.richest = rich.name; f.richpoe = n0(rich.poe!); if (rich.type) f.richtype = rich.type; }
  if (L) f.losses = L, f.lostship = l[0].name;
  if (gt) f.greedies = gt;
  if (g[0]?.[1] > 1) f.top = mark(g[0][0]), f.topn = g[0][1];
  if (g[1]?.[1] > 1) f.second = mark(g[1][0]), f.secondn = g[1][1];
  if (x.regular) f.fan = mark(x.regular.name), f.fann = x.regular.trips;
  const d = desk(R, f, used, keys), topn = Number(f.topn ?? 0), secondn = Number(f.secondn ?? 0);

  const heads: [string, number][] = [], add = (k: string, wt: number, c: boolean) => { if (c) heads.push([k, wt]); };
  add("sunk", 40, x.sunk); add("rumout", 9, x.rumOut); add("perfect", 4, W > 3 && !L); add("win", 4, W >= 2 && W > 2 * L); add("mixed", 4, W > 0 && L > 0 && W <= 2 * L && W >= L);
  add("loss", 9, W > 0 && L > W); add("allloss", 30, !W); add("greedy", 5, topn >= 5); add("close", 4, secondn > 0 && topn - secondn === 1 && topn > 3); add("nogreedy", 8, !gt && W > 1);
  add("short", 12, x.minutes !== null && x.minutes < 25); add("long", 8, x.minutes !== null && x.minutes > 200); add("rich", 6, total > 14_000); add("crowd", 2, x.crew.length >= 28); add("few", 3, x.crew.length > 1 && x.crew.length <= 5);
  add("night", 2, x.hour < 4); add("dawn", 2, x.hour >= 5 && x.hour < 8);
  if (!heads.length) heads.push(["win", 1]);
  x.ex.forEach((e, i) => heads.push([`x${i}`, e.kind === "merchant" ? 60 : 200]));
  let t = R() * heads.reduce((s, [, n]) => s + n, 0), lead = heads[0][0];
  for (const [k, n] of heads) { t -= n; if (t < 0) { lead = k; break; } }
  const main = lead.startsWith("x") ? x.ex[Number(lead.slice(1))] : null, king = (e: ExpeditionFact | null) => ({ king: e?.king ?? "Royalty" });
  const about = main && P.exp[main.kind], list = about && main ? (main.kind === "king" && !main.won ? about.lost! : main.kind === "black" && main.won ? about.won! : about.head) : P.head[lead];
  const bad = L > W, scene = main?.kind ?? x.ex[0]?.kind ?? (x.sunk ? "sunk" : bad ? "bad" : "battle");
  const gun = ["battle", "king", "viking", "black", "vampire", "merchant"].includes(scene);
  const o: Issue = {
    title: "The Barnacle Bugle", scene, tag: d.pick(P.tag), price: d.pick(P.price), date: longDate(x.day), ocean: x.ocean, captain: mark(x.captain),
    head: d.maybe(list, king(main)) ?? d.pick(P.head[W ? "win" : "allloss"]), sub: (R() < 0.7 ? d.maybe(P.sub[bad ? "loss" : "win"]) : null) ?? d.pick(P.sub.any),
    caption: d.pick(P.caption[gun ? "cannon" : "calm"]), storyhead: d.pick(P.storyhead), quote: d.pick(P.quote), closing: d.pick(P.closing),
    nums: [[`${W} of ${W + L}`, "battles won"]], ex: x.ex.map((e) => ({ icon: P.exp[e.kind].icon, label: e.king ?? P.exp[e.kind].label, story: d.pick(P.exp[e.kind].story, king(e)) })),
    story: [], stops: [], haul: [], wanted: [], notices: [], stop: null, legend: null,
  };
  if (total) o.nums.push([n0(total), "PoE per pirate"]);
  o.nums.push([String(gt), gt === 1 ? "greedy that counted" : "greedies that counted"]);
  if (x.minutes !== null) o.nums.push([lasted(x.minutes), "at sea"]);
  if (x.ex.length) o.nums.push([String(x.ex.length), x.ex.length > 1 ? "expeditions" : "expedition"]);
  o.story = [d.maybe(bad ? P.openloss : P.open), f.top && f.second ? d.maybe(P.second) : null, rich ? d.maybe(P.richpar) : null, L && W ? d.maybe(P.lostpar) : null, x.rumOut ? d.maybe(P.rumpar) : null].filter((s): s is string => !!s);

  // Wanted posters: up to four, never two for one pirate
  const { on, post, wanted } = posters(d), left = () => g.map(([n]) => n).filter((n) => !on.has(n));
  if (topn) post("swords", g[0][0], P.wanted.top);
  if (x.regular) post("book", x.regular.name, P.wanted.fan);
  if (secondn) post("pirate", g[1][0], P.wanted.second);
  const most = (by: Record<string, number>) => left().sort((a, b) => by[b] - by[a])[0], b1 = most(burst);
  if (b1 && burst[b1] > 1) post("ball", b1, P.wanted.burst, { burstn: burst[b1] });
  const s1 = most(wins);
  if (s1 && wins[s1] > 2) post("coin", s1, P.wanted.steady, { steadyn: wins[s1] });
  const rest = shuffled<[Icon, string[], string[]]>(d, [["anchor", [x.captain], P.wanted.captain], ["star", shuffled(d, x.fresh), P.wanted.newhand], ["bottle", shuffled(d, x.stayed.filter((n) => n !== x.captain)), P.wanted.stayer]]);
  for (let i = 0; i < 6 && wanted.length < 4; i++) { const [icon, names, jokes] = rest[i % 3]; post(icon, names.find((n) => !on.has(n)), jokes); }
  o.wanted = wanted;

  o.notices = x.ex.slice(0, 2).map((e) => d.pair(P.exp[e.kind].notice));
  o.notices.push(...scraps(d, 4 - o.notices.length));
  x.battles.forEach((b, i) => {
    const [a, rest2] = split(b.name);
    o.stops.push({ a, b: rest2, v: !b.win ? "Lost" : b.poe === null ? "Won" : n0(b.poe), k: !b.win ? "lost" : b === rich ? "top" : "" });
    for (const e of x.ex) if (Math.max(1, e.after) === i + 1) { const [c, q] = e.king ? split(e.king) : KIND_STOP[e.kind]; o.stops.push({ a: c, b: q, v: "Expedition", k: "ex" }); }
  });

  const odd: Pair[] = [], O = (k: string, c: unknown, more?: Fields) => { if (c) odd.push([d.fill(P.odd[k][0], more), d.fill(P.odd[k][1], more)]); };
  const fish = x.battles.map((b) => b.name.split(" ").at(-1)!), twice = fish.find((n, i) => fish.indexOf(n) !== i), digits = String(total);
  O("seven", W === 7 && !L); O("thirteen", W + L === 13); O("fortytwo", gt === 42); O("hundred", gt === 100); O("palindrome", total > 999 && digits === [...digits].reverse().join("")); O("round", total > 999 && total % 1000 === 0);
  O("twins", topn > 2 && topn === secondn); O("allgreedy", W > 7 && w.every((b) => Object.values(b.greedies).some((n) => n > 0))); O("comeback", L === 1 && W > 3 && !x.battles[0].win); O("samefish", twice && W + L < 7, { fish: twice }); O("alone", x.crew.length === 1); O("milestone", x.regular); O("barney", x.crew.some((n) => /barney/i.test(n)));
  extras(o, d, x, odd, luck);
  return { issue: o, keys };
}

/** An Atlantis haul's numbers come from the game after the division, so the app sends them again: only these change. */
export function haulOf(x: AtlantisFacts): Pick<Issue, "nums" | "haul"> {
  const b = x.boxes, all = b ? b.sunken + b.ancient + b.ante : 0, nums: Issue["nums"] = [];
  if (all) nums.push([n0(all), all === 1 ? "chest hauled" : "chests hauled"]);
  if (x.citadels) nums.push([String(x.citadels), x.citadels === 1 ? "citadel" : "citadels"]);
  if (x.segments) nums.push([String(x.segments), x.segments === 1 ? "haul" : "hauls"]);
  if (x.crew.length > 1) nums.push([String(x.crew.length), "pirates"]);
  if (x.minutes !== null) nums.push([lasted(x.minutes), "at sea"]);
  return { nums, haul: b && all ? [["Sunken boxes", n0(b.sunken)], ["Ancient lockers", n0(b.ancient)], ["Antediluvian chests", n0(b.ante)]] : [] };
}

function hunt(x: KrakenFacts | AtlantisFacts, R: () => number, used: Set<string>, luck: Luck): { issue: Issue; keys: string[] } {
  const H = P.hunt[x.kind], f = common(x), keys: string[] = [];
  if (x.minutes !== null) f.time = lasted(x.minutes);
  const sum = (k: keyof EntryFact) => (x.kind === "kraken" ? x.entries.reduce((s, e) => s + e[k], 0) : 0), t = { ink: sum("ink"), eggs: sum("eggs"), pods: sum("pods"), other: sum("other"), bombs: sum("bombs") };
  const by = x.kind === "kraken" ? sortedBy(x.by).filter(([n]) => n) : [];
  if (x.kind === "kraken") {
    f.entries = x.entries.length;
    for (const k of ["ink", "eggs", "bombs"] as const) if (t[k] > 1) f[k] = t[k];
    if (by[0]?.[1] > 1) f.top = mark(by[0][0]), f.topn = by[0][1];
    if (by[1]?.[1] > 1) f.second = mark(by[1][0]), f.secondn = by[1][1];
  } else {
    if (x.place) f.place = x.place;
    if (x.segments > 1) f.segments = x.segments;
    if (x.citadels > 1) f.citadels = x.citadels;
    const b = x.boxes, all = b ? b.sunken + b.ancient + b.ante : 0;
    if (b && all) { f.chests = n0(all); for (const k of ["sunken", "ancient", "ante"] as const) if (b[k] > 1) f[k] = n0(b[k]); }
  }
  const d = desk(R, f, used, keys), z = R();
  let lead = "any";
  if (x.kind === "kraken") lead = !Object.keys(x.by).length ? "empty" : f.bombs && z < 0.35 ? "bombs" : f.eggs && z < 0.5 ? "eggs" : f.ink && z < 0.7 ? "ink" : "any";
  else lead = x.sunk ? "sunk" : f.citadels && z < 0.35 ? "citadel" : f.chests && z < 0.7 ? "rich" : "any";
  const o: Issue = {
    title: "The Barnacle Bugle", scene: x.kind, tag: (R() < 0.5 ? d.maybe(H.tag) : null) ?? d.pick(P.tag), price: d.pick(P.price), date: longDate(x.day), ocean: x.ocean, captain: mark(x.captain),
    head: d.maybe(H.head[lead]) ?? d.pick(H.head.any), sub: d.pick(H.sub), caption: d.pick(H.caption), storyhead: d.pick(P.storyhead), quote: d.pick(R() < 0.7 ? H.quote : P.quote), closing: d.pick(P.closing),
    nums: [], ex: [], story: [], stops: [], haul: [], wanted: [], notices: [], stop: null, legend: null,
  };
  if (x.kind === "atlantis") Object.assign(o, haulOf(x));
  else {
    o.nums = [t.bombs ? [String(t.bombs), t.bombs === 1 ? "time sunk" : "times the kraken sank"] : [String(x.entries.length), x.entries.length === 1 ? "lair entry" : "lair entries"], [String(t.ink), "ink"], [String(t.eggs + t.pods), "eggs and pods"]];
    if (x.minutes !== null) o.nums.push([lasted(x.minutes), "at sea"]);
    const size = (e: EntryFact) => e.ink + e.eggs + e.pods + e.other, best = Math.max(0, ...x.entries.map(size));
    o.stops = x.entries.map((e, i) => ({ a: `Entry ${i + 1}`, b: [e.ink && `${e.ink} ink`, e.eggs && `${e.eggs} ${e.eggs > 1 ? "eggs" : "egg"}`].filter(Boolean).join(", ") || (size(e) ? `${size(e)} brought back` : "Nothing"), v: e.bombs ? `sunk ${e.bombs}x` : "", k: size(e) && size(e) === best ? "top" : "" }));
  }
  o.story = [d.maybe(H.story), x.kind === "atlantis" || (f.top && f.second) ? d.maybe(H.loot) : null, x.kind === "kraken" ? (f.bombs ? d.maybe(H.bombpar!) : null) : f.citadels ? d.maybe(H.citpar!) : null, (x.kind === "kraken" ? x.lost : x.sunk) ? d.maybe(H.lostpar) : null].filter((s): s is string => !!s);
  const { post, on, wanted } = posters(d);
  if (f.top) post("chest", by[0][0], H.wanted.top);
  if (f.second) post("pirate", by[1][0], H.wanted.second);
  if (x.regular) post("book", x.regular.name, P.wanted.fan);
  if (R() < 0.4) post("anchor", x.captain, P.wanted.captain);
  const newest = x.fresh.find((n) => !on.has(n));
  if (newest && R() < 0.5) post("star", newest, P.wanted.newhand);
  shuffled(d, x.stayed.length > 1 ? x.stayed : x.crew).forEach((n, i) => post((["star", "bottle", "kraken", "coin"] as const)[i % 4], n, H.wanted.crew));
  o.wanted = wanted;
  o.notices = [d.pair(H.notice), d.pair(H.notice), ...scraps(d, 2)];
  const odd: Pair[] = [], O = (k: string, c: boolean) => { if (c) odd.push([d.fill(P.odd[k][0]), d.fill(P.odd[k][1])]); };
  if (x.kind === "kraken") { O("eggs1", t.eggs === 1); O("inkdozen", t.ink === 12); O("twins", Number(f.topn ?? 0) > 2 && f.topn === f.secondn); }
  extras(o, d, x, odd, luck);
  return { issue: o, keys };
}

const MOST_BLOCKADES = 4;
const nthOf = (n: number) => ["", "", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"][n] ?? `${n}th`;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fields = (r: BlockadeResult): Fields => ({ island: r.island, winner: r.winner, loser: r.loser, score: `${r.won} to ${r.lost}`, rounds: r.won + r.lost });
const runFields = (r: BlockadeResult, n: number): Fields => ({ ...fields(r), n, nth: nthOf(n) });

/** The report of the weekend's blockades, `most` of them, and the one it starts with. Null: there were none. */
export function blockadeReport(d: Desk, news: BlockadeNews, most: number): { block: NonNullable<Issue["blockades"]>; lead: BlockadeResult } | null {
  if (!news.results.length) return null;
  const run = (r: BlockadeResult) => news.runs?.[r.id], told = new Set<string>(); // one line about each flag's run
  const line = (r: BlockadeResult) => {
    const k = run(r)?.kind, about = k === "losing" ? r.loser : k === "winning" ? r.winner : "";
    if (k && !told.has(about)) {
      if (about) told.add(about);
      return d.pick(P.blockade.runs[k], runFields(r, run(r)!.n));
    }
    return d.pick(P.blockade[r.king === "won" ? "kingwon" : r.king === "lost" ? "kinglost" : r.won === 2 && r.lost === 1 && d.R() < 0.7 ? "close" : r.held ? "held" : "taken"], fields(r));
  };
  // The longest runs first, then the king, then the close ones: they make the best news
  const best = shuffled(d, news.results).sort((a, b) => (run(b)?.n ?? 0) - (run(a)?.n ?? 0) || Number(!!b.king) - Number(!!a.king) || b.lost - a.lost).slice(0, most);
  return { block: { intro: d.pick(P.blockade.intro), list: best.map((r) => [r.island, upper(line(r))]) }, lead: best[0] };
}
/** A report on Mondays, and now and then a word about one of them on the other days. */
function blockades(o: Issue, x: Facts, news: BlockadeNews, seed: number, used: Set<string>, keys: string[]) {
  if (o.legend) return;
  const monday = dateOf(x.day).getUTCDay() === 1, d = desk(seeded(seed ^ 0x5ea), {}, used, keys), run = (r: BlockadeResult) => news.runs?.[r.id];
  const say = (p: Pair) => { o.notices[o.notices.length - 1] = p; };
  if (monday) {
    const report = blockadeReport(d, news, MOST_BLOCKADES);
    if (report) o.blockades = report.block;
    else if (news.seen) say(d.pair(P.blockade.quiet));
  } else if (news.results.length && d.R() < 1 / 3) {
    // Without the king's fleet: he owns nothing for long, and the lines are about flags
    const all = news.results.filter((r) => !r.king), runs = all.filter(run), can = runs.length && d.R() < 0.6 ? runs : all, r = can[Math.floor(d.R() * can.length)], k = r && run(r);
    if (r) say(k && d.R() < 0.8 ? d.pair(P.blockade.rungossip[k.kind], runFields(r, k.n)) : d.pair(P.blockade.gossip, fields(r)));
  }
}

/** One issue. `recent`: the lines this captain's last issues used. `seed`: any number. */
export function press(x: Facts, seed: number, recent: Iterable<string> = [], luck: Luck = "real", news: BlockadeNews = { results: [], seen: false }): { issue: Issue; keys: string[] } {
  const R = seeded(seed), used = new Set(recent), made = x.kind === "pillage" ? pillage(x, R, used, luck) : hunt(x, R, used, luck);
  blockades(made.issue, x, news, seed, used, made.keys);
  return made;
}
