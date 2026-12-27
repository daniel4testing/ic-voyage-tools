// A text field with a short list of suggestions under it while you type (islands, route names). Anything else can be typed too.
import { el } from "./util";
import { findIslands } from "./islands";

let ids = 0;
/** Wraps `input`; the returned element goes on the page in its place. */
export function suggest(input: HTMLInputElement, find: (typed: string) => string[], onPick: (value: string) => void = () => {}): HTMLElement {
  const list = el("ul", { className: "dd", id: `dd-${++ids}`, hidden: true });
  list.setAttribute("role", "listbox");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.autocomplete = "off";
  let found: string[] = [], at = -1;
  const close = () => { list.hidden = true; at = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const pick = (v: string) => { input.value = v; close(); onPick(v); };
  const draw = () => {
    const typed = input.value.trim().toLowerCase();
    list.replaceChildren(...found.map((x, i) => {
      const from = x.toLowerCase().indexOf(typed);
      const li = el("li", { className: i === at ? "on" : "", id: `${list.id}-${i}` }, ...(from < 0 || !typed ? [x] : [x.slice(0, from), el("mark", { textContent: x.slice(from, from + typed.length) }), x.slice(from + typed.length)] as (Node | string)[]));
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === at));
      li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(x); }); // before the field loses the focus
      return li;
    }));
    list.hidden = !found.length;
    input.setAttribute("aria-expanded", String(!list.hidden));
    if (at >= 0) input.setAttribute("aria-activedescendant", `${list.id}-${at}`); else input.removeAttribute("aria-activedescendant");
  };
  const look = () => { found = find(input.value).filter((x) => x !== input.value); at = -1; draw(); };
  input.addEventListener("input", look);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (e) => {
    if (list.hidden) { if (e.key === "ArrowDown") { look(); e.preventDefault(); } return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { at = (at + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length; draw(); e.preventDefault(); }
    else if (e.key === "Enter") { pick(found[Math.max(0, at)]); e.preventDefault(); }
    else if (e.key === "Escape") { close(); e.stopPropagation(); }
  });
  close();
  return el("span", { className: "ty" }, input, list);
}

// ---------- Routes ----------

export interface Route { name: string; from: string; to: string }
const key = (who: string) => `ivt_routes:${who}`;
export function savedRoutes(who: string): Route[] {
  try { const l = JSON.parse(localStorage.getItem(key(who)) ?? "[]"); return Array.isArray(l) ? l : []; } catch { return []; }
}
/** Remembered so the next pillage on it needs only the name. */
export function rememberRoute(who: string, r: Route) {
  if (!r.name) return;
  localStorage.setItem(key(who), JSON.stringify([r, ...savedRoutes(who).filter((x) => x.name.toLowerCase() !== r.name.toLowerCase())].slice(0, 50)));
}

/** The three route fields: a free name, and the start and finish islands of the pirate's ocean. */
export function routeFields(who: string, now: Partial<Route>) {
  const ocean = who.split("@")[1] ?? "";
  const field = (value = "", max = 40): HTMLInputElement => el("input", { type: "text", value, maxLength: max });
  const name = field(now.name), from = field(now.from, 60), to = field(now.to, 60);
  const routes = savedRoutes(who);
  const nameBox = suggest(name, (t) => routes.map((r) => r.name).filter((x) => x.toLowerCase().includes(t.trim().toLowerCase())).slice(0, 6), (v) => {
    const r = routes.find((x) => x.name === v);
    if (r) { from.value = r.from; to.value = r.to; }
  });
  const label = (text: string, box: HTMLElement): HTMLElement => el("label", {}, text, box);
  return {
    parts: [label("Route name", nameBox), label("Start island", suggest(from, (t) => findIslands(ocean, t))), label("Finish island", suggest(to, (t) => findIslands(ocean, t)))],
    name, from, to,
    value: (): Route => ({ name: name.value.trim(), from: from.value.trim(), to: to.value.trim() }),
  };
}
