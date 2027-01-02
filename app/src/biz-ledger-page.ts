// Barnacle for Business: the ledger. What came into the coffers, what went out, and what's really profit, from the Building
// Records you copy out of the game. One page for all your shoppes, and the same as a tab inside each one.
import { goods as picture, talk, thing } from "./biz-art";
import { card, cardWith, check, field, form, head, hint, kpi, line, link, main, pick, poe, price, row, small, two } from "./biz-look";
import { SAYINGS } from "./biz-sayings";
import { choices, choose, ledgerOf, open, reloadLedgers, render, say, shoppeById, shoppes, state, storeLedger } from "./biz-state";
import { bookOf, connected, network, setConnected, type Book } from "./biz-known";
import { recordEdit, recordForm } from "./biz-hand";
import { applyRecords } from "./biz-apply";
import { coffersNow, entries, foreign, joinSpans, profitOf, shared, shoppeIn, strangers, sum, together, twoRents, weeksOf, without, type Choice, type Entry, type Known, type Ledger, type Line, type Sum } from "./biz-ledger";
import { materials } from "./biz-share";
import { namesOf } from "./biz-names";
import { WAYS, makersOf } from "./biz-tree";
import type { Shoppe } from "./biz-types";
import { clock, day, headRow, num, quiet, short, shortDay, table, td } from "./history-look";
import { el } from "./util";

const DAY = 86_400_000;
const PERIODS: [string, string][] = [["1", "This week"], ["4", "Last 4 weeks"], ["12", "Last 12 weeks"], ["all", "Everything"]];
const show = { period: "4", shoppe: "", trade: "", every: false };
/** Asks the window to read the clipboard, and opens a shoppe: set by the pages that know how. */
export const ledgerLinks = { paste: () => {}, go: (_id: string, _tab: "ledger" | "costs") => {} };

// ---------- Adding what was pasted ----------

let waiting: Line[] | null = null, doubt = ""; // pasted, and it isn't clear which shoppe it's from; the one they don't fit in
/** Puts records where they belong: the shoppe they name, the one you copied them in (`copied`: seen in the game), one that
 *  has some of them already, or else the one that's open. When they don't fit there, it asks. */
export async function takeRecords(lines: Line[], inside: Shoppe | null = null, copied = false): Promise<{ shoppe: Shoppe; added: number } | null> {
  await reloadLedgers(true);
  const all = shoppes(), [had, next] = all.map((s) => ({ s, n: shared(ledgerOf(s.id), lines) })).sort((a, b) => b.n - a.n), called = shoppeIn(lines), named = called?.toLowerCase();
  const home = (named && (all.find((s) => s.name.toLowerCase() === named) ?? all.find((s) => namesOf(s, all).some((n) => n.toLowerCase() === named)))) || (!copied && had && had.n >= 3 && had.n > (next?.n ?? 0) ? had.s : null), here = inside ?? shoppeById(state.page === "shoppes" ? state.shoppe : state.page === "ledger" ? show.shoppe || null : null);
  const fits = here && !copied && all.length > 1 && foreign(ledgerOf(here.id), lines) ? null : here, to = home ?? fits ?? (all.length === 1 ? all[0] : null);
  if (!to) {
    if (!all.length) { say("Add your shoppe first, then paste again."); return null; }
    waiting = lines; doubt = here && !fits ? here.name : ""; state.page = "ledger"; state.shoppe = null; open("ledger:where");
    return null;
  }
  return { shoppe: to, added: await put(lines, to, home !== null && here !== null && home.id !== here.id, called && !all.some((s) => namesOf(s, all).some((n) => n.toLowerCase() === named)) ? called : "") };
}
async function put(lines: Line[], s: Shoppe, moved = false, unknown = ""): Promise<number> {
  const old = ledgerOf(s.id), change = applyRecords(lines, old, s);
  await storeLedger(change.ledger, change.shoppe);
  say(`${s.name}: ${change.said}.${moved ? ` They're from ${s.name}, so they went there.` : ""}${unknown ? ` They call it ${unknown}. If that's its new name, change it in Settings.` : ""}`, change.added ? () => void storeLedger(old, { ...(shoppeById(s.id) ?? s), recordsAt: s.recordsAt, rent: s.rent, rentDue: s.rentDue, coffers: s.coffers, coffersAt: s.coffersAt }) : undefined);
  return change.added;
}
function whereCard(): HTMLElement {
  const which = pick("Shoppe", shoppes().map((s): [string, string] => [s.id, s.name]), ""), lines = waiting ?? [];
  return card("Which shoppe are these from?", form([el("p", { textContent: `The ${num(lines.length)} records you pasted don't say.${doubt ? ` They don't look like ${doubt}'s: it has other records from the same days.` : ""} Barnacle keeps each shoppe's records apart.` }), field("Shoppe", which)],
    () => { const s = shoppeById(which.value); if (!s) return "Pick a shoppe."; state.form = null; waiting = null; void put(lines, s); return null; }, () => { waiting = null; open(null); }, "Add them"));
}

// ---------- The page ----------

/** All the shoppes, with a shoppe or a type picked. */
export function ledgerPage(): Node[] {
  const paste = main("Paste records", () => ledgerLinks.paste(), "paste-records");
  if (state.form === "ledger:where") return [head("Ledger", ""), whereCard()];
  if (!shoppes().length) return [head("Ledger", ""), el("section", { className: "hp empty" }, talk("coin", SAYINGS.ledgerNone), el("p", { textContent: "Add your shoppes first, under Shoppes. Then Barnacle can add up what comes in and what goes out." }))];
  const wait = loading();
  if (wait) return [head("Ledger", ""), wait];
  if (show.shoppe && !shoppes().some((s) => s.id === show.shoppe)) show.shoppe = "";
  const kinds = [...new Set(shoppes().map((s) => s.trade))].sort();
  if (show.trade && !kinds.some((k) => k === show.trade)) show.trade = "";
  const picker = (label: string, list: [string, string][], key: "shoppe" | "trade" | "period") => { const p = pick(label, list, show[key]); p.dataset.k = `ledger:${key}`; p.addEventListener("change", () => { show[key] = p.value; if (key === "shoppe") show.trade = ""; if (key === "trade") show.shoppe = ""; render(); }); return p; };
  const books = shoppes().filter((s) => (!show.shoppe || s.id === show.shoppe) && (!show.trade || s.trade === show.trade)).map(bookOf), kept = books.filter((b) => b.all.length);
  const top = head("Ledger", "What came in, what went out, and what you earned", ...(shoppes().length > 1 ? [picker("Shoppe", [["", "Every shoppe"], ...shoppes().map((s): [string, string] => [s.id, s.name])], "shoppe")] : []), ...(kinds.length > 1 ? [picker("Type", [["", "Every type"], ...kinds.map((k): [string, string] => [k, k])], "trade")] : []), picker("Time", PERIODS, "period"), paste);
  if (!kept.length) return [top, howTo(show.shoppe || show.trade ? "Nothing here yet" : "Paste your Building Records")];
  const none = books.length - kept.length;
  return [top, ...mixedCard(kept), ...summary(kept, books.length > 1), ...(none ? [hint(`${none} ${none === 1 ? "shoppe has" : "shoppes have"} no records yet, so ${none === 1 ? "it isn't" : "they aren't"} counted: ${books.filter((b) => !b.all.length).map((b) => b.s.name).slice(0, 5).join(", ")}${none > 5 ? " and more" : ""}.`)] : [])];
}
/** The Ledger tab inside a shoppe. */
export function ledgerTab(s: Shoppe): Node[] {
  const wait = loading();
  if (wait) return [head("Ledger", ""), wait];
  const b = bookOf(s), last = b.all[b.all.length - 1], time = pick("Time", PERIODS, show.period);
  time.dataset.k = "ledger:period";
  time.addEventListener("change", () => { show.period = time.value; render(); });
  const top = head("Ledger", last ? `Up to ${day(last.at)}, ${clock(last.at)}` : "", ...(last ? [time] : []), main("Paste records", () => ledgerLinks.paste(), "paste-records"));
  const add = small("Add one by hand", () => open("record:new"), "record:new"), adding = state.form === "record:new" ? [recordForm(s)] : [];
  if (!last) return [top, ...adding, ...(b.ledger.lines.length ? [linesCard(b, add)] : [howTo("Paste your Building Records"), row(add)])];
  return [top, ...adding, ...twiceCards(b), ...summary([b], false), linesCard(b, add)];
}
function loading(): HTMLElement | null {
  if (state.ledgers) return null;
  void reloadLedgers(true).catch((e) => { state.ledgers = new Map(); say(`Couldn't open the ledger (${String(e)}).`); }).then(render);
  return hint("Opening the ledger…");
}
const howTo = (title: string) => el("section", { className: "hp empty" }, talk("coin", SAYINGS.ledgerNone), el("h2", { textContent: title }),
  el("ol", { className: "ph-steps" }, el("li", { textContent: "In the game, stand in your shoppe and click Building Records." }), el("li", { textContent: "Leave the filters off. To go further back, click Download older entries until there are no more." }), el("li", { textContent: "Select a bit of the list with the mouse, then press Ctrl+A and Ctrl+C." }), el("li", { textContent: "Come back here and press Ctrl+V." })),
  hint("Do it again every week or so. Lines you already pasted aren't counted twice, so copy more than you need."));

/** From when to when the picked time goes. */
function range(books: Book[], now: number): { from: number; to: number } {
  const first = Math.min(...books.map((b) => b.all[0]?.at ?? now));
  return { from: show.period === "all" ? first : Math.max(first, weeksOf(now, Number(show.period))[0]), to: now + 2 * DAY }; // the game's clock can be ahead of this PC's
}
const sign = (v: number) => (Math.round(v) < 0 ? "−" : "") + poe(Math.abs(v));

function summary(books: Book[], list: boolean): Node[] {
  const now = Date.now(), { from, to } = range(books, now), each = books.map((b) => ({ b, s: sum(b.all, from, to, b.known) })), all = together(each.map((x) => x.s));
  const said = all.totalIn + all.totalOut === 0 ? SAYINGS.ledgerQuiet : all.profit > 0 ? SAYINGS.ledgerUp : SAYINGS.ledgerDown;
  const one = books.length === 1 ? books[0] : null, last = one?.ledger.spans[one.ledger.spans.length - 1]?.[1], coffers = !one ? null : coffersNow(one.ledger, one.s.coffers, one.s.coffersAt) ?? (last !== undefined && (one.s.coffersAt ?? 0) >= last ? one.s.coffers : null);
  const some = all.unknown.length > 0;
  const out: Node[] = [
    talk(said.mood, said.words, quiet(`${day(from)} to ${day(Math.max(...books.map((b) => b.all[b.all.length - 1]?.at ?? now)))}`)),
    el("div", { className: "hk ledger" },
      kpi(sign(all.profit), some ? "profit, so far as Barnacle knows" : "profit", all.profit < 0 ? "bad" : "", "coin"),
      kpi(poe(all.totalIn), `came in${one && all.forOthers >= 1 ? `, ${poe(all.forOthers)} of it for goods of your other shoppes` : ""}`, "", "bell"), kpi(poe(all.totalOut), "went out", "", "hourglass"),
      kpi(sign(all.grew), `more in the coffers${all.moved ? `, with ${poe(Math.abs(all.moved))} you ${all.moved > 0 ? "put in" : "took out"}` : ""}${coffers !== null ? `. About ${poe(coffers)} there now` : ""}`.replace("more in", all.grew < 0 ? "change in" : "more in"), all.grew < 0 ? "bad" : "", "chest")),
    ...gaps(books, from),
  ];
  const strange = strangerCard(books);
  if (strange) out.push(strange);
  out.push(cardWith("Week by week", el("span", { className: "legend" }, el("i", { className: "in" }), "In", el("i", { className: "out" }), "Out"), chart(books, now, from)));
  if (list) out.push(card("By shoppe", table(headRow("Shoppe", "#In", "#Out", "#Profit", ""), each.sort((a, b) => b.s.profit - a.s.profit).map(({ b, s }) => el("tr", {}, td(el("b", { textContent: b.s.name })), td(poe(s.totalIn), "num"), td(poe(s.totalOut), "num"), won(s.profit), td(small("Open", () => ledgerLinks.go(b.s.id, "ledger"), `ledger-open:${b.s.id}`)))))));
  out.push(earned(all, one));
  const money = (title: string, rows: Sum["in"], total: number, none: string) => card(title, ...(rows.length ? [...rows.map((r) => line(two(r.label, r.sub), poe(r.poe))), el("div", { className: "bz-line total" }, el("div", {}, "Total"), el("div", { className: "bz-right" }, poe(total)))] : [hint(none)]));
  out.push(el("div", { className: "two" }, money("Where it came from", all.in, all.totalIn, "Nothing came in."), money("Where it went", all.out, all.totalOut, "Nothing went out.")));
  if (all.taken.length) out.push(card("Taken out for yourselves", ...all.taken.map((t) => line(thing(t.item, `${num(t.qty)} ${t.item}`), t.each === null ? quiet("Cost not known") : `cost you ${poe(t.each * t.qty)}`)), hint("Goods that went to a ship or another hold. They're not a sale and not a loss, so they don't change the profit.")));
  const between = movedCard(books, from, to);
  if (between) out.push(between);
  return out;
}
const won = (v: number) => td(sign(v), `num ${Math.round(v) < 0 ? "lost" : "won"}`);

/** What went from one of your shoppes to another, and the switch for whose sale it is. Null: nothing did. */
function movedCard(books: Book[], from: number, to: number): HTMLElement | null {
  const net = network(), one = books.length === 1 ? books[0].s.id : null, ids = new Set(books.map((b) => b.s.id)), here = (x: { from: string; at: number }, end: string) => (ids.has(x.from) || ids.has(end)) && x.at >= from && x.at < to;
  const name = (id: string) => shoppeById(id)?.name ?? "", way = (from: string, to: string) => (one === from ? `to ${name(to)}` : one === to ? `from ${name(from)}` : `from ${name(from)} to ${name(to)}`);
  if (![...net.trips].some((t) => ids.has(t.from) || ids.has(t.to))) return null;
  const add = <T extends { item: string; qty: number }>(list: T[], key: (x: T) => string, join: (a: T, b: T) => void) => { const m = new Map<string, T>(); for (const x of list) { const had = m.get(key(x)); if (had) join(had, x); else m.set(key(x), { ...x }); } return [...m.values()]; };
  const trips = add(net.trips.filter((t) => here(t, t.to)), (t) => `${t.item}|${t.from}|${t.to}`, (a, b) => { a.qty += b.qty; if (!a.ship.split(", ").includes(b.ship)) a.ship += `, ${b.ship}`; });
  const sold = add(net.credits.filter((c) => here(c, c.by)), (c) => `${c.item}|${c.from}|${c.by}`, (a, b) => { a.qty += b.qty; a.got += b.got; });
  const on = check("Count a sale for the shoppe that sent the goods", connected());
  on.input.dataset.k = "ledger:moves";
  on.input.addEventListener("change", () => { setConnected(on.input.checked); render(); });
  const goods = (item: string, qty: number, sub: string) => el("span", { className: "thing" }, picture(item), two(`${num(qty)} ${item}`, sub));
  return card("Moved between your shoppes",
    ...trips.map((t) => line(goods(t.item, t.qty, `${way(t.from, t.to)}, on ${t.ship}`), quiet("moved"))),
    ...sold.map((c) => line(goods(c.item, c.qty, `sold by ${one === c.by ? "this shoppe" : name(c.by)} for ${one === c.from ? "this shoppe" : name(c.from)}`), el("span", {}, "got ", el("b", { textContent: poe(c.got) })))),
    ...(trips.length || sold.length ? [] : [hint("Nothing in this time.")]), on.box,
    hint(connected() ? "The profit goes to the shoppe the goods came from. The PoE stays in the coffers of the one that sold them. All your shoppes together count it once." : "Each sale counts for the shoppe that sold it, wherever the goods came from."));
}

/** What was sold, and what's left of it after its cost. */
function earned(all: Sum, one: Book | null): HTMLElement {
  if (!all.products.length && !all.orders.length) return card("What earned the most", hint("No sales or finished orders in this time."));
  const rows = [
    ...all.products.map((p) => ({ item: p.item, what: p.at ? `Sold at ${p.at}` : "Sold on the dock", qty: p.qty, got: p.got, cost: p.cost ? p.cost.each : null, how: p.cost?.how ?? "", left: p.cost ? profitOf(p) : null })),
    ...all.orders.map((o) => ({ item: o.item, what: "Orders", qty: o.qty, got: o.got, cost: o.cost === null ? null : o.cost / o.qty, how: "materials", left: o.cost === null ? null : o.got - o.cost })),
  ].sort((a, b) => (b.left ?? -Infinity) - (a.left ?? -Infinity));
  // So the column adds up to the profit at the top
  const end = (name: string, v: number, cls = "") => el("tr", { className: cls }, td(el("b", { textContent: name })), td(""), td(""), td(""), td(""), won(v));
  return card("What earned the most", table(headRow("What", "How", "#Quantity", "#Got", "#Cost each", "#Profit"), [...rows.map((r) => el("tr", {}, el("td", {}, thing(r.item)), td(quiet(r.what)), td(num(r.qty), "num"), td(poe(r.got), "num"),
    r.cost === null ? td(quiet("Not known"), "num") : el("td", { className: "num" }, price(r.cost), ...(r.how ? [el("small", { className: "isl quiet", textContent: r.how })] : [])), r.left === null ? td(quiet("–"), "num") : won(r.left))), ...(all.rent ? [end("Rent", -all.rent)] : []), ...(all.other ? [end("Other lines", all.other)] : []), end("Profit", all.profit, "total")], "earned"),
    ...(all.unknown.length ? [el("div", { className: "bz-row" }, hint(`The profit leaves out ${all.unknown.slice(0, 4).join(", ")}${all.unknown.length > 4 ? ` and ${all.unknown.length - 4} more` : ""}, because Barnacle doesn't know the cost. Set your wages and prices, or how you get it in Recipes.`, "warn"), ...(one ? [small("Open Costs", () => ledgerLinks.go(one.s.id, "costs"))] : []))] : []),
    hint("What you made counts at what it costs to make at today's prices, and what you bought at what you paid. Rent comes off the profit too. PoE you spent on goods you still have doesn't: it isn't lost."));
}

/** Two bars a week, in and out, with the profit under them. */
function chart(books: Book[], now: number, from: number): Element {
  const n = show.period === "all" ? 12 : Math.max(4, Number(show.period)), weeks = weeksOf(now, n), starts = weeks.slice(0, n).map((w, i) => ({ from: w, to: i === n - 1 ? now + 2 * DAY : weeks[i + 1] })).filter((w) => w.to > Math.min(from, ...books.map((b) => b.all[0]?.at ?? now)));
  if (!starts.length) return hint(`Nothing in the last ${n} weeks.`);
  const list = starts.map((w) => ({ w, s: together(books.map((b) => sum(b.all, w.from, w.to, b.known))) }));
  const NS = "http://www.w3.org/2000/svg", s = (tag: string, a: Record<string, string | number>, text = "") => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); e.textContent = text; return e; };
  const W = 760, H = 230, L = 48, B = 46, T = 20, most = Math.max(1, ...list.flatMap((x) => [x.s.totalIn, x.s.totalOut])), unit = 10 ** Math.floor(Math.log10(most)), top = [1, 1.5, 2, 3, 4, 5, 8, 10].map((x) => x * unit).find((x) => x >= most)!;
  const step = (W - L) / list.length, wide = Math.min(24, step / 3), y = (v: number) => T + (H - T - B) * (1 - v / top), label = (t: number) => shortDay.format(t);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `In, out and profit for each week: ${list.map((x) => `from ${label(x.w.from)} in ${num(x.s.totalIn)}, out ${num(x.s.totalOut)}, profit ${num(x.s.profit)}`).join("; ")}` });
  for (const v of [0, top / 2, top]) svg.append(s("line", { x1: L, x2: W, y1: y(v), y2: y(v), class: "gl" }), s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, short(v)));
  list.forEach(({ w, s: x }, i) => {
    const m = L + i * step + step / 2, g = s("g", { class: "wk" });
    const bar = (at: number, v: number, cls: string) => { const h = y(0) - y(v), r = Math.min(4, h); if (h > 0) g.append(s("path", { class: cls, d: `M${at} ${y(0)}V${y(v) + r}q0 -${r} ${r} -${r}h${wide - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z` })); if (v && list.length <= 6) g.append(s("text", { class: "v", x: at + wide / 2, y: y(v) - 6, "text-anchor": cls === "in" ? "end" : "start", dx: cls === "in" ? wide / 2 : -wide / 2 }, short(v))); };
    g.append(s("title", {}, `Week of ${label(w.from)}: ${num(x.totalIn)} in, ${num(x.totalOut)} out, ${num(x.profit)} profit`), s("rect", { x: L + i * step, y: 0, width: step, height: H, fill: "transparent" }));
    bar(m - wide - 1, x.totalIn, "in"); bar(m + 1, x.totalOut, "out");
    g.append(s("text", { x: m, y: H - 28, "text-anchor": "middle" }, label(w.from)), s("text", { x: m, y: H - 9, "text-anchor": "middle", class: Math.round(x.profit) < 0 ? "loss" : "gain" }, `${x.profit < 0 ? "−" : "+"}${short(Math.abs(x.profit))}`));
    svg.append(g);
  });
  return el("div", { className: "weeks" }, el("div", { className: "scroll" }, svg as unknown as HTMLElement), hint(`Weeks start on Monday. The number under each one is its profit.${show.period === "all" ? " These are the last 12." : ""}`));
}

/** Days between two pastes that Barnacle has nothing about. */
function gaps(books: Book[], from: number): Node[] {
  return books.flatMap((b) => joinSpans(b.ledger.spans).flatMap(([, end], i, all) => {
    const next = all[i + 1]?.[0];
    if (next === undefined || next < from) return [];
    const closed = () => { const l = ledgerOf(b.s.id); void storeLedger({ ...l, spans: joinSpans([...l.spans, [end, next]]) }, shoppeById(b.s.id) ?? b.s); };
    return [el("section", { className: "hp gap" }, el("h2", { textContent: "Some records may be missing" }), el("p", { textContent: `${b.s.name}: Barnacle has nothing between ${day(end)}, ${clock(end)} and ${day(next)}, ${clock(next)}. Go back that far in the Building Records with Download older entries, and paste them again.` }), row(link("Nothing happened then", closed)))];
  }));
}

const CHOICES: [Choice, string][] = [["earned", "Money in"], ["spent", "Money out"], ["moved", "My own PoE, moved"]];
/** Lines Barnacle hasn't seen before: it guesses, and you can put it right. */
function strangerCard(books: Book[]): HTMLElement | null {
  const seen = choices(), list = strangers(books.flatMap((b) => b.all)).filter((x) => !Object.hasOwn(seen, x.kind));
  if (!list.length) return null;
  return card("What are these?", hint("Barnacle doesn't know these lines yet, so it's guessing. Pick what they are, once for each kind. PoE you put in the coffers or took out yourself isn't earned or spent."),
    ...list.slice(0, 6).map((x) => { const as = pick(`What is: ${x.like}`, CHOICES, x.as), ok = small("That's it", () => choose(x.kind, as.value as Choice), `line:${x.kind}`); return line(two(x.like, `${num(x.n)} ${x.n === 1 ? "line" : "lines"}, ${sign(x.poe)}`), row(as, ok)); }));
}

/** The shoppes of any type whose records look mixed with another one's, with the way to where they're put right. */
function mixedCard(books: Book[]): HTMLElement[] {
  const bad = books.flatMap((b) => {
    const twin = shoppes().find((o) => o.id !== b.s.id && shared(ledgerOf(o.id), b.ledger.lines) >= 3), rents = twin ? null : twoRents(b.ledger.lines);
    return twin ? [{ b, why: `Some are in ${twin.name}'s ledger too` }] : rents ? [{ b, why: `Two rents within a week, on ${day(rents[0])} and ${day(rents[1])}` }] : [];
  });
  return bad.length ? [card("Records that look mixed", ...bad.map(({ b, why }) => line(two(b.s.name, why), small("Open", () => ledgerLinks.go(b.s.id, "ledger"), `mixed:${b.s.id}`))))] : [];
}
/** Records that another shoppe has too, word for word: they're one shoppe's, and you say whose. */
function twiceCards(b: Book): HTMLElement[] {
  const rents = twoRents(b.ledger.lines), twins = twinCards(b);
  return twins.length || !rents ? twins : [card("Another shoppe's records may be in here", el("p", { textContent: `The rent was taken on ${day(rents[0])} and on ${day(rents[1])}, and a shoppe pays it once a week. Copy the Building Records of your other shoppe in the game: then Barnacle can tell which are whose, and you can take them out here.` }))];
}
function twinCards(b: Book): HTMLElement[] {
  return shoppes().filter((o) => o.id !== b.s.id).map((o) => ({ o, l: ledgerOf(o.id), n: shared(ledgerOf(o.id), b.ledger.lines) })).filter((x) => x.n >= 3).map(({ o, l, n }) => {
    const take = (from: Shoppe, old: Ledger, other: Ledger, owner: string) => { const now = without(old, other); void storeLedger(now, { ...from, recordsAt: now.lines.at(-1)?.at ?? null }).then(() => say(`${num(old.lines.length - now.lines.length)} records taken out of ${from.name}. ${owner} still has them. Check what's in ${from.name}'s coffers: copy its inventory again.`, () => void storeLedger(old, { ...(shoppeById(from.id) ?? from), recordsAt: from.recordsAt }))); };
    return cardWith(`Also in ${o.name}`, el("span"), el("p", { textContent: `${num(n)} of these records are in ${o.name}'s ledger too, so they count twice. The game writes each one for one shoppe. Whose are they?` }),
      row(small(`${o.name}'s: take them out here`, () => take(b.s, b.ledger, l, o.name), `twice-out:${o.id}`), small(`${b.s.name}'s: take them out there`, () => take(o, l, b.ledger, b.s.name), `twice-there:${o.id}`)),
      hint("If you aren't sure, compare with the Building Records in the game."));
  });
}

/** The records themselves, the newest first. */
function linesCard(b: Book, add: HTMLElement): HTMLElement {
  const { from, to } = range([b], Date.now()), here = b.all.filter((e) => e.at >= from && e.at < to).reverse(), list = here.slice(0, show.every ? 1000 : 15);
  const wipe = link("Delete these records", () => { const old = b.ledger; void storeLedger({ id: b.s.id, lines: [], spans: [] }, { ...b.s, recordsAt: null }).then(() => say(`${b.s.name}'s records are deleted.`, () => void storeLedger(old, { ...(shoppeById(b.s.id) ?? b.s), recordsAt: b.s.recordsAt }))); }, "ledger-wipe");
  return cardWith("Every record", here.length > 15 ? small(show.every ? "Show fewer" : `Show all ${num(here.length)}`, () => { show.every = !show.every; render(); }, "ledger-every") : el("span"),
    table(headRow("When", "#PoE", "What", ""), list.flatMap((e, i) => { const src = e.src ?? e, k = `record:${src.at}|${src.poe}|${i}`; return [el("tr", {}, td(quiet(`${shortDay.format(e.at)}, ${clock(e.at)}`)), e.poe ? td(`${e.poe < 0 ? "−" : "+"}${poe(Math.abs(e.poe))}`, `num ${e.poe < 0 ? "lost" : "won"}`) : td(quiet("–"), "num"), td(`${e.text}${src.hand ? " (by hand)" : src.by ? " (changed)" : ""}`, "wrap"), td(link("Edit", () => open(k), k))), ...(state.form === k ? [el("tr", {}, el("td", { colSpan: 4 }, recordEdit(b.s, src)))] : [])]; })),
    ...(show.every && here.length > 1000 ? [hint("These are the newest 1,000.")] : []), row(add, wipe));
}
