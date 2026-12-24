// Barnacle for Business: which labor a pirate can do at each crafting puzzle, from their public Yoweb page.
// Once a day for who works at a shoppe you open, or when you ask. One page at a time and never faster than someone clicking through them.
import { invoke } from "@tauri-apps/api/core";
import { STANDINGS, readRatings } from "./skills";
import { PUZZLE_TRADES, craftOf, type Helper, type Labor, type Trade } from "./biz-types";

/** How Yoweb may name each puzzle, by the trade it works for. */
const NAMES: Partial<Record<Trade, string[]>> = {
  Apothecary: ["Alchemistry", "Alchemy"], Distillery: ["Distilling"], "Iron monger": ["Blacksmithing"], Shipyard: ["Shipwrightery", "Shipwrighting"], Weavery: ["Weaving"],
};
/** Distinguished and up can do skilled labor, Renowned and up expert (YPPedia). */
export const levelOf = (standing: string): Labor => {
  const at = STANDINGS.indexOf(standing);
  return at >= STANDINGS.indexOf("Renowned") ? "expert" : at >= STANDINGS.indexOf("Distinguished") ? "skilled" : "basic";
};
export const LEVEL_NAMES: Record<Labor, string> = { basic: "Basic (Able, Proficient)", skilled: "Skilled (Distinguished to Master)", expert: "Expert (Renowned to Ultimate)" };

export function levelsFrom(html: string): Partial<Record<Trade, Labor>> {
  const found = readRatings(html, NAMES as Record<Trade, string[]>);
  return Object.fromEntries(Object.entries(found).map(([t, r]) => [t, levelOf(r!.standing)]));
}
export const withLevels = (crafts: Helper["crafts"], levels: Partial<Record<Trade, Labor>>): Helper["crafts"] =>
  Object.fromEntries(PUZZLE_TRADES.map((t) => { const was = craftOf({ crafts } as Helper, t); return [t, { ...was, level: levels[t] ?? was.level }]; }));

/** A pirate's name as the game writes it, or null when it can't be one. */
export const proper = (typed: string) => (/^[A-Za-z]{2,24}(?:-(?:East|West))?$/i.test(typed.trim()) ? typed.trim().split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("-") : null);

const GAP_MS = 6000;
let turn: Promise<unknown> = Promise.resolve(), last = 0;
/** One pirate's page, after any that were asked for before it. */
export function pirateHtml(ocean: string, pirate: string): Promise<string> {
  const mine = turn.then(async () => {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    return invoke<string>("fetch_pirate_page", { ocean, pirate });
  });
  turn = mine.catch(() => {});
  return mine;
}
export async function readLevels(ocean: string, pirate: string): Promise<Partial<Record<Trade, Labor>>> {
  const levels = levelsFrom(await pirateHtml(ocean, pirate));
  if (!Object.keys(levels).length) throw new Error("no crafting puzzles on the page");
  return levels;
}
