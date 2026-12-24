// While Barnacle watches the game, the shoppe window is small and sits beside the game (2.0.0-beta.4), so you can see
// that it's watching and what it has read. The app itself moves the window (watch_beside in lib.rs).
import { invoke } from "@tauri-apps/api/core";
import { face } from "./biz-art";
import { BUSINESS_SIDE } from "./biz-db";
import type { PageRead } from "./biz-read";
import { SAYINGS } from "./biz-sayings";
import { button, clock, num } from "./history-look";
import { $, el } from "./util";

const PAGES = [["orders", "Orders"], ["wages", "Wages"], ["staff", "Staff"]] as const;
type Page = (typeof PAGES)[number][0];
interface Got { name: string; at: number; pages: Partial<Record<Page, { text: string; at: number; more: boolean }>> }

export interface Beside { start: () => void; stop: () => void; on: () => boolean; status: (text: string, reading: boolean, watching: boolean) => void; read: (r: PageRead, whole: boolean | null) => void; draw: () => void }
export function beside(o: { stop: () => void; again: () => void; found: () => HTMLElement | null }): Beside {
  let on = false, wanted = false, timer = 0, busy = false, text = "", reading = false, watching = false;
  const got = new Map<string, Got>();

  const draw = () => {
    const box = $("beside");
    box.hidden = !on;
    document.body.classList.toggle("is-beside", on);
    if (!on) return;
    const list = [...got.values()].sort((a, b) => b.at - a.at).slice(0, 4), found = o.found();
    box.className = `beside ${watching ? (reading ? "reading" : "on") : "off"}`;
    const words = el("p", { className: "beside-now", textContent: text });
    words.setAttribute("role", "status");
    box.replaceChildren(
      el("div", { className: "beside-top" }, face(!watching ? "sleepy" : reading ? "hungry" : list.length ? "cheer" : "calm"), el("div", {}, el("b", { className: "beside-light", textContent: watching ? (reading ? "Reading" : "Watching") : "Not watching" }), words)),
      ...(found ? [found] : []),
      ...(list.length ? list.map((g) => el("article", { className: "beside-shoppe" }, el("h2", { textContent: g.name }), el("ul", {}, ...PAGES.map(([k, name]) => {
        const p = g.pages[k];
        return el("li", { className: p ? (p.more ? "more" : "done") : "" }, el("span", { className: "tick", textContent: p ? (p.more ? "…" : "✓") : "○", ariaLabel: p ? (p.more ? "Partly read" : "Read") : "Not read yet" }), el("span", {}, el("b", { textContent: name }), el("small", { textContent: p ? p.text : "Not opened yet" })), ...(p ? [el("small", { className: "quiet", textContent: clock(p.at) })] : []));
      })))) : watching ? [el("p", { className: "beside-tip", textContent: SAYINGS.watching }), el("p", { className: "hint", textContent: "In the game, open a shoppe's Manage Orders, Wages and Charged rates, or Staff. What I read shows up here." })] : []),
      el("div", { className: "bz-row" }, watching ? button("Stop watching", "primary small-btn", o.stop, "beside-stop") : button("Watch again", "primary small-btn", o.again, "beside-again"), button("Full window", "secondary small-btn", full, "beside-full")));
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
    on: () => on, draw,
    start: () => { wanted = true; void follow(); },
    stop: full,
    status: (t, r, w) => { if (t === text && r === reading && w === watching) return; text = t; reading = r; watching = w; draw(); },
    read: (r, whole) => {
      if (!r.panel) return;
      const key = `${r.panel.name}|${r.panel.trade}`, now = Date.now(), g = got.get(key) ?? { name: r.panel.name, at: now, pages: {} };
      g.at = now;
      if (r.orders) { const n = r.orders.rows.filter(Boolean).length, all = r.orders.rows.length; g.pages.orders = { at: now, more: n < all || whole === false, text: n < all ? `${num(n)} of ${num(all)}. Scroll down for the rest` : `${num(n)} read${whole ? ", and they add up" : whole === false ? ", but they don't add up. Check them" : ""}` }; }
      if (r.wages) g.pages.wages = { at: now, more: Object.values(r.wages).some((w) => w === null), text: Object.values(r.wages).map((w) => w ?? "?").join(" / ") };
      if (r.staff) { const n = r.staff.names.length, all = r.staff.count; g.pages.staff = { at: now, more: all !== null && n < all, text: `${num(n)}${all !== null && n < all ? ` of ${num(all)}. Scroll down for the rest` : " read"}${r.staff.open ? `, and what ${r.staff.open.pirate} earns` : ""}` }; }
      got.set(key, g);
      draw();
    },
  };
}
