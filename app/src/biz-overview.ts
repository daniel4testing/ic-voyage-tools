// Barnacle for Business: the first page of a shoppe. What needs you, what it earns, and the best of each of its tabs, with a
// way to each. What a shoppe is, who runs it and its place on your pirate page are in its Settings (biz-shoppe-page.ts).
import { goods, thing } from "./biz-art";
import { dueNow, isAbandoned, isReady, rentOf, shortOf } from "./biz-due";
import { healthCard } from "./biz-health-card";
import { goalNews } from "./biz-highlights";
import { bookOf } from "./biz-known";
import { coffersNow, profitOf, sum, type Sum } from "./biz-ledger";
import { cardWith, dueDay, hint, levelClass, line, link, poe, row, small, two } from "./biz-look";
import { hoursLeft } from "./biz-parse";
import { needsSetup, setupCard } from "./biz-setup";
import { priceCards } from "./biz-prices";
import { lossCount } from "./biz-loss";
import { goals, needRecords, open, patch, render, say, shoppes, staff, state, type Tab } from "./biz-state";
import { daysTo, isStall, type Shoppe } from "./biz-types";
import { clock, day, num, quiet, shortDay } from "./history-look";
import { el } from "./util";

const DAY = 86_400_000, WEEKS = 6, MOST_DUE = 5, MOST = 3;
/** Set by the shoppe's page: opens one of its tabs, and reads the clipboard. */
export const overviewLinks = { go: (_id: string, _tab: Tab) => {}, paste: () => {} };

/** A block about one tab, with the way to it in its corner. */
const block = (s: Shoppe, tab: Tab, title: string, word: string, wide: string, ...body: Node[]) => {
  const c = cardWith(title, link(`${word} ›`, () => overviewLinks.go(s.id, tab), `see:${tab}`), ...body);
  c.classList.add(wide);
  return c;
};
const signed = (v: number) => (Math.round(v) < 0 ? "−" : "") + poe(Math.abs(v));

/** `notes`: the card with the notes, or the form to write them. */
export function overview(s: Shoppe, notes: HTMLElement): Node[] {
  needRecords();
  // While a shoppe is being set up, the list at the top says how to fill in what's missing
  const fresh = needsSetup(s), now = Date.now();
  notes.classList.add("half");
  const there = (list: (HTMLElement | null)[]) => list.filter((x): x is HTMLElement => !!x);
  const top = there([needs(s, now), money(s, now, fresh)]), prices = priceCards(s, (title, ...body) => block(s, "prices", title, "All prices", "half", ...body)), middle = there([best(s, now), orders(s, now, fresh), restock(s, fresh)]);
  // A row is always full, also when something has nothing to say yet
  for (const list of [top, prices, middle]) for (const c of list) c.className = `hp ${["whole", "half", "third"][list.length - 1]}`;
  return [...setupCard(s), el("div", { className: "ov" }, healthCard(s), ...top, ...prices, ...middle, goal(s, now), notes)];
}

// ---------- What needs you ----------

let all = "";
function needs(s: Shoppe, now: number): HTMLElement {
  const due = dueNow([s], staff(), now, shoppes(), lossCount), seen = all === s.id ? due : due.slice(0, MOST_DUE), rent = rentOf(s, now), low = due.some((d) => d.page === "overview");
  const paid = () => { const d = new Date(s.rentDue!); do d.setDate(d.getDate() + 7); while (d.getTime() < now); void patch(s, { rentDue: d.getTime() }).then(() => say("Next rent day set a week later.", () => void patch(s, { rentDue: s.rentDue }))); };
  const c = cardWith("Needs you", quiet(due.length ? `${due.length} ${due.length === 1 ? "thing" : "things"}` : ""), ...(due.length ? seen.map((d) => line(el("span", { className: levelClass[d.level], textContent: d.text }), d.page === "overview" ? small("Rent is paid", paid, "rent-paid") : small("Look", () => overviewLinks.go(s.id, d.page), `look:${d.text}`))) : [hint("Nothing right now.")]),
    ...(due.length > seen.length ? [row(link(`Show ${due.length - seen.length} more`, () => { all = s.id; render(); }, "due-all"))] : []),
    ...(low ? [hint(`The game takes ${poe(s.rent!)} PoE from the coffers by itself. If they can't cover it, ${isStall(s) ? "the stall closes until it's paid, and it's lost after two weeks" : "the shoppe closes until it's paid, and it's lost after four weeks"}, with everything in it.`)] : []));
  c.classList.add("half");
  return c;
}

// ---------- What it earns ----------

/** The records up to now. When they stop days ago, the days before that: the days since would only look like nothing was sold. */
export function upTo(s: Shoppe, now: number) {
  const book = bookOf(s), last = Math.max(book.all[book.all.length - 1]?.at ?? 0, book.ledger.spans[book.ledger.spans.length - 1]?.[1] ?? 0), old = last < now - 2 * DAY;
  // The game's clock can be ahead of this PC's
  return { book, old, end: old ? last : now, days: (from: number, to = 0): Sum => sum(book.all, (old ? last : now) - from * DAY, to ? (old ? last : now) - to * DAY : old ? last + 1 : now + 2 * DAY, book.known) };
}
function money(s: Shoppe, now: number, fresh: boolean): HTMLElement | null {
  const coffers = (v: number | null, at: number | null, about = false) => line("In the coffers", v === null ? quiet("Not known yet") : el("span", {}, el("b", { textContent: `${about ? "about " : ""}${poe(v)}` }), ...(at ? [quiet(`  ${about ? "now" : when(at, now)}`)] : [])));
  const rent = rentOf(s, now), next = rent && !rent.missed ? [el("p", { className: "hint", textContent: `${s.rent === null ? "Rent" : `${poe(s.rent)} rent`} comes out of them ${daysTo(rent.day, now) < 2 ? dueDay(rent.day, now).toLowerCase() : `on ${day(rent.day)}`}${rent.short === 0 ? ". They cover it" : ""}.` })] : [];
  const read = coffers(s.coffers, s.coffersAt ?? s.stockAt), part = (time: string, ...body: Node[]) => { const c = block(s, "ledger", "Profit", "Open the ledger", "half", ...body); if (time) c.querySelector("h2 .right")!.before(el("small", { textContent: time })); return c; };
  if (state.ledgers === null) return part("", hint("Adding it up…"), read, ...next);
  const { book, old, end, days } = upTo(s, now);
  if (!book.all.length) return fresh && s.coffers === null ? null : part("", hint("Copy the Building Records in the game to see what this shoppe earns: open them, select a bit of the list, then press Ctrl+A and Ctrl+C."), row(small("Paste records", () => overviewLinks.paste(), "ov-records")), read, ...next);
  const week = days(7), first = book.all[0].at, whole = Math.min(WEEKS, Math.floor((end - first) / (7 * DAY))), before = whole >= 2 ? days(14, 7).profit : null, more = before === null ? 0 : Math.round(week.profit - before);
  const guess = coffersNow(book.ledger, s.coffers, s.coffersAt), elsewhere = week.products.reduce((n, p) => n + (p.at ? p.got : 0), 0);
  return part(old ? `7 days up to ${day(end)}` : "Last 7 days",
    el("div", { className: "ov-money" }, el("div", {}, el("b", { className: `ov-big${week.profit < 0 ? " lost" : ""}`, textContent: signed(week.profit) }), el("small", { className: "quiet", textContent: `${poe(week.totalIn)} in, ${poe(week.totalOut)} out` }),
      ...(before === null ? [] : [el("small", { className: more > 0 ? "won" : more < 0 ? "lost" : "quiet", textContent: more ? `${poe(Math.abs(more))} ${more > 0 ? "more" : "less"} than the 7 days before` : "The same as the 7 days before" })])),
      ...(whole >= 2 ? [bars(Array.from({ length: whole }, (_, i) => { const n = whole - i; return { from: end - n * 7 * DAY, profit: n === 1 ? week.profit : days(n * 7, (n - 1) * 7).profit }; }))] : [])),
    ...(week.forOthers >= 1 ? [hint(`${poe(week.forOthers)} came in for goods your other shoppes sent. That profit is counted there.`)] : []),
    ...(elsewhere >= 1 ? [hint(`${poe(elsewhere)} of the sales were made in your other shoppes, so they aren't in these coffers.`)] : []),
    ...(week.unknown.length ? [hint(`Leaves out ${week.unknown.slice(0, 2).join(" and ")}${week.unknown.length > 2 ? ` and ${week.unknown.length - 2} more` : ""}: Barnacle doesn't know the cost yet.`, "warn"), row(small("Open Costs", () => overviewLinks.go(s.id, "costs"), "ov-costs"))] : []),
    ...(old ? [hint("Your records stop there. Copy the Building Records again to bring this up to date.")] : []),
    guess === null ? read : coffers(guess, now, true), ...next);
}
const when = (t: number, now: number) => (new Date(t).toDateString() === new Date(now).toDateString() ? `today, ${clock(t)}` : day(t));

/** The profit of each seven days, the last ones on the right. A loss hangs under the line. */
function bars(list: { from: number; profit: number }[]): HTMLElement {
  const up = Math.max(0, ...list.map((x) => x.profit)), down = Math.max(0, ...list.map((x) => -x.profit)), most = up + down || 1;
  const box = el("div", { className: "ov-bars" }, ...list.map((x, i) => {
    const bar = el("i", { className: x.profit < 0 ? "loss" : "" }), hold = el("span", { className: "ov-bar" }, bar);
    bar.style.height = `${Math.max(2, (100 * Math.abs(x.profit)) / most)}%`;
    bar.style[x.profit < 0 ? "top" : "bottom"] = `${(100 * (x.profit < 0 ? up : down)) / most}%`;
    return el("div", { className: i === list.length - 1 ? "now" : "", title: `7 days from ${day(x.from)}: ${signed(x.profit)} PoE profit` }, hold, el("small", { textContent: shortDay.format(x.from) }));
  }));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `Profit of each 7 days: ${list.map((x) => `from ${shortDay.format(x.from)} ${signed(x.profit)}`).join(", ")}`);
  return box;
}

/** The things that earned the most in four weeks, sold on the dock and ordered together. */
export function bestOf(s: Shoppe, now: number) {
  const { days } = upTo(s, now), four = days(28), made = new Map<string, { qty: number; left: number }>();
  const add = (item: string, qty: number, left: number) => { const x = made.get(item) ?? { qty: 0, left: 0 }; x.qty += qty; x.left += left; made.set(item, x); };
  for (const p of four.products) if (p.cost) add(p.item, p.qty, profitOf(p));
  for (const o of four.orders) if (o.cost !== null) add(o.item, o.qty, o.got - o.cost);
  return [...made].filter(([, x]) => x.left > 0).sort((a, b) => b[1].left - a[1].left).slice(0, MOST);
}
function best(s: Shoppe, now: number): HTMLElement | null {
  if (state.ledgers === null || !upTo(s, now).book.all.length) return null; // the profit says what to do
  const top = bestOf(s, now);
  return block(s, "ledger", "Best sellers", "Open the ledger", "third", ...(top.length ? [...top.map(([item, x]) => line(el("span", { className: "thing" }, goods(item), two(item, `${num(x.qty)} sold`)), el("b", { className: "won", textContent: `+${poe(x.left)}` }))), hint("Profit in 4 weeks.")] : [hint("Nothing earned a profit in the last 4 weeks.")]));
}

// ---------- The other tabs ----------

function orders(s: Shoppe, now: number, fresh: boolean): HTMLElement | null {
  const part = (...body: Node[]) => block(s, "orders", "Orders", "All orders", "third", ...body);
  if (s.ordersAt === null) return fresh ? null : part(hint("Watch the game and open Manage orders there: Barnacle reads them."));
  if (!s.orders.length) return part(hint(`None, when read ${when(s.ordersAt, now)}.`));
  const ready = s.orders.filter(isReady), waiting = s.orders.filter((o) => !isReady(o) && !isAbandoned(o)), idle = waiting.filter((o) => /^not started/i.test(o.last));
  const next = waiting.map((o) => ({ o, h: hoursLeft(o.ready) })).filter((x): x is { o: typeof x.o; h: number } => x.h !== null).sort((a, b) => a.h - b.h)[0], at = next ? s.ordersAt + next.h * 3_600_000 : 0;
  const n = (list: unknown[], word: string, cls = "") => el("div", {}, el("b", { className: list.length ? cls : "", textContent: num(list.length) }), el("small", { className: "quiet", textContent: word }));
  return part(el("div", { className: "ov-three" }, n(ready, "ready", "won"), n(waiting.filter((o) => !idle.includes(o)), "being made"), n(idle, "not started")),
    ...(next ? [line(el("span", { className: "thing" }, goods(next.o.item), two(`${num(next.o.qty)} ${next.o.item}`, at <= now ? "Next one, should be ready" : `Next one, ${next.h < 48 ? `${day(at)}, about ${clock(at)}` : day(at)}`)))] : []), hint(`Read ${when(s.ordersAt, now)}.`));
}

function restock(s: Shoppe, fresh: boolean): HTMLElement | null {
  const part = (...body: Node[]) => block(s, "restock", "To restock", "All stock", "third", ...body);
  if (!s.stock.length) return fresh ? null : part(hint("Copy the prices and the inventory in the game: double-click their tabs. Then this says what's running low."), row(small("Paste stock and prices", () => overviewLinks.paste(), "ov-stock")));
  const short = shortOf(s);
  return part(...(short.length ? [...short.slice(0, MOST).map((x) => line(thing(x.item), el("span", {}, "get ", el("b", { className: "kb", textContent: num(x.get) })))), ...(short.length > MOST ? [hint(`And ${short.length - MOST} more.`)] : [])] : [hint(s.ignored?.length ? "Nothing to restock. What you ignore isn't counted." : "Nothing is down to its minimum.")]));
}

function goal(s: Shoppe, now: number): HTMLElement {
  const mine = goalNews(goals().filter((g) => g.shoppes.includes(s.id)), shoppes(), state.me, now), g = mine.find((x) => x.state !== "done") ?? mine[0];
  const part = (...body: Node[]) => block(s, "goals", g ? "Closest goal" : "Goals", "All goals", "half", ...body);
  if (!g) return part(hint("Stock up for a blockade or save for an upgrade, and see here how close you are."), row(small("Set a goal", () => { overviewLinks.go(s.id, "goals"); open("goal:new"); }, "ov-goal")));
  const done = Math.floor(g.p.part * 100), bar = el("div", { className: "goal-bar" }, el("i", { className: "hold" }));
  (bar.firstChild as HTMLElement).style.width = `${done}%`;
  bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${g.goal.name}: ${done}%`);
  return part(el("div", { className: "goal-top" }, el("b", { textContent: g.goal.name }), el("b", { className: g.state === "going" ? "kb" : "won", textContent: `${done}%` })), bar, hint(g.words));
}
