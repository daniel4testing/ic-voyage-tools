// Barnacle for Business: the Barnacle Health score of a shoppe, 0 to 100. Only the sums are here: what they're made from is
// gathered in biz-health-card.ts. A part that isn't known, or was read too long ago, is left out and never guessed.

export type PartKey = "profit" | "coffers" | "stock" | "prices" | "work";
export const POINTS: Record<PartKey, number> = { profit: 35, coffers: 20, stock: 15, prices: 15, work: 15 };
export const PARTS = Object.keys(POINTS) as PartKey[];

/** What's known about a shoppe. A part is null when Barnacle doesn't know it, or not any more. */
export interface Facts {
  /** It only supplies your other shoppes: what it earns itself says nothing, and isn't missed. */ supplies?: boolean;
  /** A week on average, after rent: the last four weeks, and the four before them (null: not that far back). `rent`: what a week costs. */
  profit: { week: number; before: number | null; rent: number } | null;
  /** `days` until the rent; `flow`: what the coffers gain a day, without rent and your own PoE (null: not known). */
  coffers: { have: number; rent: number; days: number; flow: number | null; missed: boolean } | null;
  /** Things with a minimum. A best seller weighs three times as much. `sold`: there are no minimums, so these are the best sellers and which of them ran out. */
  stock: { things: number; short: number; best: number; bestShort: number; sold?: boolean } | null;
  /** `rivals`: how many cost over a tenth more than elsewhere on the island, where going lower wouldn't lose you PoE. */
  prices: { things: number; losses: number; compared: number; rivals: number } | null;
  /** `idle`: orders nobody has started. `stopped`: staff whose badge or labor has run out. */
  work: { orders: number; idle: number; staff: number; stopped: number; /** An hour: what the staff give, the most it can use, and what no shoppe can use. */ labor?: { have: number; most: number; over: number } | null } | null;
}
/** This much of the labor a shoppe can use is as good as all of it: the game doesn't always use every hour. */
export const FULL = 0.9;
export type Band = "good" | "fair" | "care" | "trouble";
export const BANDS: [number, Band, string][] = [[80, "good", "Shipshape"], [60, "fair", "Steady"], [40, "care", "Needs care"], [0, "trouble", "In trouble"]];
export const bandOf = (score: number) => BANDS.find(([from]) => score >= from)!;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Each part from 0 to 1. Null: nothing to go by. */
export function partsOf(f: Facts): Record<PartKey, number | null> {
  const { coffers: c, stock: s, prices: r, work: w } = f, p = f.supplies ? null : f.profit;
  // The rent is the yardstick, so a small stall and a big shoppe are judged alike. Earning more always counts, but less and less: nobody is ever done
  const rate = p ? p.week / Math.max(1, p.rent) : 0, earns = p && (rate < 0 ? 0.35 * clamp(1 + rate) : 0.35 + (0.65 * rate) / (rate + 1)), holds = p && p.before !== null ? clamp(1 + (2 * (p.week - p.before)) / Math.max(p.rent, Math.abs(p.before))) : null;
  // One rent in the coffers is most of it, three is all: taking your profit home isn't bad for a shoppe
  const rents = c && c.have / Math.max(1, c.rent);
  const weight = s ? s.things + 2 * s.best : 0, started = w && w.orders ? 1 - clamp((w.idle / w.orders - 0.25) / 0.75) : null, awake = w && w.staff ? 1 - w.stopped / w.staff : null;
  // How many are under cost, and how much of what's for sale that is. What others ask changes by the hour, so with few things to compare it says little
  const under = r && r.things ? (1 / (1 + r.losses / 6) + 1 - r.losses / r.things) / 2 : 0, rival = r ? 1 - (0.35 * r.rivals) / (r.compared + 3) : 1;
  // The rent is the same however little is made, so labor that's missing counts, and so does labor nobody can use
  const l = w?.labor, busy = l ? (l.over ? 1 - clamp(l.over / l.most) : clamp(l.have / l.most / FULL)) : null, of = [started, awake, busy].filter((v) => v !== null);
  return {
    profit: p ? (holds === null ? earns : 0.85 * earns! + 0.15 * holds) : null,
    coffers: rents === null ? null : rents < 1 ? 0.6 * clamp(rents) : clamp(0.6 + 0.2 * (rents - 1)),
    stock: s && s.things ? 1 - (s.short + 2 * s.bestShort) / weight : null,
    prices: r && r.things ? under * rival : null,
    work: of.length ? of.reduce((n, v) => n + v, 0) / of.length : null,
  };
}
/** The coffers won't have the next rent: it's within three days, or what comes in until then isn't enough. */
export const cantPay = (c: Facts["coffers"]) => !!c && (c.missed || (c.have < c.rent && (c.days <= 3 || (c.flow !== null && c.have + c.flow * c.days < c.rent))));
/** Whatever the rest says, it's never higher than this. */
export function mostOf(f: Facts): { most: number; why: "" | "missed" | "rent" | "loss" | "weak" | "unknown" } {
  if (f.coffers?.missed) return { most: 10, why: "missed" };
  if (cantPay(f.coffers)) return { most: 25, why: "rent" };
  const parts = partsOf(f), least = Math.min(...PARTS.map((k) => parts[k] ?? 1)), weak = Math.round(79 + 84 * least);
  // A small loss costs a little and a big one a lot. With the rent safe, it isn't In trouble by that alone
  if (!f.supplies && f.profit && f.profit.week < 0) return { most: Math.min(weak, Math.max(40, Math.round(79 + (40 * f.profit.week) / Math.max(1, f.profit.rent)))), why: "loss" };
  if (!f.profit && !f.supplies) return { most: 79, why: "unknown" };
  // Good parts don't hide one that's almost empty
  return weak < 100 ? { most: weak, why: "weak" } : { most: 100, why: "" };
}
/** Without half of the points, and the profit or the coffers among them, there's no score. A rent that can't be paid is always said. */
export function scoreOf(f: Facts, points = POINTS): number | null {
  const parts = partsOf(f), known = PARTS.filter((k) => parts[k] !== null), sum = known.reduce((n, k) => n + points[k], 0), { most, why } = mostOf(f);
  if ((sum < 50 || (parts.profit === null && parts.coffers === null)) && why !== "missed" && why !== "rent") return null;
  const all = (100 * known.reduce((n, k) => n + points[k] * parts[k]!, 0)) / Math.max(1, sum), blind = 100 - sum - (f.supplies ? points.profit : 0);
  // A high score has to be seen to be believed: the less is known, the closer to the middle. It never makes a low one higher
  return Math.round(Math.min(most, all > 50 ? 50 + (all - 50) * (1 - blind / 100) : all));
}

/** What the coffers should have: the next rent when they can't pay it, and otherwise three. */
export const aimOf = (c: NonNullable<Facts["coffers"]>) => (cantPay(c) ? 1 : 3) * c.rent;
export type FixKey = "profit" | "coffers" | "stock" | "losses" | "rivals" | "staff" | "orders" | "labor";
/** What would help the most, with the points each brings by itself. The score is worked out again with it done, so it's what you'd really get. */
export function fixes(f: Facts): { key: FixKey; gain: number }[] {
  const now = scoreOf(f);
  if (now === null) return [];
  const { coffers: c, stock: s, prices: p, work: w } = f, tries: [FixKey, Facts | null][] = [
    ["profit", !f.supplies && f.profit && f.profit.week < 0 ? { ...f, profit: { ...f.profit, week: 0 } } : null],
    ["coffers", c && c.have < aimOf(c) ? { ...f, coffers: { ...c, have: aimOf(c), missed: false } } : null],
    ["stock", s?.short ? { ...f, stock: { ...s, short: 0, bestShort: 0 } } : null],
    ["losses", p?.losses ? { ...f, prices: { ...p, losses: 0 } } : null], ["rivals", p?.rivals ? { ...f, prices: { ...p, rivals: 0 } } : null],
    ["staff", w?.stopped ? { ...f, work: { ...w, stopped: 0 } } : null], ["labor", w?.labor && (w.labor.over || w.labor.have < FULL * w.labor.most) ? { ...f, work: { ...w, labor: { ...w.labor, have: w.labor.most, over: 0 } } } : null], ["orders", w?.idle ? { ...f, work: { ...w, idle: 0 } } : null]];
  return tries.flatMap(([key, then]) => { const gain = then ? scoreOf(then)! - now : 0; return gain > 0 ? [{ key, gain }] : []; }).sort((a, b) => b.gain - a.gain);
}
