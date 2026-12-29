// Putting what was read or pasted into the shoppes and staff. Nothing is saved here: it says what would change.
import { coffersNow, addLines, lastRent, type Ledger, type Line } from "./biz-ledger";
import { closest, withPaste, type PanelRead, type Pasted } from "./biz-parse";
import { keepPay, ownPay, withPay } from "./biz-labor";
import { namesOf } from "./biz-names";
import type { PageRead } from "./biz-read";
import { LABORS, PUZZLES, craftOf, dayStart, newShoppe, sizeWith, type Helper, type Order, type PerLabor, type Reminder, type Shoppe, type StepKey } from "./biz-types";

export interface Change { shoppes: Shoppe[]; staff: Helper[]; /** What was done, for the line on the screen. */ said: string }

/** Your shoppe with that name, or with that name before. `people`: who runs the one that was seen; an old name can be somebody else's by now. */
export const shoppeCalled = (name: string, trade: string, shoppes: Shoppe[], people: (string | null)[] = []) => {
  const same = shoppes.filter((s) => s.trade === trade), found = closest(name, same.map((s) => s.name)), low = (t: string) => t.toLowerCase(), seen = people.flatMap((n) => (n ? [low(n)] : []));
  const old = same.filter((s) => { const known = [s.owner, ...s.managers].filter(Boolean).map(low); return !seen.length || !known.length || known.some((n) => seen.includes(n)); }).flatMap((s) => namesOf(s, same).slice(1).map((n) => ({ s, n })));
  return same.find((s) => s.name === name) ?? old.find((o) => low(o.n) === low(name))?.s ?? same.find((s) => s.name === found) ?? (() => { const n = closest(name, old.map((o) => o.n)); return old.find((o) => o.n === n)?.s; })() ?? null;
};
export const shoppeSeen = (p: PanelRead, shoppes: Shoppe[]) => shoppeCalled(p.name, p.trade, shoppes, [p.owner, ...p.managers]);
/** A shoppe seen for the first time, as its own panel describes it. */
export const fromPanel = (p: PanelRead, ocean: string, me: string): Shoppe => newShoppe({ ocean, name: p.name, trade: p.trade, owner: p.owner ?? "", managers: p.managers, role: p.owner && p.owner.toLowerCase() === me.toLowerCase() ? "owner" : "manager", rent: p.rent, rentDue: p.rentDue });

/** A reminder is done once the orders have that much more of it than before. */
export function stillToOrder(reminders: Reminder[], before: Order[], now: Order[]): Reminder[] {
  const much = (list: Order[], item: string) => list.reduce((s, o) => s + (o.item === item ? o.qty : 0), 0);
  const more = new Map<string, number>();
  return reminders.filter((r) => {
    const left = more.get(r.item) ?? much(now, r.item) - much(before, r.item);
    if (left < r.qty) { more.set(r.item, left); return true; }
    more.set(r.item, left - r.qty);
    return false;
  });
}

export function withOrders(s: Shoppe, rows: (Order | null)[], now: number): Shoppe {
  const orders = rows.filter((o): o is Order => !!o), whole = orders.length === rows.length;
  // Before the first look there's nothing to compare with, and half a table would look like fewer orders
  const reminders = s.ordersAt !== null && whole && s.orders.length === s.ordersTotal ? stillToOrder(s.reminders, s.orders, orders) : s.reminders;
  const done = new Set(s.reminders.filter((r) => !reminders.includes(r)).map((r) => r.id));
  return { ...s, orders, ordersAt: now, ordersTotal: rows.length, reminders, needs: s.needs.filter((n) => !done.has(n.id)) };
}

/** Keeps that you brought a page of it up to date just now. Within five minutes it's the same look: scrolling a list reads it many times. */
export function looked(s: Shoppe, page: StepKey, now: number): Shoppe {
  const had = s.seen?.[page];
  return had && had.who === undefined && now >= had.at && now - had.at < 300_000 ? s : { ...s, seen: { ...s.seen, [page]: { at: now } } };
}

/** What a shoppe page said, put into that shoppe. */
export function applyPage(read: PageRead, shoppe: Shoppe, staff: Helper[], now: number): Change {
  let s = { ...shoppe };
  const changed: Helper[] = [], said: string[] = [];
  if (read.panel) {
    const p = read.panel;
    if (p.owner) s.owner = p.owner;
    if (p.managers.length) s.managers = p.managers;
    if (p.rent !== null) s.rent = p.rent;
    // "Due in 5 days" is said until the sixth begins: the day the ledger worked out from the last rent is as good
    if (p.rentDue !== null && s.rentDue !== dayStart(p.rentDue, 1)) s.rentDue = p.rentDue;
  }
  if (read.orders) {
    const before = s.reminders.length;
    s = withOrders(s, read.orders.rows, now);
    if (s.orders.length === s.ordersTotal) s = looked(s, "orders", now);
    said.push(s.orders.length < s.ordersTotal ? `${s.orders.length} of ${s.ordersTotal} orders. Scroll the table to read the rest` : `${s.orders.length} ${s.orders.length === 1 ? "order" : "orders"}`);
    if (s.reminders.length < before) said.push(`${before - s.reminders.length} no longer to order`);
  }
  if (read.wages) {
    const before = s;
    s = { ...s, wages: Object.fromEntries(LABORS.map((l) => [l, read.wages![l] ?? s.wages[l]])) as Shoppe["wages"] };
    if (read.charged) s.charged = Object.fromEntries(LABORS.map((l) => [l, read.charged![l] ?? s.charged?.[l] ?? null])) as Shoppe["wages"];
    if (LABORS.every((l) => read.wages![l] !== null)) s = looked(s, "wages", now);
    const kept = keepPay(before, s, staff);
    changed.push(...kept);
    said.push(LABORS.every((l) => read.wages![l] !== null) ? `Wages: ${LABORS.map((l) => `${s.wages[l]} ${l}`).join(", ")}` : "Some of the wages. Check them in About");
    if (kept.length) said.push(`${kept.length} staff keep the pay they took the job for`);
  }
  if (read.staff) {
    const r = read.staff, here = staff.filter((h) => h.jobs.some((j) => j.shoppe === s.id));
    for (const pirate of r.names) {
      const h = staff.find((x) => x.ocean === s.ocean && x.pirate === pirate), labor = r.open?.pirate === pirate ? r.open.labor : null;
      const works = !!h?.jobs.some((j) => j.shoppe === s.id), was = h ? craftOf(h, s.trade) : { level: null, renewBy: null };
      const best = [...LABORS].reverse().find((l) => labor?.[l]?.can) ?? null, level = PUZZLES[s.trade] && best ? best : was.level;
      // The page says what this pirate earns, which can be older than what the shoppe pays now
      const pay = labor && (Object.fromEntries(LABORS.map((l) => [l, labor[l]?.wage ?? null])) as PerLabor<number | null>);
      const crafts = { ...h?.crafts, ...(level ? { [s.trade]: { ...was, level } } : {}) };
      const next = { ...(h ?? { id: crypto.randomUUID(), ocean: s.ocean, pirate, badge: null, jobs: [], changedAt: now }), jobs: works ? h!.jobs : [...(h?.jobs ?? []), { shoppe: s.id }], crafts } satisfies Helper, paid = pay ? withPay(next, s, pay) : next;
      if (works && level === was.level && JSON.stringify(ownPay(s, paid)) === JSON.stringify(ownPay(s, next))) continue;
      changed.push(paid);
    }
    // Gone from the list, when the whole list was read
    if (r.count !== null && r.names.length === r.count) for (const h of here) if (!r.names.includes(h.pirate)) changed.push({ ...h, jobs: h.jobs.filter((j) => j.shoppe !== s.id) });
    // Somebody who sees this has to be able to count on it, so half a list doesn't count
    const there = new Set([...here.map((h) => h.pirate), ...r.names]);
    if (r.count !== null && !r.unread && there.size >= r.count) s = looked(s, "staff", now);
    if (r.throughput !== null) { s.throughput = r.throughput; s.size = sizeWith(s.trade, r.throughput) ?? s.size; }
    said.push(`${r.names.length} staff${r.open ? `, and what ${r.open.pirate} can do and earns` : ""}`);
  }
  return { shoppes: [s], staff: changed, said: said.join(". ") };
}

/** Building Records put into a shoppe's ledger. The rent in them says when the next one is due, and what came in and went out since the coffers were read brings those up to date. */
export function applyRecords(lines: Line[], old: Ledger, s: Shoppe, now = Date.now()): { ledger: Ledger; shoppe: Shoppe; said: string; added: number } {
  const { ledger, added } = addLines(old, lines), rent = lastRent(ledger.lines), next = rent && dayStart(rent.at, 7), had = lines.length - added, held = coffersNow(ledger, s.coffers, s.coffersAt);
  const shoppe = { ...s, recordsAt: ledger.lines[ledger.lines.length - 1]?.at ?? null, ...(next && next > (s.rentDue ?? 0) ? { rent: rent.poe, rentDue: next } : {}), ...(held !== null && held >= 0 ? { coffers: held, coffersAt: ledger.spans[ledger.spans.length - 1][1] } : {}) };
  return { ledger, shoppe: looked(shoppe, "records", now), added, said: added ? `${added.toLocaleString("en-US")} new ${added === 1 ? "record" : "records"}${had ? `, and ${had.toLocaleString("en-US")} you already had` : ""}` : "Nothing new: you already had all of these records" };
}

export function applyPaste(p: Pasted, s: Shoppe, now: number): Change {
  if (p.kind === "products") { const on = p.products.filter((x) => x.on).length; return { shoppes: [looked({ ...s, products: p.products, productsAt: now }, "products", now)], staff: [], said: `${p.products.length} products, ${on} of them for sale` }; }
  const next = { ...s, stock: withPaste(s.stock, p), stockAt: now, ...(p.kind === "inventory" && p.coffers !== null ? { coffers: p.coffers, coffersAt: now } : {}) };
  // What a reminder needed and is in the hold now isn't needed any more
  next.needs = s.needs.filter((n) => (next.stock.find((l) => l.item === n.item)?.have ?? 0) < (s.stock.find((l) => l.item === n.item)?.have ?? 0) + n.qty);
  return { shoppes: [looked(next, p.kind, now)], staff: [], said: p.kind === "prices" ? `Prices and stock for ${p.lines.length} things` : `What's in the hold: ${p.have.size} things` };
}
