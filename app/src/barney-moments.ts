// Barney moments (1.6.0): small reactions in the header and beside the pay button.
// Rules: he reacts to something that just happened, plays once, 2 seconds at most, no sound of his own,
// never on warning cards or damage numbers. "Animate Barney" off turns every one of them off
// (the dozing faces on empty lists stay, but still).
import { BARNEY_CHEER, BARNEY_SAD, BARNEY_SLEEPY, BARNEY_COIN } from "./barney-faces";
import { barneyMayMove, REACT_MS } from "./barney-react";

let headerTimer: ReturnType<typeof setTimeout> | undefined;

/** Header Barney cheers (battle won) or slumps (battle lost), drawn 1.6× over the content for a moment. */
export function barneyBattle(result: "won" | "lost", root: Document = document) {
  if (!barneyMayMove()) return;
  const wrap = root.querySelector<HTMLElement>("header.bar .barney-wrap");
  if (!wrap || wrap.offsetParent === null) return;
  wrap.querySelector(".bn-hdr-react")?.remove();
  const face = root.createElement("span");
  face.className = `bn-hdr-react ${result === "won" ? "bn-cheer" : "bn-sad"}`;
  face.innerHTML = result === "won" ? BARNEY_CHEER : BARNEY_SAD; // our own fixed drawing, no outside text
  wrap.append(face);
  wrap.classList.add("bn-reacting");
  clearTimeout(headerTimer);
  headerTimer = setTimeout(() => { face.remove(); wrap.classList.remove("bn-reacting"); }, REACT_MS);
}

/** A quick double take toward the game, in time with the docking click. */
export function barneyDock(root: Document = document) {
  if (!barneyMayMove()) return;
  const b = root.body;
  b.classList.remove("bn-m-dock");
  void b.offsetWidth;
  b.classList.add("bn-m-dock");
  setTimeout(() => b.classList.remove("bn-m-dock"), 1400);
}

/** While sign-in waits for the browser, he looks toward it. Only for as long as it waits. */
export function barneyWaiting(on: boolean, root: Document = document) {
  root.body.classList.toggle("bn-m-wait", on && barneyMayMove());
}

/** The last pirate is paid: a coin Barney pops up beside the pay button for a moment. */
export function barneyPaid(anchor: HTMLElement | null) {
  if (!anchor || !barneyMayMove() || anchor.offsetParent === null) return;
  const host = anchor.parentElement;
  if (!host) return;
  host.querySelector(".bn-coin-pop")?.remove();
  const pop = document.createElement("span");
  pop.className = "bn-coin-pop";
  pop.innerHTML = BARNEY_COIN;
  host.classList.add("bn-coin-host");
  host.append(pop);
  setTimeout(() => pop.remove(), REACT_MS);
}

/** Puts a small dozing Barney in front of each empty-list message (once, at startup). */
export function barneyDozeIn(ids: string[], root: Document = document) {
  for (const id of ids) {
    const p = root.getElementById(id);
    if (!p || p.querySelector(".bn-doze")) continue;
    const text = root.createElement("span");
    text.textContent = p.textContent ?? "";
    const face = root.createElement("span");
    face.className = "bn-doze";
    face.innerHTML = BARNEY_SLEEPY;
    p.replaceChildren(face, text);
    p.classList.add("bn-empty");
  }
}
