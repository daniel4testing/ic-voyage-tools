import { expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { PARTS, POINTS, bandOf, fixes, mostOf, partsOf, scoreOf, type Facts } from "../src/biz-health";
const good: Facts = { profit: { week: 9000, before: 8500, rent: 5000 }, coffers: { have: 40000, rent: 5000, days: 4, flow: 2000, missed: false }, stock: { things: 10, short: 0, best: 3, bestShort: 0 }, prices: { things: 8, losses: 0, compared: 8, rivals: 1 }, work: { orders: 6, idle: 1, staff: 5, stopped: 0 } };
// name, facts, last week's profit and the week before (only the first version looks at these), the bands it should be in, decided before running
type Row = [string, Facts, number, number, string[]];
const w = (o: Partial<Facts>): Facts => ({ ...good, ...o });
const rows: Row[] = [
  ["Everything in order", good, 9200, 8800, ["good"]],
  ["Small stall, small but steady profit", w({ profit: { week: 1500, before: 1500, rent: 1500 }, coffers: { have: 7000, rent: 1500, days: 5, flow: 430, missed: false }, stock: { things: 4, short: 0, best: 2, bestShort: 0 }, prices: { things: 4, losses: 0, compared: 4, rivals: 1 }, work: { orders: 2, idle: 0, staff: 2, stopped: 0 } }), 1400, 1600, ["good"]],
  ["Shipyard that sells one ship every 3 weeks", w({ profit: { week: 7000, before: 6500, rent: 6000 }, coffers: { have: 30000, rent: 6000, days: 4, flow: 1800, missed: false } }), -6000, 30000, ["good"]],
  ["Owner takes the profit home after each rent", w({ coffers: { have: 500, rent: 5000, days: 6, flow: 2000, missed: false } }), 9200, 8800, ["good", "fair"]],
  ["Coffers short, rent tomorrow", w({ coffers: { have: 3800, rent: 5000, days: 1, flow: 2000, missed: false } }), 9200, 8800, ["trouble"]],
  ["Coffers short, 6 days left, too little coming in", w({ profit: { week: 1000, before: 2000, rent: 5000 }, coffers: { have: 500, rent: 5000, days: 6, flow: 300, missed: false } }), 800, 1200, ["trouble"]],
  ["Rent missed, shoppe closed", w({ coffers: { have: 900, rent: 5000, days: 5, flow: 0, missed: true } }), 0, 5000, ["trouble"]],
  ["Loses PoE every week, the rest is perfect", w({ profit: { week: -2500, before: -2300, rent: 5000 } }), -2400, -2600, ["care", "trouble"]],
  ["Best seller sold out, 3 more low", w({ stock: { things: 10, short: 4, best: 3, bestShort: 1 } }), 9200, 8800, ["fair", "good"]],
  ["All the best sellers sold out", w({ stock: { things: 10, short: 6, best: 3, bestShort: 3 }, profit: { week: 5500, before: 8500, rent: 5000 } }), 3000, 6000, ["fair", "care"]],
  ["3 of 8 prices under cost, profit falling", w({ prices: { things: 8, losses: 3, compared: 8, rivals: 0 }, profit: { week: 3000, before: 7000, rent: 5000 } }), 2500, 4000, ["fair"]],
  ["Staff all stopped, no order started", w({ work: { orders: 8, idle: 8, staff: 4, stopped: 4 }, profit: { week: 6000, before: 8500, rent: 5000 } }), 2000, 7000, ["fair"]],
  ["Several things wrong at once", w({ profit: { week: 800, before: 3000, rent: 5000 }, coffers: { have: 6500, rent: 5000, days: 4, flow: 800, missed: false }, stock: { things: 10, short: 6, best: 3, bestShort: 2 }, prices: { things: 8, losses: 2, compared: 8, rivals: 4 }, work: { orders: 6, idle: 4, staff: 5, stopped: 2 } }), 500, 1100, ["care", "trouble"]],
  ["Records not copied for 3 weeks", w({ profit: null }), 0, 0, ["fair"]],
  ["Only orders and stock known", w({ profit: null, coffers: null, prices: null }), 0, 0, ["none"]],
];
/** The formula as first posted to Daniel, read as simply as it was written. */
function first(f: Facts, last: number, before: number) {
  const c = f.coffers, s = f.stock, p = f.prices, o = f.work, parts: [number, number | null][] = [[30, f.profit ? (last > 0 ? 20 : 0) / 30 + (last >= before ? 10 : 0) / 30 : null], [25, c && Math.min(1, c.have / c.rent / 4)], [20, s && 1 - s.short / s.things], [15, p && 1 - Math.min(1, (p.losses + p.rivals) / p.things)], [10, o && ((o.orders ? 1 - o.idle / o.orders : 1) + (o.staff ? 1 - o.stopped / o.staff : 1)) / 2]];
  const k = parts.filter(([, v]) => v !== null), v = (100 * k.reduce((n, [w, x]) => n + w * x!, 0)) / k.reduce((n, [w]) => n + w, 0);
  return Math.round(c && (c.missed || c.have < c.rent) ? Math.min(v, 25) : v);
}
const band = (n: number | null) => (n === null ? "none" : bandOf(n)[1]);
it("made-up shoppes", () => {
  const out = rows.map(([name, f, a, b, want]) => { const v1 = first(f, a, b), v2 = scoreOf(f), p = partsOf(f); return { name, v1, ok1: want.includes(band(v1)), v2, band: band(v2), ok2: want.includes(band(v2)), want: want.join("/"), parts: PARTS.map((k) => (p[k] === null ? "-" : Math.round(p[k]! * POINTS[k]))).join(" "), cap: mostOf(f).why, fixes: fixes(f).map((x) => `${x.key}+${x.gain}`).join(" ") }; });
  writeFileSync("/tmp/health.json", JSON.stringify(out, null, 1));
});
it("weights moved by 5, and random shoppes", () => {
  let moved = 0, tries = 0;
  for (const up of PARTS) for (const down of PARTS) if (up !== down) for (const [, f] of rows) { tries++; if (band(scoreOf(f)) !== band(scoreOf(f, { ...POINTS, [up]: POINTS[up] + 5, [down]: POINTS[down] - 5 }))) moved++; }
  const R = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1)), hist: Record<string, number> = {};
  for (let i = 0; i < 20000; i++) {
    const things = R(1, 20), best = R(0, Math.min(3, things)), short = R(0, things), bestShort = R(Math.max(0, short - (things - best)), Math.min(best, short)), rent = R(1000, 9000), orders = R(0, 20), staff = R(0, 9), n = R(1, 15), cmp = R(0, n);
    const f: Facts = { profit: Math.random() < 0.2 ? null : { week: R(-9000, 20000), before: Math.random() < 0.3 ? null : R(-9000, 20000), rent }, coffers: Math.random() < 0.2 ? null : { have: R(0, 40000), rent, days: R(0, 6), flow: Math.random() < 0.2 ? null : R(-500, 4000), missed: false }, stock: { things, best, short, bestShort }, prices: { things: n, losses: R(0, n), compared: cmp, rivals: R(0, cmp) }, work: { orders, idle: R(0, orders), staff, stopped: R(0, staff) } }, v = scoreOf(f);
    hist[band(v)] = (hist[band(v)] ?? 0) + 1;
    if (v === null) continue;
    expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100);
    for (const x of fixes(f)) expect(v + x.gain).toBeLessThanOrEqual(100);
    // More profit, more coffers or fewer things short never lowers it
    if (f.profit) expect(scoreOf({ ...f, profit: { ...f.profit, week: f.profit.week + 500 } })!).toBeGreaterThanOrEqual(v);
    if (f.coffers) expect(scoreOf({ ...f, coffers: { ...f.coffers, have: f.coffers.have + 500 } })!).toBeGreaterThanOrEqual(v);
    if (short > bestShort) expect(scoreOf({ ...f, stock: { ...f.stock!, short: short - 1 } })!).toBeGreaterThanOrEqual(v);
  }
  writeFileSync("/tmp/sens.json", JSON.stringify({ moved, tries, hist }));
});
