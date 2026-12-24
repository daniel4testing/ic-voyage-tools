// What needs you: rent, badges, labor and orders. Used by both windows, so it only looks at what's saved.
import { craftOf, daysTo, type Helper, type Order, type Shoppe } from "./biz-types";

export type Level = "bad" | "soon" | "good" | "info";
export interface Due { shoppe: string; /** Which page of the shoppe it's about. */ page: "overview" | "orders" | "staff" | "restock"; level: Level; text: string; /** The most urgent first. */ rank: number }

const days = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const ago = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`);
export const isReady = (o: Order) => /^ready/i.test(o.ready);
export const isAbandoned = (o: Order) => /^abandoned/i.test(o.ready);
/** What the hold is short of: under its minimum, or needed for a reminder. */
export function shortOf(s: Shoppe): { item: string; have: number; get: number; why: string }[] {
  const out = new Map<string, { item: string; have: number; get: number; why: string }>();
  for (const l of s.stock) if (l.have < l.min) out.set(l.item, { item: l.item, have: l.have, get: Math.max(l.min, l.max) - l.have, why: `Under your minimum of ${l.min.toLocaleString("en-US")}` });
  const needed = new Map<string, { qty: number; why: string[] }>();
  for (const n of s.needs) { const x = needed.get(n.item) ?? { qty: 0, why: [] }; x.qty += n.qty; x.why.push(n.why); needed.set(n.item, x); }
  for (const [item, x] of needed) {
    const low = out.get(item), have = s.stock.find((l) => l.item === item)?.have ?? 0;
    out.set(item, { item, have, get: Math.max(x.qty, low?.get ?? 0), why: [...new Set(x.why)].join(", ") });
  }
  return [...out.values()];
}

export function dueNow(shoppes: Shoppe[], staff: Helper[], now: number): Due[] {
  const out: Due[] = [];
  for (const s of shoppes) {
    const add = (page: Due["page"], level: Level, text: string, rank: number) => out.push({ shoppe: s.id, page, level, text, rank });
    if (s.rentDue !== null) {
      const d = daysTo(s.rentDue, now);
      if (d < 0) add("overview", "bad", `Rent was due ${ago(-d)}`, 0);
      else if (d <= 3) add("overview", d <= 1 ? "bad" : "soon", `Rent due ${days(d)}`, 1 + d);
    }
    const ready = s.orders.filter(isReady).length;
    if (ready) add("orders", "good", `${ready} ${ready === 1 ? "order" : "orders"} ready`, 20);
    if (s.reminders.length) add("orders", "soon", `${s.reminders.length} to order`, 12);
    const short = shortOf(s).length;
    if (short) add("restock", "soon", `${short} ${short === 1 ? "thing" : "things"} to restock`, 14);
    for (const h of staff) {
      if (!h.jobs.some((j) => j.shoppe === s.id)) continue;
      const { renewBy } = craftOf(h, s.trade);
      if (h.badge && h.badge !== "yes") {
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
