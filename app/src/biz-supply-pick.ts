// The Supply run's list to tick: many things at once, like every color of cloth, with one amount for all of them and for
// your other shoppes of that kind. For what you want to make, and for supplies.
import { goods } from "./biz-art";
import { colored } from "./biz-colors";
import { check, field, form, hint, link, number, numberOf, pick, row, small, text } from "./biz-look";
import { open, render, say, shoppes, state } from "./biz-state";
import { canMake, familyOf, suppliesOf, type ShoppeNeeds } from "./biz-supply-need";
import { said, setWishes, type Change } from "./biz-supply-state";
import { isOpen, ITEMS, recipeOf, RECIPES } from "./biz-tree";
import { num, plural } from "./history-look";
import { el } from "./util";

/** A longer group starts closed, unless something in it is ticked. */
const LONG = 30, NTH = ["First", "Second", "Third"];
const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
interface Tick { item: string; box: HTMLElement; on: HTMLInputElement; qty: HTMLInputElement }
interface Group { name: string; box: HTMLElement; all: HTMLInputElement | null; list: HTMLElement; rows: HTMLElement[]; more: HTMLButtonElement; open: boolean }

/** `fill`: start with what's under its maximum ticked. */
export function pickForm(n: ShoppeNeeds, home: string, make: boolean, fill = false): HTMLElement {
  const s = n.shoppe, kind = make ? "make" : "want", ticks = new Map<string, Tick>(), groups = new Map<string, Group>(), names = new WeakMap<HTMLElement, string>();
  const was = new Map(make ? n.making.map((m) => [m.item, m.qty] as const) : n.rows.map((r) => [r.item, r.want] as const));
  const stock = new Map(s.stock.map((l) => [l.item, l])), missing = new Map(n.fill.map((x) => [x.item, x.top - x.have]));
  const every = number(null, "How many of each"), search = text("", "Find in the list"), count = el("p", { className: "pk-count", role: "status" }), none = hint("", "pk-none");
  search.placeholder = "Start typing…";

  function groupFor(item: string): Group {
    const r = make ? recipeOf(item) : undefined, name = r && (isOpen(r) || / \(.*\)$/.test(item) && !RECIPES.has(item)) ? "Comes in colors" : familyOf(item) ?? (make ? "Other goods" : "Other supplies");
    let g = groups.get(name);
    if (g) return g;
    const all = name === "Comes in colors" ? null : check("All", false), list = el("div", { className: "pk-list" }), more = link("", () => { g!.open = true; show(); });
    if (all) { all.input.ariaLabel = `All: ${low(name)}`; all.input.addEventListener("change", () => { for (const t of ticks.values()) if (g!.rows.includes(t.box) && !t.box.hidden) set(t, all.input.checked); tally(); }); }
    g = { name, all: all?.input ?? null, list, rows: [], more, open: false, box: el("section", { className: "pk-group" }, el("div", { className: "pk-head" }, el("h3", { textContent: name }), ...(all ? [all.box] : []), more), list) };
    groups.set(name, g);
    return g;
  }
  const put = (item: string, box: HTMLElement, after?: HTMLElement) => { const g = groupFor(item); names.set(box, item.toLowerCase()); g.rows.push(box); if (after) after.after(box); else g.list.append(box); };
  function set(t: Tick, on: boolean) { t.on.checked = on; t.qty.hidden = !on; t.box.classList.toggle("on", on); if (on && !t.qty.value) t.qty.value = every.value; }
  function addTick(item: string, after?: HTMLElement): Tick {
    const family = familyOf(item), l = stock.get(item), word = family && family !== "Limited editions" ? cap(item.replace(/^fine /i, "").replace(/ (cloth|enamel|paint|dye)$/i, "")) : item;
    const on = el("input", { type: "checkbox", className: "ck", ariaLabel: item }), qty = number(null, make ? `How many ${low(item)} to make` : `How many ${low(item)} you want there`);
    const box = el("div", { className: "pk-row" }, el("label", {}, on, goods(item), el("span", {}, word, ...(l ? [el("small", { textContent: l.max ? `${num(l.have)} of ${num(l.max)} in the hold` : `${num(l.have)} in the hold` })] : []))), qty), t: Tick = { item, box, on, qty };
    on.addEventListener("change", () => { set(t, on.checked); tally(); });
    qty.hidden = true;
    ticks.set(item, t); put(item, box, after);
    return t;
  }
  /** What goes into it depends on the colors, so those come first. */
  function addColored(item: string) {
    const kinds = recipeOf(item)!.colors ?? [], picks = kinds.map((k, i) => pick(`${kinds.length > 1 ? `${NTH[i]} color` : k.kind === "herb" ? "Herb" : "Color"} of ${low(item)}`, [["", kinds.length > 1 ? `${NTH[i]} color` : k.kind === "herb" ? "Herb" : "Color"], ...k.of.map((o): [string, string] => [o, cap(o)])], ""));
    const box = el("div", { className: "pk-row pk-open" }, el("label", {}, goods(item), el("span", {}, item)));
    const ask = el("div", { className: "pk-colors", hidden: true }, ...picks), start = small("Pick colors", () => { ask.hidden = false; start.hidden = true; picks[0]?.focus(); });
    start.ariaLabel = `Pick colors for ${low(item)}`;
    for (const p of picks) p.addEventListener("change", () => {
      if (picks.some((x) => !x.value)) return;
      const name = colored(item, picks.map((x) => x.value));
      set(ticks.get(name) ?? addTick(name, box), true);
      for (const x of picks) x.value = "";
      ask.hidden = true; start.hidden = false; start.focus(); tally(); // once more, for another color
    });
    box.append(start, ask);
    put(item, box);
  }

  const base = make ? [...RECIPES.values()].filter((r) => r.trade === s.trade).map((r) => r.item) : suppliesOf(s.trade);
  for (const item of base) if (make && isOpen(recipeOf(item)!)) addColored(item); else addTick(item);
  for (const [item, qty] of was) { const t = ticks.get(item) ?? addTick(item); t.qty.value = String(qty); set(t, true); }
  const fillUp = () => { for (const [item, q] of missing) { const t = ticks.get(item); if (t && !t.on.checked) { t.qty.value = String(q); set(t, true); } } tally(); };
  const on = () => [...ticks.values()].filter((t) => t.on.checked);
  const same = new Set(was.values());
  if (same.size === 1) every.value = String([...same][0]);

  function tally() {
    for (const g of groups.values()) if (g.all) {
      const here = [...ticks.values()].filter((t) => g.rows.includes(t.box) && !t.box.hidden), k = here.filter((t) => t.on.checked).length;
      g.all.checked = k > 0 && k === here.length; g.all.indeterminate = k > 0 && k < here.length;
    }
    const k = on().length;
    count.textContent = k ? `${num(k)} ticked` : "Nothing ticked yet";
  }
  /** What's looked for, and the long groups closed. */
  function show() {
    const t = search.value.trim().toLowerCase();
    // A supply no recipe of this shoppe uses can be asked for too
    if (!make && t.length > 2) for (const item of ITEMS.filter((x) => x.toLowerCase().includes(t) && !ticks.has(x)).slice(0, 12)) addTick(item);
    for (const g of groups.values()) {
      for (const b of g.rows) b.hidden = !!t && !names.get(b)!.includes(t);
      const shown = g.rows.filter((b) => !b.hidden).length, shut = !t && !g.open && g.rows.length > LONG;
      if (shut) for (const b of g.rows) b.hidden = !b.classList.contains("on");
      g.box.hidden = !shown; if (!g.box.isConnected) all.append(g.box);
      g.more.hidden = !shut; g.more.textContent = `Show all ${g.rows.length}`;
      if (g.all) g.all.parentElement!.hidden = shut;
    }
    const r = make && t ? [...RECIPES.values()].find((x) => x.item.toLowerCase().startsWith(t) && x.trade !== s.trade) : undefined, empty = [...groups.values()].every((g) => g.box.hidden);
    none.hidden = !empty;
    none.textContent = r ? `${s.name} can't make ${low(r.item)}: that's for ${/^[AEIOU]/.test(r.trade) ? "an" : "a"} ${r.trade.toLowerCase()}.` : `Nothing here is called "${search.value.trim()}".`;
    tally();
  }
  const all = el("div", { className: "pk" });
  search.addEventListener("input", show);
  search.addEventListener("keydown", (e) => { if (e.key === "Enter") e.preventDefault(); });
  every.addEventListener("input", () => { const v = numberOf(every); if (v) for (const t of on()) t.qty.value = String(v); });
  if (fill) fillUp();
  show();

  const others = shoppes().filter((x) => x.id !== s.id && x.trade === s.trade && x.island).map((x) => ({ shoppe: x, ...check(`${x.name}, ${x.island}`, false) }));
  const save = () => {
    const ticked = on(), bad = ticked.find((t) => !numberOf(t.qty));
    if (bad) { for (const g of groups.values()) if (g.rows.includes(bad.box)) g.open = true; search.value = ""; show(); (every.value ? bad.qty : every).focus(); return `Say how many, in whole numbers: ${low(bad.item)} has none.`; }
    const mine: Record<string, number | null> = {}, now = new Map(ticked.map((t) => [t.item, numberOf(t.qty)!]));
    for (const [item, q] of now) if (was.get(item) !== q) mine[item] = q;
    for (const item of was.keys()) if (!now.has(item)) mine[item] = !make && n.rows.find((r) => r.item === item)?.usual ? 0 : null;
    // The other shoppes get what you asked for, not what only this hold is low on
    const own = said(home).want[s.id] ?? {}, asked = Object.fromEntries([...now].filter(([item]) => make || item in mine || item in own)), to = others.filter((o) => o.input.checked).map((o) => o.shoppe);
    if (!Object.keys(mine).length && !(to.length && Object.keys(asked).length)) return ticked.length ? to.length ? "Nothing of your own is ticked for the other shoppes." : "Nothing has changed yet." : "Tick what you want first.";
    const changes: Change[] = [{ home, shoppe: s.id, items: mine }, ...to.map((x) => ({ home: x.island, shoppe: x.id, items: make ? Object.fromEntries(Object.entries(asked).filter(([i]) => canMake(i, x))) : asked }))];
    const undo = setWishes(kind, changes);
    state.form = null; render();
    say(`${plural(ticked.length, "thing", "things")} ${make ? "to make" : "on the list"}${to.length ? `, and the same at ${to.map((x) => x.name).join(" and ")}` : ""}.`, () => { undo(); render(); });
    return null;
  };
  const f = form([el("div", { className: "bz-fields" }, field("Find", search), field("How many of each", every)),
    ...(make && missing.size ? [row(small(`Tick the ${num(missing.size)} under their maximum`, fillUp, `supply:fillup:${s.id}`))] : []), all, none,
    ...(others.length ? [el("div", { className: "pk-also" }, el("b", { textContent: "Do the same at" }), ...others.map((o) => o.box), hint("What's ticked here is added there too. What's on their list already stays."))] : []), count], save, () => open(null), make ? "Make these" : "Get these");
  f.classList.add("pk-form");
  return f;
}
