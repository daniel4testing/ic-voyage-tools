// The Supply run's first step: what each shoppe has, what you want there, and so what to get. And what you want to make.
import { goods } from "./biz-art";
import { colored } from "./biz-colors";
import { findItem, spelled } from "./biz-hand";
import { card, field, form, hint, link, main, number, numberOf, pick, poe, price, row, small, text } from "./biz-look";
import { go } from "./biz-shoppe-page";
import { open, render, say, state } from "./biz-state";
import type { Line, Result } from "./biz-supply";
import { canMake, type Making, type Need, type ShoppeNeeds } from "./biz-supply-need";
import { eachNeeds, setWish } from "./biz-supply-state";
import { isOpen, recipeOf } from "./biz-tree";
import { num, plural, quiet, table, td } from "./history-look";
import { suggest } from "./suggest";
import { el } from "./util";
import { qhelp } from "./window-help";

const HELP = "shoppe-supply#what-you-need", MANY = 4;
/** Shoppes whose goods that aren't low yet all show. */
const every = new Set<string>();
const B = (t: string, cls = "") => el("b", { textContent: t, className: cls });
const low = (item: string) => item.charAt(0).toLowerCase() + item.slice(1);
const list = (w: string[]) => (w.length < 2 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`);
const sub = (t: string) => el("small", { className: "isl quiet", textContent: t });
/** Draws again once the next box, or what was clicked, had its turn. */
const soon = () => void setTimeout(() => { if (!state.form) render(); }, 150);

/** What one costs the way the plan gets it: made, with what it's made of. Null: some of it has no price. */
function each(r: Result, item: string): number | null {
  const l = r.lines.find((x) => x.item === item), p = l?.plan, got = (x: Line) => (x.plan.way === "dock" ? x.plan.buys.reduce((n, b) => n + b.qty, 0) : x.qty);
  if (!l || !p || p.way === "none" || p.cost === null || !got(l)) return null;
  if (p.way !== "make") return p.cost / got(l);
  const recipe = recipeOf(item)!, orders = Math.ceil(l.qty / recipe.makes);
  let sum = p.cost;
  for (const [m, n] of recipe.materials) { const x = r.lines.find((y) => y.item === m), one = x ? each(r, m) : 0; if (one === null) return null; sum += one * n * orders; } // not on the list: it's in the hold
  return sum / l.qty;
}
/** What's there in green, what's missing in yellow stripes. */
function bar(x: Need): HTMLElement {
  const a = el("i"), b = el("u"), pc = Math.min(100, (x.have / x.want) * 100);
  a.style.width = `${pc}%`; b.style.width = `${100 - pc}%`;
  return el("div", { className: "need-bar", role: "img", ariaLabel: `${num(x.have)} of ${num(x.want)}` }, a, b);
}
function amount(value: number, label: string, key: string, done: (n: number) => void): HTMLInputElement {
  const i = number(value, label);
  i.dataset.k = key;
  i.addEventListener("change", () => { const n = numberOf(i); if (n === undefined) { i.value = String(value); say("Use a whole number."); return; } done(n ?? 0); soon(); });
  return i;
}
const cross = (label: string, key: string, go: () => void) => { const b = small("×", go, key); b.classList.add("need-x"); b.ariaLabel = label; b.title = label; return b; };

function needRow(x: Need, n: ShoppeNeeds, home: string, r: Result | null): HTMLElement {
  const s = n.shoppe, l = r?.lines.find((y) => y.item === x.item), one = r ? each(r, x.item) : null, makes = l?.plan.way === "make" ? l.plan.shoppe : null;
  const notes = [x.uses.length ? (x.used > x.want ? `${list(x.uses)} ${x.uses.length > 1 ? "need" : "needs"} ${num(x.used)}` : `${num(x.used)} for ${low(list(x.uses))}`) : "", x.why, x.get && makes ? `${makes} makes it, from ${list(recipeOf(x.item)!.materials.map(([m, q]) => `${num(q * Math.ceil(l!.qty / recipeOf(x.item)!.makes))} ${low(m)}`))}` : "", x.covered && x.get ? `${num(x.covered)} more from what you're making` : ""].filter(Boolean);
  const box = amount(x.want, `How many ${low(x.item)} you want at ${s.name}`, `supply:want:${s.id}:${x.item}`, (v) => { setWish("want", home, s.id, x.item, v === x.usual && x.usual ? null : v); });
  const back = x.mine && x.usual ? [link(`Back to ${num(x.usual)}`, () => { setWish("want", home, s.id, x.item, null); render(); }, `supply:usual:${s.id}:${x.item}`)] : [];
  const out = cross(`Leave ${low(x.item)} out`, `supply:out:${s.id}:${x.item}`, () => { const undo = setWish("want", home, s.id, x.item, x.usual ? 0 : null); render(); say(`${x.item} is off the list.`, () => { undo(); render(); }); });
  return el("tr", {}, el("td", { className: "wrap" }, el("span", { className: "thing" }, goods(x.item), el("span", {}, B(x.item), ...notes.map(sub)))), td(num(x.have), "num have"), td(bar(x), "bar-at"), el("td", { className: "num want" }, box, ...back),
    td(x.get ? B(num(x.get), "get") : el("span", { className: "won", textContent: x.covered ? "You make it" : "Enough" }), "num"), el("td", { className: "num" }, ...(!x.get ? [] : one === null ? [quiet("No price")] : [poe(one * x.get), sub(`${price(one)} each`)])), td(out, "num x-at"));
}
function needTable(n: ShoppeNeeds, home: string, r: Result | null): HTMLElement {
  const head = el("thead", {}, el("tr", {}, ...["What", "#You have", "", "#You want", "#So get", "#About, PoE", ""].map((t, i) => el("th", { className: t.startsWith("#") ? "num" : t ? "" : i === 2 ? "bar-at" : "x-at", textContent: t.replace("#", "") }))));
  return table(head, n.rows.map((x) => needRow(x, n, home, r)), "plan need");
}
/** Something you want to make, and if there's enough of what goes in. */
function makeRow(m: Making, n: ShoppeNeeds, home: string): HTMLElement {
  const s = n.shoppe, makes = recipeOf(m.item)!.makes, orders = m.gives / makes;
  const box = amount(m.qty, `How many ${low(m.item)} to make at ${s.name}`, `supply:make:${s.id}:${m.item}`, (v) => { setWish("make", home, s.id, m.item, v || null); });
  const chips = m.materials.map(([item, qty]) => {
    const x = n.rows.find((y) => y.item === item), lack = x ? (x.have >= x.used ? 0 : x.get) : n.out.includes(item) ? null : 0;
    return el("span", { className: `need-chip ${lack === 0 ? "ok" : ""}` }, goods(item), el("span", {}, `${num(qty)} ${low(item)}`, el("small", { textContent: lack === null ? "Left out" : lack ? `Get ${num(lack)}` : x && x.have < x.used && x.covered ? "You make it" : "In the hold" })));
  });
  return el("div", { className: "need-make" }, el("span", { className: "thing" }, goods(m.item), el("span", {}, B(m.item), sub(`${plural(orders, "order", "orders")} of ${num(makes)}${m.gives === m.qty ? "" : `: you get ${num(m.gives)}`}`))), box, el("div", { className: "need-chips" }, ...chips),
    cross(`Don't make ${low(m.item)}`, `supply:unmake:${s.id}:${m.item}`, () => { const undo = setWish("make", home, s.id, m.item, null); render(); say(`${m.item} is off the list.`, () => { undo(); render(); }); }));
}
/** The form under a shoppe: something to make there, or a supply. */
function addForm(n: ShoppeNeeds, home: string, make: boolean): HTMLElement {
  const s = n.shoppe, item = text("", make ? "What to make" : "What to get"), qty = number(null, make ? "How many to make" : "How many you want there"), have = el("p", { className: "hint", hidden: true }), colors = el("div", { className: "bz-fields", hidden: true });
  let picks: HTMLSelectElement[] = [], of = "";
  const find = (t: string) => (make ? findItem(t, (x) => recipeOf(x)?.trade === s.trade) : findItem(t));
  const look = () => { ask(); const x = spelled(item.value), q = s.stock.find((l) => l.item === x)?.have; have.hidden = make || !q; have.textContent = q ? `You have ${num(q)} there already. Say how many you want in all.` : ""; };
  /** Some things come in colors, and each color needs something else. */
  function ask() {
    const name = spelled(item.value), r = make ? recipeOf(name) : undefined, kinds = r && r.trade === s.trade && isOpen(r) ? r.colors ?? [] : [];
    if (of === (kinds.length ? name : "")) return;
    of = kinds.length ? name : "";
    picks = kinds.map((k, i) => pick(kinds.length > 1 ? `${["First", "Second", "Third"][i]} color` : k.kind === "herb" ? "Herb" : "Color", [["", "Pick one"], ...k.of.map((o): [string, string] => [o, `${o.charAt(0).toUpperCase()}${o.slice(1)}`])], ""));
    colors.hidden = !kinds.length;
    colors.replaceChildren(...picks.map((p, i) => field(`${p.ariaLabel}, ${num(kinds[i].qty)} ${kinds[i].kind}`, p)));
  }
  item.placeholder = make ? "Start typing…" : "Nettle…";
  item.addEventListener("input", look);
  const save = () => {
    const typed = spelled(item.value), v = numberOf(qty);
    ask();
    if (picks.some((p) => !p.value)) return picks.length > 1 ? "Pick the colors: what goes in depends on them." : "Pick the color: what goes in depends on it.";
    const name = picks.length ? colored(typed, picks.map((p) => p.value)) : typed, r = recipeOf(name);
    if (!name) return make ? "Say what to make." : "Say what to get.";
    if (make && r && !canMake(name, s)) return `${s.name} can't make ${low(name)}: that's for ${/^[AEIOU]/.test(r.trade) ? "an" : "a"} ${r.trade.toLowerCase()}.`;
    if (!find(typed).includes(typed)) return `I don't know "${typed}". Pick it from the list.`;
    if (!v) return "Say how many, in whole numbers.";
    const undo = setWish(make ? "make" : "want", home, s.id, name, v);
    state.form = null; render();
    say(make ? `${num(v)} ${low(name)} to make: what goes in is on the list.` : `${name} is on the list.`, () => { undo(); render(); });
    return null;
  };
  return form([el("div", { className: "bz-fields" }, field(make ? "I want to make" : "I need", suggest(item, find, look)), field(make ? "How many" : "How many in all", qty)), colors, have], save, () => open(null), "Add it");
}

function shoppeCard(n: ShoppeNeeds, home: string, r: Result | null, when: (t: number) => string): HTMLElement {
  const s = n.shoppe, form = state.form === `supply:make:${s.id}` ? "make" : state.form === `supply:add:${s.id}` ? "add" : null, all = every.has(s.id) || n.full.length <= MANY, full = all ? n.full : n.full.slice(0, MANY - 1);
  const c = card(s.name, ...(n.making.length ? [el("h3", { className: "need-h", textContent: "To make" }), ...n.making.map((m) => makeRow(m, n, home)), ...(n.rows.length ? [el("h3", { className: "need-h", textContent: "Supplies" })] : [])] : []),
    ...(n.rows.length ? [needTable(n, home, r)] : s.stock.length ? [hint("Nothing is low here. Add what you want to make or get.")] : [hint("Barnacle hasn't read what's in this hold yet. Paste your stock on its Restock page, or add what you need here."), row(small("Open Restock", () => go(s.id, "restock"), `supply:restock:${s.id}`))]),
    ...(n.out.length ? [el("div", { className: "need-full" }, el("span", { textContent: `Left out: ${list(n.out.map(low))}` }), link("Put back", () => { for (const i of n.out) setWish("want", home, s.id, i, null); render(); }, `supply:putback:${s.id}`))] : []),
    ...full.map((x) => el("div", { className: "need-full" }, el("span", { textContent: `Not low yet: ${low(x.item)}, ${num(x.have)} of ${num(x.top)}` }), small(`Top up ${num(x.top - x.have)}`, () => { setWish("want", home, s.id, x.item, x.top); render(); }, `supply:top:${s.id}:${x.item}`))),
    ...(all ? [] : [row(link(`Show all ${n.full.length} that aren't low yet`, () => { every.add(s.id); render(); }, `supply:every:${s.id}`))]),
    form ? addForm(n, home, form === "make") : row(small("I want to make…", () => open(`supply:make:${s.id}`), `supply:make:${s.id}`), small("Add a supply", () => open(`supply:add:${s.id}`), `supply:add:${s.id}`)));
  const h = c.querySelector("h2")!;
  h.append(qhelp(HELP, s.name), el("span", { className: "need-sub", textContent: `${s.trade}. ${s.stockAt ? `Hold read ${when(s.stockAt)}` : "Hold not read yet"}` }));
  return c;
}
/** `next`: on to where to get it. */
export function needPage(home: string, r: Result | null, when: (t: number) => string, next: () => void): Node[] {
  const here = eachNeeds(home), n = r?.lines.length ?? 0;
  const key = el("p", { className: "need-key" }, el("span", {}, el("i"), "In the hold"), el("span", {}, el("u"), "To get"), el("span", { textContent: "Change a number under You want, and the rest follows." }));
  return [...(here.some((x) => x.rows.length) ? [key] : []), ...here.map((x) => shoppeCard(x, home, r, when)),
    hint("You want starts at the maximum you set in the game. Changing it here is only for the Supply run: your shoppe stays as it is."),
    ...(r && n ? [el("div", { className: "need-next" }, el("div", {}, B(`${plural(n, "thing", "things")}, ${r.unknown ? "over" : "about"} ${poe(r.total)} PoE`), el("span", { textContent: "Before sailing" })), main("See where to get it ›", next, "supply:next"))] : [])];
}
