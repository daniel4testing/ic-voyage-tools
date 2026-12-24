// What the windows of 2.0 (Barnacle for Business, History, My page) have in common: the "?" beside each heading, and the
// bottom of the page, with the help and Barney's coffee. These windows can't open the browser: the main one does it for them.
import { barneyMayMove } from "./barney-react";
import { COFFEE_KEY, SHOPPE_NOTES, coffeeDue, coffeeLater, coffeeNote, coffeeState, coffeeThanks, type CoffeeState } from "./coffee";
import { NAMED, type Pages } from "./help-pages";
import { button } from "./history-look";
import { el, load, save } from "./util";

export const LINK_CHANNEL = "barnacle-link";
/** What the main window opens for the others. Never an address: only a help page's name, or the coffee page. */
export type LinkNote = { help: string } | { coffee: true };
const channel = new BroadcastChannel(LINK_CHANNEL);
export const openHelp = (page: string) => channel.postMessage({ help: page } satisfies LinkNote);

export function qhelp(page: string, about: string): HTMLButtonElement {
  const b = el("button", { type: "button", className: "qhelp", title: "How does this work?", ariaLabel: `Help: ${about}` });
  b.dataset.help = page;
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); openHelp(page); });
  return b;
}

/** A heading's own words, without the small print or the buttons in it. */
const wordsOf = (h: Element) => [...h.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim();
/** Puts a "?" beside every heading that has a help page, and again whenever a page is drawn. `other`: for a heading that's a name. */
export function helpBeside(root: HTMLElement, pages: Pages, other: (h: HTMLElement) => string | null = () => null) {
  const put = () => {
    for (const h of root.querySelectorAll<HTMLElement>("h1, h2")) {
      if (h.querySelector(".qhelp")) continue;
      const words = wordsOf(h), page = pages[words] ?? NAMED.find(([is]) => is.test(words))?.[1] ?? other(h), at = [...h.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
      if (page && at) (at as ChildNode).after(qhelp(page, words));
    }
  };
  new MutationObserver(put).observe(root, { childList: true, subtree: true });
  put();
}

/** What a window is for, once. */
export function newHere(key: string, talk: HTMLElement, points: [string, string][], gone: () => void): HTMLElement | null {
  if (localStorage.getItem(key) === "1") return null;
  const card = el("section", { className: "hp new-here" }, el("h2", { textContent: "New here?" }), talk, el("ul", {}, ...points.map(([a, b]) => el("li", {}, el("b", { textContent: `${a} ` }), b))),
    button("Got it", "primary small-btn", () => { localStorage.setItem(key, "1"); card.remove(); gone(); }));
  return card;
}

// ---------- The bottom of the window ----------

/** `page`: the window's own help page. `again`: a link that brings its first-time card back. */
export function windowFoot(at: HTMLElement, o: { page: string; shoppes?: boolean; again?: { words: string; go: () => void } }) {
  const note = el("div"), foot = el("footer", { className: "wfoot" });
  let state = coffeeState(load<unknown>(COFFEE_KEY, null), Date.now()), shown = -1;
  const set = (s: CoffeeState) => { state = s; save(COFFEE_KEY, s); draw(); };
  const coffee = () => { channel.postMessage({ coffee: true } satisfies LinkNote); set(coffeeThanks(state, Date.now())); };
  function draw() {
    const due = coffeeDue(state, Date.now()), n = coffeeNote(state, o.shoppes ? SHOPPE_NOTES : undefined);
    if (!due) { note.replaceChildren(); shown = -1; } else if (shown !== state.shown) {
      shown = state.shown;
      const face = el("div", { className: "coffee-face" });
      face.innerHTML = n.face; // our own fixed drawing, no outside text
      note.replaceChildren(el("div", { className: `coffee-card${barneyMayMove() ? " bn-play" : ""}` }, el("div", { className: "coffee-row" }, face, el("p", { textContent: n.text })),
        el("p", { className: "btn-row" }, button("Buy Barney a coffee", "primary small-btn", coffee), button("Maybe later", "secondary small-btn", () => set(coffeeLater(state, Date.now()))))));
    }
    foot.replaceChildren(button("Help pages", "link", () => openHelp(o.page)), ...(o.again ? [button(o.again.words, "link", o.again.go)] : []),
      ...(state.off || due ? [] : [el("span", { className: "quiet" }, "Barnacle is free. ", button("Buy Barney a coffee", "link", coffee))]));
  }
  // Answered in another window, or switched off in Settings
  window.addEventListener("storage", (e) => { if (e.key === COFFEE_KEY) { state = coffeeState(load<unknown>(COFFEE_KEY, null), Date.now()); draw(); } });
  setInterval(draw, 60 * 60_000);
  draw();
  at.append(note, foot);
}
