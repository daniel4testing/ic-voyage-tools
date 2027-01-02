// Shoppe notifications on a phone (2.0): what's switched on, and what leaves this PC for it: only names and dates, and for the
// market alerts the names of what each shoppe sells. Never coffers, prices, orders or notes.
import { invoke } from "@tauri-apps/api/core";
import type { PhoneData } from "../../worker/src/phone-news";
import { getToken } from "./auth";
import { rentOf } from "./biz-due";
import { tooMuch } from "./biz-labor";
import { hoursLeft } from "./biz-parse";
import { setupLeft } from "./biz-setup";
import { PUZZLES, craftOf, daysTo, hasBadges, type Helper, type Shoppe, type Trade } from "./biz-types";
import { WORKER_URL } from "./config";
import { onSale } from "./page-api";
import { load, save } from "./util";

/** `now`: things Barnacle notices on this PC while it's open. */
export interface PhoneSettings { on: boolean; hour: number; rent: boolean; staff: boolean; now: boolean; sold: boolean; cheaper: boolean }
export const PHONE_KEY = "ivt_phone";
export const phoneSettings = () => load<PhoneSettings>(PHONE_KEY, { on: false, hour: 9, rent: true, staff: true, now: true, sold: false, cheaper: false });
export const keepPhone = (v: PhoneSettings) => save(PHONE_KEY, v);

export async function phoneApi<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<{ status: number; data: T & { error?: string } }> {
  const token = getToken();
  if (!token) return { status: 401, data: { error: "Sign in with Discord first." } as never };
  const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/phone${path}`, method, token, json: body === undefined ? null : JSON.stringify(body), etag: null });
  let data = null;
  try { data = JSON.parse(res.body); } catch { /* not JSON */ }
  return { status: res.status, data: data ?? { error: `The server answered ${res.status}.` } };
}

/** The day it is here, as the server wants it. */
const dayOf = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

export function phoneData(shoppes: Shoppe[], staff: Helper[], v: PhoneSettings, now = Date.now()): PhoneData {
  const people: PhoneData["staff"] = [];
  if (v.staff) for (const h of staff) {
    const at = shoppes.filter((s) => h.jobs.some((j) => j.shoppe === s.id));
    if (!at.length) continue;
    if (hasBadges(h.ocean) && h.badge && h.badge !== "yes") people.push({ pirate: h.pirate, what: "badge", puzzle: "", day: dayOf(h.badge.dusts) });
    for (const t of new Set<Trade>(at.map((s) => s.trade))) {
      const { renewBy } = craftOf(h, t);
      if (PUZZLES[t] && renewBy !== null) people.push({ pirate: h.pirate, what: "labor", puzzle: PUZZLES[t]!, day: dayOf(renewBy) });
    }
  }
  return {
    // The game takes the rent by itself: only where the coffers looked too low for it
    rent: v.rent ? shoppes.flatMap((s) => { const r = rentOf(s, now); return r?.short ? [{ shoppe: s.name, day: dayOf(r.day) }] : []; }) : [], staff: people,
    watch: v.sold || v.cheaper ? watched(shoppes).map((s) => ({ ocean: s.ocean, island: s.island, shoppe: s.name, items: s.stock.filter((l) => onSale(s, l.item)).map((l) => l.item) })) : [],
    sold: v.sold, cheaper: v.cheaper,
  };
}
/** The market alerts need to know where a shoppe is and what it sells. */
export const watched = (shoppes: Shoppe[]) => shoppes.filter((s) => s.island && s.stock.some((l) => onSale(s, l.item)));

/** What's worth a knock right now, each with a number: it's told when that goes up. */
export interface Knock { key: string; shoppe: string; n: number; title: string; body: string }
export function knocks(shoppes: Shoppe[], staff: Helper[], now: number): Knock[] {
  const out: Knock[] = [];
  for (const s of shoppes) {
    // "8 hours" when the orders were read: ready 8 hours after that
    const ready = s.orders.filter((o) => { const h = hoursLeft(o.ready); return h !== null && s.ordersAt !== null && s.ordersAt + h * 3_600_000 <= now; }).length;
    if (ready) out.push({ key: `ready|${s.id}`, shoppe: s.id, n: ready, title: `${ready} ${ready === 1 ? "order" : "orders"} ready`, body: `At ${s.name}, going by when Barnacle last read them.` });
    const rent = rentOf(s, now);
    if (rent?.short && !rent.missed && daysTo(rent.day, now) <= 3) out.push({ key: `short|${s.id}|${rent.day}`, shoppe: s.id, n: 1, title: "The coffers are too low for the rent", body: `At ${s.name}, going by when Barnacle last read them. Top them up before rent day.` });
  }
  for (const ocean of new Set(shoppes.map((s) => s.ocean))) {
    const all = shoppes.filter((s) => s.ocean === ocean);
    for (const [id] of tooMuch(all, staff.filter((h) => h.ocean === ocean), now)) out.push({ key: `labor|${id}`, shoppe: id, n: 1, title: "More labor than it can use", body: `At ${all.find((s) => s.id === id)!.name}. Its Staff tab says who has hours to spare.` });
  }
  return out;
}

/** When each shoppe was last being set up. */
export type SetUp = Record<string, number>;
const TOUCHED = 60 * 60_000, SETTLE = 30 * 60_000;
/** Setting up a shoppe fills it in bit by bit, and each bit would be news. A shoppe is being set up when it's new here, or while
 *  something changes on it and it still misses a page. `was` is null the first time: what's on the list then isn't new. */
export function settingUp(shoppes: Shoppe[], staff: Helper[], was: SetUp | null, now: number): SetUp {
  return Object.fromEntries(shoppes.map((s) => { const { done, all } = setupLeft(s, staff); return [s.id, (was && !Object.hasOwn(was, s.id)) || (done < all && now - s.changedAt < TOUCHED) ? now : was?.[s.id] ?? 0]; }));
}
/** It stays quiet for half an hour after that, for the pages that come last. */
export const isQuiet = (up: SetUp, shoppe: string, now: number) => now - (up[shoppe] ?? 0) < SETTLE;
