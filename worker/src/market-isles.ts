// What each good costs on each island, kept once a day from the public market list that the Bugle's daily look (bugle-market.ts)
// has already read, so the game is asked for nothing more. Only each island's best price: never a shoppe's name.
import type { Db } from "./db";

/** `isles`: the islands. `goods`: for each commodity, who sells lowest and who pays most, both as [island's place in the list, price, ...]. */
export interface IslePrices { isles: string[]; goods: Record<string, [sells: number[], pays: number[]]> }
const clean = (v: string) => v.replace(/[^A-Za-z' -]/g, "").trim().slice(0, 40);

/** Only offers with something behind them count: stock to sell, or an order still open. Only the shoppe's name can hold a comma. */
export function islePrices(text: string): IslePrices {
  const isles = new Map<string, number>(), all = new Map<string, [Map<number, number>, Map<number, number>]>();
  for (let at = text.indexOf("\n") + 1, end = 0; at > 0 && at < text.length; at = end + 1) {
    end = text.indexOf("\n", at); if (end < 0) end = text.length;
    const a = text.indexOf(",", at), b = text.indexOf(",", a + 1);
    if (a < 0 || b < 0 || b > end) continue;
    const z = text.lastIndexOf(",", end - 1), y = text.lastIndexOf(",", z - 1), x = text.lastIndexOf(",", y - 1), w = text.lastIndexOf(",", x - 1);
    if (w <= b) continue;
    const pays = +text.slice(w + 1, x), wanted = +text.slice(x + 1, y), sells = +text.slice(y + 1, z), stock = +text.slice(z + 1, end);
    const selling = sells > 0 && stock > 0, paying = pays > 0 && wanted > 0;
    if (!selling && !paying) continue;
    const island = text.slice(at, a), item = text.slice(a + 1, b);
    let n = isles.get(island); if (n === undefined) isles.set(island, (n = isles.size));
    let g = all.get(item); if (!g) all.set(item, (g = [new Map(), new Map()]));
    if (selling && sells < (g[0].get(n) ?? Infinity)) g[0].set(n, sells);
    if (paying && pays > (g[1].get(n) ?? 0)) g[1].set(n, pays);
  }
  return { isles: [...isles.keys()].map(clean), goods: Object.fromEntries([...all].map(([item, [s, p]]) => [clean(item), [[...s].flat(), [...p].flat()]])) };
}

/** After the day's ocean prices are saved. Whatever goes wrong here leaves those alone. `oldest`: days before it are deleted. */
export async function keepIsles(db: Db, ocean: string, day: string, oldest: string, text: string): Promise<void> {
  try {
    const got = islePrices(text);
    if (!got.isles.length) return;
    await db.batch([
      db.prepare("INSERT INTO market_isles (ocean, day, prices) VALUES (?, ?, ?) ON CONFLICT (ocean, day) DO UPDATE SET prices = excluded.prices").bind(ocean, day, JSON.stringify(got)),
      db.prepare("DELETE FROM market_isles WHERE day < ?").bind(oldest),
    ]);
  } catch (err) { console.warn("Island prices:", err instanceof Error ? err.message : err); } // migration 0024 not run yet
}
