// Barnacle for Business: everything Barnacle reads or gets pasted, changed by hand instead: orders, stock and prices, reminders
// and the records of the ledger.
import { withOrders } from "./biz-apply";
import { isAbandoned, isReady } from "./biz-due";
import { seen, type Line } from "./biz-ledger";
import { card, date, dateOf, field, form, hint, link, number, numberOf, pick, text } from "./biz-look";
import { hoursLeft } from "./biz-parse";
import { ledgerOf, open, patch, reloadLedgers, say, shoppeById, state, store, storeLedger } from "./biz-state";
import { ITEMS } from "./biz-tree";
import type { Order, Shoppe, StockLine } from "./biz-types";
import { button, headRow, num } from "./history-look";
import { suggest } from "./suggest";
import { el } from "./util";

const HOUR = 3_600_000;
export const findItem = (t: string, ok: (item: string) => boolean = () => true) => { const low = t.trim().toLowerCase(); return low ? ITEMS.filter((x) => x.toLowerCase().includes(low) && ok(x)).sort((a, b) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low))).slice(0, 8) : []; };
/** The game's own spelling, when it's something Barnacle knows. */
export const spelled = (t: string) => ITEMS.find((x) => x.toLowerCase() === t.trim().toLowerCase()) ?? t.trim();

/** A table with a field in every cell, rows that can be taken out, and an empty one to add. */
function sheet<T>(heads: string[], list: T[], make: (v: T | null) => { cells: HTMLElement[]; read: () => unknown }, word: string) {
  const body = el("tbody"), rows: { read: () => unknown; tr: HTMLElement }[] = [];
  const add = (v: T | null, focus = false) => {
    const { cells, read } = make(v), it = { read, tr: el("tr", {}, ...cells.map((c) => el("td", {}, c))) };
    it.tr.append(el("td", {}, link("Remove", () => { rows.splice(rows.indexOf(it), 1); it.tr.remove(); })));
    rows.push(it); body.append(it.tr);
    if (focus) it.tr.querySelector("input")?.focus();
  };
  for (const v of list) add(v);
  if (!list.length) add(null);
  const t = el("table", {}, headRow(...heads, ""), body);
  return { box: el("div", {}, el("div", { className: "scroll sheet" }, t), button(word, "link", () => add(null, true))), read: () => rows.map((r) => r.read()) };
}

// ---------- Orders ----------

const STATES: [string, string][] = [["ready", "Ready"], ["making", "Being made"], ["waiting", "Not started"], ["abandoned", "Abandoned"]];
const stateOf = (o: Order) => (isAbandoned(o) ? "abandoned" : isReady(o) ? "ready" : /^not started/i.test(o.last) ? "waiting" : "making");
export function ordersForm(s: Shoppe): HTMLElement {
  const now = Date.now(), since = s.ordersAt ? (now - s.ordersAt) / HOUR : 0;
  /** "8 hours" was said when they were read. */
  const left = (o: Order) => { const h = isReady(o) || isAbandoned(o) ? null : hoursLeft(o.ready); return h === null ? null : Math.max(0, Math.round(h - since)); };
  const t = sheet<Order>(["What", "For", "#Quantity", "How far", "#Hours left", "#Escrow"], s.orders, (o) => {
    const item = text(o?.item ?? "", "What"), buyer = text(o?.buyer ?? (state.me || s.owner), "For", 30), qty = number(o?.qty ?? null, "Quantity"), how = pick("How far", STATES, o ? stateOf(o) : "making"), hours = number(o ? left(o) : null, "Hours left"), escrow = number(o?.escrow ?? null, "Escrow");
    return { cells: [suggest(item, findItem), buyer, qty, how, hours, escrow], read: (): Order | string | null => {
      const typed = item.value.trim(), n = numberOf(qty), h = numberOf(hours), e = numberOf(escrow);
      if (!typed && !n) return null;
      if (!typed) return "Say what each order is for.";
      if (!n) return `Say how many ${typed}, in whole numbers.`;
      if (h === undefined || e === undefined) return "Use whole numbers for the hours and the escrow.";
      const k = how.value, ready = k === "ready" ? "Ready" : k === "abandoned" ? "Abandoned" : h !== null ? `${h} hours` : o && !isReady(o) && !isAbandoned(o) && hoursLeft(o.ready) === null ? o.ready : "A long time";
      return { item: spelled(typed), buyer: buyer.value.trim(), qty: n, last: k === "waiting" ? "Not started" : o && !/^not started/i.test(o.last) ? o.last : "Worked on", ready, escrow: e };
    } };
  }, "Add another order");
  return card("Edit the orders", form([t.box, hint("The next time Barnacle reads the orders in the game, what it reads takes the place of this.")], () => {
    const got = t.read() as (Order | string | null)[], wrong = got.find((x): x is string => typeof x === "string");
    if (wrong) return wrong;
    const was = shoppeById(s.id) ?? s, unread = Math.max(0, was.ordersTotal - was.orders.length);
    state.form = null;
    void store({ shoppes: [withOrders(was, [...(got.filter(Boolean) as Order[]), ...Array<null>(unread).fill(null)], Date.now())] }).then(() => say("Orders saved.", () => void store({ shoppes: [was] })));
    return null;
  }, () => open(null)));
}

export function reminderForm(s: Shoppe): HTMLElement {
  const item = text("", "What to order"), qty = number(null, "How many"), why = text("", "What for");
  item.placeholder = "Large cannon balls…";
  return card("Remind me to order", form([el("div", { className: "bz-fields" }, field("What", suggest(item, findItem)), field("How many", qty), field("What for (optional)", why))], () => {
    const n = numberOf(qty), typed = item.value.trim();
    if (!typed) return "Say what to order.";
    if (!n) return "Say how many, in whole numbers.";
    const now = shoppeById(s.id) ?? s;
    state.form = null;
    void patch(now, { reminders: [...now.reminders, { id: crypto.randomUUID(), item: spelled(typed), qty: n, why: why.value.trim() || "Added by hand", at: Date.now() }] }).then(() => say("I'll remind you.", () => void patch(now, { reminders: now.reminders })));
    return null;
  }, () => open(null), "Add it"));
}

// ---------- Stock and prices ----------

export function stockForm(s: Shoppe): HTMLElement {
  const coffers = number(s.coffers, "PoE in the coffers");
  const t = sheet<StockLine>(["What", "#Have", "#Min", "#Max", "#Buying at", "#Selling at", "#Use/cost"], s.stock, (l) => {
    const item = text(l?.item ?? "", "What"), of = (k: "have" | "min" | "max" | "buy" | "sell" | "use", label: string) => number(l ? l[k] || (l[k] === 0 && k !== "min" && k !== "max" ? 0 : null) : null, label);
    const f = { have: of("have", "Have"), min: of("min", "Minimum"), max: of("max", "Maximum"), buy: of("buy", "Buying at"), sell: of("sell", "Selling at"), use: of("use", "Use/cost") };
    return { cells: [suggest(item, findItem), ...Object.values(f)], read: (): StockLine | string | null => {
      const typed = item.value.trim(), v = Object.fromEntries(Object.entries(f).map(([k, i]) => [k, numberOf(i)]));
      if (!typed) return Object.values(v).some((x) => x) ? "Say what each line is." : null;
      if (Object.values(v).some((x) => x === undefined)) return `Use whole numbers for ${typed}.`;
      return { item: spelled(typed), have: v.have ?? 0, min: v.min ?? 0, max: v.max ?? 0, buy: v.buy!, sell: v.sell!, use: v.use! };
    } };
  }, "Add another thing");
  return card("Edit stock and prices", form([field("PoE in the coffers", coffers), t.box, hint("Leave a price empty when it's switched off in the game. This only changes Barnacle, so set the same in the game. The next table you paste takes the place of this.")], () => {
    const got = t.read() as (StockLine | string | null)[], wrong = got.find((x): x is string => typeof x === "string"), coins = numberOf(coffers);
    if (wrong) return wrong;
    if (coins === undefined) return "Use a whole number for the coffers.";
    const stock = got.filter(Boolean) as StockLine[], twice = stock.find((l, i) => stock.findIndex((x) => x.item === l.item) < i);
    if (twice) return `${twice.item} is there twice.`;
    const was = shoppeById(s.id) ?? s, now = Date.now();
    state.form = null;
    void patch(was, { stock, stockAt: now, ...(coins !== was.coffers ? { coffers: coins, coffersAt: coins === null ? null : now } : {}) }).then(() => say("Stock and prices saved.", () => void patch(was, { stock: was.stock, stockAt: was.stockAt, coffers: was.coffers, coffersAt: was.coffersAt })));
    return null;
  }, () => open(null)));
}

// ---------- Records ----------

/** Saves a shoppe's lines and offers to take it back. */
async function keepLines(s: Shoppe, change: (lines: Line[]) => Line[], said: string) {
  await reloadLedgers(true);
  const old = ledgerOf(s.id), was = shoppeById(s.id) ?? s, lines = change(old.lines).map((l, i) => ({ l, i })).sort((a, b) => a.l.at - b.l.at || a.i - b.i).map((x) => x.l), last = seen(lines).at(-1)?.at ?? null;
  await storeLedger({ ...old, lines, spans: lines.length ? old.spans : [] }, { ...was, recordsAt: last });
  say(said, () => void storeLedger(old, { ...(shoppeById(s.id) ?? was), recordsAt: was.recordsAt }));
}
const time = (t: number) => { const d = new Date(t), i = el("input", { type: "time", ariaLabel: "Time", value: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` }); return i; };
const at = (d: HTMLInputElement, t: HTMLInputElement) => { const day = dateOf(d), m = /^(\d\d):(\d\d)/.exec(t.value); if (day === null) return null; const x = new Date(day); x.setHours(m ? Number(m[1]) : 0, m ? Number(m[2]) : 0); return x.getTime(); };

const KINDS: [string, string][] = [["sold", "Sold goods"], ["bought", "Bought goods"], ["bid", "Bid ticket"], ["rent", "Rent"], ["in", "Other PoE in"], ["out", "Other PoE out"], ["put", "My own PoE, put in"], ["took", "My own PoE, taken out"]];
/** A line written by hand, in the game's own words where it has them, so it's added up like the rest. */
export function recordForm(s: Shoppe, first = "sold"): HTMLElement {
  const kind = pick("What happened", KINDS, first), item = text("", "What"), qty = number(null, "How many"), coins = number(null, "PoE in all"), day = date(Date.now(), "Day"), hour = time(Date.now()), note = text("", "What for", 120);
  const what = field("What", suggest(item, findItem)), many = field("How many", qty), why = field("What for", note);
  const fit = () => { const goods = ["sold", "bought", "bid"].includes(kind.value); what.hidden = many.hidden = !goods; why.hidden = kind.value !== "in" && kind.value !== "out"; };
  kind.addEventListener("change", fit); fit();
  return card("Add a record", form([el("div", { className: "bz-fields" }, field("What happened", kind), what, many, why, field("PoE in all", coins), field("Day", day), field("Time", hour)),
    hint("For things the records don't have, or if you'd rather write it down yourself. If you also paste the game's record of it, it counts twice.")], () => {
    const k = kind.value, n = numberOf(qty), p = numberOf(coins), when = at(day, hour), typed = spelled(item.value), goods = k === "sold" || k === "bought" || k === "bid";
    if (goods && (!typed || !n)) return "Say what it was and how many.";
    if (!p) return "Say how much PoE it was, in whole numbers.";
    if (when === null) return "Pick the day.";
    const words = k === "bid" ? `${(state.me || "Somebody").replace(/\s/g, "")} placed a bid for ${num(n!)} units of ${typed} at ${num(Math.max(1, Math.round(p / n!)))} pieces of eight` : goods ? `${k === "sold" ? "Sold" : "Bought"} ${num(n!)} units of ${typed} ${k === "sold" ? "to" : "from"} somebody` : k === "rent" ? "Weekly tax collected." : k === "put" || k === "took" ? `${state.me || "You"} accessed the coffers.` : note.value.trim() || (k === "in" ? "Other PoE in" : "Other PoE out");
    const line: Line = { at: when, poe: ["sold", "in", "put"].includes(k) ? p : -p, text: words, hand: true };
    state.form = null;
    void keepLines(s, (all) => [...all, line], "Record added.");
    return null;
  }, () => open(null), "Add it"));
}
/** Changing one line. What the game wrote is kept under it. */
export function recordEdit(s: Shoppe, l: Line): HTMLElement {
  const now = l.by ?? l, way = pick("In or out", [["in", "Came in"], ["out", "Went out"], ["none", "No PoE"]], now.poe > 0 ? "in" : now.poe < 0 ? "out" : "none"), coins = number(Math.abs(now.poe) || null, "PoE"), day = date(now.at, "Day"), hour = time(now.at), says = text(now.text, "What it says", 300);
  const key = JSON.stringify([l.at, l.poe, l.text, l.by]), swap = (next: Line | null) => (all: Line[]) => { const i = all.findIndex((x) => JSON.stringify([x.at, x.poe, x.text, x.by]) === key); return i < 0 ? all : [...all.slice(0, i), ...(next ? [next] : []), ...all.slice(i + 1)]; };
  const { by: _, ...plain } = l;
  return el("div", { className: "record-edit" }, form([el("div", { className: "bz-fields" }, field("Day", day), field("Time", hour), field("In or out", way), field("PoE", coins)), field("What it says", says)], () => {
    const p = numberOf(coins), when = at(day, hour), words = says.value.trim();
    if (p === undefined || (way.value !== "none" && !p)) return "Use a whole number for the PoE.";
    if (when === null) return "Pick the day.";
    if (!words) return "Say what it was.";
    // The seconds aren't in the fields, and neither is anything the game didn't say
    const next = { at: Math.floor(now.at / 60_000) === Math.floor(when / 60_000) ? now.at : when, poe: way.value === "none" ? 0 : way.value === "in" ? p! : -p!, text: words };
    state.form = null;
    void keepLines(s, swap(l.hand ? { ...plain, ...next } : { ...plain, by: next }), "Record changed.");
    return null;
  }, () => open(null), "Save", button("Delete this record", "secondary small-btn", () => { state.form = null; void keepLines(s, swap(l.hand ? null : { ...plain, by: null }), "Record deleted."); }), ...(l.by ? [link("Back to what the game wrote", () => { state.form = null; void keepLines(s, swap(plain), "Back to what the game wrote."); })] : [])));
}
