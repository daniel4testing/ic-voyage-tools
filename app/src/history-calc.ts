// All the adding up for the history window (2.0). It runs in that window's worker, never in the main window.
import { shipName, shown, type RunEdit, type Shown, type ShownAtlantis, type ShownBattle, type ShownKraken, type ShownPillage } from "./run-edits";
import type { RunKind, RunRecord } from "./run-details";
import type { Counts } from "./kraken";

const DAY = 86_400_000;
export const KEEP_DELETED_MS = 30 * DAY;

export interface HistoryFilter {
  kind: RunKind;
  whose: "mine" | "jobbing" | "both";
  /** The last so many days; null: everything. */
  days: number | null;
  route: string | null;
  ship: string | null;
  /** Show "Recently deleted" instead of the list. */
  deleted?: boolean;
  rows: number;
}
export interface PillageGroup { name: string; places: string | null; typical: number | null; perHour: number | null; kb: number; kbOf: number; battles: number }
export interface BestBattle { at: number; route: string | null; ourShip: string | null; b: ShownBattle }
export interface Bar { label: "battle" | "day"; n: number; value: number; sub: number }
export interface Stats {
  runs: number;
  avgMinutes: number | null;
  perHour: number | null;
  pillage?: { typical: number | null; battles: number; won: number; kb: number; kbOf: number; best: BestBattle[]; byRoute: PillageGroup[]; byShip: PillageGroup[]; mates: { pirate: string; runs: number; last: number }[] };
  atlantis?: { chests: number; chestPoe: number; citadels: number; byShip: { name: string; perHour: number | null; perSegment: number | null; runs: number }[] };
  kraken?: { loot: Counts; entries: number; lairMinutes: number; who: { pirate: string; runs: number; loot: Counts }[] };
  bars: Bar[];
}
export interface HistoryView {
  rows: Shown[];
  /** Runs in the list, and how many of them are your own. */
  matching: number;
  mine: number;
  stats: Stats;
  routes: string[];
  ships: string[];
  deleted: number;
  /** Names to offer for "Who ran this one?": who ran your other runs. */
  runners: string[];
}

/** The one in the middle: a single huge or tiny battle doesn't move it. */
export function middle(a: number[]): number | null {
  if (!a.length) return null;
  const t = [...a].sort((x, y) => x - y), m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** Your PoE an hour, over the runs whose length is known. */
function perHour(runs: Shown[]): number | null {
  const timed = runs.filter((r) => r.minutes);
  return timed.length ? sum(timed.map((r) => r.own)) / (sum(timed.map((r) => r.minutes!)) / 60) : null;
}
function groups<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) { const k = key(x); const l = m.get(k); if (l) l.push(x); else m.set(k, [x]); }
  return m;
}
const typical = (l: ShownBattle[]) => middle(l.filter((b) => b.won && b.cut !== null).map((b) => b.cut!));
/** Kraken's blood counts over the won battles where it was recorded either way. */
const kbOf = (l: ShownBattle[]) => { const r = l.filter((b) => b.won && b.kb !== null); return { kb: r.filter((b) => b.kb).length, kbOf: r.length }; };

function pillageGroups(runs: ShownPillage[], key: (p: ShownPillage) => string, places = false): PillageGroup[] {
  return [...groups(runs, key)].map(([name, l]) => {
    const b = l.flatMap((p) => p.battles);
    const at = places ? l.find((p) => p.from || p.to) : undefined;
    return { name, places: at ? [at.from, at.to].filter(Boolean).join(" to ") : null, typical: typical(b), perHour: perHour(l), ...kbOf(b), battles: b.length };
  }).sort((a, b) => (b.typical ?? -1) - (a.typical ?? -1));
}

function pillageStats(runs: ShownPillage[]): Pick<Stats, "pillage" | "bars"> {
  const battles = runs.flatMap((p) => p.battles);
  const best = runs.flatMap((p) => p.battles.filter((b) => b.won && b.cut !== null).map((b): BestBattle => ({ at: p.endedAt, route: p.route, ourShip: p.ship, b })))
    .sort((a, b) => b.b.cut! - a.b.cut!).slice(0, 8);
  const mates = new Map<string, { pirate: string; runs: number; last: number }>();
  for (const p of runs) for (const pirate of p.aboard) {
    const m = mates.get(pirate) ?? { pirate, runs: 0, last: 0 };
    m.runs++; m.last = Math.max(m.last, p.endedAt);
    mates.set(pirate, m);
  }
  const byNumber = Array.from({ length: Math.min(12, Math.max(0, ...runs.map((p) => p.battles.length))) }, (_, i) => runs.flatMap((p) => p.battles[i] ?? []));
  return {
    pillage: { typical: typical(battles), battles: battles.length, won: battles.filter((b) => b.won).length, ...kbOf(battles), best,
      byRoute: pillageGroups(runs, (p) => p.route ?? "", true), byShip: pillageGroups(runs, (p) => shipName(p.ship) ?? ""),
      mates: [...mates.values()].sort((a, b) => b.runs - a.runs || b.last - a.last) },
    bars: byNumber.map((l, i): Bar => ({ label: "battle", n: i + 1, value: typical(l) ?? 0, sub: l.filter((b) => b.won && b.cut !== null).length })).filter((b) => b.sub > 0),
  };
}

/** The last 12 runs, oldest first. */
const runBars = <T extends Shown>(runs: T[], value: (r: T) => number, sub: (r: T) => number): Bar[] =>
  runs.slice(0, 12).reverse().map((r) => ({ label: "day", n: r.endedAt, value: value(r), sub: sub(r) }));

function atlantisStats(runs: ShownAtlantis[]): Pick<Stats, "atlantis" | "bars"> {
  const opened = (r: ShownAtlantis) => r.chests?.opened ?? 0;
  return {
    atlantis: { chests: sum(runs.map(opened)), chestPoe: sum(runs.map((r) => r.chests?.poe ?? 0)), citadels: sum(runs.map((r) => r.citadels ?? 0)),
      byShip: [...groups(runs, (r) => shipName(r.ship) ?? "")].map(([name, l]) => {
        const seen = l.filter((r) => r.chests && r.segments);
        return { name, perHour: perHour(l), perSegment: seen.length ? sum(seen.map(opened)) / sum(seen.map((r) => r.segments)) : null, runs: l.length };
      }).sort((a, b) => (b.perHour ?? -1) - (a.perHour ?? -1)) },
    bars: runBars(runs, opened, (r) => r.segments),
  };
}

export const noLoot = (): Counts => ({ eggs: 0, pods: 0, ink: 0, other: 0 });
export function lootOf(r: ShownKraken): Counts {
  const t = noLoot();
  for (const c of Object.values(r.loot)) for (const l of ["eggs", "pods", "ink", "other"] as const) t[l] += c[l];
  return t;
}
function krakenStats(runs: ShownKraken[]): Pick<Stats, "kraken" | "bars"> {
  const who = new Map<string, { pirate: string; runs: number; loot: Counts }>(), loot = noLoot();
  for (const r of runs) for (const [pirate, c] of Object.entries(r.loot)) {
    const w = who.get(pirate) ?? { pirate, runs: 0, loot: noLoot() };
    w.runs++;
    for (const l of ["eggs", "pods", "ink", "other"] as const) { w.loot[l] += c[l]; loot[l] += c[l]; }
    who.set(pirate, w);
  }
  return {
    kraken: { loot, entries: sum(runs.map((r) => r.entryCount)), lairMinutes: sum(runs.map((r) => r.lairMinutes)), who: [...who.values()].sort((a, b) => b.loot.ink - a.loot.ink || b.runs - a.runs) },
    bars: runBars(runs, (r) => lootOf(r).ink, (r) => r.entryCount),
  };
}

export function statsOf(kind: RunKind, runs: Shown[]): Stats {
  const minutes = runs.map((r) => r.minutes).filter((m): m is number => m !== null);
  const base = { runs: runs.length, avgMinutes: minutes.length ? Math.round(sum(minutes) / minutes.length) : null, perHour: perHour(runs) };
  return { ...base, ...(kind === "pillage" ? pillageStats(runs as ShownPillage[]) : kind === "atlantis" ? atlantisStats(runs as ShownAtlantis[]) : krakenStats(runs as ShownKraken[])) };
}

/** Every run as shown, newest first. */
export function showAll(runs: RunRecord[], edits: RunEdit[]): Shown[] {
  const by = new Map(edits.map((e) => [e.id, e]));
  return runs.map((r) => shown(r, by.get(r.id))).sort((a, b) => b.endedAt - a.endedAt);
}

/** Runs you jobbed on, or whose runner isn't known yet, never count in the totals of your own. */
export function historyView(all: Shown[], f: HistoryFilter, now: number): HistoryView {
  const ofKind = all.filter((r) => r.kind === f.kind);
  const live = ofKind.filter((r) => r.deletedAt === null);
  const fits = (r: Shown) => (f.days === null || now - r.endedAt < f.days * DAY) && (f.route === null || (r.route ?? "") === f.route) && (f.ship === null || (shipName(r.ship) ?? "") === f.ship);
  const list = f.deleted ? ofKind.filter((r) => r.deletedAt !== null).sort((a, b) => b.deletedAt! - a.deletedAt!)
    : live.filter((r) => fits(r) && (f.whose === "both" || (f.whose === "mine" ? r.owner !== "other" : r.owner === "other")));
  const counted = live.filter((r) => fits(r) && r.owner === (f.whose === "jobbing" ? "other" : "me"));
  const names = (l: (string | null)[]) => [...new Set(l.filter((x): x is string => !!x))].sort();
  const runners = groups(all.filter((r) => r.owner === "other"), (r) => r.runBy!);
  return {
    rows: list.slice(0, f.rows), matching: list.length, mine: list.filter((r) => r.owner === "me").length, stats: statsOf(f.kind, counted),
    routes: names(live.map((r) => r.route)), ships: names(live.map((r) => shipName(r.ship))), deleted: ofKind.length - live.length,
    runners: [...runners].sort((a, b) => b[1].length - a[1].length).map(([n]) => n),
  };
}

/** For the main window: this week in four numbers, what each saved run gave you, and who sailed with you. */
export interface Summary {
  week: { typical: number | null; battles: number; won: number; kb: number; kbOf: number; pillages: number };
  runs: { id: string; kind: RunKind; endedAt: number; own: number; hidden: boolean; about: string }[];
  mates: Record<string, [times: number, greedies: number]>;
}
export function summary(all: Shown[], now: number): Summary {
  const live = all.filter((r) => r.deletedAt === null);
  const week = live.filter((r): r is ShownPillage => r.kind === "pillage" && r.owner === "me" && now - r.endedAt < 7 * DAY);
  const p = pillageStats(week).pillage!;
  const mates: Summary["mates"] = {};
  for (const r of live) {
    for (const pirate of r.aboard) (mates[pirate] ??= [0, 0])[0]++;
    if (r.kind === "pillage") for (const b of r.battles) for (const [pirate, n] of Object.entries(b.greedies)) if (mates[pirate]) mates[pirate][1] += n;
  }
  return {
    week: { typical: p.typical, battles: p.battles, won: p.won, kb: p.kb, kbOf: p.kbOf, pillages: week.length },
    runs: all.slice(0, 200).map((r) => ({ id: r.id, kind: r.kind, endedAt: r.endedAt, own: r.own, hidden: r.deletedAt !== null || r.owner === "other", about: [r.route, shipName(r.ship)].filter(Boolean).join(", ") })), mates,
  };
}

/** Tab-separated, for pasting into a spreadsheet. */
export function runTable(kind: RunKind, runs: Shown[]): string {
  const cols: Record<RunKind, string[]> = {
    pillage: ["Ended", "Run by", "Route", "From", "To", "Ship", "Minutes", "Battle", "Enemy", "Enemy ship", "Result", "PoE per pirate", "PoE plundered", "Greedies", "Kraken's blood", "Navigated by", "Note"],
    atlantis: ["Ended", "Run by", "Outpost", "Ship", "Minutes", "Segments", "Citadels won", "Sunken boxes", "Ancient lockers", "Antediluvian chests", "PoE in the booty", "Chests opened", "PoE in the chests", "Treasure Haul", "Your cut", "Out of your chests", "Your PoE"],
    kraken: ["Ended", "Run by", "Lair", "Ship", "Minutes", "Entries", "Eggs", "Pods", "Ink", "Other", "Heads you bombed", "Chests opened", "PoE in the chests", "Your PoE"],
  };
  const rows = runs.flatMap((r): (string | number | null | undefined)[][] => {
    const d = new Date(r.endedAt), two = (n: number) => String(n).padStart(2, "0");
    const head = [`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`, r.runBy];
    if (r.kind === "pillage") {
      const run = [...head, r.route, r.from, r.to, shipName(r.ship), r.minutes];
      return [...r.battles.map((b, i) => [...run, i + 1, b.enemy, shipName(b.ship), b.won ? "Won" : "Lost", b.cut, b.plunder, b.hits, b.kb === null ? "" : b.kb ? "Yes" : "No", b.nav, b.note]),
        [...run, "Division", "", "", "", r.share]];
    }
    if (r.kind === "atlantis") return [[...head, r.place, shipName(r.ship), r.minutes, r.segments, r.citadels, r.booty?.sunken, r.booty?.ancient, r.booty?.antediluvian, r.booty?.poe, r.chests?.opened, r.chests?.poe, r.treasure, r.share, r.chestPoe, r.own]];
    const l = lootOf(r);
    return [[...head, r.lair, shipName(r.ship), r.minutes, r.entryCount, l.eggs, l.pods, l.ink, l.other, r.bombs, r.chests?.opened, r.chests?.poe, r.own]];
  });
  // A name or note that starts like a formula is kept as text by the spreadsheet
  const cell = (v: string | number | null | undefined) => { const t = String(v ?? "").replace(/[\t\r\n]+/g, " "); return typeof v === "string" && /^[=+\-@]/.test(t) ? `'${t}` : t; };
  return [cols[kind], ...rows].map((r) => r.map(cell).join("\t")).join("\n");
}
