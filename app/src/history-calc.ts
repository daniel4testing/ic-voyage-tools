// The numbers in the full history window. Runs in that window's background worker, never in the main window.
import type { PillageRecord } from "./history-db";

export interface HistoryFilter { days: number | null; ship: string | null; route: string | null; rows: number }
export interface HistoryRow { id: number; endedAt: number; route: string | null; ship: string | null; minutes: number | null; won: number; battles: number; plunder: number; perHour: number | null; greedies: number; kb: number }
export interface GroupRow { name: string; perHour: number | null; won: number; battles: number; kb: number; pillages: number }
export interface MateRow { pirate: string; pillages: number; greedies: number; last: number }
export interface HistoryView {
  total: GroupRow & { plunder: number; avgMinutes: number | null };
  rows: HistoryRow[];
  matching: number;
  /** One bar per pillage, or per week or month when there are too many pillages to tell bars apart. */
  chart: { by: "pillage" | "week" | "month"; bars: { at: number; perHour: number }[] };
  byShip: GroupRow[];
  byDay: GroupRow[];
  mates: MateRow[];
  ships: string[];
  routes: string[];
}

const DAY = 86_400_000;
const MAX_BARS = 60;
const MATES_SHOWN = 50;

export const routeOf = (p: PillageRecord) => (p.from && p.to ? `${p.from} → ${p.to}` : null);

/** Adds pillages up. PoE an hour only counts pillages whose length is known. */
class Sum {
  pillages = 0; battles = 0; won = 0; plunder = 0; kb = 0; minutes = 0; timed = 0; timedPlunder = 0;
  add(r: HistoryRow) {
    this.pillages++; this.battles += r.battles; this.won += r.won; this.plunder += r.plunder; this.kb += r.kb;
    if (r.minutes) { this.minutes += r.minutes; this.timed++; this.timedPlunder += r.plunder; }
  }
  get perHour() { return this.minutes ? this.timedPlunder / (this.minutes / 60) : null; }
  row(name: string): GroupRow { return { name, perHour: this.perHour, won: this.won, battles: this.battles, kb: this.kb, pillages: this.pillages }; }
}

export function rowOf(p: PillageRecord): HistoryRow {
  let won = 0, plunder = 0, kb = 0, greedies = 0;
  for (const b of p.battles) {
    if (b.won) { won++; plunder += b.plunder; kb += b.kb; }
    for (const g of Object.values(b.greedies)) greedies += g;
  }
  return { id: p.id ?? 0, endedAt: p.endedAt, route: routeOf(p), ship: p.ship, minutes: p.minutes, won, battles: p.battles.length, plunder,
    perHour: p.minutes ? plunder / (p.minutes / 60) : null, greedies, kb };
}

const weekStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
const monthStart = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };

/** `records` newest first. */
export function historyView(records: PillageRecord[], f: HistoryFilter, now: number): HistoryView {
  const total = new Sum();
  const rows: HistoryRow[] = [];
  const ships = new Map<string, Sum>(), days = new Map<number, Sum>(), weeks = new Map<number, Sum>(), months = new Map<number, Sum>();
  const mates = new Map<string, MateRow>();
  const allShips = new Set<string>(), allRoutes = new Set<string>();
  const into = <K>(m: Map<K, Sum>, key: K, r: HistoryRow) => { let s = m.get(key); if (!s) m.set(key, (s = new Sum())); s.add(r); };
  let matching = 0;
  const first: HistoryRow[] = []; // enough for a bar per pillage
  for (const p of records) {
    const route = routeOf(p);
    if (p.ship) allShips.add(p.ship);
    if (route) allRoutes.add(route);
    if (f.days !== null && now - p.endedAt >= f.days * DAY) continue;
    if ((f.ship && p.ship !== f.ship) || (f.route && route !== f.route)) continue;
    const r = rowOf(p);
    matching++;
    if (rows.length < f.rows) rows.push(r);
    if (first.length <= MAX_BARS) first.push(r);
    total.add(r);
    into(ships, p.ship ?? "Not known", r);
    into(days, (new Date(p.endedAt).getDay() + 6) % 7, r);
    into(weeks, weekStart(p.endedAt), r);
    into(months, monthStart(p.endedAt), r);
    const greedy: Record<string, number> = {};
    for (const b of p.battles) for (const [who, n] of Object.entries(b.greedies)) greedy[who] = (greedy[who] ?? 0) + n;
    for (const who of new Set([...p.aboard, ...Object.keys(greedy)])) {
      const m = mates.get(who);
      if (m) { m.pillages++; m.greedies += greedy[who] ?? 0; } // newest first, so `last` is already right
      else mates.set(who, { pirate: who, pillages: 1, greedies: greedy[who] ?? 0, last: p.endedAt });
    }
  }
  const bars = (m: Map<number, Sum>) => [...m].map(([at, s]) => ({ at, perHour: s.perHour ?? 0 })).sort((a, b) => a.at - b.at);
  const chart: HistoryView["chart"] = matching <= MAX_BARS ? { by: "pillage", bars: first.map((r) => ({ at: r.endedAt, perHour: r.perHour ?? 0 })).reverse() }
    : weeks.size <= MAX_BARS ? { by: "week", bars: bars(weeks) } : { by: "month", bars: bars(months).slice(-MAX_BARS) };
  const dayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    total: { ...total.row("All"), plunder: total.plunder, avgMinutes: total.timed ? Math.round(total.minutes / total.timed) : null },
    rows, matching, chart,
    byShip: [...ships].map(([n, s]) => s.row(n)).sort((a, b) => (b.perHour ?? 0) - (a.perHour ?? 0)),
    byDay: [...days].sort((a, b) => a[0] - b[0]).map(([d, s]) => s.row(dayNames[d])),
    mates: [...mates.values()].sort((a, b) => b.pillages - a.pillages || b.greedies - a.greedies).slice(0, MATES_SHOWN),
    ships: [...allShips].sort(), routes: [...allRoutes].sort(),
  };
}
