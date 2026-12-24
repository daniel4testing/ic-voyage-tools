// Barnacle for Business: how a pirate's hours are shared between their jobs. The game gives a labor badge 24 hours a day
// and a deluxe one 72, and the best-paying job takes them first, for as long as it has work (YPPedia, Labor).
// An estimate: jobs elsewhere aren't known here, and somebody's own pay is what was offered the day they took the job.
import { LABORS, PUZZLES, craftOf, daysTo, hasBadges, limitOf, type Helper, type Shoppe } from "./biz-types";

export const NORMAL_HOURS = 24, DELUXE_HOURS = 72;

/** The hours a day somebody gives while they're away. Null: no badge filled in, so it can't be said. */
export function hoursOf(h: Helper, now: number): number | null {
  if (!hasBadges(h.ocean)) return DELUXE_HOURS; // a subscription, shared by all the pirates of the account
  if (!h.badge) return null;
  if (h.badge !== "yes" && daysTo(h.badge.dusts, now) < 0) return 0;
  return h.deluxe ? DELUXE_HOURS : NORMAL_HOURS;
}
/** What a shoppe pays for the best labor they can do there. Null when its wages aren't set. */
export function payAt(s: Shoppe, h: Helper): number | null {
  const best = PUZZLES[s.trade] ? craftOf(h, s.trade).level ?? "basic" : "expert";
  const paid = LABORS.slice(0, LABORS.indexOf(best) + 1).map((l) => s.wages[l]).filter((w): w is number => w !== null);
  return paid.length ? Math.max(...paid) : null;
}

export interface Share { hours: number | null; /** They pay more, so they go first. */ before: Shoppe[]; /** They pay the same. */ same: Shoppe[]; /** Their wages, or this shoppe's, aren't set. */ unknown: Shoppe[] }
const works = (h: Helper, s: Shoppe, now: number) => { const by = craftOf(h, s.trade).renewBy; return !PUZZLES[s.trade] || by === null || daysTo(by, now) >= 0; };
/** Where this shoppe comes for somebody who works there, among the shoppes that are known here. */
export function shareAt(s: Shoppe, h: Helper, all: Shoppe[], now: number): Share {
  const mine = payAt(s, h), out: Share = { hours: works(h, s, now) ? hoursOf(h, now) : 0, before: [], same: [], unknown: [] };
  for (const x of all) {
    if (x.id === s.id || !h.jobs.some((j) => j.shoppe === x.id) || !works(h, x, now)) continue;
    const pay = payAt(x, h);
    if (pay === null || mine === null) out.unknown.push(x);
    else if (pay > mine) out.before.push(x);
    else if (pay === mine) out.same.push(x);
  }
  return out;
}
/** The hours a day a shoppe can count on, when the better-paying ones have enough work to take all of theirs, and the most it can use. */
export function dayOf(s: Shoppe, staff: Helper[], all: Shoppe[], now: number): { sure: number; perhaps: number; most: number; unset: number } {
  let sure = 0, perhaps = 0, unset = 0;
  for (const h of staff) {
    if (!h.jobs.some((j) => j.shoppe === s.id)) continue;
    const { hours, before, same, unknown } = shareAt(s, h, all, now);
    if (hours === null) { unset++; continue; }
    if (before.length || unknown.length) perhaps += hours;
    else { const part = hours / (same.length + 1); sure += part; perhaps += hours - part; }
  }
  return { sure: Math.round(sure), perhaps: Math.round(perhaps), most: (s.throughput ?? limitOf(s.trade, s.size).basic) * 24, unset };
}

export interface Extra { /** Hours a day nobody can use. */ hours: number; who: { pirate: string; hours: number }[]; /** Your shoppes that could use more. */ room: { shoppe: Shoppe; hours: number }[] }
/** Shoppes whose staff give more than the game lets them use, by shoppe. What's too much goes to a pirate's next job first;
 *  only what finds no shoppe with room counts, at the best-paying of their jobs. Under a whole badge's day it isn't worth moving anyone. */
export function tooMuch(all: Shoppe[], staff: Helper[], now: number): Map<string, Extra> {
  const free = new Map(all.map((s) => [s.id, (s.throughput ?? limitOf(s.trade, s.size).basic) * 24]));
  const lost = new Map<string, Extra["who"]>(), left = new Map<Helper, number>(), top = new Map<Helper, string>();
  const pairs: { h: Helper; s: Shoppe; pay: number; jobs: number }[] = [];
  for (const h of staff) {
    const hours = hasBadges(h.ocean) ? hoursOf(h, now) : null; // a subscription's hours belong to the account, not the pirate
    const at = hours ? all.filter((s) => h.jobs.some((j) => j.shoppe === s.id) && works(h, s, now)) : [];
    // With a job at a shoppe that isn't here, the rest may well be used there
    if (!hours || !at.length || h.jobs.some((j) => !all.some((s) => s.id === j.shoppe))) continue;
    left.set(h, hours);
    for (const s of at) pairs.push({ h, s, pay: payAt(s, h) ?? 0, jobs: at.length });
  }
  // The best pay first; those with nowhere else to go before the others
  for (const { h, s } of pairs.sort((a, b) => b.pay - a.pay || a.jobs - b.jobs)) {
    if (!top.has(h)) top.set(h, s.id);
    const used = Math.min(left.get(h)!, free.get(s.id)!);
    left.set(h, left.get(h)! - used); free.set(s.id, free.get(s.id)! - used);
  }
  for (const [h, hours] of left) if (hours > 0) { const s = top.get(h)!; lost.set(s, [...(lost.get(s) ?? []), { pirate: h.pirate, hours }]); }
  const room = all.map((shoppe) => ({ shoppe, hours: free.get(shoppe.id)! })).filter((r) => r.hours >= NORMAL_HOURS).sort((a, b) => b.hours - a.hours);
  const out = new Map<string, Extra>();
  for (const [s, who] of lost) { const hours = who.reduce((t, w) => t + w.hours, 0); if (hours >= NORMAL_HOURS) out.set(s, { hours, who: who.sort((a, b) => b.hours - a.hours), room }); }
  return out;
}
