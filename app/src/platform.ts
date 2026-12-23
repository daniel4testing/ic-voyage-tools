// Which computer this is. On a Mac (first Mac beta) Barnacle never types into the game: a Mac asks for scary
// permissions before one app may type into another. Everything it would type has a Copy button instead.
import { invoke } from "@tauri-apps/api/core";

export const isMacAgent = (userAgent: string | undefined) => /Macintosh/.test(userAgent ?? "");
export const IS_MAC = typeof navigator !== "undefined" && isMacAgent(navigator.userAgent);

/** What the app calls the computer it's on. */
export const PC = IS_MAC ? "Mac" : "PC";

/** Puts a line on the clipboard. The Mac's web view refuses unless it's in the instant of a click, so the app does it. */
export const copyText = (text: string): Promise<void> => (IS_MAC ? invoke("copy_text", { text }) : navigator.clipboard.writeText(text));

/** The page's own words, for a Mac: "this PC" is "this Mac". */
export const macWords = (text: string) => text.replace(/\bevery PC\b/g, "every computer").replace(/\bPC\b/g, "Mac").replace(/\bUse Ctrl or Alt\b/, "Use Control or Option")
  .replace(/ On some keyboards Ctrl \+ Alt works as AltGr, .*$/, "");

/** Turns the page into its Mac version: parts for one system only (.win-only, .mac-only in look.css) and the words (data-mac). */
export function setUpPage(root: HTMLElement) {
  if (!IS_MAC) return;
  root.classList.add("mac");
  for (const e of root.querySelectorAll<HTMLElement>("[data-mac]")) e.textContent = e.dataset.mac!;
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const t = texts.currentNode as Text;
    const said = macWords(t.data);
    if (said !== t.data) t.data = said;
  }
  for (const e of root.querySelectorAll("[title]")) e.setAttribute("title", macWords(e.getAttribute("title")!));
}
