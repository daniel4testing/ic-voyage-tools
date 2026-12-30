// While Barnacle watches the game, the shoppe window is small and sits beside the game (2.0.0-beta.3). It lists what there is
// to know about the shoppe you're in, ticks off what it reads, and takes what you copy in the game, so a shoppe is set up
// in one go. The app itself moves the window (watch_beside in lib.rs).
import { invoke } from "@tauri-apps/api/core";
import { face } from "./biz-art";
import { BUSINESS_SIDE } from "./biz-db";
import type { PageRead } from "./biz-read";
import { SAYINGS } from "./biz-sayings";
import { lastLook } from "./biz-share";
import { ago as since } from "./biz-share-page";
import { setupSteps, type SetupStep, type StepKey } from "./biz-setup";
import { shoppeById, shoppes, staff, state } from "./biz-state";
import { nameNow } from "./biz-names";
import { ordersNews, staffNews, wagesNews } from "./biz-news";
import { LABORS, type Order, type Shoppe } from "./biz-types";
import { button, clock, num, shortDay } from "./history-look";
import { qhelp } from "./window-help";
import { $, el } from "./util";

/** How long something that was just read stands out. */
const NEW_MS = 6000;
const ago = (at: number) => (Date.now() - at < 60_000 ? "just now" : `at ${clock(at)}`);

/** Where the orders are that weren't in view yet: further down, or a part that was scrolled over too fast. */
export function toScroll(rows: unknown[]): string {
  const gap = rows.findIndex((r) => !r);
  return rows.slice(gap).some(Boolean) ? `Scroll back up to around order ${num(gap + 1)}: that part went by too fast` : "Scroll down for the rest";
}
interface Fresh { at: number; /** What was read, when it's more than the shoppe itself says. */ text?: string; /** What's different from before. Empty: nothing. Null: there was nothing to compare with. */ news: string[] | null; /** There's more to do on that page. */ more?: boolean }
interface Seen { at: number; fresh: Partial<Record<StepKey, Fresh>>; /** Everybody on the staff list, and what each one earns once their page was open. */ staff: Map<string, string | null>; /** The last whole table of orders before the one that's being read. */ orders: Order[] | null }

export interface Beside {
  start: () => void; stop: () => void; on: () => boolean; draw: () => void;
  status: (text: string, reading: boolean, watching: boolean) => void;
  /** A page of this shoppe was read. */ read: (s: Shoppe, r: PageRead, whole: boolean | null, before: Shoppe | null, crew: string[]) => void;
  /** One of its pages was opened again, and nothing on it changed. */ again: (s: Shoppe, page: StepKey) => void;
  /** This is the shoppe you're in. */ at: (s: Shoppe | null) => void;
  /** Something of this shoppe was pasted. */ pasted: (s: Shoppe, what: StepKey, news: string[] | null) => void;
  /** The shoppe you're in, as far as Barnacle knows. */ here: () => Shoppe | null;
}
export function beside(o: { stop: () => void; again: () => void; found: () => HTMLElement | null; paste: () => void; /** Barney's pop-ups over the game. */ tips: { on: () => boolean; turn: (on: boolean) => void } }): Beside {
  let on = false, wanted = false, timer = 0, busy = false, text = "", reading = false, watching = false, here: string | null = null;
  /** The names of the staff are shown. */
  let names = false;
  const seen = new Map<string, Seen>();
  /** After a reboot, orders of a renamed shoppe get its new name: that's not a new order. */
  const under = (l: Order[]) => l.map((o) => ({ ...o, buyer: nameNow(o.buyer, shoppes()) }));
  /** Keeps what was new a moment longer: scrolling back, or clicking a pirate, reads the same page once more. */
  const put = (g: Seen, key: StepKey, f: Fresh) => { const was = g.fresh[key]; g.fresh[key] = was?.news?.length && f.news && !f.news.length && f.at - was.at < 60_000 ? { ...f, at: was.at, news: was.news } : f; };
  const of = (id: string) => { const g: Seen = seen.get(id) ?? { at: 0, fresh: {}, staff: new Map(), orders: null }; seen.set(id, g); g.at = Date.now(); return g; };

  function step(x: SetupStep, g: Seen | undefined, s: Shoppe): HTMLElement {
    // In a shared shoppe: who did this one last, so it isn't done twice. What you just read yourself says so already
    const l = state.links.get(s.id), look = l && !l.ended ? lastLook(s, x.key, x.at, l) : null, had = g?.fresh[x.key], by = look && (!had || (!look.you && look.at > had.at)) ? look : null;
    const f = by ? undefined : had, cls = f?.more ? "more" : f ? "done" : x.done ? "old" : "", when = f?.at ?? x.at;
    const people = x.key !== "staff" || !g?.staff.size ? [] : [button(names ? "Hide names and pay" : "Names and pay", "link", () => { names = !names; draw(); }, "beside:names"), ...(!names ? [] : [el("small", { textContent: "Somebody earns something else? Click them in the game, or change it on the Staff page here." }), el("ul", { className: "beside-staff" }, ...[...g.staff].map(([n, pay]) => el("li", { className: pay ? "done" : "" }, el("span", { textContent: n }), el("small", { textContent: pay ?? "the shoppe's pay" }))))])];
    const said = f && !f.more ? [el("small", { className: `news${Date.now() - f.at < NEW_MS ? " fresh" : ""}${f.news?.length ? " more-news" : ""}`, textContent: `${f.news?.length ? "Updated" : f.news ? "Looked again" : "Read"} ${ago(f.at)}${f.news ? `: ${f.news.join(", ") || "nothing new"}` : ""}` })] : [];
    return el("li", { className: cls }, el("span", { className: "tick", textContent: f?.more ? "…" : f || x.done ? "✓" : "○", ariaLabel: f?.more ? "Partly read" : f || x.done ? "Done" : "Not done yet" }),
      el("div", {}, el("b", { textContent: x.optional ? `${x.name} (optional)` : x.name }), el("small", { textContent: f?.text ?? (x.done ? x.has : `${x.how}.`) }), ...(by ? [el("small", { className: `by${!by.you && by.who && Date.now() - by.at < 86_400_000 ? " theirs" : ""}` }, "Updated ", since(by.at), ...(by.you ? [" by you"] : by.who ? [` by ${by.who}`] : []))] : []), ...said, ...people),
      x.paste ? button("Paste", f || x.done ? "link" : "secondary small-btn", o.paste, `beside:${x.key}`) : el("small", { className: "quiet", textContent: !f && !by && x.done && when ? (new Date(when).toDateString() === new Date().toDateString() ? clock(when) : shortDay.format(when)) : "" }));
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
    const pops = el("input", { type: "checkbox", checked: o.tips.on(), onchange: () => o.tips.turn(pops.checked) });
    pops.dataset.k = "beside:tips";
    const at = (document.activeElement as HTMLElement | null)?.dataset?.k;
    box.replaceChildren(
      el("div", { className: "beside-top" }, face(!watching ? "sleepy" : reading ? "hungry" : s ? "cheer" : "calm"), el("div", {}, el("b", { className: "beside-light", textContent: watching ? (reading ? "Reading…" : "Watching") : "Not watching" }), words)),
      ...(found ? [found] : []),
      ...(s ? [el("article", { className: "beside-shoppe" }, el("h2", {}, s.name, qhelp("shoppe-orders#setting-up-a-shoppe", "setting up a shoppe")), el("ol", { className: "beside-steps" }, ...setupSteps(s).map((x) => step(x, seen.get(s.id), s))), ...(watching ? [el("p", { className: "hint keep", textContent: "What you copy in the game comes in by itself. Paste does it by hand." })] : []))] : watching && !found && !reading ? [el("p", { className: "beside-tip", textContent: SAYINGS.watching }), el("p", { className: "hint", textContent: "Go to one of your shoppes in the game. I'll list what to open and copy there." })] : []),
      ...(others.length ? [el("p", { className: "beside-others hint" }, "Also read: ", ...others.flatMap((x, i) => [...(i ? [", "] : []), button(x.name, "link", () => { here = x.id; draw(); }, `beside:at:${x.id}`)]))] : []),
      el("label", { className: "beside-tips" }, pops, "Barney shows me what to copy, in the game", qhelp("shoppe-orders#barney-in-the-game", "Barney in the game")),
      el("div", { className: "bz-row" }, watching ? button("Stop watching", "primary small-btn", o.stop, "beside-stop") : button("Watch again", "primary small-btn", o.again, "beside-again"), button("Full window", "secondary small-btn", full, "beside-full")));
    if (at) box.querySelector<HTMLElement>(`[data-k="${CSS.escape(at)}"]`)?.focus({ preventScroll: true });
  };
  /** Back to the whole window. It goes on watching if it was. */
  function full() { wanted = false; clearTimeout(timer); if (on) { on = false; void invoke("watch_full").catch(() => undefined); } draw(); }
  // "Just now" turns into a time, and what stood out stops standing out
  setInterval(() => { if (on && !o.found() && [...seen.values()].some((g) => Object.values(g.fresh).some((f) => Date.now() - f.at < 80_000))) draw(); }, 10_000);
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
    pasted: (s, what, news) => { here = s.id; of(s.id).fresh[what] = { at: Date.now(), news }; draw(); },
    again: (s, page) => { const g = of(s.id), f = g.fresh[page]; if (!f || f.more) return; put(g, page, { ...f, at: Date.now(), news: [] }); draw(); },
    read: (s, r, whole, before, crew) => {
      const g = of(s.id), at = Date.now();
      // While a long table is being scrolled, what's saved is only part of it: compare with the whole one from before
      if (before && before.ordersAt !== null && before.orders.length === before.ordersTotal) g.orders = before.orders;
      here = s.id;
      if (r.orders) { const n = r.orders.rows.filter(Boolean).length, all = r.orders.rows.length; put(g, "orders", { at, news: n < all || !g.orders ? null : ordersNews(under(g.orders), under(s.orders)), more: n < all || whole === false, text: !all ? "No orders right now" : n < all ? `${num(n)} of ${num(all)}. ${toScroll(r.orders.rows)}` : `${num(n)} read${whole ? ", and they add up" : whole === false ? ", but they don't add up. Check them" : ""}` }); }
      if (r.wages) put(g, "wages", { at, news: before && LABORS.some((l) => before.wages[l] !== null) ? wagesNews(before, s) : null, more: Object.values(r.wages).some((w) => w === null), text: Object.values(r.wages).map((w) => w ?? "?").join(" / ") });
      if (r.staff) put(g, "staff", { at, news: crew.length ? staffNews(crew, staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id)).map((h) => h.pirate)) : null, ...staffSaid(g.staff, r.staff) });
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
