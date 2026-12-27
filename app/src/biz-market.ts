// Barnacle for Business: what other shoppes on an island sell and buy things for. It's all in the ocean's public market list,
// one file with every price on the ocean. The whole file is kept on this PC, so all your shoppes there share one reading, and
// it's read again after an hour while you look at prices. Nothing about your shoppes is sent.
import { invoke } from "@tauri-apps/api/core";
import { sameIsland } from "../../worker/src/phone-news";
import { namesOf } from "./biz-names";
import type { Shoppe } from "./biz-types";
import { ISLANDS } from "./islands";

/** One shoppe's line for one thing. A quantity of 0: it has none to sell, or doesn't want any now. The game doesn't count above 1,001. */
export interface Offer { item: string; store: string; buy: number; buyQty: number; sell: number; sellQty: number }
export const MOST_COUNTED = 1001;

// ---------- Reading the list ----------

const HEAD = "island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity";
export const isList = (text: string) => text.startsWith(HEAD) && text.length > 1000;
/** A name with a comma in it stands in quotes. */
function cells(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]));
}
/** Every offer on one island. The lines of the other islands aren't taken apart: there are 40,000. */
export function offersOn(text: string, island: string): Offer[] {
  const out: Offer[] = [], bare = island.trim().replace(/ island$/i, "");
  if (!bare) return out;
  for (const name of [bare, `${bare} Island`]) {
    const start = `\n${name},`;
    for (let at = text.indexOf(start); at >= 0;) {
      const next = text.indexOf("\n", at + 1), end = next < 0 ? text.length : next;
      const [, item, store, ...n] = cells(text.slice(at + 1, end).replace(/\r$/, "")), [buy, buyQty, sell, sellQty] = n.map(Number);
      if (n.length === 4 && n.every((x) => /^\d+$/.test(x))) out.push({ item, store: store.trim(), buy, buyQty, sell, sellQty });
      at = text.indexOf(start, end);
    }
  }
  return out;
}

// ---------- Comparing ----------

/** `best`: the cheapest one selling it, or the one paying the most for it. `gap`: how much better that is than yours; 0 is the same, under 0 is worse. */
export interface Match { item: string; mine: number; best: Offer | null; gap: number }
export interface Compared { /** The shoppe itself is on the list, by its name. */ listed: boolean; /** What you have for sale now, against the cheapest. */ sells: Match[]; /** What you're buying now, against who pays the most. */ buys: Match[]; /** You have a price for these, but none for sale. */ out: Match[] }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** `mine`: all your shoppes on the ocean, which aren't rivals. `at`: when the list was read. What's newer counts for your own
 *  prices: the list, or what you copied out of the game since. Your prices without the list's say so still show what's sold out. */
export function compare(s: Shoppe, offers: Offer[], at: number, mine: Shoppe[]): Compared {
  const own = new Set(mine.filter((x) => sameIsland(x.island, s.island)).concat(s).flatMap((x) => namesOf(x, mine)).map((n) => n.trim().toLowerCase()));
  // Just renamed: the list can have the old name for a while
  const ours = namesOf(s, mine).map((n) => offers.filter((o) => same(o.store, n))).find((l) => l.length) ?? [], others = offers.filter((o) => !own.has(o.store.toLowerCase()));
  const skip = new Set(s.uncompared ?? []), pasted = s.stock.filter((l) => l.buy !== null || l.sell !== null), fromList = ours.length > 0 && at >= (s.stockAt ?? 0);
  const best = (item: string, side: "sell" | "buy") => others.filter((o) => same(o.item, item) && o[side] > 0 && o[`${side}Qty`] > 0).sort((a, b) => (side === "sell" ? a.sell - b.sell : b.buy - a.buy) || b[`${side}Qty`] - a[`${side}Qty`])[0] ?? null;
  const match = (side: "sell" | "buy") => ({ item, price }: { item: string; price: number }): Match => { const b = best(item, side); return { item, mine: price, best: b, gap: b ? (side === "sell" ? price - b.sell : b.buy - price) : -Infinity }; };
  const order = (a: Match, b: Match) => b.gap - a.gap || a.item.localeCompare(b.item), wanted = (x: { item: string }) => !skip.has(x.item);
  const sells = fromList ? ours.filter((o) => o.sell > 0 && o.sellQty > 0).map((o) => ({ item: o.item, price: o.sell })) : pasted.filter((l) => l.sell !== null && l.have > l.min).map((l) => ({ item: l.item, price: l.sell! }));
  const buys = fromList ? ours.filter((o) => o.buy > 0 && o.buyQty > 0).map((o) => ({ item: o.item, price: o.buy })) : pasted.filter((l) => l.buy !== null && (!l.max || l.have < l.max)).map((l) => ({ item: l.item, price: l.buy! }));
  const out = pasted.filter((l) => l.sell !== null && !sells.some((x) => same(x.item, l.item))).map((l) => ({ item: l.item, price: l.sell! }));
  return { listed: ours.length > 0, sells: sells.filter(wanted).map(match("sell")).sort(order), buys: buys.filter(wanted).map(match("buy")).sort(order), out: out.filter(wanted).map(match("sell")).sort(order) };
}

// ---------- Kept on this PC ----------

interface List { ocean: string; at: number; text: string }
const NAME = "barnacle-market";
async function inStore<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("lists", { keyPath: "ocean" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try { return await new Promise<T>((resolve, reject) => { const t = db.transaction("lists", mode), r = work(t.objectStore("lists")); t.oncomplete = () => resolve(r.result); t.onerror = t.onabort = () => reject(t.error); }); }
  finally { db.close(); }
}

/** Good for an hour. Asked for by hand: also sooner, but not within five minutes, like somebody opening the page would. */
const GOOD_MS = 3_600_000, GAP_MS = 5 * 60_000;
const lists = new Map<string, List | null>(), tried = new Map<string, number>(), busy = new Set<string>(), taken = new Map<string, { at: number; offers: Offer[] }>();
export type MarketNews = "new" | "failed" | "not yet";

/** The next thing to do for an ocean's list: what's kept is taken first, and after that it's read again when it's too old. */
export async function freshMarket(ocean: string, asked = false): Promise<MarketNews> {
  if (busy.has(ocean)) return "not yet";
  busy.add(ocean);
  try {
    if (!lists.has(ocean)) {
      const kept = await inStore<List | undefined>("readonly", (s) => s.get(ocean)).catch(() => undefined);
      lists.set(ocean, kept && isList(kept.text) ? kept : null);
      if (lists.get(ocean) && !asked) return "new";
    }
    const now = Date.now(), last = Math.max(tried.get(ocean) ?? 0, lists.get(ocean)?.at ?? 0);
    if (now - last < (asked ? GAP_MS : GOOD_MS)) return "not yet";
    tried.set(ocean, now);
    const text = await invoke<string>("fetch_market_list", { ocean });
    if (!isList(text)) return "failed";
    const list = { ocean, at: now, text };
    lists.set(ocean, list);
    await inStore("readwrite", (s) => s.put(list)).catch(() => undefined); // no room: it's still here until the window closes
    return "new";
  } catch { return "failed"; }
  finally { busy.delete(ocean); }
}
/** Null: there's no list yet. `failed`: it was tried. */
export function marketAt(ocean: string, island: string): { at: number; offers: Offer[] } | null {
  const l = lists.get(ocean);
  if (!l) return null;
  const key = `${ocean}|${island.toLowerCase()}`, had = taken.get(key);
  if (had?.at === l.at) return had;
  const now = { at: l.at, offers: offersOn(l.text, ISLANDS[ocean]?.find((i) => sameIsland(i, island)) ?? island) }; // typed by hand, it can have small letters
  taken.set(key, now);
  return now;
}
export const marketFailed = (ocean: string) => tried.has(ocean) && !busy.has(ocean) && !lists.get(ocean);
