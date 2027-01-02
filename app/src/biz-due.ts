// What needs you: rent, badges, labor and orders. Used by both windows, so it only looks at what's saved.
import { craftOf, daysTo, hasBadges, type Helper, type Order, type Shoppe } from "./biz-types";

import { tooMuch } from "./biz-labor";
import { shortDay } from "./history-look";

export type Level = "bad" | "soon" | "good" | "info";
export interface Due { shoppe: string; /** Which page of the shoppe it's about. */ page: "overview" | "orders" | "staff" | "restock" | "costs"; level: Level; text: string; /** The most urgent first. */ rank: number }

const days = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const ago = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`);
export const isReady = (o: Order) => /^ready/i.test(o.ready);
export const isAbandoned = (o: Order) => /^abandoned/i.test(o.ready);
/** What the hold is short of: down to its minimum, where the game stops selling it on the dock, or needed for a reminder. What you ignore only counts when it's needed for one. */
export function shortOf(s: Shoppe): { item: string; have: number; get: number; why: string }[] {
  const out = new Map<string, { item: string; have: number; get: number; why: string }>();
  for (const l of s.stock) {
    if (s.ignored?.includes(l.item)) continue;
    const get = Math.max(l.min, l.max) - l.have;
    if (l.min && l.have <= l.min && get > 0) out.set(l.item, { item: l.item, have: l.have, get, why: `${l.have < l.min ? "Under" : "Down to"} your minimum of ${l.min.toLocaleString("en-US")}${l.sell !== null ? ", so the game stopped selling it" : ""}` });
  }
  const needed = new Map<string, { qty: number; why: string[] }>();
  for (const n of s.needs) { const x = needed.get(n.item) ?? { qty: 0, why: [] }; x.qty += n.qty; x.why.push(n.why); needed.set(n.item, x); }
  for (const [item, x] of needed) {
    const low = out.get(item), have = s.stock.find((l) => l.item === item)?.have ?? 0;
    out.set(item, { item, have, get: Math.max(x.qty, low?.get ?? 0), why: [...new Set(x.why)].join(", ") });
  }
  return [...out.values()];
}

export interface Rent { /** The day it's taken next, or was, when the coffers were too low for it. */ day: number; missed: boolean; /** What the coffers lacked when they were last read: 0 is enough, null isn't known. */ short: number | null; readAt: number | null }
/** The game takes the rent from the coffers by itself every week, so it only needs you when they can't cover it. Null: no day known. */
export function rentOf(s: Shoppe, now: number): Rent | null {
  if (s.rentDue === null) return null;
  const readAt = s.coffersAt ?? s.stockAt, short = s.rent === null || s.coffers === null ? null : Math.max(0, s.rent - s.coffers), d = new Date(s.rentDue);
  // Read after that day: what's in the coffers is what was left, and it's for the next one
  if (short && daysTo(s.rentDue, now) < 0 && (readAt === null || readAt < s.rentDue)) return { day: s.rentDue, missed: true, short, readAt };
  while (daysTo(d.getTime(), now) < 0) d.setDate(d.getDate() + 7);
  return { day: d.getTime(), missed: false, short, readAt };
}

/** `all`: every shoppe of the ocean, when only some of them are asked about; staff share their hours between them. `losses`: how many of a shoppe's prices are under what they cost. */
export function dueNow(shoppes: Shoppe[], staff: Helper[], now: number, all = shoppes, losses: (s: Shoppe) => number = () => 0): Due[] {
  const out: Due[] = [], extra = tooMuch(all, staff, now);
  for (const s of shoppes) {
    const add = (page: Due["page"], level: Level, text: string, rank: number) => out.push({ shoppe: s.id, page, level, text, rank });
    const rent = rentOf(s, now);
    if (rent?.short) {
      const d = daysTo(rent.day, now), lacks = `coffers ${rent.short.toLocaleString("en-US")} short${rent.readAt === null ? "" : ` when read ${daysTo(rent.readAt, now) === 0 ? "today" : shortDay.format(rent.readAt)}`}`;
      if (rent.missed) add("overview", "bad", `Rent was due ${ago(-d)}, ${lacks}`, 0);
      else if (d <= 3) add("overview", "bad", `Rent due ${days(d)}, ${lacks}`, 1 + d);
    }
    const ready = s.orders.filter(isReady).length;
    if (ready) add("orders", "good", `${ready} ${ready === 1 ? "order" : "orders"} ready`, 20);
    const left = s.orders.filter(isAbandoned).length;
    if (left) add("orders", "good", `${left} abandoned ${left === 1 ? "order" : "orders"} you can deliver`, 21);
    const under = losses(s);
    if (under) add("costs", "soon", under === 1 ? "1 price is less than it costs you" : `${under} prices are less than they cost you`, 13);
    if (s.reminders.length) add("orders", "soon", `${s.reminders.length} to order`, 12);
    const short = shortOf(s).length;
    if (short) add("restock", "soon", `${short} ${short === 1 ? "thing" : "things"} to restock`, 14);
    const over = extra.get(s.id);
    if (over) add("staff", "soon", `${over.hours} hours of labor a day more than it can use`, 11);
    for (const h of staff) {
      if (!h.jobs.some((j) => j.shoppe === s.id)) continue;
      const { renewBy } = craftOf(h, s.trade);
      if (h.badge && h.badge !== "yes" && hasBadges(s.ocean)) {
        const d = daysTo(h.badge.dusts, now);
        if (d < 0) add("staff", "bad", `${h.pirate}'s badge has dusted`, 6);
        else if (d <= 3) add("staff", "soon", `${h.pirate}'s badge dusts ${days(d)}`, 7 + d);
      }
      if (renewBy !== null) {
        const d = daysTo(renewBy, now);
        if (d < 0) add("staff", "bad", `${h.pirate}'s labor has stopped`, 6);
        else if (d <= 3) add("staff", "soon", `${h.pirate} has to renew labor ${d === 0 ? "today" : d === 1 ? "by tomorrow" : `within ${d} days`}`, 7 + d);
      }
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}
