// Barnacle for Business: the goals. One page for all of them, and in each shoppe the ones it helps with.
import { goods, talk } from "./biz-art";
import { removeGoal } from "./biz-db";
import { aDay, progress, type Progress } from "./biz-goals";
import { card, cardWith, check, date, dateOf, field, form, head, hint, link, main, number, numberOf, poe, row, small, text } from "./biz-look";
import { showRecipe } from "./biz-recipe-page";
import { SAYINGS } from "./biz-sayings";
import { goals, open, reload, render, say, shoppes, state, store } from "./biz-state";
import { ITEMS, recipeOf, makersOf } from "./biz-tree";
import { daysTo, type Goal, type Shoppe } from "./biz-types";
import { button, day, num } from "./history-look";
import { suggest } from "./suggest";
import { el } from "./util";

export const goalsPage = (): Node[] => page(null);
export const goalsTab = (s: Shoppe): Node[] => page(s);

function page(s: Shoppe | null): Node[] {
  const list = goals().filter((g) => !s || g.shoppes.includes(s.id)), making = state.form === "goal:new";
  const top = head(s ? "Goals for this shoppe" : "Goals", s ? "" : "Name it, say what you need, and pick the shoppes that help", ...(making || !shoppes().length ? [] : [main("New goal", () => open("goal:new"), "goal:new")]));
  if (!shoppes().length) return [top, el("section", { className: "hp empty" }, talk("calm", SAYINGS.goalsNone), el("p", { textContent: "Add your shoppes first, under Shoppes. Then you can set goals for them." }))];
  if (making) return [top, editor(null, s)];
  if (!list.length) return [top, el("section", { className: "hp empty" }, talk("calm", SAYINGS.goalsNone), el("h2", { textContent: "No goals yet" }), el("p", { textContent: "Stock up for a blockade, paint a fleet, or save for an upgrade. Barnacle counts what's in the hold and in your own orders, and shows what's still missing." }))];
  const now = Date.now(), seen = list.map((g) => ({ g, p: progress(g, shoppes(), state.me) })), done = seen.filter((x) => x.p.done).length;
  return [top, talk(done ? "cheer" : "calm", done ? SAYINGS.goalsDone : SAYINGS.goalsOn), el("div", { className: "goals" }, ...seen.map(({ g, p }) => (state.form === `goal:${g.id}` ? editor(g, s) : goalCard(g, p, now)))),
    hint("Counted from what Barnacle last read: paste the inventory and let it read the orders to bring it up to date. Orders count when you, the owner or a manager placed them.")];
}

const bar = (label: string, whole: number, parts: [number, string][]) => {
  const b = el("div", { className: "goal-bar", title: label }, ...parts.filter(([n]) => n > 0).map(([n, cls]) => { const i = el("i", { className: cls }); i.style.width = `${Math.min(100, (100 * n) / whole)}%`; return i; }));
  b.setAttribute("role", "img"); b.setAttribute("aria-label", label);
  return b;
};

function goalCard(g: Goal, p: Progress, now: number): HTMLElement {
  const left = g.by === null ? null : daysTo(g.by, now), late = left !== null && left < 0 && !p.done;
  const when = g.by === null ? "No day set" : p.done ? `For ${day(g.by)}` : left! < 0 ? `Was needed by ${day(g.by)}` : left === 0 ? "Needed today" : `Needed by ${day(g.by)}, ${left === 1 ? "tomorrow" : `in ${left} days`}`;
  const who = p.helpers.length === 1 ? p.helpers[0].name : `${p.helpers.length} shoppes`;
  const body: Node[] = [el("p", { className: `goal-when${late ? " lost" : ""}`, textContent: `${who} · ${when}` })];
  if (p.done) body.push(el("p", { className: "won goal-done", textContent: "Done! You have all of it." }));
  for (const a of p.aims) {
    const have = a.hold + a.ready, daily = aDay(a.left, g.by, now), said = [a.ready ? `${num(a.hold)} in the hold, ${num(a.ready)} ready` : "", a.making ? `${num(a.making)} being made` : "", a.left ? `${num(a.left)} still to order${daily ? `, about ${num(daily)} a day` : ""}` : have < a.qty ? "nothing left to order" : ""].filter(Boolean).join(" · ");
    body.push(el("div", { className: "goal-item" }, el("div", { className: "goal-top" }, el("span", { className: "thing" }, goods(a.item), el("b", { textContent: a.item })), el("span", {}, el("b", { className: have >= a.qty ? "won" : "kb", textContent: num(have) }), ` of ${num(a.qty)}`)),
      bar(`${a.item}: ${num(have)} of ${num(a.qty)}${a.making ? `, ${num(a.making)} being made` : ""}`, a.qty, [[a.hold, "hold"], [a.ready, "ready"], [a.making, "making"]]),
      ...(said ? [el("small", { className: "quiet", textContent: said })] : []), ...(a.by.length > 1 ? [el("small", { className: "quiet", textContent: a.by.map((x) => `${x.shoppe.name} ${num(x.has)}`).join(", ") })] : []),
      ...(a.left && recipeOf(a.item) && makersOf(a.item, shoppes()).length ? [small(`Plan the ${num(a.left)}`, () => { showRecipe(a.item, a.left, makersOf(a.item, shoppes()).find((x) => g.shoppes.includes(x.id))?.id); state.page = "recipes"; state.shoppe = null; state.form = null; render(); scrollTo(0, 0); }, `plan:${g.id}:${a.item}`)] : [])));
  }
  if (p.poe) {
    const { want, have, unknown } = p.poe, daily = aDay(want - have, g.by, now);
    body.push(el("div", { className: "goal-item" }, el("div", { className: "goal-top" }, el("b", { textContent: "PoE in the coffers" }), el("span", {}, el("b", { className: have >= want ? "won" : "kb", textContent: poe(have) }), ` of ${poe(want)}`)),
      bar(`PoE in the coffers: ${poe(have)} of ${poe(want)}`, want, [[have, "hold"]]), ...(have < want ? [el("small", { className: "quiet", textContent: `${poe(want - have)} to go${daily ? `, about ${poe(daily)} a day` : ""}` })] : []),
      ...(unknown.length ? [hint(`Barnacle doesn't know the coffers of ${unknown.map((s) => s.name).join(", ")} yet.`, "warn")] : [])));
  }
  return cardWith(g.name, small("Edit", () => open(`goal:${g.id}`), `goal:${g.id}`), ...body);
}

/** One line of a list you can add to: what it is, how many, and a way to take it off. */
function itemRows(items: Goal["items"]) {
  const list = el("div", { className: "goal-rows" }), rows: { item: HTMLInputElement; qty: HTMLInputElement; row: HTMLElement }[] = [];
  const find = (t: string) => { const low = t.trim().toLowerCase(); return low ? ITEMS.filter((x) => x.toLowerCase().includes(low)).sort((a, b) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low))).slice(0, 8) : []; };
  const add = (v: { item: string; qty: number | null }, focus = false) => {
    const item = text(v.item, "What you need"), qty = number(v.qty, "How many"), it = { item, qty, row: el("div", { className: "goal-row" }) };
    item.placeholder = "Large cannon balls…";
    it.row.append(suggest(item, find), qty, link("Remove", () => { rows.splice(rows.indexOf(it), 1); it.row.remove(); }));
    rows.push(it); list.append(it.row);
    if (focus) item.focus();
  };
  for (const i of items) add(i);
  if (!items.length) add({ item: "", qty: null });
  /** What's filled in, or what's wrong with it. */
  const read = (): Goal["items"] | string => {
    const out = new Map<string, number>();
    for (const r of rows) {
      const typed = r.item.value.trim(), qty = numberOf(r.qty);
      if (!typed && qty === null) continue;
      if (!typed) return "Say what you need.";
      if (!qty) return `Say how many ${typed} you need, in whole numbers.`;
      const item = ITEMS.find((x) => x.toLowerCase() === typed.toLowerCase()) ?? typed;
      out.set(item, (out.get(item) ?? 0) + qty);
    }
    return [...out].map(([item, qty]) => ({ item, qty }));
  };
  return { box: el("div", {}, list, button("Add another", "link", () => add({ item: "", qty: null }, true))), read };
}

function editor(g: Goal | null, here: Shoppe | null): HTMLElement {
  const name = text(g?.name ?? "", "Name"), by = date(g?.by ?? null, "Needed by"), want = number(g?.poe ?? null, "PoE to save"), items = itemRows(g?.items ?? []);
  name.placeholder = "Blockading";
  const helps = shoppes().map((s) => ({ s, ...check(s.name, g ? g.shoppes.includes(s.id) : here ? s.id === here.id : shoppes().length === 1) }));
  const shared = [...state.links.values()].some((l) => !l.ended);
  const save = () => {
    const n = name.value.trim(), things = items.read(), coins = numberOf(want), on = helps.filter((h) => h.input.checked).map((h) => h.s.id);
    if (!n) return "Give it a name.";
    if (typeof things === "string") return things;
    if (coins === undefined) return "Use a whole number for the PoE.";
    if (!things.length && !coins) return "Say what you need, or how much PoE to save.";
    if (!on.length) return "Pick at least one shoppe that helps.";
    const next: Goal = { id: g?.id ?? crypto.randomUUID(), ocean: state.ocean, name: n, by: dateOf(by), items: things, poe: coins || null, shoppes: on, changedAt: Date.now() };
    state.form = null;
    void store({ goals: [next] }).then(() => say(g ? "Goal saved." : `${n} is on. I'll keep count.`, () => void (g ? store({ goals: [g] }) : removeGoal(next.id).then(reload).then(render))));
    return null;
  };
  const gone = g ? [small("Delete this goal", () => { state.form = null; void removeGoal(g.id).then(reload).then(render).then(() => say(`${g.name} deleted.`, () => void store({ goals: [g] }))); })] : [];
  return card(g ? "Change this goal" : "A new goal", form([el("div", { className: "bz-fields" }, field("Name", name), field("Needed by (optional)", by)),
    el("h3", { textContent: "What you need" }), items.box, el("div", { className: "bz-fields" }, field("PoE to save (optional)", want)),
    el("h3", { textContent: "Which shoppes help" }), row(...helps.map((h) => h.box)), ...(shared ? [hint("Managers you share a shoppe with see the goals that are only for that shoppe.")] : [])], save, () => open(null), "Save", ...gone));
}
