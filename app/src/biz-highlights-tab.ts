// The Highlights tab of the main window (2.0), there while it's showing shoppes: goals that get close, and the best of the
// last days. It only reads what's saved, and only while the tab is open.
import { goods, talk } from "./biz-art";
import type { BusinessGo, Everything } from "./biz-db";
import { loadLedgers } from "./biz-db";
import { goalNews, highlights } from "./biz-highlights";
import { bookOf } from "./biz-known";
import { SAYINGS } from "./biz-sayings";
import { goals, shoppes, state } from "./biz-state";
import { button } from "./history-look";
import { $, el } from "./util";

const MOST = 5, WORD = { done: "Goal reached", near: "Nearly there", going: "On its way" } as const;

export function highlightsTab(o: { open: (page: BusinessGo["page"]) => void }) {
  let turn = 0;
  return {
    showing: () => !$("tab-highlights").hidden,
    async draw(all: Everything, me: string, ocean: string | undefined) {
      const mine = ++turn, ledgers = await loadLedgers();
      if (mine !== turn) return;
      state.all = all; state.me = me; state.ledgers = ledgers;
      state.ocean = ocean ?? all.shoppes[0]?.ocean ?? state.ocean;
      const now = Date.now(), near = goalNews(goals(), shoppes(), me, now), good = highlights(shoppes().map(bookOf), now), box = $("highlights");
      const reached = near.some((g) => g.state === "done"), close = near.some((g) => g.state === "near");
      if (!shoppes().length) { box.replaceChildren(talk("calm", SAYINGS.highNone), el("p", { textContent: "Add your shoppes first. Then your goals and your best days show up here." }), button("Open Barnacle for Business", "primary", () => o.open("shoppes"))); return; }
      const records = [...ledgers.values()].some((l) => l.lines.length && shoppes().some((s) => s.id === l.id));
      box.replaceChildren(
        talk(reached || close ? "cheer" : good.length ? "coin" : "calm", reached ? SAYINGS.goalsDone : close ? SAYINGS.highNear : good.length ? SAYINGS.highGood : SAYINGS.highNone),
        el("h2", { textContent: "Goals" }),
        ...(near.length ? [el("ul", { className: "high-goals" }, ...near.slice(0, MOST).map(({ goal, p, state: how, words }) => {
          const done = Math.floor(p.part * 100), bar = el("div", { className: "goal-bar" }, el("i"));
          (bar.firstChild as HTMLElement).style.width = `${Math.max(done, p.part > 0 ? 2 : 0)}%`;
          bar.setAttribute("role", "img"); bar.setAttribute("aria-label", `${goal.name}: ${done}%`);
          return el("li", { className: how }, el("div", { className: "goal-top" }, el("b", { textContent: goal.name }), el("span", { textContent: how === "going" ? `${done}%` : WORD[how] })), bar, el("small", { textContent: words }));
        })), button(near.length > MOST ? `See all ${near.length} goals` : "Open Goals", "secondary small-btn", () => o.open("goals"))]
          : [el("p", { textContent: "Stock up for a blockade, or save for an upgrade. Set a goal and see here how close you are." }), button("Set a goal", "secondary small-btn", () => o.open("goals"))]),
        el("h2", { textContent: "Highlights" }),
        ...(good.length ? [el("ul", { className: "high-list" }, ...good.map((h) => { const pic = h.item ? goods(h.item) : el("i", { className: `high-icon ${h.key}` }); return el("li", { className: h.key }, pic, el("div", {}, el("b", { textContent: h.title }), el("small", { textContent: h.words }))); }))]
          : [el("p", { textContent: records ? "Nothing in your records of the last 7 days yet. Copy the Building Records again to bring them up to date." : "Copy your Building Records in the game, and your best sales and weeks show up here." })]),
        button("Open the ledger", "secondary small-btn", () => o.open("ledger")));
    },
  };
}
