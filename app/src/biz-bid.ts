// Barnacle for Business: what a bid ticket would really cost, before you place it in the game, next to what the same thing
// costs on the dock. The fee is the game's (YPPedia, Market bidding): 5% of the cost, plus 5% of the price of one or 10 PoE,
// whichever is more, rounded up.
import { cardWith, field, hint, line, link, number, numberOf, poe, price, row, text, two } from "./biz-look";
import { freshMarket, marketAt } from "./biz-market";
import { namesOf } from "./biz-names";
import { ITEMS } from "./biz-tree";
import { open, shoppes } from "./biz-state";
import type { Shoppe } from "./biz-types";
import { num, quiet } from "./history-look";
import { shortIsland } from "./islands";
import { suggest } from "./suggest";
import { findItem, spelled } from "./biz-hand";
import { el } from "./util";

export interface Bid { cost: number; fee: number; total: number; /** With the fee in it. */ each: number }
/** In twentieths, so it's whole numbers all the way. */
export function bidFor(units: number, bid: number): Bid {
  const cost = units * bid, fee = Math.ceil((cost + Math.max(bid, 200)) / 20);
  return { cost, fee, total: cost + fee, each: (cost + fee) / units };
}

/** The cheapest one selling it on the shoppe's island now, by the game's public list. Your own shoppes don't count. */
function cheapestAt(s: Shoppe, item: string): { store: string; sell: number; qty: number } | null {
  const own = new Set(shoppes().flatMap((x) => namesOf(x, shoppes())).map((n) => n.trim().toLowerCase())), low = item.toLowerCase();
  const o = (s.island ? marketAt(s.ocean, s.island)?.offers ?? [] : []).filter((x) => x.item.toLowerCase() === low && x.sell > 0 && x.sellQty > 0 && !own.has(x.store.toLowerCase())).sort((a, b) => a.sell - b.sell || b.sellQty - a.sellQty)[0];
  return o ? { store: o.store, sell: o.sell, qty: o.sellQty } : null;
}

let last = { item: "", bid: "", units: "" };
export function bidCard(s: Shoppe): HTMLElement {
  const item = text(last.item, "What", 40), bid = number(null, "Your bid for one"), units = number(null, "How many"), out = el("div", { className: "bid-out" });
  bid.value = last.bid; units.value = last.units;
  out.setAttribute("aria-live", "polite");
  const draw = () => {
    last = { item: item.value, bid: bid.value, units: units.value };
    const b = numberOf(bid), n = numberOf(units), what = spelled(item.value), known = ITEMS.includes(what);
    if (b === undefined || n === undefined) { out.replaceChildren(hint("Use whole numbers.", "warn")); return; }
    if (!b || !n) { out.replaceChildren(hint("Fill in your bid and how many, and see what one really costs you.")); return; }
    const t = bidFor(n, b), body: HTMLElement[] = [
      line("The goods", poe(t.cost)), line("The game's fee", poe(t.fee)), line("You pay", el("b", { textContent: poe(t.total) })),
      line(el("b", { textContent: "Each one costs you" }), el("b", { className: "kb", textContent: price(t.each) }))];
    const beside = (name: string, small: string, dock: number) => { const less = dock - t.each, same = Math.abs(less) < 0.05;
      return line(two(name, small), el("span", {}, `${poe(dock)}, `, el("b", { className: same ? "quiet" : less > 0 ? "won" : "lost", textContent: same ? "the same" : `the ticket is ${price(Math.abs(less))} ${less > 0 ? "cheaper" : "dearer"}` }))); };
    if (known) {
      const mine = s.stock.find((l) => l.item === what)?.buy ?? null, other = cheapestAt(s, what);
      if (mine !== null) body.push(beside("What you offer on the dock", "Your buying price, without a fee", mine));
      if (other) body.push(beside("Cheapest for sale on the island", `${other.store} · has ${other.qty > 1000 ? "over 1,000" : num(other.qty)}`, other.sell));
      if (mine === null && !other) body.push(hint(`Barnacle knows no dock price for ${what}${s.island ? ` on ${shortIsland(s.island)}` : ""} to compare it with.`));
    } else if (what) body.push(hint("Pick the material from the list to compare it with the dock."));
    out.replaceChildren(...body);
  };
  for (const i of [item, bid, units]) i.addEventListener("input", draw);
  draw();
  if (s.island) void freshMarket(s.ocean).then((news) => { if (news === "new" && out.isConnected) draw(); });
  const c = cardWith("What a bid ticket costs", quiet(""), el("div", { className: "bz-fields" }, field("What", suggest(item, findItem, (v) => { item.value = v; draw(); })), field("Your bid for one", bid), field("How many", units)), out,
    hint("The fee is 5% of the goods, plus 10 PoE, or plus 5% of your bid for one when that's more. So one big ticket costs less than several small ones, but several small ones fill faster. You don't get the fee back if you cancel. The price to bid is on Market Bidding in the game."), row(link("Close", () => open(null), "bid:close")));
  c.addEventListener("keydown", (e) => { if (e.key === "Escape") open(null); });
  return c;
}
