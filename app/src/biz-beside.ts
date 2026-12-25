// While Barnacle watches the game, the shoppe window is small and sits beside the game (2.0.0-beta.3). It lists what there is
// to know about the shoppe you're in, ticks off what it reads, and takes what you copy in the game, so a shoppe is set up
// in one go. The app itself moves the window (watch_beside in lib.rs).
import { invoke } from "@tauri-apps/api/core";
import { face } from "./biz-art";
import { BUSINESS_SIDE } from "./biz-db";
import type { PageRead } from "./biz-read";
import { SAYINGS } from "./biz-sayings";
import { setupSteps, type SetupStep, type StepKey } from "./biz-setup";
import { shoppeById } from "./biz-state";
import { LABORS, type Shoppe } from "./biz-types";
import { button, clock, num, shortDay } from "./history-look";
import { qhelp } from "./window-help";
import { $, el } from "./util";

interface Fresh { at: number; /** What was read, when it's more than the shoppe itself says. */ text?: string; /** There's more to do on that page. */ more?: boolean }
interface Seen { at: number; fresh: Partial<Record<StepKey, Fresh>>; /** Everybody on the staff list, and what each one earns once their page was open. */ staff: Map<string, string | null> }

export interface Beside {
  start: () => void; stop: () => void; on: () => boolean; draw: () => void;
  status: (text: string, reading: boolean, watching: boolean) => void;
  /** A page of this shoppe was read. */ read: (s: Shoppe, r: PageRead, whole: boolean | null) => void;
  /** This is the shoppe you're in. */ at: (s: Shoppe | null) => void;
  /** Something of this shoppe was pasted. */ pasted: (s: Shoppe, what: StepKey) => void;
  /** The shoppe you're in, as far as Barnacle knows. */ here: () => Shoppe | null;
}
export function beside(o: { stop: () => void; again: () => void; found: () => HTMLElement | null; paste: () => void }): Beside {
  let on = false, wanted = false, timer = 0, busy = false, text = "", reading = false, watching = false, here: string | null = null;
  /** The names of the staff are shown. */
  let names = false;
  const seen = new Map<string, Seen>();
  const of = (id: string) => { const g: Seen = seen.get(id) ?? { at: 0, fresh: {}, staff: new Map() }; seen.set(id, g); g.at = Date.now(); return g; };

  function step(x: SetupStep, g: Seen | undefined): HTMLElement {
    const f = g?.fresh[x.key], state = f?.more ? "more" : f ? "done" : x.done ? "old" : "", when = f?.at ?? x.at;
    const people = x.key !== "staff" || !g?.staff.size ? [] : [button(names ? "Hide names and pay" : "Names and pay", "link", () => { names = !names; draw(); }, "beside:names"), ...(!names ? [] : [el("small", { textContent: "Somebody earns something else? Click them in the game, or change it on the Staff page here." }), el("ul", { className: "beside-staff" }, ...[...g.staff].map(([n, pay]) => el("li", { className: pay ? "done" : "" }, el("span", { textContent: n }), el("small", { textContent: pay ?? "the shoppe's pay" }))))])];
    return el("li", { className: state }, el("span", { className: "tick", textContent: f?.more ? "…" : f || x.done ? "✓" : "○", ariaLabel: f?.more ? "Partly read" : f || x.done ? "Done" : "Not done yet" }),
      el("div", {}, el("b", { textContent: x.optional ? `${x.name} (optional)` : x.name }), el("small", { textContent: f?.text ?? (x.done ? x.has : `${x.how}.`) }), ...people),
      x.paste ? button("Paste", f || x.done ? "link" : "secondary small-btn", o.paste, `beside:${x.key}`) : el("small", { className: "quiet", textContent: x.done && when ? (new Date(when).toDateString() === new Date().toDateString() ? clock(when) : shortDay.format(when)) : "" }));
  }
  const draw = () => {
    const box = $("beside"), s = here ? shoppeById(here) : null, found = o.found();
    box.hidden = !on;
    document.body.classList.toggle("is-beside", on);
    if (!on) return;
    const others = [...seen].filter(([id]) => id !== here).sort((a, b) => b[1].at - a[1].at).map(([id]) => shoppeById(id)).filter((x): x is Shoppe => !!x).slice(0, 4);
    box.className = `beside ${watching ? (reading ? "reading" : "on") : "off"}`;
    const words = el("p", { className: "beside-now", textContent: text });
    words.setAttribute("role", "status");
    const at = (document.activeElement as HTMLElement | null)?.dataset?.k;
    box.replaceChildren(
      el("div", { className: "beside-top" }, face(!watching ? "sleepy" : reading ? "hungry" : s ? "cheer" : "calm"), el("div", {}, el("b", { className: "beside-light", textContent: watching ? (reading ? "Reading" : "Watching") : "Not watching" }), words)),
      ...(found ? [found] : []),
      ...(s ? [el("article", { className: "beside-shoppe" }, el("h2", {}, s.name, qhelp("shoppe-orders#setting-up-a-shoppe", "setting up a shoppe")), el("ol", { className: "beside-steps" }, ...setupSteps(s).map((x) => step(x, seen.get(s.id)))))] : watching && !found && !reading ? [el("p", { className: "beside-tip", textContent: SAYINGS.watching }), el("p", { className: "hint", textContent: "Go to one of your shoppes in the game. I'll list what to open and copy there." })] : []),
      ...(others.length ? [el("p", { className: "beside-others hint" }, "Also read: ", ...others.flatMap((x, i) => [...(i ? [", "] : []), button(x.name, "link", () => { here = x.id; draw(); }, `beside:at:${x.id}`)]))] : []),
      el("div", { className: "bz-row" }, watching ? button("Stop watching", "primary small-btn", o.stop, "beside-stop") : button("Watch again", "primary small-btn", o.again, "beside-again"), button("Full window", "secondary small-btn", full, "beside-full")));
    if (at) box.querySelector<HTMLElement>(`[data-k="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
  };
  /** Back to the whole window. It goes on watching if it was. */
  function full() { wanted = false; clearTimeout(timer); if (on) { on = false; void invoke("watch_full").catch(() => undefined); } draw(); }
  async function follow() {
    clearTimeout(timer);
    if (!wanted || busy) return;
    busy = true;
    try {
      const where = await invoke<string>("watch_beside", { side: localStorage.getItem(BUSINESS_SIDE) === "left" ? "left" : "right" });
      // Clicked away while it was moving
      if (!wanted) void invoke("watch_full").catch(() => undefined);
      else if (!on && /^(docked|flipped|corner|overlap)/.test(where)) { on = true; draw(); }
    } catch { /* stays as it is, and tries again */ } finally { busy = false; }
    if (wanted) timer = window.setTimeout(() => void follow(), 400);
  }
  return {
    on: () => on, draw, here: () => (here ? shoppeById(here) : null),
    start: () => { wanted = true; void follow(); },
    stop: full,
    status: (t, r, w) => { if (t === text && r === reading && w === watching) return; text = t; reading = r; watching = w; draw(); },
    at: (s) => { if (here === (s?.id ?? null)) return; here = s?.id ?? null; draw(); },
    pasted: (s, what) => { here = s.id; of(s.id).fresh[what] = { at: Date.now() }; draw(); },
    read: (s, r, whole) => {
      const g = of(s.id), at = Date.now();
      here = s.id;
      if (r.orders) { const n = r.orders.rows.filter(Boolean).length, all = r.orders.rows.length; g.fresh.orders = { at, more: n < all || whole === false, text: n < all ? `${num(n)} of ${num(all)}. Scroll down for the rest` : `${num(n)} read${whole ? ", and they add up" : whole === false ? ", but they don't add up. Check them" : ""}` }; }
      if (r.wages) g.fresh.wages = { at, more: Object.values(r.wages).some((w) => w === null), text: Object.values(r.wages).map((w) => w ?? "?").join(" / ") };
      if (r.staff) g.fresh.staff = { at, ...staffSaid(g.staff, r.staff) };
      draw();
    },
  };
}

/** Puts what was read of the Staff page into `list`, and says how far it is. */
export function staffSaid(list: Map<string, string | null>, r: NonNullable<PageRead["staff"]>): { text: string; more: boolean } {
  const inView = r.names.length + r.unread, all = r.count ?? inView;
  // The whole list is in view: whoever isn't on it was read wrong before, or left
  if (inView >= all) for (const n of [...list.keys()]) if (!r.names.includes(n)) list.delete(n);
  for (const n of r.names) if (!list.has(n)) list.set(n, null);
  if (r.open) {
    const best = [...LABORS].reverse().find((l) => r.open!.labor[l]?.can);
    list.set(r.open.pirate, best ? `${best}, ${num(r.open.labor[best]!.wage)} an hour` : "no labor here");
  }
  const n = list.size, paid = [...list.values()].filter(Boolean).length;
  if (n < all) {
    const lost = r.under === undefined ? "the pirate missing here" : r.under === null ? "the first pirate on the list" : `the pirate under ${r.under}`;
    return { more: true, text: r.unread || inView >= all ? `${num(n)} of ${num(all)} read. Click ${lost}, so I can read the name larger` : `${num(n)} of ${num(all)} read. Scroll the list for the rest` };
  }
  return { more: false, text: paid === n ? `${num(n)} read, and what each one earns` : paid ? `${num(n)} read, and what ${num(paid)} of them ${paid === 1 ? "earns" : "earn"}` : `${num(n)} read` };
}
