// Barnacle for Business: the card on the Costs tab that offers the price of your last bid ticket. The records don't say
// whether that's how you usually get it, so you pick what the material counts at. It asks once for each new ticket, and
// only when its price isn't the one that counts already.
import { thing } from "./biz-art";
import { cardWith, hint, link, main, poe, price, row, small } from "./biz-look";
import { render, say, setUsual, setWay, tickets, usual } from "./biz-state";
import type { Ticket } from "./biz-tickets";
import { paidFor, type Source } from "./biz-tree";
import type { Shoppe } from "./biz-types";
import { day, num, quiet } from "./history-look";
import { shortIsland } from "./islands";
import { el, load, save } from "./util";

const SEEN = "ivt_ticket_prices", MOST = 5;
let every = false;
const seen = () => load<Record<string, number>>(SEEN, {}), keyOf = (s: Shoppe, item: string) => `${s.id}|${item}`;
/** Looks the same on screen. */
const same = (a: number, b: number | null) => b !== null && price(a) === price(b);
/** With a cent more than the screen shows: thousands of them add up. */
const cents = (v: number) => Math.round(v * 100) / 100;
const now = (s: Shoppe, item: string) => paidFor(s.stock.find((l) => l.item === item), usual(item, s), tickets(item, s));

/** The last ticket for a material, when it cost something else than what the material counts at. */
export function otherPrice(s: Shoppe, item: string): Ticket | null {
  const t = tickets(item, s)?.newest;
  return t && !same(t.each, now(s, item).price) ? t : null;
}
/** Counts at what this ticket cost from now on. */
export function useTicket(s: Shoppe, item: string, t: Ticket) {
  pick(s, item, t, () => setUsual(item, s, { way: "bid", qty: null, price: cents(t.each) }), `${item} counts at ${price(t.each)} from now on.`);
}
function pick(s: Shoppe, item: string, t: Ticket, go: () => Promise<void>, words: string) {
  const was: Source | null = usual(item, s), before = seen();
  save(SEEN, { ...before, [keyOf(s, item)]: t.at });
  void go().then(() => { render(); say(words, () => { save(SEEN, before); void setUsual(item, s, was).then(render); }); });
}

const BECAUSE = { own: "your own price", plunder: "plundered", bid: "the average of your tickets", buy: "what this shoppe buys it for", use: "its Use/cost price" };
/** `items`: the materials of this shoppe. Nothing when there's nothing to ask. */
export function ticketCard(s: Shoppe, items: string[]): HTMLElement[] {
  const had = seen(), ask = items.flatMap((item) => {
    const own = usual(item, s), t = otherPrice(s, item);
    // You already said it counts at the average of your tickets, and this one is in there
    return t && !(own?.way === "bid" && own.price === null && tickets(item, s)?.bid) && (had[keyOf(s, item)] ?? 0) < t.at ? [{ item, t }] : [];
  }).sort((a, b) => b.t.at - a.t.at);
  if (!ask.length) return [];
  const body = (every ? ask : ask.slice(0, MOST)).map(({ item, t }) => {
    const is = now(s, item), all = tickets(item, s)!, average = all.bid && all.bid.paid / all.bid.qty, dock = s.stock.find((l) => l.item === item)?.buy ?? null;
    return el("div", { className: "bz-ask" }, thing(item),
      hint(`Your last ticket: ${num(t.units)} at ${poe(t.bid)}${t.island ? ` on ${shortIsland(t.island)}` : ""}, ${day(t.at)}. That's ${price(t.each)} each with the fee. ${is.price === null || !is.from ? "It has no price yet." : `It counts at ${price(is.price)} now, ${BECAUSE[is.from]}.`}`),
      row(main(`Use ${price(t.each)}`, () => useTicket(s, item, t), `ticket:${item}`),
        ...(average && !same(average, t.each) && !same(average, is.price) ? [small(`Average of your tickets, ${price(average)}`, () => pick(s, item, t, () => setWay(s, item, "bid").then(() => (usual(item, s)?.price == null ? undefined : setUsual(item, s, { way: "bid", qty: null, price: null }))), `${item} counts at the average of your tickets.`), `average:${item}`)] : []),
        ...(dock !== null && !same(dock, t.each) && !same(dock, is.price) ? [small(`Dock price, ${price(dock)}`, () => pick(s, item, t, () => setUsual(item, s, { way: "dock", qty: null, price: null }), `${item} counts at what the shoppe buys it for.`), `dock:${item}`)] : []),
        link(is.price === null ? "Not now" : `Keep ${price(is.price)}`, () => pick(s, item, t, async () => undefined, is.price === null ? `${item} stays without a price.` : `${item} still counts at ${price(is.price)}.`), `keep:${item}`)));
  });
  return [cardWith("Prices from your bid tickets", ask.length > 1 ? link("Keep all as they are", () => { save(SEEN, { ...seen(), ...Object.fromEntries(ask.map(({ item, t }) => [keyOf(s, item), t.at])) }); render(); say("Nothing changed. Barnacle asks again after a new ticket.", () => { save(SEEN, had); render(); }); }, "keep-all") : quiet(""), ...body,
    ...(ask.length > MOST ? [row(link(every ? "Show fewer" : `Show ${ask.length - MOST} more`, () => { every = !every; render(); }, "more-tickets"))] : []))];
}
