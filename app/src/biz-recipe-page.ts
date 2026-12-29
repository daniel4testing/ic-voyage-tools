// Barnacle for Business: the production tree of one thing, how each part is got, and sending the work to your shoppes.
import { orderable } from "./biz-limited";
import { RECIPES, recipeOf, WAYS, eachCost, makersOf, steps, toSend, tree, type Source, type TreeNode, type Way } from "./biz-tree";
import { LABORS, type Need, type Reminder, type Shoppe } from "./biz-types";
import { paidAt } from "./biz-labor";
import { card, cardWith, field, head, hint, kpi, line, link, main, number, numberOf, poe, price, priceOf, row, small, text, two, pick } from "./biz-look";
import { headRow, num, quiet, table, td } from "./history-look";
import { context, needRecords, render, say, sellPrice, setUsual, shoppeById, state, store, taxNote, usual } from "./biz-state";
import { reload } from "./biz-state";
import { colored, goodsIn, optionsOf, picksIn } from "./biz-colors";
import { orderPrice } from "./biz-products";
import { taxesOf } from "./biz-tax";
import { doubloonCard, howMany } from "./biz-doubloon-card";
import { delivery } from "./biz-state";
import { load, save, el } from "./util";
import { suggest } from "./suggest";
import { goods, room, talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";

/** What was looked at last, and how each part of it is got, by its place in the tree. */
interface Plans { item: string; qty: number; /** Which of your shoppes makes it, when several could. */ at?: string; chosen: Record<string, Record<string, Source[]>> }
const KEY = "ivt_business_recipes";
let plans: Plans = load(KEY, { item: "", qty: 0, chosen: {} });
let editing: string | null = null;
const keep = () => save(KEY, plans);
const chosen = () => plans.chosen[plans.item] ?? {};
/** `at`: the shoppe it's opened from, whose wages and prices count. */
export const showRecipe = (item: string, qty: number, at?: string) => { plans = { ...plans, item, qty }; if (at) madeAt(at); editing = null; keep(); };
/** Makes what's showing at this shoppe, also when it was made at another one before. */
function madeAt(id: string) {
  const mine = plans.chosen[plans.item], root = mine?.[plans.item];
  plans = { ...plans, at: id, ...(root ? { chosen: { ...plans.chosen, [plans.item]: { ...mine, [plans.item]: root.map((s) => (s.way === "make" ? { ...s, shoppe: id } : s)) } } } : {}) };
}
/** Your shoppes with that one first, so it's the one that makes whatever it can. */
const around = () => { const c = context(); return { ...c, shoppes: [...c.shoppes].sort((a, b) => Number(b.id === plans.at) - Number(a.id === plans.at)) }; };
const find = (typed: string) => { const t = typed.trim().toLowerCase(), all = [...RECIPES.keys()]; return t ? [...all.filter((x) => x.toLowerCase().startsWith(t)), ...all.filter((x) => !x.toLowerCase().startsWith(t) && x.toLowerCase().includes(t))].slice(0, 8) : []; };

/** The basic recipe of what's showing, and the colors picked of it. */
function picked(): { base: string; picks: (string | null)[] } {
  const colors = RECIPES.get(plans.item)?.colors;
  return colors || !recipeOf(plans.item)?.colors ? { base: plans.item, picks: (colors ?? []).map(() => null) } : picksIn(plans.item)!;
}
/** The colors to pick, for something that comes in several. Each says what one of it costs, when that's known. */
function colorCard(): HTMLElement[] {
  const recipe = recipeOf(plans.item)!, { base, picks } = picked(), c = around(), makers = makersOf(plans.item, c.shoppes), maker = makers.find((s) => chosen()[plans.item]?.some((x) => x.shoppe === s.id)) ?? makers[0] ?? null;
  if (!recipe.colors) return [];
  const fields = recipe.colors.map((k, i) => {
    const same = recipe.colors!.length > 1 ? `${["First", "Second", "Third"][i]} color` : k.kind === "herb" ? "Herb" : "Color";
    const s = pick(same, [["", "Not picked yet"], ...k.of.map((o): [string, string] => { const g = goodsIn(k.kind, o), p = usual(g, maker)?.price ?? c.price(g, maker); return [o, `${o.charAt(0).toUpperCase()}${o.slice(1)}${p === null ? "" : ` (${price(p)} each)`}`]; })], picks[i] ?? "");
    s.dataset.k = `color:${i}`;
    s.addEventListener("change", () => {
      const now = picks.map((p, j) => (j === i ? s.value || null : p));
      showRecipe(colored(base, now), plans.qty); render();
    });
    return field(`${same}, ${num(k.qty)} ${k.kind}`, s);
  });
  const left = picks.filter((p) => !p).length;
  return [card(recipe.colors.length > 1 ? "Pick the colors" : "Pick the color", el("div", { className: "bz-fields" }, ...fields), hint(left ? "What goes in changes with the color. Until you pick, the cheapest one you have a price for counts, so this is the least it costs." : "This is exactly what goes in with these colors."))];
}

/** What a buyer pays for an order of it at each of your shoppes that makes it. */
function orderCard(): HTMLElement[] {
  const makers = makersOf(plans.item, around().shoppes);
  const lines = makers.map((s) => ({ s, p: orderPrice(s, plans.item, taxesOf(s.ocean))! }));
  if (!lines.length) return [];
  const makes = recipeOf(plans.item)!.makes, d = delivery(state.ocean)(plans.item);
  return [card(makes > 1 ? `What an order of ${makes} costs others` : "What an order costs others", ...lines.map(({ s, p }) => (p.missing.length ? line(two(s.name, "No price yet"), quiet(`Needs: ${p.missing.map((m) => (/ labor$/.test(m) ? m : `Use/cost of ${m}`)).slice(0, 4).join(", ")}${p.missing.length > 4 ? ` and ${p.missing.length - 4} more` : ""}`))
    : line(two(s.name, [`${poe(p.materials)} materials`, `${poe(p.labor)} labor`, ...(p.tax ? [`${poe(p.tax)} tax`] : []), ...(p.adjust ? [`${poe(Math.abs(p.adjust))} ${p.adjust > 0 ? "added" : "taken off"} by the shoppe`] : []), ...(d && d.qty !== 0 ? [d.qty === null ? "doubloons not known" : `${howMany(d)} to deliver`] : [])].join(", ")), el("span", {}, el("b", { textContent: `${optionsLeft() ? "from " : ""}${poe(p.total)}` }), ...(d?.poe ? [el("small", { className: "isl kb", textContent: `${poe(p.total + d.poe)} with doubloons` })] : []))))),
    hint("The game adds up the Use/cost of the materials, the labor it charges, the sales tax and the shoppe's own price adjustment. Paste Prices and Products, and open Wages and Charged rates while Barnacle watches, to keep this right."))];
}
const optionsLeft = () => recipeOf(plans.item)!.materials.some(([m]) => optionsOf(m));

/** Back to picking something, with nothing kept of this one. */
function startOver() {
  const was = plans, { [plans.item]: _, ...others } = plans.chosen;
  plans = { item: "", qty: 0, chosen: others }; editing = null; keep(); render();
  say(`${was.item} is cleared.`, () => { plans = was; keep(); render(); });
}
/** Every part of this one back to how you usually get it. */
function resetChoices() {
  const was = plans, { [plans.item]: _, ...others } = plans.chosen;
  plans = { ...plans, chosen: others }; editing = null; keep(); render();
  say("Your changes to this recipe are cleared.", () => { plans = was; keep(); render(); });
}
function chooser(maker: string | null = null): HTMLElement {
  const input = text(plans.item, "What to make"), qty = number(plans.qty || null, "How many");
  const go = (item: string) => { const r = recipeOf(item); if (!r) return; showRecipe(item, numberOf(qty) || plans.qty || r.makes); render(); };
  qty.addEventListener("change", () => { const n = numberOf(qty); if (n) { plans.qty = n; keep(); } render(); });
  input.addEventListener("change", () => { if (!input.value.trim() && plans.item) return startOver(); const known = [...RECIPES.keys()].find((x) => x.toLowerCase() === input.value.trim().toLowerCase()); if (known) go(known); });
  input.placeholder = "Black cloth, Fine rum…";
  // Your shoppes differ in wages and prices, so it says whose these are
  const makers = recipeOf(plans.item) ? makersOf(plans.item, context().shoppes) : [], at = makers.length > 1 ? pick("Made at", makers.map((s): [string, string] => [s.id, s.name]), maker ?? "") : null;
  if (at) { at.dataset.k = "recipe-at"; at.addEventListener("change", () => { madeAt(at.value); keep(); render(); }); }
  return row(el("span", { textContent: "Make" }), qty, suggest(input, find, go), ...(at ? [el("span", { textContent: "at" }), at] : []), ...(plans.item ? [small("Start over", startOver, "recipe-over")] : []));
}

export function recipePage(): Node[] {
  needRecords();
  const recipe = recipeOf(plans.item);
  if (!recipe) {
    // As many of each of your trades, so the first one doesn't fill the page
    const mine = [...new Set(context().shoppes.map((s) => s.trade))], all = [...RECIPES.values()], some = mine.flatMap((t) => all.filter((r) => r.trade === t).slice(0, Math.max(3, Math.floor(16 / mine.length))));
    return [head("Recipes", "Pick something to make, and see everything it takes"), el("section", { className: "hp empty" }, talk("hungry", SAYINGS.recipes), row(chooser()), el("p", { className: "hint", textContent: "Rum, paints, cloth, cannon balls, ships, weapons, clothes, furniture and more. For things in colors, pick the thing first and then its colors." }),
      el("div", {}, ...(some.length ? some.slice(0, 24) : ["Fine rum", "Black cloth", "Large cannon balls", "Rum Spice"].map((i) => recipeOf(i)!)).map((r) => { const b = small(r.item, () => { showRecipe(r.item, r.toOrder ? 1 : r.makes * 10); render(); }); b.className = "chip pick-item"; b.prepend(goods(r.item)); return b; })))];
  }
  const c = around(), t = tree(plans.item, plans.qty, chosen(), c), maker = t.parts.find((p) => p.source.way === "make")?.shoppe ?? null, each = eachCost(t), sell = sellPrice(plans.item, maker);
  const dubs = steps(t).some((x) => x.part.delivery);
  const made = t.parts.reduce((s, p) => s + p.made, 0);
  const needs = recipe.materials.map(([m, n]) => `${num(n)} ${m}`).join(", ");
  const out: Node[] = [el("section", { className: "hero small" }, room(recipe.trade, "card"), el("div", { className: "hero-side" }, head(plans.item, `1 order at ${/^[AEIOU]/.test(recipe.trade) ? "an" : "a"} ${recipe.trade.toLowerCase()} makes ${recipe.makes}, from ${needs}`, chooser(maker?.id))))];
  out.push(el("div", { className: "hk" }, kpi(t.missing ? `${poe(t.cost)}+` : `${optionsLeft() ? "from " : ""}${poe(t.cost)}`, t.missing ? "PoE so far. Some prices or wages aren't set" : `PoE in all, ${c.taxes ? "with" : "before"} tax${dubs ? `${c.taxes ? " and" : ", with"} doubloons` : ""}`, "", "coin"), kpi(t.missing ? `${price(each)}+` : `${optionsLeft() ? "from " : ""}${price(each)}`, made > plans.qty ? `each. The orders make ${num(made)}` : "each", "", "scroll"),
    ...(sell !== null ? [kpi(`${sell - each >= 0 ? "+" : "−"}${price(Math.abs(sell - each))}`, `each${c.taxes ? "" : " before tax"}, sold at ${poe(sell)}${t.missing ? ", with some costs missing" : ""}`, sell >= each ? "good" : "bad", "chest")] : [])));
  out.push(...colorCard());
  if (recipe.design) out.push(hint(`Whoever orders ${picked().base} needs a design for it. The design isn't counted here.`));
  const now = orderable(plans.item);
  if (now !== null) out.push(hint(now ? `${plans.item} is a limited edition: it can be ordered now, and not for long.` : `${plans.item} is a limited edition, and it can't be ordered right now.${recipe.toOrder ? "" : " What's left of it can still be sold."}`, now ? "" : "warn"));
  out.push(cardWith("Production tree", Object.keys(chosen()).length ? small("Clear my changes", resetChoices, "recipe-reset") : el("span"), el("div", { className: "tree" }, node(t, true)), hint("Click Change on any part to say how you got it and what you paid. One thing can come from several places.")));
  out.push(...laborCard(t));
  out.push(taxNote(), ...doubloonCard(plans.item));
  const at = editing ? search(t, editing) : null;
  out.push(el("div", { className: "two" }, at ? ways(at) : howTo(t), send(t)));
  out.push(...orderCard());
  out.push(hint("Recipes from YPPedia, the game's wiki, under CC BY 2.5."));
  return out;
}
const search = (n: TreeNode, path: string): TreeNode | null => (n.path === path ? n : n.parts.flatMap((p) => p.materials).map((m) => search(m, path)).find(Boolean) ?? null);

function node(n: TreeNode, root = false): HTMLElement {
  const kids = n.parts.flatMap((p) => p.materials).filter((m) => m.need > 0);
  const parts = n.parts.filter((p) => p.qty > 0 || n.parts.length === 1);
  const info = parts.map((p) => {
    const many = parts.length > 1 ? `${num(p.qty)}: ` : "";
    if (p.source.way === "make" && p.orders) return `${many}${num(p.orders)} ${p.orders === 1 ? "order" : "orders"}${p.shoppe ? ` at ${p.shoppe.name}` : ""}, labor ${poe(p.labor)}${p.tax ? `, tax ${poe(p.tax)}` : ""}${p.doubloons ? `, ${howMany({ qty: p.doubloons, more: false })}${p.delivery ? ` (${poe(p.delivery)})` : ""}` : ""}`;
    const known = p.qty ? p.cost / p.qty : 0;
    if (optionsOf(n.item)) return `${many}${p.missing ? "pick the color" : `from ${price(known)} each`}`;
    return `${many}${p.missing ? "price not set" : p.source.way === "plunder" && !known ? "paid 0" : `${price(known)} each`}`;
  });
  const worth = parts.some((p) => p.source.way === "plunder") ? sellPrice(n.item) : null;
  const box = el("div", { className: `tn-box${editing === n.path ? " chosen" : ""}` }, el("div", { className: "tn-what" }, goods(n.item, "big"), el("div", {}, el("b", { textContent: n.item }), ...parts.map((p) => el("span", { className: `way ${p.source.way}`, textContent: WAYS[p.source.way] })))),
    el("div", { className: "tn-top" }, el("span", { className: "qty", textContent: num(n.need) }), el("span", { textContent: n.missing ? (n.cost ? `${poe(n.cost)}+` : "?") : poe(n.cost) })), ...info.map((t) => el("small", { textContent: t })),
    ...(worth ? [el("small", { textContent: `Would sell for ${poe(worth)} each as it is` })] : []), ...(optionsOf(n.item) ? [] : [link("Change", () => { editing = n.path; render(); document.getElementById("ways")?.scrollIntoView({ block: "nearest" }); }, `change:${n.path}`)]));
  return el("div", { className: `tn${root ? " root" : ""}` }, box, ...(kids.length ? [el("div", { className: "kids" }, ...kids.map((k) => node(k)))] : []));
}

/** "How did you get it?": a quantity and a price for each way. */
function ways(n: TreeNode): HTMLElement {
  const root = n.path === plans.item, c = around(), makers = makersOf(n.item, c.shoppes), can = !!recipeOf(n.item);
  const now = new Map(n.parts.map((p) => [p.source.way, p]));
  const list = (Object.keys(WAYS) as Way[]).filter((w) => w !== "make" || can);
  const inputs = list.map((w) => {
    const p = now.get(w), known = p && p.source.price === null && (w === "dock" || w === "bid") ? (p.qty && !p.missing ? Math.round((p.cost / p.qty) * 10) / 10 : null) : null;
    return { w, qty: number(p && p.qty ? p.qty : null, `How many, ${WAYS[w]}`, "0"), price: number(p?.source.price ?? (w === "plunder" && p ? 0 : null), `Paid for each, ${WAYS[w]}`, known !== null ? String(known) : w === "plunder" ? "0" : "") };
  });
  const at = makers.length > 1 ? pick("Where it's made", makers.map((s): [string, string] => [s.id, s.name]), now.get("make")?.shoppe?.id ?? makers[0].id) : null;
  const wrong = el("p", { className: "hint warn", hidden: true });
  wrong.setAttribute("role", "alert");
  const read = (): Source[] | null => {
    const got: Source[] = [];
    for (const i of inputs) {
      const qty = numberOf(i.qty), paid = priceOf(i.price);
      if (qty === undefined || paid === undefined) { wrong.textContent = "Use numbers here, whole ones for how many."; wrong.hidden = false; return null; }
      if (qty) got.push({ way: i.w, qty, price: i.w === "make" ? null : paid, ...(i.w === "make" && at ? { shoppe: at.value } : {}) });
    }
    if (!got.length) { wrong.textContent = "Say how many you get at least one way."; wrong.hidden = false; return null; }
    // The largest one covers the rest, so it still fits when you change how many you make
    const rest = got.reduce((a, b) => (b.qty! > a.qty! ? b : a));
    const fixed = got.filter((s) => s !== rest).reduce((s, x) => s + x.qty!, 0);
    if (fixed >= n.need) return got.map((s) => ({ ...s }));
    return got.map((s) => (s === rest ? { ...s, qty: null } : s));
  };
  const put = (s: Source[]) => { plans.chosen = { ...plans.chosen, [plans.item]: { ...chosen(), [n.path]: s } }; keep(); };
  const mine = usual(n.item, n.at), here = n.at ? ` at ${n.at.name}` : "";
  const done = main("Save", () => { const s = read(); if (!s) return; put(s); if (root && at) madeAt(at.value); keep(); editing = null; render(); });
  const box = card(root ? `How do you get ${n.item}?` : `How did you get the ${n.item}?`, line("You need", el("b", { className: "kb", textContent: num(n.need) })),
    table(headRow("Way", "#How many", "#You paid, each"), inputs.map((i) => el("tr", {}, td(WAYS[i.w]), td(i.qty, "num"), i.w === "make" ? td(now.get("make") && now.get("make")!.qty ? price(now.get("make")!.cost / now.get("make")!.qty) : quiet("from the tree"), "num") : td(i.price, "num")))),
    ...(at ? [row("Made at", at)] : []), ...(can && !makers.length ? [hint(`None of your shoppes makes this. Add ${/^[AEIOU]/.test(recipeOf(n.item)!.trade) ? "an" : "a"} ${recipeOf(n.item)!.trade.toLowerCase()} to count its labor.`)] : []), wrong,
    row(done, ...(root ? [] : [small("Use this every time", () => {
      const s = read(); if (!s) return;
      put(s); editing = null;
      const most = s.find((x) => x.qty === null) ?? s[0];
      void setUsual(n.item, n.at, { ...most, qty: null }).then(() => say(`${n.item} counts as "${WAYS[most.way].toLowerCase()}"${here} from now on.`));
    })]), link("Cancel", () => { editing = null; render(); })),
    ...(mine && !root ? [row(quiet(`Every time${here}: ${WAYS[mine.way].toLowerCase()}${mine.price !== null ? ` at ${poe(mine.price)}` : ""}.`), link("Forget", () => void setUsual(n.item, n.at, null)))] : []));
  box.id = "ways";
  return box;
}

/** Where the labor in the cost comes from: the hours at each of your shoppes, and what you pay for them. What you charge others is beside it, because it's easy to mix the two up. */
function laborCard(t: TreeNode): HTMLElement[] {
  const by = new Map<string, { s: Shoppe; hours: Record<string, number>; all: number }>();
  for (const { part: p } of steps(t)) {
    if (!p.shoppe || !p.orders) continue;
    const x = by.get(p.shoppe.id) ?? { s: p.shoppe, hours: { basic: 0, skilled: 0, expert: 0 }, all: 0 };
    for (const l of LABORS) x.hours[l] += p.hours[l];
    x.all += p.labor; by.set(p.shoppe.id, x);
  }
  if (!by.size) return [];
  const hourly = (v: number | null | undefined) => (v == null ? quiet("not set") : v.toLocaleString("en-US", { maximumFractionDigits: 2 }));
  const list = [...by.values()], parts = list.flatMap(({ s, hours, all }) => {
    const paid = paidAt(s, state.all.staff), used = LABORS.filter((l) => hours[l]), own = used.filter((l) => paid[l] !== s.wages[l]);
    return [...(list.length > 1 ? [line(el("b", { textContent: s.name }), el("b", { textContent: poe(all) }))] : []),
      table(headRow("Labor", "#Hours", "#You pay, an hour", "#In the cost", ...(s.charged ? ["#You charge, an hour"] : [])), used.map((l) => el("tr", {}, td(`${l[0].toUpperCase()}${l.slice(1)}`), td(num(hours[l]), "num"), td(hourly(paid[l]), "num"), td(paid[l] === null ? "?" : poe(hours[l] * paid[l]!), "num"), ...(s.charged ? [td(hourly(s.charged[l]), "num")] : [])))),
      hint(own.length ? `What you pay is the average of the staff at ${s.name}. Some have another pay than the shoppe's, which is ${own.map((l) => `${s.wages[l] === null ? "not set" : price(s.wages[l]!)} for ${l}`).join(", ")}: pirates keep the pay they took the job for.` : `What you pay is what ${s.name} pays its staff.`)];
  });
  const total = list.reduce((sum, x) => sum + x.all, 0);
  const card = cardWith("Labor", el("b", { className: "kb", textContent: poe(total) }), ...parts, hint(`The cost counts what you pay, not what you charge.${list.some((x) => x.s.charged) ? " What you charge is only in \"What an order costs others\"." : ""}`));
  card.id = "recipe-labor";
  return [card];
}

/** The whole job as a list, first things first. */
function howTo(t: TreeNode): HTMLElement {
  const todo: HTMLElement[] = [];
  for (const s of toSend(t)) {
    for (const n of s.needs.filter((x) => !recipeOf(x.item) || !madeHere(t, x.item))) todo.push(line(el("span", { className: "thing" }, goods(n.item), two(`Get ${num(n.qty)} ${n.item}`, `For ${s.shoppe.name}`))));
    for (const o of s.orders) todo.push(line(el("span", { className: "thing" }, goods(o.item), two(`Order ${num(o.qty)} ${o.item}`, `At ${s.shoppe.name}`))));
  }
  return card("What to do", ...(todo.length ? todo : [hint("Add the shoppes that make these, and what to do at each one shows here.")]));
}
const madeHere = (n: TreeNode, item: string): boolean => (n.item === item && n.parts.some((p) => p.source.way === "make" && p.qty > 0)) || n.parts.some((p) => p.materials.some((m) => madeHere(m, item)));

function send(t: TreeNode): HTMLElement {
  if (optionsLeft()) return card("Send to your shoppes", hint("Pick the colors above first. Then Barnacle knows what to order."));
  const all = toSend(t), why = `For ${num(t.need)} ${t.item}`;
  if (!all.some((s) => s.orders.length)) return card("Send to your shoppes", hint(`Add ${/^[AEIOU]/.test(recipeOf(t.item)!.trade) ? "an" : "a"} ${recipeOf(t.item)!.trade.toLowerCase()} on the Shoppes page, and Barnacle can keep these orders there as reminders.`));
  return card("Send to your shoppes", ...all.map((s) => line(el("span", { className: "thing" }, room(s.shoppe.trade, "mini"), two(s.shoppe.name, [...s.orders.map((o) => `Order ${num(o.qty)} ${o.item}`), ...(s.needs.length ? [`${s.needs.length} ${s.needs.length === 1 ? "thing" : "things"} to restock`] : [])].join(". "))))),
    row(main("Send reminders", () => {
      const at = Date.now(), before = all.map((s) => shoppeById(s.shoppe.id)!);
      void store({ shoppes: all.map((s) => {
        const now = shoppeById(s.shoppe.id)!;
        const reminders: Reminder[] = s.orders.map((o) => ({ id: crypto.randomUUID(), ...o, why: o.item === t.item ? why : `${why}`, at }));
        const id = reminders.at(-1)?.id ?? crypto.randomUUID();
        const needs: Need[] = s.needs.map((n) => ({ id, ...n, why, at }));
        return { ...now, reminders: [...now.reminders, ...reminders], needs: [...now.needs, ...needs] };
      }) }).then(() => say("Reminders sent.", () => void store({ shoppes: before })));
    })), hint("Barnacle only reminds. You place the orders in the game."));
}
