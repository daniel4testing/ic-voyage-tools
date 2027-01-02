// Barnacle for Business: how a pirate's hours are shared between their jobs. The game gives a labor badge 24 hours a day
// and a deluxe one 72, and the best-paying job takes them first, for as long as it has work (YPPedia, Labor).
// An estimate: jobs elsewhere aren't known here. Somebody's pay is what was offered the day they took the job, so it can be their own.
import { LABORS, PUZZLES, craftOf, daysTo, hasBadges, limitOf, type Helper, type Labor, type PerLabor, type Shoppe } from "./biz-types";

export const NORMAL_HOURS = 24, DELUXE_HOURS = 72;

/** The hours a day somebody gives while they're away. Null: no badge filled in, so it can't be said. */
export function hoursOf(h: Helper, now: number): number | null {
  if (!hasBadges(h.ocean)) return DELUXE_HOURS; // a subscription, shared by all the pirates of the account
  if (!h.badge) return null;
  if (h.badge !== "yes" && daysTo(h.badge.dusts, now) < 0) return 0;
  return h.deluxe ? DELUXE_HOURS : NORMAL_HOURS;
}
/** The labor they can do at a shoppe. A level that isn't set counts as basic. */
export const canDo = (s: Pick<Shoppe, "trade">, h: Helper): readonly Labor[] => (PUZZLES[s.trade] ? LABORS.slice(0, LABORS.indexOf(craftOf(h, s.trade).level ?? "basic") + 1) : LABORS);
/** What somebody is paid at a shoppe: their own pay, and the shoppe's where they have none. */
export function wagesOf(s: Shoppe, h: Helper): PerLabor<number | null> {
  const own = h.jobs.find((j) => j.shoppe === s.id)?.pay, at = (l: Labor) => own?.[l] ?? s.wages[l];
  return { basic: at("basic"), skilled: at("skilled"), expert: at("expert") };
}
/** Gives somebody their own pay at a shoppe. Where it's the same as the shoppe's, there's nothing to keep. */
export function withPay(h: Helper, s: Pick<Shoppe, "id" | "wages">, pay: PerLabor<number | null>): Helper {
  const at = (l: Labor) => (pay[l] === s.wages[l] ? null : pay[l]), own = { basic: at("basic"), skilled: at("skilled"), expert: at("expert") };
  return { ...h, jobs: h.jobs.map((j) => (j.shoppe === s.id ? { shoppe: j.shoppe, ...(LABORS.some((l) => own[l] !== null) ? { pay: own } : {}) } : j)) };
}
export const ownPay = (s: Pick<Shoppe, "id">, h: Helper) => h.jobs.find((j) => j.shoppe === s.id)?.pay ?? null;
/** The shoppe's wages change from `s` to `next`: who already works there keeps the pay they had. Only the ones it changes. */
export const keepPay = (s: Shoppe, next: Shoppe, staff: Helper[]): Helper[] => staff.filter((h) => h.jobs.some((j) => j.shoppe === s.id)).flatMap((h) => {
  const kept = withPay(h, next, wagesOf(s, h));
  return JSON.stringify(ownPay(s, kept)) === JSON.stringify(ownPay(s, h)) ? [] : [kept];
});
/** What an hour of each labor costs a shoppe: what the staff who can do it are paid, on average. With nobody for it, what the shoppe pays. */
export function paidAt(s: Shoppe, staff: Helper[]): PerLabor<number | null> {
  const at = (l: Labor) => {
    const paid = staff.filter((h) => h.jobs.some((j) => j.shoppe === s.id) && canDo(s, h).includes(l)).map((h) => wagesOf(s, h)[l]).filter((w): w is number => w !== null);
    return paid.length ? paid.reduce((a, b) => a + b, 0) / paid.length : s.wages[l];
  };
  return { basic: at("basic"), skilled: at("skilled"), expert: at("expert") };
}
/** What somebody gets for the best labor they can do at a shoppe. Null when no pay is known. */
export function payAt(s: Shoppe, h: Helper): number | null {
  const wages = wagesOf(s, h), paid = canDo(s, h).map((l) => wages[l]).filter((w): w is number => w !== null);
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

/** A shoppe's labor an hour. `by`: what it can count on, by the best labor each pirate can do. `perhaps`: only when their other shoppes
 *  have no work. `over`: what no shoppe can use (`tooMuch`). `unset`: staff without a badge filled in, who aren't in it. */
export interface Use { by: PerLabor<number>; has: number; perhaps: number; most: number; over: number; unset: number }
/** Null: it can't be said. Without badges, one subscription's hours are shared by an account's pirates, and who that is isn't known. */
export function useOf(s: Shoppe, staff: Helper[], all: Shoppe[], now: number, extra: Extra | undefined = tooMuch(all, staff, now).get(s.id)): Use | null {
  const d = dayOf(s, staff, all, now), most = d.most / 24, over = (extra?.hours ?? 0) / 24;
  if (!hasBadges(s.ocean) || !most) return null;
  const none = (): PerLabor<number> => ({ basic: 0, skilled: 0, expert: 0 }), own = none(), shared = none(), sum = (x: PerLabor<number>) => LABORS.reduce((n, l) => n + x[l], 0);
  let people = 0;
  for (const h of staff) {
    if (!h.jobs.some((j) => j.shoppe === s.id)) continue;
    people++;
    const { hours, before, same, unknown } = shareAt(s, h, all, now), can = canDo(s, h), l = PUZZLES[s.trade] ? can[can.length - 1] : "basic";
    if (hours && !before.length && !unknown.length) (same.length ? shared : own)[l] += hours / (same.length + 1) / 24;
  }
  // Past the most it can use, whoever also works at another shoppe with room goes there
  const mine = sum(own), theirs = sum(shared), part = theirs && mine + theirs > most ? Math.min(1, Math.max(0, most + over - mine) / theirs) : 1;
  const by = none();
  for (const l of LABORS) by[l] = own[l] + shared[l] * part;
  return people ? { by, has: sum(by), perhaps: d.perhaps / 24, most, over, unset: d.unset } : null;
}
