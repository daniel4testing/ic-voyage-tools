// Badges from Barney's waiting game (1.9). The game (docs/site/wait/game.js) keeps its best score and the endings found on this PC,
// so they're the same for every pirate played here. What's played on barnacle.here/wait stays in that browser: this can't see it.
import { BADGES } from "../../worker/src/badges";

/** Set by the first click on Barney's boat (waiting.ts). */
export const FOUND = "ivt_wait_found";
const ENDINGS: Record<string, string> = { atlantis: "glitter", kraken: "keep", haunted: "boo", home: "shh" };
export const gameFound = () => localStorage.getItem(FOUND) === "1";

/** The number for each of the game's badges. Something unreadable counts as nothing. */
export function gameBadges(): Record<string, number> {
  const n = Object.fromEntries(BADGES.filter((b) => b.game).map((b) => [b.id, 0]));
  n.wait = Math.max(0, Math.floor(Number(localStorage.getItem("barney-wait-best")) || 0));
  try { for (const e of JSON.parse(localStorage.getItem("barney-wait-found") ?? "[]")) if (Object.hasOwn(ENDINGS, e)) n[ENDINGS[e]] = 1; } catch { /* as if none */ }
  return n;
}
