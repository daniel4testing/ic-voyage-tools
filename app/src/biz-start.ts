// The first time in Barnacle for Business (2.0): a short list that ticks itself off, like the one in the main window.
import { goals, open, render, shoppes, staff, state } from "./biz-state";
import { openMine } from "./biz-mine";
import { LABORS, type Shoppe } from "./biz-types";
import { cardWith, link, small } from "./biz-look";
import { quiet } from "./history-look";
import { phoneSettings } from "./phone-data";
import { openPhone } from "./biz-phone-page";
import { qhelp } from "./window-help";
import { go } from "./biz-shoppe-page";
import { el } from "./util";

const HIDDEN = "ivt_seen_business";
interface Step { done: boolean; what: string; how: string; help: string; word: string; go: () => void; optional?: true }

/** Done once for one shoppe is enough: after that you know the way. */
function steps(): Step[] {
  const all = shoppes(), first = (is: (s: Shoppe) => boolean) => all.find((s) => !is(s)) ?? all[0];
  const set = (s: Shoppe) => s.rentDue !== null && LABORS.every((l) => s.wages[l] !== null), at = (is: (s: Shoppe) => boolean, tab: Parameters<typeof go>[1], then?: () => void) => () => { go(first(is).id, tab); then?.(); };
  return [
    { done: all.length > 0, what: "Add your shoppes", how: "Barnacle finds the ones you own or manage on your public pirate page.", help: "shoppes#adding-a-shoppe", word: "Add my shoppes", go: openMine },
    { done: all.some(set), what: "Set the rent day and the wages", how: "For rent reminders, and to work out what things cost you.", help: "shoppes#inside-a-shoppe", word: "Set them", go: at(set, "overview", () => open("shoppe:edit")) },
    { done: all.some((s) => s.stock.length > 0), what: "Paste the prices from the game", how: "Open the shoppe's prices page, double-click its tab, then press Ctrl+V here.", help: "shoppe-stock#pasting-prices-and-stock", word: "Show me", go: at((s) => s.stock.length > 0, "restock") },
    { done: all.some((s) => s.ordersAt !== null), what: "Let Barnacle read the orders", how: "Switch on Watch the game, above, then open Manage Orders in the game.", help: "shoppe-orders#watching-the-game", word: "Watch the game", go: () => { const w = document.getElementById("watch")!; if (w.getAttribute("aria-pressed") !== "true") w.click(); } },
    { done: staff().length > 0, what: "Add your staff", how: "By hand, or open the Staff page in the game while Barnacle watches.", help: "shoppe-staff", word: "Add staff", go: () => { state.page = "staff"; state.shoppe = null; open("staff:new"); } },
    { done: all.some((s) => s.recordsAt !== null), optional: true, what: "See what you earn (optional)", how: "Copy the Building Records in the game and paste them here.", help: "shoppe-ledger", word: "Show me", go: at((s) => s.recordsAt !== null, "ledger") },
    { done: goals().length > 0, optional: true, what: "Set a goal (optional)", how: "Stock up for a blockade or save for an upgrade, and see how far you are.", help: "shoppe-goals", word: "Show me", go: () => { state.page = "goals"; state.shoppe = null; open("goal:new"); } },
    { done: state.links.size > 0, optional: true, what: "Run it together (optional)", how: "Invite your managers, and you all see the same numbers.", help: "shoppe-sharing", word: "Show me", go: at((s) => state.links.has(s.id), "sharing") },
    { done: phoneSettings().on, optional: true, what: "Get it on your phone (optional)", how: "Rent, badges and labor, even with your PC off.", help: "shoppe-phone", word: "Look", go: () => { openPhone(); state.page = "phone"; state.shoppe = null; state.form = null; render(); } },
  ];
}

let asked = false; // brought back from the bottom of the window: shows even with everything done
export function startCard(): HTMLElement[] {
  const list = steps(), must = list.filter((s) => !s.optional);
  if (!asked && (localStorage.getItem(HIDDEN) === "1" || must.every((s) => s.done))) return [];
  const next = list.find((s) => !s.done);
  return [cardWith("Getting started", quiet(`${must.filter((s) => s.done).length} of ${must.length} done`), el("ol", { className: "bz-start" }, ...list.map((s, i) => el("li", { className: s.done ? "done" : s === next ? "next" : "" },
    el("span", { className: "tick", textContent: s.done ? "✓" : "○", ariaLabel: s.done ? "Done" : "Not done yet" }), el("div", {}, el("b", {}, s.what), qhelp(s.help, s.what.toLowerCase()), ...(s.done ? [] : [el("small", { className: "isl quiet", textContent: s.how })])),
    ...(s.done || (!list[0].done && i > 0 && !s.optional) ? [] : [small(s.word, s.go, `start:${i}`)])))),
    link("Hide this", () => { asked = false; localStorage.setItem(HIDDEN, "1"); render(); }, "start-hide"))];
}
/** "Getting started", at the bottom of the window. */
export function startAgain() { asked = true; localStorage.removeItem(HIDDEN); go(null); }
