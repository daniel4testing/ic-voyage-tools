// Barnacle for Business: how much of the labor a shoppe can use its staff give, as one bar. The sums are in biz-labor.ts.
import { small } from "./biz-look";
import { FULL } from "./biz-health";
import { tooMuch, useOf, type Extra, type Use } from "./biz-labor";
import { shoppes, staff, state } from "./biz-state";
import { LABORS, type Shoppe } from "./biz-types";
import { quiet } from "./history-look";
import { el } from "./util";

const hour = (v: number) => String(Math.round(v * 10) / 10).replace(/\.0$/, "");
/** Everybody's hours are shared out over all shoppes, so that's done once for all of them, and again when something changed. */
let kept: { all: unknown; ocean: string; minute: number; extra: Map<string, Extra> } | null = null;
export function laborOf(s: Shoppe): Use | null {
  const now = Date.now(), minute = Math.floor(now / 60_000);
  if (!kept || kept.all !== state.all || kept.ocean !== state.ocean || kept.minute !== minute) kept = { all: state.all, ocean: state.ocean, minute, extra: tooMuch(shoppes(), staff(), now) };
  return useOf(s, staff(), shoppes(), now, kept.extra.get(s.id) ?? { hours: 0, who: [], room: [] });
}
/** Null: nobody works there, or nobody's badge is filled in, so there's nothing to draw. */
function look(s: Shoppe) {
  const x = laborOf(s);
  if (!x || (!x.has && !x.perhaps && x.unset)) return null;
  const part = x.has / x.most, free = x.most - x.has;
  const [cls, word] = x.over >= 1 ? ["over", `${hour(x.over)} too much`] : part >= FULL ? ["full", "Full"] : part >= 0.6 ? ["room", `Room for ${hour(free)} more`] : ["low", `Not enough, room for ${hour(free)} more`];
  return { ...x, part, cls, word, scale: Math.max(x.most, x.has) };
}
type Seen = NonNullable<ReturnType<typeof look>>;
function bar(x: Seen, words: boolean): HTMLElement {
  const wide = (v: number) => `${(100 * v) / x.scale}%`;
  const b = el("div", { className: `lb-bar${words ? "" : " thin"}` }, ...LABORS.filter((l) => x.by[l] > 0).map((l) => { const i = el("i", { className: l, textContent: words && x.by[l] / x.scale > 0.05 ? hour(x.by[l]) : "" }); i.style.width = wide(x.by[l]); return i; }));
  if (x.perhaps && x.has < x.most) { const i = el("i", { className: "perhaps" }); i.style.width = wide(Math.min(x.perhaps, x.most - x.has)); b.append(i); }
  if (x.has > x.most) { const m = el("span", { className: "lb-most" }); m.style.left = wide(x.most); b.append(m); }
  b.setAttribute("role", "img"); b.setAttribute("aria-label", `Labor: ${hour(x.has)} of ${hour(x.most)} an hour. ${x.word}`);
  return b;
}
/** One line on the card of a shoppe. */
export function laborLine(s: Shoppe): HTMLElement[] {
  const x = look(s);
  return x ? [el("div", { className: `lb-line lb-${x.cls}` }, el("div", { className: "lb-top" }, el("span", { textContent: "Labor" }), el("b", { textContent: x.word })), bar(x, false))] : [];
}
/** Under the Health score, and on top of the shoppe's Staff tab, where there's no way to go. */
export function laborStrip(s: Shoppe, go: (() => void) | null): HTMLElement[] {
  const x = look(s);
  if (!x) return [];
  const key = (cls: string, text: string) => el("span", { className: "lb-key" }, el("i", { className: cls }), text);
  // Rent is the same however much is made, so an hour that isn't used makes the others dearer
  const week = 24 * 7, each = s.rent && x.has ? s.rent / (Math.min(x.has, x.most) * week) : null, best = s.rent ? s.rent / (x.most * week) : null, dear = each !== null && best !== null && each - best >= 0.05;
  return [el("div", { className: `lb lb-${x.cls}` }, el("div", { className: "lb-top" }, el("span", {}, el("b", { textContent: "Labor" }), quiet(`  ${hour(x.has)} of ${hour(x.most)} an hour, ${Math.round(100 * x.part)}%`)), el("span", {}, el("b", { className: "lb-word", textContent: x.word }), ...(go ? [" ", small("Look", go, "labor-look")] : []))), bar(x, true),
    el("div", { className: "lb-keys" }, ...LABORS.filter((l) => x.by[l] > 0).map((l) => key(l, `${l[0].toUpperCase()}${l.slice(1)}`)), ...(x.perhaps && x.has < x.most ? [key("perhaps", "Only when their other shoppes have no work")] : []),
      ...(dear ? [quiet(`Rent costs ${each!.toFixed(1)} PoE for each hour of labor. With all the labor it can use, that would be ${best!.toFixed(1)}.`)] : []), ...(x.unset ? [quiet(`${x.unset} not counted: no badge set.`)] : [])))];
}
