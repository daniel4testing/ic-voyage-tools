import "@fontsource/bree-serif/latin-400.css"; // the 2.0 look's heading font, bundled with the app
// The full history window. Reads the saved pillages itself (through its worker), so the main window does nothing for it.
import type { GroupRow, HistoryFilter, HistoryRow, HistoryView } from "./history-calc";
import { HISTORY_CHANNEL, HISTORY_WHO, type PillageRecord } from "./history-db";
import type { Answer, Ask } from "./history-worker";
import { $, el } from "./util";

const PAGE = 50;
const worker = new Worker(new URL("./history-worker.ts", import.meta.url), { type: "module" });
const waiting = new Map<number, (a: Answer) => void>();
let n = 0;
worker.onmessage = (e: MessageEvent<Answer>) => { waiting.get(e.data.n)?.(e.data); waiting.delete(e.data.n); };
type AskBody = Ask extends infer A ? (A extends Ask ? Omit<A, "n"> : never) : never;
const ask = (m: AskBody) => new Promise<Answer>((resolve, reject) => {
  const id = ++n;
  waiting.set(id, (a) => (a.error ? reject(new Error(a.error)) : resolve(a)));
  worker.postMessage({ ...m, n: id });
});

const filter: HistoryFilter = { days: 30, ship: null, route: null, rows: PAGE };
let opened: number | null = null; // the pillage whose battles are shown

const num = (v: number) => v.toLocaleString("en-US");
const short = (v: number | null) => (v === null ? "–" : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
const hm = (m: number | null) => (m === null ? "–" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`);
const pct = (won: number, of: number) => (of ? `${Math.round((100 * won) / of)}%` : "–");
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const shortDay = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });
const monthFormat = new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit" });

const td = (text: string, cls = "") => el("td", { className: cls, textContent: text });
const headRow = (...names: string[]) => el("tr", {}, ...names.map((x) => el("th", { className: x.startsWith("#") ? "num" : "", textContent: x.replace("#", "") })));
const table = (head: HTMLElement, rows: HTMLElement[]) => el("table", { className: "grid" }, el("thead", {}, head), el("tbody", {}, ...rows));

function groupTable(name: string, list: GroupRow[]) {
  const max = Math.max(1, ...list.map((g) => g.perHour ?? 0));
  return table(headRow(name, "PoE an hour", "#Won", "#KB", "#Pillages"), list.map((g) => {
    const bar = el("i");
    bar.style.width = `${(62 * (g.perHour ?? 0)) / max}%`;
    return el("tr", {}, td(g.name), el("td", { className: "barcell" }, bar, el("span", { textContent: short(g.perHour) })), td(pct(g.won, g.battles), "num"), td(num(g.kb), "num"), td(num(g.pillages), "num"));
  }));
}

function chart(c: HistoryView["chart"]) {
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag: string, attrs: Record<string, string | number>, text = "") => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    e.textContent = text;
    return e;
  };
  const W = 1180, H = 190, L = 46, B = 24, T = 18;
  const best = Math.max(1, ...c.bars.map((b) => b.perHour));
  const unit = 10 ** Math.floor(Math.log10(best)), top = [1, 2, 4, 5, 10].map((x) => x * unit).find((x) => x >= best)!;
  const step = (W - L) / Math.max(1, c.bars.length), y = (v: number) => T + (H - T - B) * (1 - v / top), w = Math.min(24, step * 0.7);
  const label = (at: number) => (c.by === "month" ? monthFormat : shortDay).format(at);
  const every = Math.ceil(c.bars.length / 12);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `PoE plundered an hour, by ${c.by}` });
  for (const v of [0, top / 2, top]) svg.append(s("line", { x1: L, x2: W, y1: y(v), y2: y(v), class: "gl" }), s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v ? short(v) : "0"));
  c.bars.forEach((b, i) => {
    const mid = L + i * step + step / 2;
    const bar = s("rect", { x: mid - w / 2, y: y(b.perHour), width: w, height: y(0) - y(b.perHour), class: "b", rx: 2 });
    bar.append(s("title", {}, `${label(b.at)}: ${num(Math.round(b.perHour))} PoE an hour`));
    svg.append(bar);
    if (i % every === 0) svg.append(s("text", { x: mid, y: H - 6, "text-anchor": "middle" }, label(b.at)));
  });
  return svg;
}

function detail(p: PillageRecord) {
  const greedy: Record<string, number> = Object.fromEntries(p.aboard.map((a) => [a, 0]));
  for (const b of p.battles) for (const [who, g] of Object.entries(b.greedies)) greedy[who] = (greedy[who] ?? 0) + g;
  const battles = table(headRow("Time", "Enemy", "Result", "#Plunder", "#Greedies", "#KB"), p.battles.map((b) => el("tr", {}, td(b.at.slice(0, 5)), td(b.enemy),
    td(b.won ? "Won" : "Lost", b.won ? "won" : "lost"), td(b.won ? num(b.plunder) : "–", "num"), td(num(Object.values(b.greedies).reduce((x, y) => x + y, 0)), "num"), td(b.won ? num(b.kb) : "–", "num"))));
  const aboard = table(headRow("Pirate", "#Greedies"), Object.entries(greedy).sort((a, b) => b[1] - a[1]).map(([who, g]) => el("tr", {}, td(who), td(num(g), "num"))));
  const cell = el("td", { colSpan: 9 }, el("div", { className: "detg" }, el("div", {}, el("h3", { textContent: "Battles" }), battles), el("div", {}, el("h3", { textContent: "Aboard" }), aboard)));
  return el("tr", { className: "det" }, cell);
}

function pillageRow(r: HistoryRow) {
  const btn = el("button", { className: "tw", textContent: `${opened === r.id ? "▾" : "▸"} ${dayFormat.format(r.endedAt)}` });
  const row = el("tr", { className: opened === r.id ? "open" : "" }, el("td", {}, btn), td(r.route ?? "–"), td(r.ship ?? "–"), td(hm(r.minutes), "num"), td(`${r.won} of ${r.battles}`, "num"),
    td(num(r.plunder), "num"), td(short(r.perHour), "num"), td(num(r.greedies), "num"), td(r.kb ? num(r.kb) : "–", r.kb ? "num kb" : "num"));
  btn.setAttribute("aria-expanded", String(opened === r.id));
  btn.addEventListener("click", () => { opened = opened === r.id ? null : r.id; void render(); });
  return row;
}

const options = (id: string, all: string, names: string[], now: string | null) => {
  $<HTMLSelectElement>(id).replaceChildren(el("option", { value: "", textContent: all }), ...names.map((x) => el("option", { value: x, textContent: x, selected: x === now })));
};

let drawing = 0;
async function render() {
  const mine = ++drawing;
  const { view: v } = await ask({ ask: "view", filter: { ...filter } });
  const p = opened === null ? null : (await ask({ ask: "pillage", id: opened })).pillage;
  if (mine !== drawing || !v) return; // a newer choice is on its way
  const kpi = (b: string, t: string) => el("div", {}, el("b", { textContent: b }), el("span", { textContent: t }));
  $("kpis").replaceChildren(kpi(short(v.total.perHour), "PoE plundered an hour"), kpi(short(v.total.plunder), "PoE plundered"),
    kpi(pct(v.total.won, v.total.battles), `battles won (${num(v.total.won)} of ${num(v.total.battles)})`), kpi(num(v.total.kb), "Kraken's blood"), kpi(num(v.matching), `pillages, ${hm(v.total.avgMinutes)} on average`));
  $("chart-title").textContent = `PoE plundered an hour, by ${v.chart.by}`;
  $("chart").replaceChildren(chart(v.chart));
  $("rows").replaceChildren(...v.rows.flatMap((r) => (p && r.id === opened ? [pillageRow(r), detail(p)] : [pillageRow(r)])));
  $("more").hidden = v.matching <= v.rows.length;
  $("more").textContent = `Show ${Math.min(PAGE, v.matching - v.rows.length)} more (${num(v.matching - v.rows.length)} left)`;
  $("by-ship").replaceChildren(groupTable("Ship", v.byShip));
  $("by-day").replaceChildren(groupTable("Day", v.byDay));
  $("mates").replaceChildren(table(headRow("Pirate", "#Pillages", "#Greedies", "#Per pillage", "#Last sailed"),
    v.mates.map((m) => el("tr", {}, td(m.pirate), td(num(m.pillages), "num"), td(num(m.greedies), "num"), td((m.greedies / m.pillages).toFixed(1), "num"), td(dayFormat.format(m.last), "num")))));
  options("ship", "Every ship", v.ships, filter.ship);
  options("route", "Every route", v.routes, filter.route);
  $("nothing").hidden = v.matching > 0;
  document.body.dataset.ready = String(v.matching);
}

async function reload() {
  const who = localStorage.getItem(HISTORY_WHO) ?? "default";
  const [pirate, ocean] = who.split("@");
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  $("whose").textContent = ocean ? `${cap(pirate)} on ${cap(ocean)}. Kept on this PC.` : "Kept on this PC.";
  try { await ask({ ask: "load", who }); await render(); }
  catch (e) { $("nothing").hidden = false; $("nothing").textContent = `Your saved pillages couldn't be read (${String(e)}).`; }
}

for (const b of document.querySelectorAll<HTMLButtonElement>("[data-days]")) {
  b.addEventListener("click", () => {
    for (const o of document.querySelectorAll("[data-days]")) o.classList.toggle("on", o === b);
    filter.days = b.dataset.days ? Number(b.dataset.days) : null;
    filter.rows = PAGE;
    void render();
  });
}
$("ship").addEventListener("change", (e) => { filter.ship = (e.target as HTMLSelectElement).value || null; filter.rows = PAGE; void render(); });
$("route").addEventListener("change", (e) => { filter.route = (e.target as HTMLSelectElement).value || null; filter.rows = PAGE; void render(); });
$("more").addEventListener("click", () => { filter.rows += PAGE; void render(); });
new BroadcastChannel(HISTORY_CHANNEL).onmessage = () => void reload();
void reload();
