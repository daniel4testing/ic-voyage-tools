// Small pieces the Barnacle for Business window is drawn from, beside those of the history window (history-look.ts).
import { daysTo, type Shoppe, type Size, SIZES } from "./biz-types";
import type { Level } from "./biz-due";
import { button, day, num } from "./history-look";
import { el, selectEl } from "./util";

export const card = (title: string, ...body: (Node | string)[]) => el("section", { className: "hp" }, ...(title ? [el("h2", { textContent: title })] : []), ...body);
/** A card whose heading has something on its right: a button, a number. */
export const cardWith = (title: string, right: Node, ...body: (Node | string)[]) => el("section", { className: "hp" }, el("h2", {}, title, el("span", { className: "right" }, right)), ...body);
/** One big number. `icon`: one of the pixel icons (icons.css). */
export const kpi = (b: string, t: string, cls = "", icon = "") => { const d = el("div", { className: cls }, el("b", { textContent: b }), el("span", { textContent: t })); if (icon) d.dataset.kpi = icon; return d; };
export const line = (left: Node | string, right: Node | string = "") => el("div", { className: "bz-line" }, el("div", {}, left), el("div", { className: "bz-right" }, right));
export const two = (a: string, b: string) => el("span", {}, el("b", { textContent: a }), el("small", { className: "isl quiet", textContent: b }));
export const row = (...c: (Node | string)[]) => el("div", { className: "bz-row" }, ...c);
export const head = (title: string, small: string, ...right: Node[]) => el("div", { className: "bz-title" }, el("h1", {}, title, ...(small ? [el("small", { textContent: small })] : [])), row(...right));
export const hint = (t: string, more = "") => el("p", { className: `hint ${more}`.trim(), textContent: t });
export const levelClass: Record<Level, string> = { bad: "lost", soon: "kb", good: "won", info: "quiet" };
export const small = (text: string, go: () => void, key = "") => button(text, "secondary small-btn", go, key);
export const main = (text: string, go: () => void, key = "") => button(text, "primary small-btn", go, key);
export const link = (text: string, go: () => void, key = "") => button(text, "link", go, key);
export const poe = (v: number) => num(v);
/** "121.5" for a small amount, "2,052" for a large one. */
export const price = (v: number) => (Math.abs(v) < 1000 && v % 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : num(v));
export const sizeName = (s: Shoppe) => (s.size === "shoppe" ? s.trade : s.size === "upgraded" ? `Upgraded ${s.trade.toLowerCase()}` : `${s.trade}, ${SIZES[s.size as Size].name.toLowerCase()}`);
export const dueDay = (t: number, now: number) => { const d = daysTo(t, now); return d === 0 ? "Today" : d === 1 ? "Tomorrow" : d < 0 ? `${day(t)}, passed` : day(t); };

/** A labelled field. */
export const field = (label: string, input: HTMLElement) => el("label", { className: "bz-field" }, el("span", { textContent: label }), input);
export const text = (value: string, label: string, max = 60) => el("input", { type: "text", value, maxLength: max, ariaLabel: label, autocomplete: "off", spellcheck: false });
export const number = (value: number | null, label: string, placeholder = "") => el("input", { type: "text", inputMode: "numeric", value: value === null ? "" : String(value), ariaLabel: label, placeholder, className: "bz-num", autocomplete: "off" });
export const date = (value: number | null, label: string) => el("input", { type: "date", value: value === null ? "" : toInput(value), ariaLabel: label });
export const pick = selectEl;
const toInput = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** The start of the day picked, here. Null when it's empty. */
export const dateOf = (i: HTMLInputElement) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(i.value); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null; };
/** A whole number of 0 or more. Null when it's empty, undefined when it isn't a number. */
export const numberOf = (i: HTMLInputElement): number | null | undefined => { const t = i.value.trim().replace(/[,.\s]/g, ""); return t === "" ? null : /^\d{1,9}$/.test(t) ? Number(t) : undefined; };
/** A price: "4", "4.5" or "1,200". Null when it's empty, undefined when it isn't one. */
export const priceOf = (i: HTMLInputElement): number | null | undefined => { const t = i.value.replace(/\s/g, ""); return t === "" ? null : /^\d{1,3}([.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, "")) : /^\d{1,9}([.,]\d{1,2})?$/.test(t) ? Number(t.replace(",", ".")) : undefined; };
export const check = (label: string, on: boolean) => { const i = el("input", { type: "checkbox", className: "ck", checked: on }); return { input: i, box: el("label", { className: "bz-check" }, i, label) }; };
/** A form that saves with Enter or its button. `save` says what's wrong, or null when it's saved. */
export function form(body: Node[], save: () => string | null, cancel: () => void, word = "Save", ...more: Node[]): HTMLFormElement {
  const wrong = el("p", { className: "hint warn", hidden: true });
  wrong.setAttribute("role", "alert");
  const f = el("form", { className: "bz-form" }, ...body, wrong, row(el("button", { type: "submit", className: "primary small-btn", textContent: word }), link("Cancel", cancel), ...more));
  f.addEventListener("submit", (e) => { e.preventDefault(); const said = save(); wrong.textContent = said ?? ""; wrong.hidden = !said; });
  f.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); cancel(); } });
  return f;
}
/** A row above each kind, when there's more than one. `list` is in the order of the kinds. */
export function byKind<T>(list: T[], kind: (x: T) => string, wide: number, rowOf: (x: T) => HTMLElement): HTMLElement[] {
  const more = new Set(list.map(kind)).size > 1;
  return list.flatMap((x, i) => { const k = kind(x); return [...(more && (!i || kind(list[i - 1]) !== k) ? [el("tr", { className: "kind" }, el("th", { colSpan: wide, scope: "colgroup", textContent: k }))] : []), rowOf(x)]; });
}
