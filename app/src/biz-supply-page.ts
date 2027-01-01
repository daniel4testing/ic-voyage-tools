// Barnacle for Business: the Supply run page. What to get for your shoppes on an island, each thing by itself, and the trip.
import { goods, talk, thing } from "./biz-art";
import { findItem, spelled } from "./biz-hand";
import { card, cardWith, field, form, head, hint, line, link, main, number, numberOf, pick, poe, price, row, small, text, two } from "./biz-look";
import { freshMarket, marketAt, marketFailed } from "./biz-market";
import { hasMap, HULLS, hold, isles, leagues, path, seaLines } from "./biz-sea";
import { SAYINGS } from "./biz-sayings";
import { open, render, say, shoppes, state } from "./biz-state";
import { aboard, bidIslands, bidKey, bidSpots, ferry, fills, loads, sailCost, topPay, ways, type Buy, type Line, type Result, type Setup, type Spot } from "./biz-supply";
import { homeNow, homes, keep, keepSaid, kept, market, MOST_LEAGUES, needs, plan, restocks, said, setup, shoppesAt } from "./biz-supply-state";
import { sendCard } from "./biz-supply-phone";
import { bidFor } from "./biz-tickets";
import { recipeOf } from "./biz-tree";
import { clock, day, headRow, num, plural, quiet, table, td } from "./history-look";
import { shortIsland as short } from "./islands";
import { suggest } from "./suggest";
import { el } from "./util";

const view = { tab: "get" as "get" | "trip", item: null as string | null, send: false };
const at = (i: string, d: number) => `${short(i)}${d ? `, ${plural(d, "league", "leagues")}` : ""}`;
const B = (t: string, cls = "") => el("b", { textContent: t, className: cls });
const when = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? `today, ${clock(t)}` : `${day(t)}, ${clock(t)}`);
const list = (w: string[]) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);
const low = (item: string) => item.charAt(0).toLowerCase() + item.slice(1);
const some = (item: string, qty: number) => `${num(qty)} ${low(item)}`;
const go = (item: string | null) => { view.item = item; state.form = null; render(); scrollTo(0, 0); };

export function supplyPage(): Node[] {
  const home = homeNow(), top = (...right: Node[]) => head("Supply run", home ? `${short(home)}: ${list(shoppesAt(home).map((s) => s.name))}` : "What your shoppes need, and where to get it", ...right);
  if (!hasMap(state.ocean)) return [top(), el("section", { className: "hp empty" }, talk("sad", SAYINGS.supplyNoMap), el("p", { textContent: "Barnacle has no map of this ocean, so it can't tell how far the islands are." }))];
  if (!home) return [top(), el("section", { className: "hp empty" }, talk("calm", SAYINGS.supplyNoShoppe), el("p", { textContent: shoppes().length ? "Barnacle doesn't know which island your shoppes are on. Set it in a shoppe's Settings." : "Add your shoppes first, under Shoppes. Then Barnacle can plan what to get for them." }))];
  const market = marketAt(state.ocean, home), islands = homes();
  const where = islands.length > 1 ? [pick("Shoppes on", islands.map((i) => [i, short(i)] as [string, string]), home)] : [];
  for (const w of where) w.addEventListener("change", () => { keep({ home: w.value }); view.send = false; go(null); });
  const again = small("Check prices again", () => { again.disabled = true; void freshMarket(state.ocean, true).then((news) => { if (!state.form) render(); say(news === "new" ? "The prices are up to date." : news === "failed" ? "Couldn't read the game's public market list. Try again in a while." : "I read the prices just now. Try again in five minutes."); }); }, "supply:again");
  const add = small("Add something", () => { view.item = null; view.tab = "get"; open("supply:add"); }, "supply:add");
  if (!market) return [top(...where), el("section", { className: "hp empty" }, talk("sleepy", SAYINGS.supplyReading), el("p", { textContent: marketFailed(state.ocean) ? "Couldn't read the game's public market list. Barnacle tries again in an hour." : "Reading the game's public market list…" }), ...(marketFailed(state.ocean) ? [row(again)] : []))];
  const wanted = needs(home), adding = state.form === "supply:add" ? [addForm(home)] : [];
  const from = quiet(`Prices from the game's public market list. Read ${when(market.at)}.`);
  if (!wanted.length) return [top(...where, ...(adding.length ? [] : [add]), again), ...adding, ...(adding.length ? [] : [el("section", { className: "hp empty" }, talk("cheer", SAYINGS.supplyNothing, from), el("p", { textContent: "Restock says nothing is short here. Set a minimum and a maximum for your goods there, or add what you want to get." }), row(main("Add something", () => open("supply:add"), "supply:first")))]), ...leftOut(home)];
  const s = setup(home), r = plan(home);
  if (!kept().seen) keep({ seen: true });
  const l = view.item ? r.lines.find((x) => x.item === view.item) : null;
  if (l) return [top(...where), row(link("‹ What to get", () => go(null), "supply:back")), ...itemPage(l, r, s)];
  view.item = null;
  const tabs = el("nav", { className: "bz-tabs", ariaLabel: "Supply run" }, ...([["get", "What to get", "scroll"], ["trip", "The trip", "compass"]] as const).map(([t, name, icon]) => {
    const b = el("button", { type: "button", textContent: name, className: view.tab === t ? "on" : "" });
    b.dataset.k = `supply:${t}`; b.dataset.icon = icon;
    if (view.tab === t) b.setAttribute("aria-current", "page");
    b.addEventListener("click", () => { view.tab = t; state.form = null; render(); });
    return b;
  }));
  if (view.tab === "trip") return [top(...where, ...(view.send ? [] : [main("Send to my phone", () => { view.send = true; render(); }, "supply:send")])), tabs, ...(view.send ? [sendCard(r, s, market.at, () => { view.send = false; render(); })] : []), ...tripPage(r, s)];
  return [top(...where, ...(adding.length ? [] : [add]), again), tabs, ...adding, ...getPage(r, s, from), ...leftOut(home)];
}

// ---------- What to get ----------

const WAY = { dock: ["Buy", ""], bid: ["Bid", "bid"], merchants: ["Wait for merchants", "wait"], make: ["Make it", "make"], none: ["Not found", "none"] } as const;
const tag = (l: Line, home: string) => { const p = l.plan, [t, c] = p.way === "bid" && p.seen === null && p.cap !== null && !l.chosen ? ["Check the bid", "bid"] : p.way !== "dock" ? WAY[p.way] : recipeOf(l.item) && l.other !== null ? ["Buy ready made", "ready"] : p.buys.every((b) => b.island === home) ? ["Buy at home", "home"] : WAY.dock; return el("span", { className: `way ${c}`, textContent: t }); };
const sails = (r: Result, s: Setup) => ({ trip: loadsOf(r, s) * r.trip.leagues, fetch: r.fetch.reduce((n, f) => n + f.leagues * fetchLoads(r, s, f.island), 0) });
const loadsOf = (r: Result, s: Setup) => (r.trip.stops.length ? Math.max(1, Math.ceil(fills(r, s) - 1e-9)) : 0);
const fetchLoads = (r: Result, s: Setup, island: string) => Math.max(1, Math.ceil(hold(s.ship, r.lines.filter((l) => l.plan.way === "bid" && l.plan.island === island)) - 1e-9));

/** Where, and the small print: what to pay at most. */
function where(l: Line, s: Setup): HTMLElement {
  const p = l.plan, cell = (a: string, b: string) => el("td", { className: "wrap" }, el("span", { textContent: a }), el("small", { className: "isl quiet", textContent: b })), d = (i: string) => at(i, leagues(s.ocean, s.home, i) ?? 0);
  if (p.way === "make") return cell(`At ${p.shoppe}`, `${l.other !== null ? `Ready made costs ${price(l.other)}. ` : ""}Labor and tax: what it's made of is on this list`);
  if (p.way === "none") return cell("Nobody sells it within your limit", "Click it for places farther away");
  if (p.way === "merchants") return cell(short(s.home), p.top === null ? "Set a buy price: nobody else buys it there" : `Match the top buy price, ${price(p.top)}`);
  if (p.way === "bid") return cell(d(p.island), p.seen !== null ? (p.cap === null ? "Nobody sells it within your limit to compare with" : p.seen <= p.cap ? `Saves ${poe(saves(l, l.bid!) ?? 0)} over the dock, sailing included` : `The dock is cheaper: only up to ${price(p.cap)} is worth it`) : p.cap ? `Worth it up to ${price(p.cap)}. The dock asks ${price(l.dock! / l.qty)}` : "Nobody sells it within your limit to compare with");
  const made = l.other !== null ? ` Making it costs ${price(l.other)}.` : "", x = l.bid, high = x && x.seen !== null && x.cap !== null && x.seen > x.cap ? ` Cheaper than bidding ${price(x.seen)} on ${short(x.island)}.` : "", lack = `${p.short ? ` ${num(p.short)} more aren't for sale.` : ""}${high}`;
  return p.buys.length === 1 ? cell(d(p.buys[0].island), `Pay up to ${price(p.buys[0].top)}.${made}${lack}`) : cell(list(p.buys.map((b) => `${num(b.qty)} on ${short(b.island)}`)), `Pay up to ${list(p.buys.map((b) => price(b.top)))}.${made}${lack}`);
}
function bidCell(l: Line, s: Setup): HTMLElement {
  if (!l.bid) return td(l.plan.way !== "make" && bidIslands(s.ocean, s.home, l.item, market).length ? quiet("Too far to bid") : "", "num");
  const more = bidSpots(l.item, l.qty, l.dock, s, market, Date.now()).length - 1;
  return el("td", { className: "num bid-at" }, bidBox(l.item, l.bid, "list"), el("small", { className: "isl quiet", textContent: `${short(l.bid.island)}${more ? `, or ${more} more` : ""}` }));
}
const costOf = (l: Line) => (l.plan.way === "none" ? null : l.plan.cost);
const got = (l: Line) => (l.plan.way === "dock" ? l.plan.buys.reduce((n, b) => n + b.qty, 0) : l.qty);

function settings(s: Setup): HTMLElement {
  const far = el("input", { type: "range", min: "0", max: String(MOST_LEAGUES), value: String(s.limit), ariaLabel: "The most leagues to sail home" }), says = B(plural(s.limit, "league", "leagues"));
  far.dataset.k = "supply:limit";
  far.addEventListener("input", () => { says.textContent = plural(Number(far.value), "league", "leagues"); });
  far.addEventListener("change", () => { keep({ limit: Number(far.value) }); render(); });
  const ship = pick("Your ship", Object.keys(HULLS).map((h) => [h, h]), s.ship), there = pick("Going there", [["no", "Swabbies take it"], ["yes", "I sail it there too"]], s.both ? "yes" : "no");
  ship.dataset.k = "supply:ship"; there.dataset.k = "supply:there";
  ship.addEventListener("change", () => { keep({ ship: ship.value }); render(); });
  there.addEventListener("change", () => { keep({ both: there.value === "yes" }); render(); });
  return card("", el("div", { className: "sr-set" }, el("label", {}, el("span", {}, "Sail at most ", says, " home"), far), el("label", {}, "Cost per league (PoE)", leagueCost(s, "supply:per")), el("label", {}, "Your ship", ship), el("label", {}, "Going there", there)),
    hint(`${s.perLeague ? "Rum, rum spice and mercenaries: usually 20 to 40 a league. " : ""}${s.both ? "Both ways count, because you sail there too." : "Only the way home counts: swabbies take the empty ship there."}`));
}
function leagueCost(s: Setup, key: string): HTMLInputElement {
  const i = number(s.perLeague, "Cost per league in PoE");
  i.dataset.k = key;
  i.addEventListener("change", () => { const n = numberOf(i); if (n === undefined || (n ?? 0) > 9999) { i.value = String(s.perLeague); say("Use a whole number for the cost per league."); return; } keep({ perLeague: n ?? 0 }); render(); });
  return i;
}

function getPage(r: Result, s: Setup, from: Node): Node[] {
  const { trip, fetch } = sails(r, s), all = trip + fetch, none = r.lines.filter((l) => l.plan.way === "none").length;
  const words = none === r.lines.length ? SAYINGS.supplyFar : !all ? SAYINGS.supplyHome : r.trip.stops.length === 1 ? { mood: "cheer" as const, words: `One stop, on ${short(r.trip.stops[0])}. I'll bring a bag.` } : SAYINGS.supplyTrip;
  const rows = r.lines.map((l) => {
    const c = costOf(l), n = got(l), open = link(l.item, () => go(l.item), `supply:${l.item}`), t = el("tr", { className: "click" }, el("td", { className: "wrap" }, el("span", { className: "thing" }, goods(l.item), open)), td(num(l.qty), "num"), td(tag(l, s.home)), where(l, s), bidCell(l, s), td(c === null || !n ? quiet("–") : price(c / n), "num"), td(c === null ? quiet("–") : poe(c), "num"));
    t.addEventListener("click", (e) => { if (!(e.target as HTMLElement).closest("button, input")) go(l.item); });
    return t;
  });
  const top: [string, string][] = [[`${r.unknown ? "Over " : ""}${poe(r.total)}`, "PoE for all of it, before sailing"], [String(r.lines.length), r.lines.length === 1 ? "thing to get" : "things to get"], [String(all), s.both ? "leagues to sail home, and as many there" : "leagues to sail, only the way home"]];
  return [talk(words.mood, words.words, from), card("", el("div", { className: "sr-top" }, ...top.map(([a, b]) => el("div", { className: "sr-n" }, B(a), el("span", { textContent: b }))))), settings(s),
    card("What to get", ...(r.lines.some((l) => l.bid) ? [hint("Seen the high bid on an island's dock? Type it under High bid, and that line says for sure: bid, or buy.")] : []), table(headRow("What", "#Get", "Do this", "Where", "#High bid", "#Each", "#Total"), rows, "plan"), hint(`Nothing here is farther than ${plural(s.limit, "league", "leagues")} home in one trip. Bid tickets can take days to fill: click a line if you need it sooner, or to choose another way.`))];
}

function addForm(home: string): HTMLElement {
  const item = text("", "What to get"), qty = number(null, "How many");
  item.placeholder = "Nettle…";
  const save = () => {
    const name = spelled(item.value), n = numberOf(qty);
    if (!name) return "Say what to get.";
    if (findItem(name)[0] === undefined || spelled(name) !== findItem(name).find((x) => x === name)) return `I don't know "${name}". Pick it from the list.`;
    if (!n) return "Say how many, in whole numbers.";
    const was = said(home).qty;
    keepSaid(home, { qty: { ...was, [name]: n } });
    state.form = null; render();
    say(`${some(name, n)}: on the list.`, () => { keepSaid(home, { qty: was }); render(); });
    return null;
  };
  return card("Add something to get", form([el("div", { className: "bz-fields" }, field("What", suggest(item, findItem)), field("How many", qty))], save, () => open(null), "Add it"), hint("What Restock says is short is here already."));
}
/** What you left out or added yourself, with a way back. */
function leftOut(home: string): Node[] {
  const q = said(home).qty, out = Object.keys(q).filter((i) => !q[i] && restocks(home, i)), mine = Object.keys(q).filter((i) => q[i]);
  const back = (which: string[], done: string) => () => { const was = said(home).qty; keepSaid(home, { qty: Object.fromEntries(Object.entries(was).filter(([i]) => !which.includes(i))) }); render(); say(done, () => { keepSaid(home, { qty: was }); render(); }); };
  return [...(out.length ? [row(quiet(`Left out: ${list(out.map(low))}.`), link("Put back", back(out, "Back on the list."), "supply:putback"))] : []),
    ...(mine.length ? [row(quiet(`Added or changed by you: ${list(mine.map(low))}.`), link("Clear these", back(mine, "Cleared. The list follows Restock again."), "supply:clear"))] : [])];
}

// ---------- One item ----------

function choose(s: Setup, item: string, key: string | null) {
  const was = said(s.home).choice, { [item]: _, ...rest } = was;
  keepSaid(s.home, { choice: key === null ? rest : { ...rest, [item]: key } });
  render();
  say(key === null ? `Barnacle chooses for ${low(item)} again.` : `Saved: that's how you get ${low(item)}.`, () => { keepSaid(s.home, { choice: was }); render(); });
}

function itemPage(l: Line, r: Result, s: Setup): Node[] {
  const p = l.plan, picked = p.way === "bid" ? `bid:${p.island}` : p.way === "merchants" ? "merchants" : p.way === "dock" && p.buys.length === 1 ? `dock:${p.buys[0].island}` : "";
  const words = p.way === "bid" ? { mood: "calm" as const, words: `Bid on ${short(p.island)}! ${ferry(s.ocean, s.home, p.island) ? "The ferry is free, and so am I." : "I'd hold the ticket, but I'd get attached."}` } : p.way === "merchants" ? SAYINGS.supplyMerchants : p.way === "none" ? SAYINGS.supplyFar : p.way === "make" ? SAYINGS.supplyMake : SAYINGS.supplyBuy;
  const rows = ways(l, r, s, market), title = el("div", { className: "bz-title" }, el("h1", {}, el("span", { className: "thing" }, goods(l.item), B(`${l.item}, ${num(l.qty)}`))), row(tag(l, s.home), ...(l.chosen ? [link("Let Barnacle choose", () => choose(s, l.item, null), "supply:auto")] : [])));
  const out: Node[] = [title, talk(words.mood, words.words)];
  const makes = needs(s.home).find((w) => w.item === l.item)?.make;
  if (makes) {
    const cost = p.way === "make" ? "The better deal today, as far as Barnacle can tell" : l.other !== null ? `Making one costs about ${price(l.other)}` : makes.work === null ? `Barnacle needs the wages at ${makes.shoppe} to say what it costs` : "Not all of what it's made of is for sale within your limit";
    out.push(card("Make it or buy it", line(el("span", {}, `${makes.shoppe} can make it`, el("small", { className: "isl quiet", textContent: cost })), p.way === "make" ? small("Buy it ready made", () => choose(s, l.item, "buy"), "supply:buy") : small("Make it instead", () => choose(s, l.item, "make"), "supply:make")),
      ...(p.way === "make" && l.other !== null ? [line("Ready made, one costs", B(price(l.other)))] : [])));
  }
  if (p.way !== "make") {
    const body = rows.map((o) => el("tr", {}, el("td", { className: "wrap" }, el("span", { textContent: o.what }), el("small", { className: "isl quiet", textContent: o.about })), td(o.each === null ? quiet("–") : price(o.each), "num"), td(o.sailing === null ? quiet("–") : o.sailing ? poe(o.sailing) : quiet("Nothing extra"), "num"), td(o.total === null ? quiet("–") : poe(o.total), o.key === picked ? "num won" : "num"),
      td(o.key === null ? quiet("Past your limit") : o.key === picked ? B("Chosen", "won") : small("Choose", () => choose(s, l.item, o.key), `supply:way:${o.key}`), "num")));
    out.push(card("Every way to get it", ...(rows.length ? [table(headRow("How", "#Each", "#Sailing", "#In all", ""), body, "plan")] : [hint("Nobody sells it anywhere on the ocean right now, and it doesn't spawn on an island you can bid on.")]),
      ...(p.way === "dock" && p.buys.length > 1 ? [hint(`Chosen: ${list(p.buys.map((b) => `${num(b.qty)} on ${short(b.island)}`))}, the cheapest together on this trip.`)] : []),
      hint(`Sailing is ${s.perLeague} PoE a league${s.both ? ", both ways" : ` on the way home, and swabbies take the empty ${s.ship.toLowerCase()} there`}. Your limit is ${plural(s.limit, "league", "leagues")} home.`)));
  }
  const bid = p.way === "make" ? null : bidCard(l, s);
  out.push(el("div", { className: "sr-two" }, ...(bid ? [bid] : []), amountCard(l, s)));
  return out;
}

/** Where you type the high bid you saw on an island. Empty: you didn't look, or not in the last week. */
function bidBox(item: string, x: Spot, place: string): HTMLInputElement {
  const key = bidKey(item, x.island), i = number(x.seen, `High bid you saw for ${low(item)} on ${short(x.island)}`, "Not seen");
  i.dataset.k = `supply:seen:${place}:${key}`;
  i.addEventListener("change", () => {
    const n = numberOf(i);
    if (n === undefined) { i.value = x.seen === null ? "" : String(x.seen); say("Use a whole number for the bid."); return; }
    const { [key]: _, ...rest } = kept().bids;
    keep({ bids: n ? { ...rest, [key]: { price: n, at: Date.now() } } : rest });
    setTimeout(() => { if (!state.form) render(); }, 150); // first let the next box, or what was clicked, have its turn
  });
  return i;
}
/** What a ticket at the high bid you saw saves over the dock, with the fee and the way home counted. */
const saves = (l: Line, x: Spot) => (l.dock === null || x.total === null ? null : l.dock - x.total - x.sail);

function bidCard(l: Line, s: Setup): HTMLElement | null {
  const spots = bidSpots(l.item, l.qty, l.dock, s, market, Date.now()), x = l.bid;
  if (!x) return null;
  const now = pick("When do you need it?", [["wait", "It can wait"], ["now", "I need it now"]], s.now.includes(l.item) ? "now" : "wait");
  now.dataset.k = "supply:when";
  now.addEventListener("change", () => { const { choice, now: was } = said(s.home), { [l.item]: had, ...rest } = choice; keepSaid(s.home, { now: now.value === "now" ? [...was, l.item] : was.filter((i) => i !== l.item), choice: now.value === "now" && had?.startsWith("bid") ? rest : choice }); render(); });
  const n = loads(s.ship, l.item, l.qty), sail = x.leagues * s.perLeague * n, there = x.sail - sail, b = x.seen ?? x.cap, name = low(l.item), lose = (v: number) => B(v ? `−${poe(v)}` : "0", v ? "lost" : "");
  const body: Node[] = [...spots.map((i) => line(two(`High bid on ${short(i.island)}`, `${i.leagues ? `${plural(i.leagues, "league", "leagues")} home` : "At home"}${i.cap === null ? "" : i.cap ? `. Worth it up to ${price(i.cap)}` : ". Not worth a ticket"}`), bidBox(l.item, i, "one"))), line("When do you need it?", now), line("Cost per league (PoE)", leagueCost(s, "supply:per2"))];
  if (l.dock !== null && b) {
    const t = bidFor(l.qty, b), less = l.dock - t.cost, left = saves(l, x), at = `${short(x.island)}: at ${price(b)} each, ${num(l.qty)} ${name} cost`;
    body.push(line(`${at} ${less >= 0 ? "less" : "more"} than on the dock by`, B(poe(Math.abs(less)), less >= 0 ? "won" : "lost")), line("Bid ticket fee", lose(t.fee)),
      line(x.leagues ? `Moving it home, ${plural(x.leagues, "league", "leagues")}${n > 1 ? `, ${n} times` : ""}` : "It's at home: nothing to move", lose(sail)), ...(there ? [line(s.both ? "Sailing there" : `Swabbies take the ${s.ship.toLowerCase()} there`, lose(there))] : []),
      ...(left !== null ? [line(B(left >= 0 ? "Worth it" : "Not worth it"), B(`${left >= 0 ? "+" : "−"}${poe(Math.abs(left))}`, `${left >= 0 ? "won" : "lost"} big`))] : []));
    if (left !== null && left > 0) body.push(hint(`If you need it now, buying it at the dock costs ${poe(left)} more.`));
  } else body.push(hint(l.dock === null ? "Nobody sells enough of it within your limit, so there's no dock price to compare a bid with." : "For this few, the fee and the sailing cost more than a ticket could save."));
  body.push(hint(`${x.seen !== null ? "" : "Barnacle can't see the bids of others: look at the dock there, and type the highest one. "}Matching the high bid is enough. A ticket can take days to fill, and somebody may bid higher than you.`));
  return card("Is a bid ticket worth it?", ...body);
}

function amountCard(l: Line, s: Setup): HTMLElement {
  const own = needs(s.home).find((w) => w.item === l.item), rest = restocks(s.home, l.item), set = said(s.home).qty[l.item], extra = l.qty - (own?.qty ?? 0), body: Node[] = [];
  for (const f of l.for) body.push(line(own?.for.includes(f) ? f : thing(f), own?.for.includes(f) ? "Short on Restock" : "To make it"));
  const change = (qty: Record<string, number>, words: string) => { const was = said(s.home).qty; keepSaid(s.home, { qty }); render(); say(words, () => { keepSaid(s.home, { qty: was }); render(); }); };
  if (own) {
    const n = number(own.qty, "How many to get");
    n.dataset.k = "supply:qty";
    n.addEventListener("change", () => { const v = numberOf(n); if (!v) { n.value = String(own.qty); say("Use a whole number, or Leave it out."); return; } change({ ...said(s.home).qty, [l.item]: v }, `${some(l.item, v)}: changed.`); });
    body.push(line(extra > 0 ? el("span", {}, "How many to get", el("small", { className: "isl quiet", textContent: `And ${num(extra)} to make other things` })) : "How many to get", n));
    body.push(row(...(set && rest ? [link(`Back to Restock's ${num(rest)}`, () => { const { [l.item]: _, ...q } = said(s.home).qty; change(q, "It follows Restock again."); }, "supply:follow")] : []), link("Leave it out", () => { view.item = null; const { [l.item]: _, ...q } = said(s.home).qty; change(rest ? { ...q, [l.item]: 0 } : q, `${l.item} is off the list.`); }, "supply:out")));
  } else body.push(hint("This follows from what's being made. Buy that ready made, or change how many, to change this."));
  return card("What it's for", ...body);
}

// ---------- The trip ----------

/** What to do on an island, in words. */
const buysAt = (r: Result, island: string) => r.lines.flatMap((l) => (l.plan.way === "dock" ? l.plan.buys.filter((b) => b.island === island).map((b) => ({ item: l.item, b })) : []));
export const buying = (list: { item: string; b: Buy }[]) => list.map(({ item, b }) => `${some(item, b.qty)} (up to ${price(b.top)})`);
const bidsAt = (r: Result, island: string) => r.lines.flatMap((l) => (l.plan.way === "bid" && l.plan.island === island ? [{ l, p: l.plan }] : []));
const bidding = (r: Result, island: string) => bidsAt(r, island).map(({ l, p }) => `${some(l.item, l.qty)}${p.cap ? ` (up to ${price(p.cap)})` : ""}`);

function tripPage(r: Result, s: Setup): Node[] {
  const { ocean, home } = s, stops: Node[] = [], stop = (title: string, words: string[], cost = 0) => stops.push(el("div", { className: "stop" }, el("i", { textContent: String(stops.length + 1) }), el("div", {}, B(title), ...words.map((w) => el("p", { textContent: w }))), el("div", { className: "bz-right" }, ...(cost ? [el("div", {}, B(poe(cost)), el("small", { className: "isl quiet", textContent: "PoE" }))] : []))));
  const spend = (island: string) => buysAt(r, island).reduce((n, x) => n + x.b.cost, 0) + bidsAt(r, island).reduce((n, x) => n + (x.p.cost ?? 0), 0), n = loadsOf(r, s), ship = s.ship.toLowerCase();
  const says = (island: string) => [...(bidsAt(r, island).length ? [`Place bids for ${list(bidding(r, island))}.`] : []), ...(buysAt(r, island).length ? [`${island === home ? "Buy" : "Buy from your ship"} ${list(buying(buysAt(r, island)))}.`] : [])];
  const wait = r.lines.filter((l) => l.plan.way === "merchants"), make = r.lines.flatMap((l) => (l.plan.way === "make" ? [{ l, p: l.plan }] : [])), first = r.trip.stops[0];
  const start = [...says(home), ...(wait.length ? [`Buy prices for the merchants to match: ${list(wait.map((l) => `${low(l.item)} ${topPay(market, home, l.item) === null ? "(nobody else buys it, so set one)" : price(topPay(market, home, l.item)!)}`))}. If yours is there already, leave it.`] : []), ...(first && !s.both ? [`Send the empty ${ship} to ${short(first)} with swabbies.`] : [])];
  if (start.length) stop(short(home), start, spend(home));
  for (const f of r.fetch.filter((x) => x.island !== home && !r.trip.stops.includes(x.island))) stop(`${short(f.island)}, ${ferry(ocean, home, f.island) ? "by free ferry" : "to place a bid"}`, [...says(f.island), ...(ferry(ocean, home, f.island) ? [] : ["There's no free ferry, so get there your own way, or do it when you pass by."])], spend(f.island));
  for (const [i, x] of r.trip.stops.entries()) stop(short(x), [...(i ? [`${plural(leagues(ocean, r.trip.stops[i - 1], x) ?? 0, "league", "leagues")} from ${short(r.trip.stops[i - 1])}.`] : []), ...says(x)], spend(x));
  if (r.trip.stops.length) stop(`Sail home to ${short(home)}, ${plural(leagues(ocean, r.trip.stops[r.trip.stops.length - 1], home) ?? 0, "league", "leagues")}`, [...unload(r, s)]);
  if (make.length) stop(`At home: make it`, make.map(({ l, p }) => `${p.shoppe}: order ${some(l.item, l.qty)}${p.cost === null ? "" : `. Labor and tax: ${poe(p.cost)}`}.`));
  for (const f of r.fetch) stop(f.island === home ? "Days later, when your bids at home are full" : `Days later, when it's full: ${short(f.island)}`, [`${f.island === home ? "Collect" : `${s.both ? `Sail the ${ship} there` : `Swabbies take the empty ${ship} there`}. Collect`} ${list(f.items.map(low))}${f.island === home ? "" : ` and sail ${plural(f.leagues, "league", "leagues")} home`}. If somebody bids higher, Barnacle can't see it, so look when you pass by.`]);
  if (!stops.length) return [talk("sad", SAYINGS.supplyFar.words), card("Stops", hint("There's nothing to buy within your limit. Raise it under What to get."))];

  const away = r.trip.stops.reduce((t, i) => t + spend(i), 0), bids = r.fetch.filter((f) => f.island !== home && !r.trip.stops.includes(f.island)).reduce((t, f) => t + spend(f.island), 0), full = fills(r, s), pc = Math.round(full * 100), { trip, fetch } = sails(r, s), all = trip + fetch;
  const fare = n * (r.trip.stops.length ? sailCost(s, r.trip.stops, r.trip.leagues) - r.trip.leagues * s.perLeague : 0) + r.fetch.reduce((t, f) => t + fetchLoads(r, s, f.island) * (sailCost(s, [f.island], f.leagues) - f.leagues * s.perLeague), 0);
  const words = !r.trip.stops.length ? SAYINGS.supplyHome : full > 1 ? SAYINGS.supplyHeavy : { mood: "cheer" as const, words: `Bring ${poe(away)} PoE. And maybe a snack.` };
  const bar = el("i"); bar.style.width = `${Math.min(100, pc)}%`; if (full > 1) bar.className = "over";
  const boxes = [...(r.trip.stops.length ? [card("Does it fit?", B(`${s.ship}: ${pc < 1 ? "under 1" : num(pc)}% full`), el("div", { className: "meter", role: "img", ariaLabel: `${pc}% full` }, bar), hint(full > 1 ? `That's ${n} trips with this ship. A bigger one saves you sailing: pick it under What to get.` : "Counted with an empty hold. Rum and cannon balls take room too."))] : []),
    card("Before you go", ...(away ? [line(`PoE to bring${r.trip.stops.length === 1 ? ` to ${short(first)}` : ""}`, B(poe(away)))] : []), ...(bids ? [line("PoE for the bids by ferry", B(poe(bids)))] : []), ...(spend(home) ? [line("PoE to spend at home", B(poe(spend(home))))] : []), ...(all ? [line(`Sailing home, ${plural(all, "league", "leagues")} at ${s.perLeague}`, B(poe(all * s.perLeague)))] : []), ...(fare ? [line(s.both ? "Sailing there" : `Swabbies take the empty ${ship} there`, B(poe(fare)))] : []))];
  return [talk(words.mood, words.words), el("div", { className: "sr-two" }, cardWith("The route", quiet(all ? `${plural(all, "league", "leagues")} home${r.trip.stops.length && fetch ? ", tickets included" : ""}` : "No sailing"), chart(r, s)), el("div", { className: "sr-side" }, ...boxes)), card("Stops", ...stops)];
}
/** What goes to which shoppe, when there's more than one. */
function unload(r: Result, s: Setup): string[] {
  const things = new Set(aboard(r, s.home).map((x) => x.item)), by = new Map<string, string[]>(), makes = new Map(r.lines.flatMap((l) => (l.plan.way === "make" ? [[l.item, l.plan.shoppe] as const] : [])));
  for (const l of r.lines) if (things.has(l.item)) for (const f of new Set(l.for.map((x) => makes.get(x) ?? x))) by.set(f, [...(by.get(f) ?? []), low(l.item)]);
  return [...by].map(([shoppe, items]) => `${shoppe}: ${list(items)}.`);
}

/** The sea around home, with the trip in yellow and the way back from a ticket in blue. */
function chart(r: Result, s: Setup): Element {
  const NS = "http://www.w3.org/2000/svg", make = (t: string, a: Record<string, string | number>, words = "") => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); if (words) e.textContent = words; return e; };
  const { ocean, home } = s, U = 40, X = (x: number) => x * U, Y = (y: number) => y * U * 1.1, legs = [...r.trip.stops, ...(r.trip.stops.length ? [home] : [])], tickets = r.fetch.filter((f) => f.leagues), on = new Set([home, ...r.trip.stops, ...tickets.map((f) => f.island)]);
  const all = isles(ocean), near = all.filter((i) => on.has(i.name)), xs = near.map((i) => X(i.x)), ys = near.map((i) => Y(i.y)), pad = 150;
  let x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const w = Math.max(x1 - x0, 620, (y1 - y0) * 1.25), h = Math.max(y1 - y0, w / 1.45); x0 -= (w - (x1 - x0)) / 2; y0 -= (h - (y1 - y0)) / 2; x1 = x0 + w; y1 = y0 + h;
  const inside = (x: number, y: number) => x > x0 - U && x < x1 + U && y > y0 - U && y < y1 + U, k = w / 620;
  const svg = make("svg", { viewBox: `${x0} ${y0} ${w} ${h}`, class: "sr-map", role: "img", "aria-label": `Map: ${legs.length ? legs.map(short).join(" to ") : short(home)}${tickets.length ? `. Bids on ${tickets.map((f) => short(f.island)).join(", ")}` : ""}` });
  for (const [a, b, c, d] of seaLines(ocean)) if (inside(X(a), Y(b)) || inside(X(c), Y(d))) svg.append(make("line", { x1: X(a), y1: Y(b), x2: X(c), y2: Y(d), class: "sea" }));
  const way = (a: string, b: string, cls: string) => svg.append(make("polyline", { points: path(ocean, a, b).map(([x, y]) => `${X(x)},${Y(y)}`).join(" "), class: cls, "stroke-width": 5 * k }));
  for (const f of tickets) way(f.island, home, "ticket");
  legs.slice(1).forEach((b, i) => way(legs[i], b, "trip"));
  for (const i of [...all].sort((a, b) => Number(on.has(a.name)) - Number(on.has(b.name)))) {
    if (!inside(X(i.x), Y(i.y))) continue;
    const here = on.has(i.name), blue = here && i.name !== home && !r.trip.stops.includes(i.name);
    svg.append(make("circle", { cx: X(i.x), cy: Y(i.y), r: (here ? 9 : 5) * k, class: blue ? "isle ticket" : here ? "isle on" : "isle" }));
    const x = X(i.x), room = short(i.name).length * 4 * k;
    if (here || (x - room > x0 && x + room < x1 && Y(i.y) + 24 * k < y1)) svg.append(make("text", { x, y: Y(i.y) + (here ? 29 : 21) * k, class: here ? "on" : "", style: `font-size:${((here ? 19 : 14) * k).toFixed(1)}px`, "stroke-width": 4 * k }, short(i.name)));
  }
  return svg;
}
