// Barnacle for Business: how far a goal is, from what the shoppes that help have in the hold and in their orders.
import { isAbandoned, isReady } from "./biz-due";
import { namesOf } from "./biz-names";
import { daysTo, type Goal, type Shoppe } from "./biz-types";

/** One thing of a goal. What's counted stops at what's needed, in this order: in the hold, ready, being made. */
export interface Aim { item: string; qty: number; hold: number; ready: number; making: number; /** Still to order. */ left: number; /** What each shoppe has of it, in the hold or ready. */ by: { shoppe: Shoppe; has: number }[] }
export interface Progress { aims: Aim[]; /** The PoE to save, with what's in the coffers. */ poe: { want: number; have: number; unknown: Shoppe[] } | null; /** 0 to 1. */ part: number; done: boolean; helpers: Shoppe[] }

/** An order counts when the shoppe or its own people placed it: the others' goods go to them. */
export function progress(g: Goal, shoppes: Shoppe[], me: string): Progress {
  const helpers = shoppes.filter((s) => g.shoppes.includes(s.id)), low = (t: string) => t.trim().toLowerCase();
  const aims = g.items.map(({ item, qty }): Aim => {
    let hold = 0, ready = 0, making = 0;
    const by = helpers.map((shoppe) => {
      const own = new Set([...namesOf(shoppe, shoppes), shoppe.owner, ...shoppe.managers, me].filter(Boolean).map(low)), here = shoppe.stock.find((l) => l.item === item)?.have ?? 0;
      let done = 0;
      for (const o of shoppe.orders) if (o.item === item && own.has(low(o.buyer)) && !isAbandoned(o)) { if (isReady(o)) done += o.qty; else making += o.qty; }
      hold += here; ready += done;
      return { shoppe, has: here + done };
    });
    const a = Math.min(hold, qty), b = Math.min(ready, qty - a), c = Math.min(making, qty - a - b);
    return { item, qty, hold: a, ready: b, making: c, left: qty - a - b - c, by: by.filter((x) => x.has) };
  });
  const poe = g.poe ? { want: g.poe, have: helpers.reduce((s, x) => s + (x.coffers ?? 0), 0), unknown: helpers.filter((s) => s.coffers === null) } : null;
  const parts = [...aims.map((a) => (a.qty ? (a.hold + a.ready) / a.qty : 1)), ...(poe ? [Math.min(1, Math.max(0, poe.have / poe.want))] : [])];
  const part = parts.length ? parts.reduce((s, x) => s + x, 0) / parts.length : 0;
  return { aims, poe, part, done: parts.length > 0 && parts.every((x) => x >= 1), helpers };
}

/** How many a day it takes from now on. Null: no day set, or it's today or past. */
export const aDay = (left: number, by: number | null, now: number) => { const d = by === null ? 0 : daysTo(by, now); return d > 0 && left > 0 ? Math.ceil(left / d) : null; };
