// The numbers behind barnacle.here/market: what got dearer or cheaper on a whole ocean (market_days, the Bugle's daily look) and
// what one good costs on each island (market_isles). Nothing here asks the game for anything.
import { isRandom } from "./bugle-market";
import type { Db } from "./db";
import type { IslePrices } from "./market-isles";
import type { Ocean } from "./names";

export type Goods = Record<string, [low: number, shops: number]>;
export interface Move { item: string; was: number; now: number; pct: number; up: boolean; line: number[] }
export interface IslePrice { isle: string; price: number; was: number | null }

const DAY = 86_400_000;
export const apart = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
export const slugOf = (item: string) => item.toLowerCase().replace(/'/g, "").replace(/[^a-z]+/g, "-");
/** Of `days`, the one nearest to `n` days from `at`, on that side of it. */
export function near(days: string[], at: string, n: number): string | null {
  const side = days.filter((d) => (n < 0 ? d < at : d > at)), off = (d: string) => Math.abs(apart(d, at) - n);
  return side.length ? side.reduce((a, b) => (off(b) < off(a) ? b : a)) : null;
}

/** The days with prices, oldest first. */
export async function daysOf(db: Db, ocean: Ocean): Promise<string[]> {
  return (await db.prepare("SELECT day FROM market_days WHERE ocean = ? AND goods <> '' ORDER BY day").bind(ocean).all<{ day: string }>()).results.map((r) => r.day);
}
export async function goodsBetween(db: Db, ocean: Ocean, from: string, to: string): Promise<{ day: string; goods: Goods }[]> {
  return (await db.prepare("SELECT day, goods FROM market_days WHERE ocean = ? AND goods <> '' AND day BETWEEN ? AND ? ORDER BY day").bind(ocean, from, to).all<{ day: string; goods: string }>()).results.map((r) => ({ day: r.day, goods: JSON.parse(r.goods) as Goods }));
}

/** What moved between the first and the last of these days, the biggest first, and how many other goods there are. Gems and fruit
 *  turn up at random, so they're left out. Few shoppes sell a thing on the smaller oceans, so fewer are enough there. */
export function movesOf(ocean: Ocean, rows: { goods: Goods }[]): { moves: Move[]; others: number } {
  const enough = ocean === "Emerald" ? 15 : 5, first = rows[0].goods, last = rows[rows.length - 1].goods, moves: Move[] = []; let n = 0;
  for (const [item, [now, shops]] of Object.entries(last)) {
    const [was, before] = first[item] ?? [0, 0];
    if (isRandom(item) || !(was > 0) || !(now > 0)) continue;
    n++;
    if (Math.min(shops, before) < enough || Math.abs(now - was) <= 1 || Math.abs(now / was - 1) < 0.04) continue;
    moves.push({ item, was, now, up: now > was, pct: Math.round(Math.abs(now / was - 1) * 100), line: rows.map((r) => r.goods[item]?.[0] ?? 0).filter((p) => p > 0) });
  }
  return { moves: moves.sort((a, b) => Math.abs(b.now / b.was - 1) - Math.abs(a.now / a.was - 1)), others: n - moves.length };
}

/** A good's usual price on the whole ocean, day by day. Days when nobody sold it are left out. */
export async function historyOf(db: Db, ocean: Ocean, item: string): Promise<{ day: string; price: number }[]> {
  return (await db.prepare("SELECT day, json_extract(goods, ?) AS price FROM market_days WHERE ocean = ? AND goods <> '' ORDER BY day").bind(`$."${item}"[0]`, ocean).all<{ day: string; price: number | null }>()).results.filter((r): r is { day: string; price: number } => (r.price ?? 0) > 0);
}

export interface IsleDay { day: string; since: string | null; sells: IslePrice[]; pays: IslePrice[] }
/** A good on every island on one day: who sells lowest first, who pays most first, and what it was about a week before. Null: that
 *  day's islands weren't kept. */
export async function islesOn(db: Db, ocean: Ocean, item: string, day: string): Promise<IsleDay | null> {
  const days = (await db.prepare("SELECT day FROM market_isles WHERE ocean = ? AND day <= ? ORDER BY day DESC LIMIT 20").bind(ocean, day).all<{ day: string }>()).results.map((r) => r.day);
  if (days[0] !== day) return null;
  const since = near(days, day, -7), read = async (d: string) => {
    const row = await db.prepare("SELECT prices FROM market_isles WHERE ocean = ? AND day = ?").bind(ocean, d).first<{ prices: string }>(), all = JSON.parse(row!.prices) as IslePrices;
    return [0, 1].map((side) => { const flat = all.goods[item]?.[side] ?? [], out = new Map<string, number>(); for (let i = 0; i < flat.length; i += 2) out.set(all.isles[flat[i]], flat[i + 1]); return out; });
  };
  const now = await read(day), was = since ? await read(since) : [new Map<string, number>(), new Map<string, number>()];
  const list = (side: 0 | 1) => [...now[side]].map(([isle, price]) => ({ isle, price, was: was[side].get(isle) ?? null })).sort((a, b) => (side ? b.price - a.price : a.price - b.price) || a.isle.localeCompare(b.isle));
  return { day, since, sells: list(0), pays: list(1) };
}
