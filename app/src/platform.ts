// Barnacle Lite (lite/) is the same app as a web page, where nothing can type into the game: everything Barnacle would
// type gets a Copy button instead.
import { LITE } from "./edition";

/** Copies lines for the player to paste, instead of typing them into the game. */
export const COPIES = LITE;

/** Parts for one way only are .types-only or .copies-only (look.css); data-copies holds the words for copying. */
export function setUpPage(root: HTMLElement) {
  if (!COPIES) return;
  root.classList.add("copies");
  for (const e of root.querySelectorAll<HTMLElement>("[data-copies]")) e.textContent = e.dataset.copies!;
}
