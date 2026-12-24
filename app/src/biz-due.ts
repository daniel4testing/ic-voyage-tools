// What needs you: rent, badges, labor and orders. Used by both windows, so it only looks at what's saved.
import { craftOf, daysTo, hasBadges, type Helper, type Order, type Shoppe } from "./biz-types";

import { tooMuch } from "./biz-labor";

export type Level = "bad" | "soon" | "good" | "info";
export interface Due { shoppe: string; /** Which page of the shoppe it's about. */ page: "overview" | "orders" | "staff" | "restock"; level: Level; text: string; /** The most urgent first. */ rank: number }

const days = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);
const ago = (n: number) => (n === 1 ? "yesterday" : `${n} days ago`);
export const isReady = (o: Order) => /^ready/i.test(o.ready);
export const isAbandoned = (o: Order) => /^abandoned/i.test(o.ready);
/** What the hold is short of: down to its minimum, where the game stops selling it on the dock, or needed for a reminder. */
export function shortOf(s: Shoppe): { item: string; have: number; get: number; why: string }[] {
  const out = new Map<string, { item: string; have: number; get: number; why: string }>();
  for (const l of s.stock) {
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

/** How far the coffers are from paying the rent, as last seen: 0 is enough, null isn't known. The game takes the rent from them on the day. */
export const rentShort = (s: Shoppe) => (s.rent === null || s.coffers === null ? null : Math.max(0, s.rent - s.coffers));

/** `all`: every shoppe of the ocean, when only some of them are asked about; staff share their hours between them. */
export function dueNow(shoppes: Shoppe[], staff: Helper[], now: number, all = shoppes): Due[] {
  const out: Due[] = [], extra = tooMuch(all, staff, now);
  for (const s of shoppes) {
    const add = (page: Due["page"], level: Level, text: string, rank: number) => out.push({ shoppe: s.id, page, level, text, rank });
    if (s.rentDue !== null) {
      const d = daysTo(s.rentDue, now), short = rentShort(s), lacks = short ? `, coffers ${short.toLocaleString("en-US")} short` : "";
      if (d < 0) add("overview", "bad", `Rent was due ${ago(-d)}${lacks || ": check it was paid"}`, 0);
      else if (d <= 3) add("overview", d <= 1 || short ? "bad" : "soon", `Rent due ${days(d)}${lacks}`, 1 + d);
    }
    const ready = s.orders.filter(isReady).length;
    if (ready) add("orders", "good", `${ready} ${ready === 1 ? "order" : "orders"} ready`, 20);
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
