// Barnacle for Business: the switch for doubloons, on Costs and Recipes, and how many of them something takes, in words.
import { deliveryOf, doubloonsOf, hasDoubloons, inWords, listed, setDoubloons, setOwn } from "./biz-doubloons";
import { card, check, field, hint, number, numberOf, poe, price, priceOf, row } from "./biz-look";
import { render, say, state } from "./biz-state";
import type { Doubs } from "./biz-tree";
import { quiet, num } from "./history-look";
import { el } from "./util";

export const howMany = (d: Pick<Doubs, "qty" | "more">) => `${inWords(d)} ${d.qty === 1 && !d.more ? "doubloon" : "doubloons"}`;
/** For a table: how many an order takes, and what those cost. */
export const doubloonCell = (d: Doubs, makes: number) => {
  const about = [...(makes > 1 && d.qty ? [`for ${num(makes)}`] : []), ...(d.poe ? [`${poe(d.poe)} PoE`] : [])].join(", ");
  return el("td", { className: "num" }, d.qty === 0 ? quiet("None") : d.qty === null ? quiet("?") : inWords(d), ...(about ? [el("small", { className: "isl quiet", textContent: about })] : []));
};

/** Counting doubloons or not, and what one costs you. `item`: also how many that takes, to put right. */
export function doubloonCard(item: string | null = null): HTMLElement[] {
  const ocean = state.ocean;
  if (!hasDoubloons(ocean)) return [];
  const now = doubloonsOf(ocean), where = `${ocean.charAt(0).toUpperCase()}${ocean.slice(1)}`, tick = check("Count doubloons", now.on);
  tick.input.dataset.k = "doubloons";
  tick.input.addEventListener("change", () => { setDoubloons(ocean, { on: tick.input.checked }); render(); });
  if (!now.on) return [card("Doubloons", row(tick.box), hint("Some orders take doubloons to deliver, like paints, ships, swords and clothes. Tick this to see how many, and what things cost with them."))];
  const each = number(now.price, "What one doubloon costs you, in PoE");
  each.dataset.k = "doubloon-price";
  each.addEventListener("change", () => { const v = priceOf(each); if (v === undefined) { say("Use a number for the price, like 1,200."); each.value = String(now.price ?? ""); return; } setDoubloons(ocean, { price: v }); render(); });
  const fields = [field("PoE for one doubloon", each)];
  if (item) {
    const d = deliveryOf(item, ocean), list = listed(item, ocean), i = number(d.own ? d.qty : null, `Doubloons for one order of ${item}`, list.qty === null ? "" : String(list.qty));
    i.dataset.k = "doubloon-count";
    i.addEventListener("change", () => { const v = numberOf(i); if (v === undefined) { say("Use a whole number of doubloons, like 3."); i.value = d.own ? String(d.qty) : ""; return; } setOwn(item, ocean, v); render(); });
    fields.push(field("Doubloons for one order", i));
  }
  const d = item ? deliveryOf(item, ocean) : null;
  return [card("Doubloons", row(tick.box), el("div", { className: "bz-fields" }, ...fields),
    ...(now.price === null ? [hint("Type what you pay for a doubloon at the exchange, and Barnacle adds them to the prices.", "warn")] : []),
    ...(d && d.qty === null ? [hint("The game's wiki doesn't say how many this takes. Type it here if you know.", "warn")] : d?.more ? [hint("Black, gold and purple usually take more doubloons, and the wiki doesn't say how many. Type the number you see in the game.", "warn")] : []),
    hint(`${now.price === null ? "" : `This counts for everything on ${where}, at ${price(now.price)} PoE each. `}Whoever delivers an order pays its doubloons.${item ? "" : " If a number is wrong, open the recipe to change it."}`))];
}
