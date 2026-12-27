// Barnacle for Business: the card on the Costs tab with everything that brings in less than it costs, and an Ignore for each.
import { thing } from "./biz-art";
import { byKind, cardWith, check, hint, link, poe, price, row, small } from "./biz-look";
import { allLosses, type Loss, type LossKind } from "./biz-loss";
import { patch, render, say, shoppeById } from "./biz-state";
import type { Shoppe } from "./biz-types";
import { headRow, num, quiet, table, td } from "./history-look";
import { el } from "./util";

const GROUPS: [LossKind, string][] = [["dock", "What you sell on the dock"], ["order", "One order"], ["use", "Use/cost, for each one"], ["labor", "Labor you charge, an hour"]];
const MOST = 8;
let every = false, showIgnored = false;
const nameOf = (l: Loss) => (l.kind === "labor" ? `${l.item.charAt(0).toUpperCase()}${l.item.slice(1)} labor` : l.item);

function ignoreBox(s: Shoppe, l: Loss, word = ""): HTMLElement {
  const { input, box } = check(word, !!s.atLoss?.includes(l.key)), name = nameOf(l);
  input.setAttribute("aria-label", `Ignore the loss on ${name}${l.kind === "use" ? "'s Use/cost" : ""}`);
  input.dataset.k = `loss:${word}:${l.key}`;
  input.addEventListener("change", () => {
    const was = shoppeById(s.id)?.atLoss ?? [], next = was.filter((x) => x !== l.key);
    void patch(s, { atLoss: input.checked ? [...next, l.key] : next }).then(() => say(input.checked ? `${name} is ignored: no more warnings about it.` : `${name} counts again.`, () => void patch(s, { atLoss: was })));
  });
  return box;
}

/** Nothing when there's no loss and none is ignored. */
export function lossCard(s: Shoppe): HTMLElement[] {
  const all = allLosses(s), at = (l: Loss) => GROUPS.findIndex(([k]) => k === l.kind), sorted = all.sort((a, b) => at(a) - at(b) || b.costs - b.gets - (a.costs - a.gets));
  const mine = sorted.filter((l) => !s.atLoss?.includes(l.key)), off = sorted.filter((l) => s.atLoss?.includes(l.key)), shown = every ? mine : mine.slice(0, MOST);
  if (!all.length) return [];
  const rows = (list: Loss[], word = "") => byKind(list, (l) => GROUPS[at(l)][1], 5, (l) => el("tr", {}, td(l.kind === "labor" ? nameOf(l) : thing(l.item)), td(l.kind === "order" ? poe(l.gets) : price(l.gets), "num"), td(l.kind === "order" ? poe(l.costs) : price(l.costs), "num"), td(price(l.costs - l.gets), "num lost"), td(ignoreBox(s, l, word), "ignore")));
  const top = () => { const h = headRow("What", "#You get", "#Costs you", "#You lose", "Ignore"); h.querySelector("th:last-child")!.className = "ignore"; return h; };
  const kinds = new Set(mine.map((l) => l.kind));
  return [cardWith("Less than it costs you", mine.length > MOST ? small(every ? "Show fewer" : `Show all ${num(mine.length)}`, () => { every = !every; render(); }, "every-loss") : quiet(""),
    ...(mine.length ? [table(top(), rows(shown)), hint([
      kinds.has("dock") || kinds.has("use") ? "Change these in the game under Manage prices, then paste the prices here again." : "",
      kinds.has("order") ? "An order's price goes up with your Use/cost, the labor you charge, or its price adjustment on the Products tab." : "",
      kinds.has("labor") ? "What you charge for labor is on Wages and Charged rates." : "",
      "If it's on purpose, tick Ignore.",
    ].filter(Boolean).join(" "))] : [hint("Nothing else brings in less than it costs.")]),
    ...(off.length ? [row(link(showIgnored ? "Hide what's ignored" : `Show ${off.length} ignored`, () => { showIgnored = !showIgnored; render(); }, "ignored-losses")), ...(showIgnored ? [table(top(), rows(off))] : [])] : []))];
}
