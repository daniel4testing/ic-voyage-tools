// 1.7: one thank-you line for the crew when you divide the booty (issue #48).
// The app's native side (GameCommand::Thanks in src-tauri/src/lib.rs) keeps its own copy of the line and types only
// that, because it's longer than the 120 characters other posts may have. test/thanks.test.ts checks they match.
import type { Pillage } from "./pillage";

/** The whole line, also what Copy puts on the clipboard. It works in the game as one line (tried Dec 22). */
export const THANKS_LINE = "/vessel /shout Thanks for jobbing, mates! This pillage was powered by Barnacle, the definitive Voyage Tools for YPP. Get it here: https://barnacle.here/download";

/**
 * Whether the booty division just read should be followed by the thank-you: "post", a reason to show why not, or
 * null when there's nothing to say. `pillage` and `endedBefore` are how the pillage stood before the division line.
 */
export function thanksAfterDivision(pillage: Pillage, endedBefore: boolean, divider: string | null, me: string | null): "post" | string | null {
  if (!pillage.battles.length || endedBefore) return null; // no real pillage, or ended by hand already
  if (!divider) return "Thank-you not posted: the chat log didn't say who divided the booty.";
  // Only the pirate who divided posts it, so a crew where several run Barnacle sees it once
  if (!me || divider.toLowerCase() !== me.toLowerCase()) return `Thank-you not posted: ${divider} divided the booty.`;
  return "post";
}
