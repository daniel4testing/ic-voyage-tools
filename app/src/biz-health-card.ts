// Barnacle for Business: the Barnacle Health score on a shoppe's Overview, and its number on All shoppes. The formula is in
// biz-health.ts; here is what goes into it, from what's kept about the shoppe. Only you and the managers you share with see it.
import { bandOf, cantPay, fixes, mostOf, partsOf, PARTS, POINTS, scoreOf, aimOf, type Facts, type FixKey, type PartKey } from "./biz-health";
import { isAbandoned, isReady, rentOf, shortOf } from "./biz-due";
import { coffersNow } from "./biz-ledger";
import { cardWith, hint, line, poe, small } from "./biz-look";
import { lossCount } from "./biz-loss";
import { compare, marketAt } from "./biz-market";
import { bestOf, overviewLinks, upTo } from "./biz-overview";
import type { Mood } from "./biz-sayings";
import { costs, shoppes, staff, state, type Tab } from "./biz-state";
import { craftOf, daysTo, hasBadges, type Shoppe } from "./biz-types";
import { plural, quiet } from "./history-look";
import { el } from "./util";

const DAY = 86_400_000;
/** Older than this, it says too little about today. */
const RECORDS = 14 * DAY, STOCK = 14 * DAY, COFFERS = 14 * DAY, ORDERS = 7 * DAY;

export function factsOf(s: Shoppe, now: number): Facts {
  const fresh = (at: number | null, most: number) => at !== null && now - at <= most, books = state.ledgers === null ? null : upTo(s, now), had = !!books?.book.all.length;
  const weeks = had ? Math.min(4, (books!.end - books!.book.all[0].at) / (7 * DAY)) : 0, four = had && now - books!.end <= RECORDS && weeks >= 1 ? books!.days(28) : null;
  const rent = s.rent ?? (four ? four.rent / weeks : 0), sales = four ? [...four.products, ...four.orders] : [], got = sales.reduce((n, p) => n + p.got, 0), blind = sales.reduce((n, p) => n + (p.cost === null ? p.got : 0), 0);
  const long = had && books!.end - books!.book.all[0].at >= 56 * DAY - DAY;
  // With the cost of much of what was sold missing, the profit would be wrong
  const profit = four && blind <= got * 0.25 ? { week: four.profit / weeks, before: long ? books!.days(56, 28).profit / 4 : null, rent } : null;
  const guess = had ? coffersNow(books!.book.ledger, s.coffers, s.coffersAt) : null, have = guess ?? (fresh(s.coffersAt ?? s.stockAt, COFFERS) ? s.coffers : null), due = rentOf(s, now);
  const coffers = have === null || !rent || !due ? null : { have, rent, days: daysTo(due.day, now), flow: four ? (four.grew - four.moved + four.rent) / (weeks * 7) : null, missed: due.missed };
  const best = new Set(four ? bestOf(s, now).map(([item]) => item) : []), kept = s.stock.filter((l) => l.min > 0 && !s.ignored?.includes(l.item)), low = new Set(shortOf(s).map((x) => x.item)), short = kept.filter((l) => low.has(l.item)), count = (list: typeof kept) => list.filter((l) => best.has(l.item)).length;
  const stock = fresh(s.stockAt, STOCK) ? { things: kept.length, short: short.length, best: count(kept), bestShort: count(short) } : null;
  const sold = s.stock.filter((l) => l.sell !== null).length, losses = lossCount(s), market = marketAt(s.ocean, s.island), c = market && compare(s, market.offers, market.at, shoppes()).sells;
  const each = new Map(costs(s).filter((x) => !x.missing.length).map((x) => [x.recipe.item, x.each])), dear = c ? c.filter((m) => m.gap > m.mine / 10 && m.best!.sell >= (each.get(m.item) ?? 0)).length : 0;
  const prices = fresh(s.stockAt, STOCK) ? { things: Math.max(sold, losses), losses, compared: c?.length ?? 0, rivals: dear } : null;
  const waiting = fresh(s.ordersAt, ORDERS) ? s.orders.filter((o) => !isReady(o) && !isAbandoned(o)) : [], people = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id));
  const over = (t: number | null) => t !== null && daysTo(t, now) < 0, stopped = people.filter((h) => over(craftOf(h, s.trade).renewBy) || (hasBadges(s.ocean) && !!h.badge && h.badge !== "yes" && over(h.badge.dusts))).length;
  return { profit, coffers, stock, prices, work: { orders: waiting.length, idle: waiting.filter((o) => /^not started/i.test(o.last)).length, staff: people.length, stopped } };
}

const NAMES: Record<PartKey, [string, Tab, string]> = { profit: ["Profit", "ledger", "Copy the Building Records"], coffers: ["Rent and coffers", "ledger", "Copy the inventory"], stock: ["Stock", "restock", "Copy prices and inventory"], prices: ["Prices", "prices", "Copy the prices"], work: ["Orders and staff", "orders", "Open Manage orders"] };
function wordsOf(key: FixKey, f: Facts): [string, Tab] {
  const { coffers: c, stock: s, prices: p, work: w } = f;
  if (key === "profit") return [`Earn ${poe(Math.ceil(-f.profit!.week))} more a week, so it pays for itself`, "ledger"];
  if (key === "coffers") return [`${cantPay(c) ? "Put" : "Leave"} ${poe(Math.ceil(aimOf(c!) - c!.have))} ${cantPay(c) ? "in the coffers for the rent" : "more in the coffers, for 3 rents"}`, "ledger"];
  if (key === "stock") return [`Restock ${plural(s!.short, "thing", "things")}${s!.bestShort ? `, ${s!.bestShort === s!.short ? (s!.short > 1 ? "all best sellers" : "a best seller") : `${s!.bestShort} of them best sellers`.replace(/^1 of them best sellers$/, "one a best seller")}` : ""}`, "restock"];
  if (key === "losses") return [`Fix ${plural(p!.losses, "price", "prices")} under what it costs you`, "costs"];
  if (key === "rivals") return [`Look at ${plural(p!.rivals, "price", "prices")} well above others here`, "prices"];
  return key === "staff" ? [`Get ${plural(w!.stopped, "pirate", "pirates")} working again`, "staff"] : [`Get ${plural(w!.idle, "order", "orders")} started`, "orders"];
}
const DIAL = "M22 98 A66 66 0 0 1 154 98";
function dial(score: number | null): HTMLElement {
  const d = el("div", { className: "hl-dial" }), long = Math.PI * 66;
  // Only our own numbers go in here
  d.innerHTML = `<svg viewBox="0 0 176 118" aria-hidden="true"><path class="track" d="${DIAL}"/>${score ? `<path class="fill" d="${DIAL}" stroke-dasharray="${(long * score) / 100} 999"/>` : ""}<text x="88" y="92">${score ?? "?"}</text><text class="of" x="88" y="113">${score === null ? "" : "of 100"}</text></svg>`;
  d.append(el("b", { textContent: score === null ? "Can't tell yet" : bandOf(score)[2] }));
  d.setAttribute("role", "img"); d.setAttribute("aria-label", score === null ? "No score yet" : `${score} of 100, ${bandOf(score)[2]}`);
  return d;
}
export function healthCard(s: Shoppe): HTMLElement {
  const f = factsOf(s, Date.now()), score = scoreOf(f), parts = partsOf(f), todo = fixes(f).slice(0, 3), missing = PARTS.filter((k) => parts[k] === null), { why } = mostOf(f), open = (tab: Tab, key: string) => small("Look", () => overviewLinks.go(s.id, tab), `health:${key}`);
  const part = (k: PartKey) => { const v = parts[k], bar = el("i"); if (v === null) return el("div", { className: "hl-part off" }, el("span", { textContent: NAMES[k][0] }), el("span", { className: "note", textContent: NAMES[k][2] }), el("small", { textContent: "left out" })); bar.style.width = `${v * 100}%`; return el("div", { className: `hl-part h-${bandOf(v * 100)[1]}` }, el("span", { textContent: NAMES[k][0] }), el("span", { className: "hl-bar" }, bar), el("small", { textContent: `${Math.round(v * POINTS[k])} of ${POINTS[k]}` })); };
  const capped = why === "missed" ? "The rent wasn't paid, so the shoppe is closed. That counts before everything else." : why === "rent" ? "The coffers can't pay the next rent. That counts before everything else." : why === "loss" ? "It costs more than it earns, so it can't get past Needs care." : why === "unknown" && score !== null ? "It can only be Shipshape when Barnacle knows the profit." : "";
  const c = cardWith("Barnacle Health", quiet("Only you and your managers see this"), el("div", { className: "hl" }, dial(score), el("div", {}, ...PARTS.map(part)),
    el("div", { className: "hl-do" }, el("h3", { textContent: score === null ? "To get a score" : todo.length || missing.length ? "What helps the most" : "Nothing to fix" }),
      ...missing.map((k) => line(NAMES[k][2], quiet(NAMES[k][0]))), ...(score === null ? [] : todo.slice(0, 3 - missing.length).map(({ key, gain }) => { const [w, tab] = wordsOf(key, f); return line(w, el("span", {}, el("span", { className: "plus", textContent: `+${gain}` }), open(tab, key))); })),
      ...(capped ? [hint(capped, "warn")] : []), ...(score !== null && missing.length ? [hint(`${missing.map((k) => NAMES[k][0]).join(" and ")} ${missing.length > 1 ? "aren't" : "isn't"} counted: too long ago, or never copied.`)] : []))));
  c.classList.add("health", `h-${score === null ? "none" : bandOf(score)[1]}`);
  return c;
}
/** Its number, for the list of all shoppes. */
export function healthBadge(s: Shoppe): HTMLElement {
  const score = scoreOf(factsOf(s, Date.now())), b = el("span", { className: `hl-badge h-${score === null ? "none" : bandOf(score)[1]}`, textContent: String(score ?? "?") });
  b.setAttribute("aria-label", score === null ? "Barnacle Health: can't tell yet" : `Barnacle Health: ${score}, ${bandOf(score)[2]}`);
  return b;
}
/** Barney's mood follows the score. Null: there's none. */
export function healthSaying(s: Shoppe): { mood: Mood; words: string } | null {
  const score = scoreOf(factsOf(s, Date.now()));
  return score === null ? null : ({ good: { mood: "cheer", words: "Look at us! I'd do a lap around the shoppe, but, well. Barnacle." }, fair: { mood: "calm", words: "We're holding on nicely. Holding on is my whole skill set." }, care: { mood: "grumpy", words: "I've got a leak, a draught and a feeling. Have a look at the list." }, trouble: { mood: "sad", words: "I'm not saying we're sinking. I'm saying my feet are wet, and I have no feet." } } as const)[bandOf(score)[1]];
}
