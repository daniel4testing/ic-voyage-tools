// Barnacle for Business: your prices beside those of the other shoppes on the island. The short version is on a shoppe's
// Overview, and all of it on its Prices tab. The numbers come from the ocean's public market list (biz-market.ts).
import { talk, thing } from "./biz-art";
import { card, cardWith, check, head, hint, link, poe, price, row, small } from "./biz-look";
import { MOST_COUNTED, compare, freshMarket, marketAt, marketFailed, type Compared, type Match, type Offer } from "./biz-market";
import { SAYINGS } from "./biz-sayings";
import { costs, needRecords, open, patch, render, say, shoppeById, shoppes, state } from "./biz-state";
import type { Shoppe } from "./biz-types";
import { clock, day, headRow, num, plural, quiet, table, td } from "./history-look";
import { shortIsland } from "./islands";
import { el } from "./util";

const SHORT = 5;
type Side = "sell" | "buy";
const when = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? `today, ${clock(t)}` : `${day(t)}, ${clock(t)}`);
const amount = (n: number) => (n >= MOST_COUNTED ? "over 1,000" : num(n));

/** The list for a shoppe's island with its own prices in it. A text: why there's nothing to compare. */
function look(s: Shoppe): { at: number; c: Compared } | string {
  if (!s.island) return "Barnacle doesn't know which island this is on, so it can't compare your prices with the others there.";
  const m = marketAt(s.ocean, s.island);
  if (!m) return marketFailed(s.ocean) ? "Couldn't read the game's public market list. Barnacle tries again in an hour." : "Reading the game's public market list…";
  if (!m.offers.length) return `The game's market list has nothing for ${shortIsland(s.island)}. Check the island in Settings.`;
  const c = compare(s, m.offers, m.at, shoppes());
  if (!c.listed && !c.sells.length && !c.buys.length && !c.out.length && !s.uncompared?.length) return `${s.name} isn't on the market list for ${shortIsland(s.island)}. If it does sell or buy something there, check its name and island in Settings.`;
  return { at: m.at, c };
}
/** What helps when there's nothing to compare. */
const way = (s: Shoppe) => (s.island && !marketAt(s.ocean, s.island) ? (marketFailed(s.ocean) ? [row(again(s))] : []) : [row(small("Open Settings", () => { state.tab = "settings"; open("shoppe:edit"); }, "prices-island"))]);
function again(s: Shoppe): HTMLButtonElement {
  const b = small("Check again", () => {
    b.disabled = true;
    void freshMarket(s.ocean, true).then((news) => {
      if (!state.form) render();
      say(news === "new" ? "The prices are up to date." : news === "failed" ? "Couldn't read the game's market list. Try again in a while." : "It was read less than five minutes ago. Try again in a bit.");
    });
  }, "market");
  return b;
}

const who = (o: Offer, side: Side, at = "") => el("small", { className: "isl quiet", textContent: `${at}${o.store} · ${side === "sell" ? `has ${amount(o.sellQty)}` : `wants ${amount(o.buyQty)}`}` });
const rival = (m: Match, side: Side) => (m.best ? el("td", { className: "num rival" }, poe(m.best[side]), who(m.best, side)) : td(quiet("Nobody else"), "num"));
const gap = (m: Match, side: Side) => (!m.best ? td(quiet("–"), "num") : m.gap > 0 ? td(poe(m.gap), "num lost") : td(m.gap === 0 ? "Same price" : side === "sell" ? "You're cheapest" : "You pay the most", "num won"));

// ---------- On the Overview ----------

/** Up to two cards. `block` makes one, with the way to the Prices tab in its corner. */
export function priceCards(s: Shoppe, block: (title: string, ...body: Node[]) => HTMLElement): HTMLElement[] {
  const got = look(s);
  if (typeof got === "string") return [block("Prices on your island", hint(got), ...way(s))];
  const { c, at } = got, from = hint(`${shortIsland(s.island)}, from the game's public market list. Read ${when(at)}.`);
  const part = (title: string, side: Side, list: Match[], top: HTMLElement) => {
    const worse = list.filter((m) => m.gap > 0);
    return worse.length ? [block(title, table(top, worse.slice(0, SHORT).map((m) => el("tr", {}, td(thing(m.item), "wrap"), td(poe(m.mine), "num"), rival(m, side), gap(m, side)))), ...(worse.length > SHORT ? [hint(`And ${worse.length - SHORT} more.`)] : []), from.cloneNode(true))] : [];
  };
  const cards = [...part("Others sell cheaper", "sell", c.sells, headRow("What", "#You", "#Cheapest", "#Gap")), ...part("Others pay more", "buy", c.buys, headRow("What", "#You", "#Pays most", "#Gap"))];
  if (cards.length) return cards;
  const n = c.sells.length, b = c.buys.length;
  return [block("Prices on your island", hint(n || b ? `${[...(n ? [`Nobody on ${shortIsland(s.island)} sells cheaper than you`] : []), ...(b ? [`${n ? "nobody" : `Nobody on ${shortIsland(s.island)}`} pays more for what you buy`] : [])].join(", and ")}.` : "You have nothing for sale and aren't buying anything right now."), from)];
}

// ---------- The Prices tab ----------

const every: Record<Side, boolean> = { sell: false, buy: false };
let showSkipped = false;
/** Ticked: this isn't compared. Restock has an Ignore of its own. */
function skipBox(s: Shoppe, item: string, word = ""): HTMLElement {
  const { input, box } = check(word, !!s.uncompared?.includes(item));
  input.setAttribute("aria-label", `Don't compare ${item}`);
  input.dataset.k = `skip:${word}:${item}`;
  input.addEventListener("change", () => {
    const was = shoppeById(s.id)?.uncompared ?? [], next = was.filter((x) => x !== item);
    void patch(s, { uncompared: input.checked ? [...next, item] : next }).then(() => say(input.checked ? `${item} isn't compared any more.` : `${item} is compared again.`, () => void patch(s, { uncompared: was })));
  });
  return box;
}

export function pricesTab(s: Shoppe): Node[] {
  needRecords();
  const got = look(s), top = (at: number | null) => head("Prices", at === null ? "" : `Other shoppes on ${shortIsland(s.island)}. Read ${when(at)}`, ...(at === null ? [] : [again(s)]));
  if (typeof got === "string") return [top(null), el("section", { className: "hp empty" }, talk("calm", SAYINGS.pricesNone), el("p", { textContent: got }), ...way(s))];
  const { c, at } = got, under = c.sells.filter((m) => m.gap > 0).length, said = under ? SAYINGS.pricesUnder : c.sells.length ? SAYINGS.pricesBest : { mood: "calm" as const, words: SAYINGS.pricesNone };
  const out: Node[] = [top(at), talk(said.mood, said.words, quiet(c.sells.length ? `${under ? `${num(under)} of the ${plural(c.sells.length, "thing", "things")} you sell` : "Nothing you sell"} ${under === 1 || !under ? "is" : "are"} cheaper somewhere else on ${shortIsland(s.island)}.` : "You have nothing for sale right now."))];
  if (!c.listed) out.push(hint(`${s.name} isn't on the market list for ${shortIsland(s.island)}, so these are the prices you copied from the game. If it sells or buys there now, check its name and island in Settings.`, "warn"));

  // What it costs you, so nobody follows a rival into a loss
  const cost = new Map(costs(s).filter((x) => !x.missing.length && !x.from).map((x) => [x.recipe.item.toLowerCase(), x.each])), costOf = (m: Match) => cost.get(m.item.toLowerCase()) ?? null, some = [...c.sells, ...c.out].some((m) => costOf(m) !== null);
  const loss = (m: Match) => { const x = costOf(m); return x !== null && m.gap > 0 && m.best!.sell < x; };
  const rows = (list: Match[], side: Side, gone: Match[] = []) => [...list.map((m) => ({ m, none: false })), ...gone.map((m) => ({ m, none: true }))].map(({ m, none }) => el("tr", {}, el("td", { className: "wrap" }, thing(m.item, none ? `${m.item} (none for sale)` : m.item)), td(poe(m.mine), "num"), rival(m, side), gap(m, side),
    ...(side === "sell" && some ? [td(costOf(m) === null ? quiet("–") : price(costOf(m)!), loss(m) ? "num lost" : "num")] : []), td(skipBox(s, m.item), "ignore")));
  const part = (title: string, side: Side, list: Match[], gone: Match[], names: string[], none: string, ...more: Node[]) => {
    const near = list.filter((m) => m.gap >= 0), all = every[side], shown = all ? list : near, hidden = list.length + gone.length - near.length, h = headRow(...names, "Ignore");
    h.querySelector("th:last-child")!.className = "ignore";
    const body = shown.length || (all && gone.length) ? [table(h, rows(shown, side, all ? gone : [])), ...more] : [hint(none)];
    return hidden ? cardWith(title, small(all ? "Only what's worth a look" : `Show all ${list.length + gone.length}`, () => { every[side] = !every[side]; render(); }, `every:${side}`), ...body) : card(title, ...body);
  };
  if (c.sells.length + c.out.length) out.push(part("What you sell", "sell", c.sells, c.out, ["What", "#You", "#Cheapest", "#Gap", ...(some ? ["#Costs you"] : [])], "Nobody sells any of it for the same or less.", ...(c.sells.some(loss) ? [hint("Costs you is red where going that low would lose you PoE on every one.")] : [])));
  if (c.buys.length) out.push(part("What you buy", "buy", c.buys, [], ["What", "#You pay", "#Pays most", "#Gap"], "Nobody pays the same or more for any of it."));
  const skipped = s.uncompared ?? [];
  if (skipped.length) out.push(row(link(showSkipped ? "Hide what's ignored" : `Show ${skipped.length} ignored`, () => { showSkipped = !showSkipped; render(); }, "skipped")), ...(showSkipped ? [table(null, skipped.map((item) => el("tr", {}, td(thing(item)), td(skipBox(s, item, "Ignore")))))] : []));
  out.push(hint("Only shoppes that have it for sale, or still want it, count. Your own shoppes on the island don't. Tick Ignore for what you'd rather keep than sell. Barnacle never changes a price: that stays with you."));
  return out;
}
