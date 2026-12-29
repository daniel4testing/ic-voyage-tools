// The Microsoft Store edition is built with VITE_STORE=1. The Store installs and updates it, so its
// own updater stays off; everything else is the same as the GitHub edition.
export const STORE = import.meta.env.VITE_STORE === "1";
/** Barnacle for Business comes with 2.0. A 1.x version is built from the same code without it (edition.mjs goes by the
 *  version number), so nothing about shoppes shows, runs or is saved there. */
export const SHOPPES = import.meta.env.VITE_SHOPPES === "1";
/** Takes the parts of a page out that are for the other one: data-only="shoppes", or data-only="without". */
export function onlyThisEdition(root: ParentNode) {
  for (const e of root.querySelectorAll(`[data-only="${SHOPPES ? "without" : "shoppes"}"]`)) e.remove();
}
/** Barnacle Lite, barnacle.here/try: built with VITE_LITE=1 to run in a browser instead of a window of its own (lite/). */
export const LITE = import.meta.env.VITE_LITE === "1";
