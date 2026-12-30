// Barnacle for Business: the Barnacle Health score on a shoppe's Overview, and its number on All shoppes. The formula is in
// biz-health.ts; here is what goes into it, from what's kept about the shoppe. It's never on a pirate page.
import { today } from "./biz-art";
import { isAbandoned, isReady, rentOf, shortOf, type Due } from "./biz-due";
import { aimOf, bandOf, cantPay, fixes, mostOf, partsOf, PARTS, POINTS, scoreOf, type Facts, type FixKey, type PartKey } from "./biz-health";
import { doubloonsOf } from "./biz-doubloons";
import { bestOf, connected, upTo } from "./biz-known";
import { coffersNow } from "./biz-ledger";
import { cardWith, check, hint, line, link, poe, row, small } from "./biz-look";
import { lossCount } from "./biz-loss";
import { laborOf, laborStrip } from "./biz-labor-bar";
import { compare, marketAt } from "./biz-market";
import { SAYINGS, type Mood } from "./biz-sayings";
import { needsSetup } from "./biz-setup";
import { choices, costs, patch, say, shoppeById, shoppes, staff, state, type Tab } from "./biz-state";
import { taxesOf } from "./biz-tax";
import { craftOf, daysTo, hasBadges, type Shoppe } from "./biz-types";
import { num, plural, quiet } from "./history-look";
import { el } from "./util";

const DAY = 86_400_000;
/** Older than this, it says too little about today. */
const OLD = 14 * DAY, OLD_ORDERS = 7 * DAY;
/** How many of the best sellers weigh more in the stock. */
const BEST = 3;

/** Why a part can't be counted, and what helps. Without a tab it's fine like that. */
interface Gap { words: string; tab?: Tab }
interface Look { f: Facts; gaps: Partial<Record<PartKey, Gap>> }

/** Adding up months of records takes a moment, and with many shoppes that would be felt at every click. So it's kept until something it's made from changes, or a minute has passed. */
let kept: { from: unknown[]; of: Map<string, Look> } | null = null;
function lookAt(s: Shoppe, now: number): Look {
  const from = [state.all, state.ledgers, state.me, s.ocean, taxesOf(s.ocean)?.at, JSON.stringify(choices()), connected(), JSON.stringify(doubloonsOf(s.ocean)), Math.floor(now / 60_000)], id = `${s.id}|${marketAt(s.ocean, s.island)?.at ?? 0}`;
  if (!kept || kept.from.some((x, i) => x !== from[i])) kept = { from, of: new Map() };
  let had = kept.of.get(id);
  if (!had) kept.of.set(id, (had = work(s, now)));
  return had;
}
function work(s: Shoppe, now: number): Look {
  const fresh = (at: number | null, most = OLD) => at !== null && now - at <= most, gaps: Look["gaps"] = {}, books = upTo(s, now), had = books.book.all.length > 0, first = books.book.all[0]?.at ?? 0;
  // Up to four weeks, and the four before them
  const weeks = had ? Math.min(4, (books.end - first) / (7 * DAY)) : 0, current = had && now - books.end <= OLD, four = current && weeks >= 1 ? books.days(28) : null;
  const sales = four ? [...four.products, ...four.orders] : [], got = sales.reduce((n, p) => n + p.got, 0), blind = sales.reduce((n, p) => n + (p.cost === null ? p.got : 0), 0), rent = s.rent ?? (four ? Math.round(four.rent / weeks) : 0);
  // With the cost of much of what was sold missing, the profit would be wrong
  const profit = four && blind <= got / 4 ? { week: four.profit / weeks, before: books.end - first >= 56 * DAY ? books.days(56, 28).profit / 4 : null, rent } : null;
  if (s.supplies) gaps.profit = { words: "It supplies your others" };
  else if (!profit) gaps.profit = !current ? { words: "Copy the Building Records", tab: "ledger" } : four ? { words: "Fill in the missing costs", tab: "costs" } : { words: "Needs a week of records" };

  // Too low for a rent that's close: that stands, however long ago it was read
  const due = rentOf(s, now), days = due ? daysTo(due.day, now) : 0, guess = had ? coffersNow(books.book.ledger, s.coffers, s.coffersAt) : null, close = !!due?.short && (due.missed || days <= 3), have = guess ?? (fresh(s.coffersAt ?? s.stockAt) || close ? s.coffers : null);
  const coffers = have === null || !rent || !due ? null : { have, rent, days, flow: four ? (four.grew - four.moved + four.rent) / (weeks * 7) : null, missed: due.missed && have < rent };
  if (!coffers) gaps.coffers = have === null ? { words: "Copy the inventory", tab: "restock" } : { words: "Fill in the rent", tab: "settings" };

  const read = fresh(s.stockAt), best = new Set((four ? bestOf(s, now).slice(0, BEST) : []).map(([item]) => item)), low = new Set(shortOf(s).map((x) => x.item));
  // Many set no minimums in the game. Then it's about the best sellers: is there any left to sell?
  const wanted = s.stock.filter((l) => !s.ignored?.includes(l.item)), least = wanted.filter((l) => l.min > 0), sold = !least.length, kept = sold ? wanted.filter((l) => l.sell !== null && best.has(l.item)) : least, short = kept.filter((l) => (sold ? l.have <= 0 : low.has(l.item))), top = (list: typeof kept) => list.filter((l) => best.has(l.item)).length;
  if (!read) gaps.stock = gaps.prices = { words: "Copy prices and inventory", tab: "restock" };
  else if (!kept.length) gaps.stock = { words: "No minimums set in the game" };

  const market = marketAt(s.ocean, s.island), c = market && read ? compare(s, market.offers, market.at, shoppes()).sells : [], losses = read ? lossCount(s) : 0, things = Math.max(s.stock.filter((l) => l.sell !== null).length, losses);
  const each = new Map(c.length ? costs(s).filter((x) => !x.missing.length).map((x) => [x.recipe.item.toLowerCase(), x.each]) : []);
  // Going lower than what it costs you wouldn't make the shoppe any healthier
  const dear = c.filter((m) => m.best && m.gap > m.mine / 10 && m.best.sell >= (each.get(m.item.toLowerCase()) ?? 0)).length;
  if (read && !things) gaps.prices = { words: "Nothing for sale" };

  const over = (t: number | null) => t !== null && daysTo(t, now) < 0, people = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id)), waiting = fresh(s.ordersAt, OLD_ORDERS) ? s.orders.filter((o) => !isReady(o) && !isAbandoned(o)) : [];
  const stopped = people.filter((h) => over(craftOf(h, s.trade).renewBy) || (hasBadges(s.ocean) && !!h.badge && h.badge !== "yes" && over(h.badge.dusts))).length;
  // With badges that aren't filled in, it would look like less than it is
  const use = laborOf(s), labor = use && !use.unset ? { have: use.has + use.perhaps, most: use.most, over: use.over } : null;
  if (!people.length && !waiting.length) gaps.work = fresh(s.ordersAt, OLD_ORDERS) ? { words: "No orders and no staff" } : { words: "Open Manage orders", tab: "orders" };
  return { gaps, f: { supplies: !!s.supplies, profit, coffers, stock: read ? { things: kept.length, short: short.length, best: top(kept), bestShort: top(short), sold } : null,
    prices: read ? { things, losses, compared: c.length, rivals: dear } : null, work: { orders: waiting.length, idle: waiting.filter((o) => /^not started/i.test(o.last)).length, staff: people.length, stopped, labor } } };
}

const NAMES: Record<PartKey, string> = { profit: "Profit", coffers: "Rent and coffers", stock: "Stock", prices: "Prices", work: "Orders and staff" };
function wordsOf(key: FixKey, f: Facts): [string, Tab] {
  const { coffers: c, stock: s, prices: p, work: w } = f;
  if (key === "profit") return [`Earn ${poe(Math.ceil(-f.profit!.week))} more a week, so it pays for itself`, "ledger"];
  if (key === "coffers") { const more = poe(Math.ceil(aimOf(c!) - c!.have)); return [cantPay(c) ? `Put ${more} in the coffers for the rent` : `Leave ${more} more in the coffers, for 3 rents`, "ledger"]; }
  if (key === "stock" && s!.sold) return [`Restock ${plural(s!.short, "best seller", "best sellers")} you've run out of`, "restock"];
  if (key === "stock") { const best = s!.bestShort, all = best === s!.short; return [`Restock ${plural(s!.short, "thing", "things")}${!best ? "" : all ? (best > 1 ? ", all best sellers" : ", a best seller") : best > 1 ? `, ${best} of them best sellers` : ", one a best seller"}`, "restock"]; }
  if (key === "losses") return [`Fix ${plural(p!.losses, "price", "prices")} under what it costs you`, "costs"];
  if (key === "rivals") return [`Look at ${plural(p!.rivals, "price", "prices")} well above others here`, "prices"];
  if (key === "labor") { const l = w!.labor!, n = (v: number) => num(Math.max(1, Math.round(v))); return [l.over ? `Move ${n(l.over)} labor an hour it can't use to another shoppe` : `Find staff for ${n(l.most - l.have)} more labor an hour`, "staff"]; }
  return key === "staff" ? [`Get ${plural(w!.stopped, "pirate", "pirates")} working again`, "staff"] : [`Get ${plural(w!.idle, "order", "orders")} started`, "orders"];
}

const ARC = "M22 98 A66 66 0 0 1 154 98", LONG = Math.PI * 66, NS = "http://www.w3.org/2000/svg";
function dial(score: number | null): HTMLElement {
  const at = (tag: string, attrs: Record<string, string>, words = "") => { const x = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); x.textContent = words; return x; };
  const svg = at("svg", { viewBox: "0 0 176 118", "aria-hidden": "true" });
  svg.append(at("path", { class: "track", d: ARC }), ...(score ? [at("path", { class: "fill", d: ARC, "stroke-dasharray": `${(LONG * score) / 100} 999` })] : []), at("text", { x: "88", y: "92" }, String(score ?? "?")), ...(score === null ? [] : [at("text", { class: "of", x: "88", y: "113" }, "of 100")]));
  const d = el("div", { className: "hl-dial" }, svg, el("b", { textContent: score === null ? "Can't tell yet" : bandOf(score)[2] }));
  d.setAttribute("role", "img"); d.setAttribute("aria-label", score === null ? "No score yet" : `${score} of 100, ${bandOf(score)[2]}`);
  return d;
}

/** On the Overview. Nothing while a new shoppe is still being set up: the list above it says what to do. */
export function healthCard(s: Shoppe, go: (tab: Tab) => void): HTMLElement[] {
  const top = (...body: Node[]) => { const c = cardWith("Barnacle Health", quiet(s.role === "manager" ? "Only the owner and managers see this" : state.links.has(s.id) ? "Only you and your managers see this" : "Only you see this"), ...body); c.classList.add("health"); return c; };
  if (state.ledgers === null) return [top(hint("Adding it up…"))];
  const { f, gaps } = lookAt(s, Date.now()), score = scoreOf(f);
  if (score === null && needsSetup(s)) return [];
  const parts = partsOf(f), { why } = mostOf(f), look = (tab: Tab, key: string) => small("Look", () => go(tab), `health:${key}`);
  const part = (k: PartKey) => {
    const v = parts[k], name = el("span", { textContent: NAMES[k] }), bar = el("i");
    if (v === null) return el("div", { className: "hl-part off" }, name, el("span", { className: "why", textContent: gaps[k]?.words ?? "Nothing to go by" }), el("small", { textContent: "not counted" }));
    bar.style.width = `${v * 100}%`;
    return el("div", { className: `hl-part h-${bandOf(v * 100)[1]}` }, name, el("span", { className: "hl-bar" }, bar), el("small", { textContent: `${Math.round(v * POINTS[k])} of ${POINTS[k]}` }));
  };
  const missing = [...new Map(PARTS.flatMap((k) => (parts[k] === null && gaps[k]?.tab ? [[gaps[k]!.words, gaps[k]!.tab!] as const] : []))) ], todo = fixes(f).slice(0, Math.max(1, 3 - missing.length));
  const list = [...todo.map(({ key, gain }) => { const [words, tab] = wordsOf(key, f); return line(words, el("span", {}, el("span", { className: "plus", textContent: `+${gain}` }), look(tab, key))); }), ...missing.map(([words, tab]) => line(words, look(tab, words)))];
  const said = score === null ? "Too much is missing or too old for a score." : why === "missed" ? "The coffers were too low on rent day. That counts before everything else." : why === "rent" ? "The coffers can't pay the next rent. That counts before everything else." : why === "loss" ? "It costs more than it earns. The bigger the loss, the lower the score can get." : why === "unknown" ? "It can only be Shipshape when Barnacle knows the profit." : "";
  const c = top(el("div", { className: "hl" }, dial(score), el("div", {}, ...PARTS.map(part)), el("div", { className: "hl-do" }, el("h3", { textContent: score === null ? "To get a score" : list.length ? "What helps the most" : "Nothing to fix" }), ...list, ...(said ? [hint(said, why === "unknown" ? "" : "warn")] : []),
    // Making things for your own shoppes looks like losing PoE
    ...(why === "loss" && shoppes().length > 1 ? [row(link("It only supplies my other shoppes", () => supply(s, true), "supplies-link"))] : []))), ...laborStrip(s, () => go("staff")));
  c.classList.add(`h-${score === null ? "none" : bandOf(score)[1]}`);
  return [c];
}

function supply(s: Shoppe, on: boolean) {
  const was = !!(shoppeById(s.id) ?? s).supplies;
  void patch(s, { supplies: on }).then(() => say(on ? "Its profit isn't counted in Barnacle Health any more." : "Its profit counts in Barnacle Health again.", () => void patch(s, { supplies: was })));
}
/** In the Settings of a shoppe. */
export function suppliesBox(s: Shoppe): HTMLElement {
  const { input, box } = check("It only supplies my other shoppes: leave its profit out of Barnacle Health", !!s.supplies);
  input.dataset.k = "supplies";
  input.addEventListener("change", () => supply(s, input.checked));
  box.classList.add("supplies");
  return box;
}

const scoreNow = (s: Shoppe) => (state.ledgers === null ? null : scoreOf(lookAt(s, Date.now()).f));
/** Its number, for the list of all shoppes. Nothing when there's no score. */
export function healthBadge(s: Shoppe): HTMLElement[] {
  const score = scoreNow(s);
  if (score === null) return [];
  const [, band, word] = bandOf(score), b = el("span", { className: `hl-badge h-${band}`, textContent: String(score), title: `Barnacle Health: ${word}` });
  b.setAttribute("role", "img"); b.setAttribute("aria-label", `Barnacle Health: ${score} of 100, ${word}`);
  return [b];
}
/** Barney's mood follows the score. Null: there's none, or the rent or something else says it better. */
export function healthSaying(s: Shoppe, due: Due[]): { mood: Mood; words: string } | null {
  const score = scoreNow(s);
  return score === null || due[0]?.page === "overview" || (score >= 80 && !due.length) ? null : today(SAYINGS.health[bandOf(score)[1]], s.id);
}
/** What it's losing isn't among what needs you today, but "All good" would be wrong. */
export function losing(s: Shoppe): boolean { const f = state.ledgers === null ? null : lookAt(s, Date.now()).f; return !!f?.profit && !f.supplies && f.profit.week < 0; }
