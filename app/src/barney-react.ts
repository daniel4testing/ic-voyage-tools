// Barney on the shot buttons (1.6.0). A hit logged on the enemy: he pops up in the button's corner
// and cheers, and the label reads "Yay!". A hit logged on our ship: he looks sad and it reads
// "Barnacles!". After a moment the button is back to normal. Only One shot and Two shots.
// Off only with "Animate Barney" (Windows' animation setting doesn't turn him off: many people
// switch that off for speed and still want him). Purely visual: the count updates at once.
import { BARNEY_CHEER, BARNEY_SAD } from "./barney-faces";
import type { Side } from "./damage";

export const REACT_MS = 1900;
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** "Animate Barney" lives in localStorage, which both windows share. */
export function barneyMayMove(): boolean {
  let on = true;
  try { on = localStorage.getItem("ivt_animate_barney") !== "off"; } catch { /* keep the default */ }
  return on;
}

/** The shot buttons for this side and count that are on screen (compact grid and wide card). */
function buttons(side: Side, count: number, root: ParentNode): HTMLElement[] {
  const icon = `shot${count}`;
  return Array.from(root.querySelectorAll<HTMLElement>(`.cmp-btn.${side}[data-icon="${icon}"], #card-${side} .act[data-icon="${icon}"]`))
    .filter((b) => b.offsetParent !== null);
}

function play(btn: HTMLElement, side: Side) {
  const cheer = side === "them";
  const label = btn.dataset.bnLabel ?? btn.textContent ?? "";
  btn.dataset.bnLabel = label;
  const lbl = document.createElement("span");
  lbl.className = "bn-lbl";
  lbl.textContent = label;
  const alt = document.createElement("span");
  alt.className = "bn-alt";
  alt.textContent = cheer ? "Yay!" : "Barnacles!";
  alt.setAttribute("aria-hidden", "true");
  const words = document.createElement("span");
  words.className = "bn-words";
  words.append(lbl, alt);
  const face = document.createElement("span");
  face.className = "bn-face";
  face.innerHTML = cheer ? BARNEY_CHEER : BARNEY_SAD; // our own fixed drawing, no outside text
  btn.classList.remove("bn-react", "bn-cheer", "bn-sad");
  btn.replaceChildren(words, face);
  void btn.offsetWidth; // restart the animation when pressed again quickly
  btn.classList.add("bn-react", cheer ? "bn-cheer" : "bn-sad");
  clearTimeout(timers.get(btn));
  timers.set(btn, setTimeout(() => {
    btn.classList.remove("bn-react", "bn-cheer", "bn-sad");
    btn.textContent = btn.dataset.bnLabel ?? label;
    delete btn.dataset.bnLabel;
  }, REACT_MS));
}

/** Called for every shot logged, from any button or shortcut. */
export function barneyReact(side: Side, count: number, root: ParentNode = document) {
  if (count !== 1 && count !== 2) return;
  if (!barneyMayMove()) return;
  for (const b of buttons(side, count, root)) play(b, side);
}
