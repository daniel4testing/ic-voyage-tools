// What's different since the last time a page of a shoppe was read or copied, in a few words for the small window (biz-beside.ts).
import { isReady } from "./biz-due";
import { num, plural } from "./history-look";
import { LABORS, type Order, type Shoppe, type StockLine } from "./biz-types";

/** Orders have no number in the game: the same thing for the same buyer is counted. */
export function ordersNews(before: Order[], after: Order[]): string[] {
  const count = (list: Order[]) => { const m = new Map<string, { n: number; ready: number }>(); for (const o of list) { const k = [o.buyer, o.item, o.qty].join("|"), x = m.get(k) ?? { n: 0, ready: 0 }; x.n++; if (isReady(o)) x.ready++; m.set(k, x); } return m; };
  const was = count(before), is = count(after);
  let more = 0, gone = 0, ready = 0;
  for (const k of new Set([...was.keys(), ...is.keys()])) {
    const a = was.get(k) ?? { n: 0, ready: 0 }, b = is.get(k) ?? { n: 0, ready: 0 };
    more += Math.max(0, b.n - a.n); gone += Math.max(0, a.n - b.n); ready += Math.max(0, b.ready - a.ready);
  }
  return [...(more ? [plural(more, "new order", "new orders")] : []), ...(ready ? [`${num(ready)} more ready`] : []), ...(gone ? [`${num(gone)} gone`] : [])];
}
export function wagesNews(before: Shoppe, after: Shoppe): string[] {
  return [...LABORS.filter((l) => after.wages[l] !== before.wages[l]).map((l) => `${l} pays ${after.wages[l] ?? "?"}`), ...LABORS.filter((l) => after.charged && after.charged[l] !== (before.charged?.[l] ?? null)).map((l) => `${l} is charged at ${after.charged![l] ?? "?"}`)];
}
export function staffNews(before: string[], after: string[]): string[] {
  const added = after.filter((n) => !before.includes(n)), gone = before.filter((n) => !after.includes(n)), who = (l: string[]) => (l.length < 3 ? l.join(" and ") : plural(l.length, "pirate", "pirates"));
  return [...(added.length ? [`${who(added)} joined`] : []), ...(gone.length ? [`${who(gone)} left`] : [])];
}
const changed = <T>(before: T[], after: T[], key: (x: T) => string, same: (a: T, b: T) => boolean) => { const was = new Map(before.map((x) => [key(x), x])), is = new Set(after.map(key)); return after.filter((x) => { const b = was.get(key(x)); return !b || !same(b, x); }).length + before.filter((x) => !is.has(key(x))).length; };
export function pasteNews(kind: "prices" | "inventory" | "products", before: Shoppe, after: Shoppe): string[] {
  if (kind === "products") { const n = changed(before.products ?? [], after.products ?? [], (p) => p.key, (a, b) => a.on === b.on && a.adjust === b.adjust); return n ? [`${plural(n, "product", "products")} changed`] : []; }
  const lines = (f: (a: StockLine, b: StockLine) => boolean) => changed(before.stock, after.stock, (l) => l.item, f);
  const prices = kind === "prices" ? lines((a, b) => a.buy === b.buy && a.sell === b.sell && a.use === b.use && a.min === b.min && a.max === b.max) : 0, held = kind === "inventory" ? lines((a, b) => a.have === b.have) : 0;
  const more = kind === "inventory" && before.coffers !== null && after.coffers !== null ? after.coffers - before.coffers : 0;
  return [...(prices ? [`${plural(prices, "price", "prices")} changed`] : []), ...(held ? [`${plural(held, "amount", "amounts")} changed`] : []), ...(more ? [`${num(Math.abs(more))} PoE ${more > 0 ? "more" : "less"} in the coffers`] : [])];
}
