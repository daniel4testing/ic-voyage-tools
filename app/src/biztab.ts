// The main window's part of Barnacle for Business (2.0): what your shoppes need, and the way into their window.
// It only reads what's saved, and only while it's showing or something changed, so it costs a pillage nothing.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { dueNow, type Due } from "./biz-due";
import { invitesIn } from "./biz-share";
import { BUSINESS_CHANNEL, BUSINESS_GO, BUSINESS_WHO, loadAll, loadLedgers, type BusinessGo } from "./biz-db";
import { lossCount } from "./biz-loss";
import { state } from "./biz-state";
import { highlightsTab } from "./biz-highlights-tab";
import { room, saying, talk } from "./biz-art";
import type { Trade } from "./biz-types";
import { $, el } from "./util";

export function setupBusinessTab(o: { who: () => string | null; openWindow: () => Promise<unknown>; /** The terms are accepted. */ ready: Promise<void>; error: (what: string, why: string) => void }) {
  let due: Due[] = [], names = new Map<string, { name: string; trade: Trade }>(), turn = 0;
  const level = { bad: "lost", soon: "kb", good: "won", info: "quiet" } as const;

  const draw = () => {
    // How many shoppes, not how many things: one visit can sort out several
    const urgent = new Set(due.filter((d) => d.level === "bad" || d.level === "soon").map((d) => d.shoppe)).size, badge = $("shoppes-badge");
    badge.hidden = !urgent;
    badge.textContent = String(urgent);
    $("mode-dot").hidden = !urgent; // the list is closed most of the time
    fit();
    $("shoppes-none").hidden = names.size > 0;
    $("shoppes-fine").hidden = !names.size || due.length > 0;
    const said = saying(due, null, "main");
    $("shoppes-barney").replaceChildren(...(names.size ? [talk(said.mood, said.words)] : [room("Apothecary", "card")]));
    $("shoppes-due").replaceChildren(...[...names].flatMap(([id, { name, trade }]) => {
      const mine = due.filter((d) => d.shoppe === id);
      return mine.length ? [el("li", {}, room(trade, "mini"), el("div", {}, el("b", { textContent: name }), ...mine.map((d) => el("span", { className: level[d.level], textContent: d.text }))))] : [];
    }));
  };
  const refresh = async () => {
    const mine = ++turn;
    try {
      const all = await loadAll(), ocean = o.who()?.split("@")[1];
      if (mine !== turn) return;
      const here = all.shoppes.filter((s) => !ocean || s.ocean === ocean);
      names = new Map(here.map((s) => [s.id, { name: s.name, trade: s.trade }]));
      // What bid tickets cost is in the records. The Highlights tab uses the same state
      const books = here.length ? await loadLedgers() : new Map();
      if (mine !== turn) return;
      state.all = all; state.ledgers = books; state.ocean = ocean ?? here[0]?.ocean ?? state.ocean;
      due = dueNow(here, all.staff, Date.now(), here, lossCount);
      draw();
      if (high.showing()) await high.draw(all, o.who()?.split("@")[0] ?? "", ocean);
    } catch (e) { o.error("shoppes", String(e)); }
  };
  new BroadcastChannel(BUSINESS_CHANNEL).addEventListener("message", () => void refresh());
  const open = (page: BusinessGo["page"], watch = false) => {
    const who = o.who(), go: BusinessGo = { page, watch, at: Date.now() };
    if (who) localStorage.setItem(BUSINESS_WHO, who);
    if (page || watch) localStorage.setItem(BUSINESS_GO, JSON.stringify(go));
    o.openWindow().catch((e) => { $("shoppes-status").textContent = "The window couldn't be opened."; o.error("shoppes window", String(e)); });
  };
  /** "Open Barnacle" on an invite's page. It only fills in the form: joining is still a click. */
  const invited = async () => {
    const invite = await invoke<string | null>("take_invite").catch(() => null); // a version from before 2.0.0-beta.5.2 doesn't know it
    if (!invite || !invitesIn(invite).length) return;
    const who = o.who();
    if (who) localStorage.setItem(BUSINESS_WHO, who);
    localStorage.setItem(BUSINESS_GO, JSON.stringify({ page: null, watch: false, at: Date.now(), invite } satisfies BusinessGo));
    o.openWindow().catch((e) => o.error("shoppes window", String(e)));
  };
  void listen("invite", () => void invited());
  void o.ready.then(invited);
  const high = highlightsTab({ open });
  $("shoppes-open").addEventListener("click", () => open(null));
  $("shoppes-watch").addEventListener("click", () => open(null, true));
  // The pirate's name comes first: Barney makes room for it, and then the buttons get smaller
  const bar = document.querySelector<HTMLElement>("header.bar")!, name = $("who");
  const fit = () => {
    bar.classList.remove("tight", "tighter");
    for (const less of ["tight", "tighter"]) if (name.scrollWidth > name.clientWidth) bar.classList.add(less);
  };
  new ResizeObserver(fit).observe(bar);
  const words = new MutationObserver(fit);
  for (const e of [name, $("mode-name")]) words.observe(e, { childList: true, characterData: true, subtree: true });
  void document.fonts?.ready.then(fit);
  setInterval(() => void refresh(), 30 * 60_000); // days pass: rent, badges, labor
  /** How many shoppes are on the ocean you're playing on. */
  return { refresh, count: () => names.size };
}
