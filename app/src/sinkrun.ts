// Sink runs (Atlantis, 1.9): the host fills a ship and sinks it on purpose, and everyone aboard pays for each sink.
// Who has paid, who still owes for the next sink, and what to give back at the end, worked out from the chat log:
// "Ye have received 15,000 pieces of eight from Name." and, when the ship goes down, "Name has left the vessel." for
// everyone aboard in that same second. No screen here (sinktab.ts), so it can all be tested.
import { splitLines } from "./matcher";
import { parseLine } from "./logparse";
import { chunk } from "./pillage";

/** One payment. `from` sent it, `to` is who it counts for. Below zero: money given back. */
export interface SinkPayment {
  id: number;
  from: string;
  to: string;
  amount: number;
  at: number;
  time: string;       // as written in the log; "" when added by hand
  /** Found by looking back when the run was started: the same line may still come from the live reading, once. */
  lookedBack?: boolean;
  /** They were already ready for the next sink when this came, so it may be for somebody else. */
  extra?: boolean;
  /** The question "who is this for?" has been answered. */
  settled?: boolean;
}
export interface SunkShip { id: number; name: string | null; type: string | null; at: number; time: string; aboard: string[] }
export interface SinkRun {
  startedAt: number;
  sinks: number;
  price: number;
  payments: SinkPayment[];
  ships: SunkShip[];
  free: string[];
  over: number | null;
  nextId: number;
}

export const SINK_LIMITS = { sinks: 50, price: 1_000_000 };
export const LOOK_BACK_MS = 30 * 60_000;

export const newSinkRun = (sinks: number, price: number, at: number, free: string[] = []): SinkRun =>
  ({ startedAt: at, sinks, price, payments: [], ships: [], free: [...free], over: null, nextId: 1 });

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const has = (list: string[], pirate: string) => list.some((p) => same(p, pirate));
const uniq = (list: string[]) => list.filter((p, i) => list.findIndex((q) => same(p, q)) === i);

export const isFree = (run: SinkRun, pirate: string) => has(run.free, pirate);
/** What counts for this pirate, whoever sent it, less what was given back. */
export const paidFor = (run: SinkRun, pirate: string) => run.payments.reduce((s, p) => (same(p.to, pirate) ? s + p.amount : s), 0);
export const timesSunk = (run: SinkRun, pirate: string) => run.ships.filter((s) => has(s.aboard, pirate)).length;
/** What's left of their money after the sinks they've had. Below zero: they sank without paying it all. */
export const balance = (run: SinkRun, pirate: string) => paidFor(run, pirate) - (isFree(run, pirate) ? 0 : timesSunk(run, pirate) * run.price);
export const sinksLeft = (run: SinkRun) => (run.over ? 0 : Math.max(0, run.sinks - run.ships.length));

/** What they still have to send before the next sink (aboard), or for the sinks they've already had. */
export function owes(run: SinkRun, pirate: string, aboard: boolean): number {
  if (isFree(run, pirate)) return 0;
  return Math.max(0, (aboard && sinksLeft(run) > 0 ? run.price : 0) - balance(run, pirate));
}

/** Everyone who counts: aboard now, been aboard for a sink, or paid. */
export const everyone = (run: SinkRun, aboard: string[]) => uniq([...aboard, ...run.ships.flatMap((s) => s.aboard), ...run.payments.map((p) => p.to)]);

export type RowState = "owes" | "ready" | "allPaid" | "waiting" | "free";
export interface SinkRow { pirate: string; aboard: boolean; paid: number; sunk: number; owes: number; balance: number; state: RowState }

/** The list on the tab: who owes first, the most first. Pirates who are square and gone aren't in it. */
export function sinkRows(run: SinkRun, aboard: string[]): SinkRow[] {
  const left = sinksLeft(run);
  const rows: SinkRow[] = [];
  for (const pirate of everyone(run, aboard)) {
    const here = has(aboard, pirate), due = owes(run, pirate, here), bal = balance(run, pirate);
    if (!here && !due && bal <= 0) continue;
    const state: RowState = isFree(run, pirate) ? "free" : due ? "owes" : !here ? "waiting" : left > 0 && bal >= left * run.price ? "allPaid" : "ready";
    rows.push({ pirate, aboard: here, paid: paidFor(run, pirate), sunk: timesSunk(run, pirate), owes: due, balance: bal, state });
  }
  const order: RowState[] = ["owes", "ready", "allPaid", "waiting", "free"];
  return rows.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.owes - a.owes || a.pirate.localeCompare(b.pirate));
}

/** Somebody paid the host. Returns the payment, or null if it was already counted when looking back. */
export function received(run: SinkRun, from: string, amount: number, at: number, time: string, lookedBack = false): SinkPayment | null {
  if (!lookedBack) {
    const known = run.payments.find((p) => p.lookedBack && p.amount === amount && p.time === time && same(p.from, from));
    if (known) { known.lookedBack = undefined; return null; }
  }
  const extra = !run.over && sinksLeft(run) > 0 && balance(run, from) >= run.price;
  const p: SinkPayment = { id: run.nextId++, from, to: from, amount, at, time, ...(lookedBack ? { lookedBack } : {}), ...(extra ? { extra } : {}) };
  run.payments.push(p);
  return p;
}
/** Added by hand: a trade, or money sent to another of the host's pirates. */
export function addByHand(run: SinkRun, pirate: string, amount: number, at: number) {
  run.payments.push({ id: run.nextId++, from: pirate, to: pirate, amount, at, time: "", settled: true });
}

/** The ship went down. Who was aboard comes in the lines right after (leftShip). */
export function shipSunk(run: SinkRun, ship: { name: string | null; type: string | null }, at: number, time: string) {
  if (run.over) return;
  run.ships.push({ id: run.nextId++, ...ship, at, time, aboard: [] });
}
/** "Name has left the vessel.": in the same second as the sinking, they went down with it. */
export function leftShip(run: SinkRun, pirate: string, time: string): boolean {
  const last = run.ships.at(-1);
  if (!last || last.time !== time || has(last.aboard, pirate)) return false;
  last.aboard.push(pirate);
  return true;
}

/** What each payer should get back if the run ended now. Money goes back to whoever sent it, the latest first. */
export function givesBack(run: SinkRun): { pirate: string; amount: number }[] {
  const out: { pirate: string; amount: number }[] = [];
  for (const pirate of everyone(run, [])) {
    let left = balance(run, pirate);
    if (left <= 0) continue;
    const mine = run.payments.filter((p) => same(p.to, pirate));
    for (const payer of uniq(mine.map((p) => p.from).reverse())) {
      const share = Math.min(left, mine.reduce((s, p) => (same(p.from, payer) ? s + p.amount : s), 0));
      if (share <= 0) continue;
      left -= share;
      const known = out.find((o) => same(o.pirate, payer));
      if (known) known.amount += share; else out.push({ pirate: payer, amount: share });
    }
  }
  return out.sort((a, b) => b.amount - a.amount || a.pirate.localeCompare(b.pirate));
}

/**
 * The host sent money to a pirate. It only counts as giving back up to what that pirate has left in the run: hosts
 * also send their takings to a friend or an alt. Returns how much counted.
 */
export function gaveBack(run: SinkRun, pirate: string, amount: number, at: number, time: string): number {
  let left = Math.min(amount, givesBack(run).find((g) => same(g.pirate, pirate))?.amount ?? 0);
  const total = left;
  for (const to of uniq(run.payments.filter((p) => same(p.from, pirate)).map((p) => p.to).reverse())) {
    if (left <= 0) break;
    const net = run.payments.reduce((s, p) => (same(p.from, pirate) && same(p.to, to) ? s + p.amount : s), 0);
    const share = Math.min(left, net, balance(run, to));
    if (share <= 0) continue;
    run.payments.push({ id: run.nextId++, from: pirate, to, amount: -share, at, time, settled: true });
    left -= share;
  }
  return total - left;
}

export interface SinkQuestion { payment: SinkPayment; amount: number; why: "extra" | "notAboard"; owing: string[] }
/**
 * "Who is this for?": somebody paid more than they need, or isn't aboard, while others still owe. After the run too:
 * a friend's share shouldn't be sent back while the friend looks like they never paid.
 */
export function question(run: SinkRun, aboard: string[]): SinkQuestion | null {
  const owing = sinkRows(run, aboard).filter((r) => r.owes > 0).map((r) => r.pirate);
  if (!owing.length) return null;
  for (const p of run.payments) {
    if (p.settled || p.amount <= 0 || !same(p.from, p.to) || isFree(run, p.from) && !has(aboard, p.from) && timesSunk(run, p.from) > 0) continue;
    const others = owing.filter((o) => !same(o, p.from));
    if (!others.length) continue;
    const bal = balance(run, p.from);
    if (run.over) { if (bal > 0) return { payment: p, amount: Math.min(p.amount, bal), why: "extra", owing: others }; continue; }
    if (!has(aboard, p.from) && timesSunk(run, p.from) === 0) { if (bal > 0) return { payment: p, amount: Math.min(p.amount, bal), why: "notAboard", owing: others }; continue; }
    if (isFree(run, p.from)) { if (bal > 0) return { payment: p, amount: Math.min(p.amount, bal), why: "extra", owing: others }; continue; }
    const over = bal - sinksLeft(run) * run.price; // more than every sink left costs
    const spare = over > 0 ? over : p.extra ? bal - run.price : 0;
    if (spare > 0) return { payment: p, amount: Math.min(p.amount, spare), why: "extra", owing: others };
  }
  return null;
}
/** The answer: some of it (or all) counts for somebody else. Once the run is over, no more than they still owe. */
export function payFor(run: SinkRun, id: number, amount: number, to: string) {
  const p = run.payments.find((x) => x.id === id);
  if (!p) return;
  const move = Math.min(amount, p.amount, run.over ? owes(run, to, false) : Infinity);
  if (move <= 0) return;
  if (move === p.amount) { p.to = to; p.settled = true; return; }
  p.amount -= move;
  p.settled = true;
  run.payments.push({ id: run.nextId++, from: p.from, to, amount: move, at: p.at, time: p.time, settled: true });
}

export function totals(run: SinkRun) {
  const received = run.payments.reduce((s, p) => s + Math.max(0, p.amount), 0);
  const back = run.payments.reduce((s, p) => s + Math.max(0, -p.amount), 0);
  const toGive = givesBack(run).reduce((s, g) => s + g.amount, 0);
  return { received, back, toGive, keep: received - back - toGive, pirates: uniq(run.ships.flatMap((s) => s.aboard)).length };
}

const poe = (n: number) => n.toLocaleString("en-US");
/** For vessel chat: only letters, numbers and the few signs the app may type, 120 at most. */
export function askLines(run: SinkRun, aboard: string[]): string[] {
  const n = Math.min(run.ships.length + 1, run.sinks);
  const owing = sinkRows(run, aboard).filter((r) => r.aboard && r.owes > 0);
  if (!owing.length) return [`Everyone has paid for sink ${n} of ${run.sinks}. Hold yer breath!`];
  return chunk(`Sink ${n} of ${run.sinks}, ${poe(run.price)} PoE each. Still to pay`, owing.map((r) => `${r.pirate} ${poe(r.owes)}`), 120);
}

/**
 * When each line was written. Each log-in starts with a date ("====== 2026/12/09 ======"), and after midnight the
 * clock starts over: with both, a line from yesterday evening isn't taken for one from tonight.
 */
export function recentLines(text: string, since: number, now: number): { line: string; at: number }[] {
  const out: { line: string; at: number }[] = [];
  let day: Date | null = null, last = -1;
  const pending: string[] = [];
  const put = (line: string) => {
    const m = /^\[(\d{2}):(\d{2}):(\d{2})\]/.exec(line);
    if (!m || !day) return;
    const s = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    if (s < last - 12 * 3600) day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    last = s;
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(m[1]), Number(m[2]), Number(m[3])).getTime();
    if (at >= since && at <= now + 60_000) out.push({ line, at });
  };
  for (const line of splitLines(text)) {
    const d = /^={4,} (\d{4})\/(\d{1,2})\/(\d{1,2}) ={4,}/.exec(line);
    if (d) { day = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3])); last = -1; } else if (day) put(line); else pending.push(line);
  }
  if (day || !pending.length) return out;
  // A long evening, with no log-in in the part that was read: work back from now, as long as the clock runs backwards
  let upper = now + 60_000;
  for (const line of pending.reverse()) {
    const m = /^\[(\d{2}):(\d{2}):(\d{2})\]/.exec(line);
    if (!m) continue;
    const t = new Date(now);
    t.setHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
    while (t.getTime() > upper) t.setDate(t.getDate() - 1);
    if (t.getTime() < since) break;
    upper = t.getTime();
    out.unshift({ line, at: t.getTime() });
  }
  return out;
}

/** Counts the payments of the last half hour, for a run that's started after the first ones came in. */
export function lookBack(run: SinkRun, text: string, now: number): number {
  let n = 0;
  for (const { line, at } of recentLines(text, now - LOOK_BACK_MS, now)) {
    const e = parseLine(line);
    if (e?.kind === "received") { received(run, e.pirate, e.amount, at, e.time, true); n++; }
    else if (e?.kind === "paid") gaveBack(run, e.pirate, e.amount, at, e.time);
  }
  return n;
}

/** A saved run, if it still looks like one. */
export function readSinkRun(saved: unknown): SinkRun | null {
  const r = saved as SinkRun | null;
  return r && typeof r === "object" && Array.isArray(r.payments) && Array.isArray(r.ships) && Array.isArray(r.free) && r.price > 0 && r.sinks > 0 ? { ...r, over: r.over ?? null, nextId: r.nextId || 1 } : null;
}
