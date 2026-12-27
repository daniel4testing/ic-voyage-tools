// Small pieces the history window is drawn from.
import { SHIPS, shipImageUrl } from "./ships";
import { shipName, type Shown } from "./run-edits";
import { el } from "./util";

export const num = (v: number) => Math.round(v).toLocaleString("en-US");
export const dash = (v: number | null | undefined) => (v === null || v === undefined ? "–" : num(v));
export const short = (v: number | null | undefined) => (v === null || v === undefined ? "–" : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 10_000 ? `${Math.round(v / 1000)}k` : num(v));
export const hm = (m: number | null) => (m === null ? "–" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`);
export const dayFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
const withYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** "Tue 22 Dec", with the year once it's another one. */
export const day = (t: number) => (new Date(t).getFullYear() === new Date().getFullYear() ? dayFormat : withYear).format(t);
export const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
export const clock = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

export const td = (content: string | Node, cls = "") => el("td", { className: cls }, content);
/** Column names; "#" in front means numbers, lined up on the right. */
export const headRow = (...names: string[]) => el("thead", {}, el("tr", {}, ...names.map((x) => el("th", { className: x.startsWith("#") ? "num" : "", textContent: x.replace("#", "") }))));
export const table = (head: HTMLElement | null, rows: HTMLElement[], cls = "") => el("div", { className: "scroll" }, el("table", { className: `grid ${cls}` }, ...(head ? [head] : []), el("tbody", {}, ...rows)));
export const section = (title: string, small: string, ...body: (Node | string)[]) => el("section", { className: "hp" }, el("h2", {}, title, ...(small ? [el("small", { textContent: small })] : [])), ...body);
export const quiet = (t: string) => el("span", { className: "quiet", textContent: t });
export function button(text: string, cls: string, go: (b: HTMLButtonElement) => void, key = ""): HTMLButtonElement {
  const b = el("button", { type: "button", className: cls, textContent: text });
  if (key) b.dataset.k = key; // so the keyboard's place is kept when the list is drawn again
  b.addEventListener("click", () => go(b));
  return b;
}
/** The ship's picture; its name when Barnacle has no picture of it. */
export function shipPic(ship: string | null): Node {
  const known = SHIPS.find((s) => s.name === shipName(ship));
  return known ? el("img", { src: shipImageUrl(known), alt: known.name, title: known.name }) : quiet(shipName(ship) ?? "");
}
export const tagFor = (label: Shown["label"]) => (label ? [el("span", { className: label === "all" ? "pill" : "pill some", textContent: label === "all" ? "Manually edited" : "Some numbers edited" })] : []);

/** A bar chart with one number on each bar. */
export function bars(label: string, list: { value: number; name: string; sub: string }[]): SVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const s = (tag: string, attrs: Record<string, string | number>, text = "") => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    e.textContent = text;
    return e;
  };
  const W = 760, H = 210, L = 48, B = 40, T = 20;
  const most = Math.max(1, ...list.map((b) => b.value));
  const unit = 10 ** Math.floor(Math.log10(most)), top = [1, 1.5, 2, 3, 4, 5, 8, 10].map((x) => x * unit).find((x) => x >= most)!;
  const step = (W - L) / Math.max(1, list.length), y = (v: number) => T + (H - T - B) * (1 - v / top);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label}: ${list.map((b) => `${b.name} ${num(b.value)}`).join(", ")}` });
  for (const v of top >= 2 ? [0, top / 2, top] : [0, top]) svg.append(s("line", { x1: L, x2: W, y1: y(v), y2: y(v), class: "gl" }), s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, short(v)));
  list.forEach((b, i) => {
    const m = L + i * step + step / 2, h = y(0) - y(b.value), r = Math.min(4, h);
    const bar = s("path", { class: "b", d: `M${m - 12} ${y(0)}V${y(b.value) + r}q0 -${r} ${r} -${r}h${24 - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z` });
    bar.append(s("title", {}, `${b.name}: ${num(b.value)} (${b.sub})`));
    svg.append(bar, s("text", { class: "v", x: m, y: y(b.value) - 6, "text-anchor": "middle" }, num(b.value)),
      s("text", { x: m, y: H - 22, "text-anchor": "middle" }, b.name), s("text", { x: m, y: H - 6, "text-anchor": "middle" }, b.sub));
  });
  return svg;
}
