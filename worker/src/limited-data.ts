// Limited editions (2.0): ships and paints that can only be ordered now and then. The app and the admin page use this same
// list. Which ones can be ordered right now is switched on the admin page (limited.ts), and so are recipes that aren't in here
// yet. From each one's page on YPPedia, the game's wiki, under CC BY 2.5, with the names the game gives them.

/** Name, what goes into one order, and the hours of basic, skilled and expert labor. A paint's order makes 12. */
export type LimitedRow = [item: string, materials: Record<string, number>, basic: number, skilled: number, expert: number];
export const LIMITED_ROWS: LimitedRow[] = [
  // Paints
  ["Banana paint", { "Hemp oil": 12, "Weld": 2, "Tellurium": 1 }, 1, 1, 1],
  ["Chocolate paint", { "Hemp oil": 12, "Old man's beard": 1, "Thorianite": 1 }, 1, 1, 1],
  ["Cranberry paint", { "Hemp oil": 12, "Madder": 1, "Pokeweed berries": 1 }, 1, 1, 1],
  ["Periwinkle paint", { "Hemp oil": 12, "Elderberries": 1, "Lobelia": 1 }, 1, 1, 1],
  ["Plum paint", { "Hemp oil": 12, "Pokeweed berries": 1, "Old man's beard": 1 }, 1, 1, 1],
  ["Sea green paint", { "Hemp oil": 12, "Cowslip": 1, "Nettle": 1 }, 1, 1, 1],
  // Ships
  ["Limited Edition: Sloop (Alice Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Blue paint": 80, "White paint": 80, "Papagoite": 8, "Chalcocite": 8, "Gold nuggets": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Ancient Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Brown paint": 80, "Gold nuggets": 4 }, 160, 60, 50],
  ["Limited Edition: Sloop (Arctic Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Light blue paint": 20, "Navy paint": 30, "Blue paint": 20, "Papagoite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Bardic Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Green paint": 80, "Sincosite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Blizzard Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 66, "Light blue paint": 60, "Aqua paint": 40, "Navy paint": 30, "Papagoite": 5 }, 160, 60, 50],
  ["Limited Edition: Cutter (Calamity Class)", { "Iron": 100, "Sail cloth": 150, "Wood": 200, "Navy paint": 25, "White paint": 25, "Grey paint": 50, "Thorianite": 5, "Tellurium": 5, "Chalcocite": 5 }, 250, 100, 75],
  ["Limited Edition: Sloop (Casino Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 80, "Black paint": 10, "White paint": 20, "Green paint": 30, "Red paint": 40 }, 160, 60, 50],
  ["Limited Edition: War Frigate (Casino Class)", { "Iron": 250, "Sail cloth": 400, "Wood": 650, "Black paint": 50, "White paint": 100, "Green paint": 151, "Red paint": 201 }, 700, 450, 250],
  ["Limited Edition: Sloop (Celestial Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 66, "Grey paint": 60, "Blue paint": 40, "Navy paint": 30, "Papagoite": 8, "Chalcocite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Chocolate Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Tan paint": 60, "Brown paint": 40, "Sugar cane": 20, "Leushite": 3 }, 160, 60, 50],
  ["Limited Edition: Sloop (Crimson Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Maroon paint": 75, "Tan paint": 10 }, 160, 60, 50],
  ["Limited Edition: Sloop (Cupid Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Red paint": 30, "Masuyite": 5, "White paint": 70 }, 160, 60, 50],
  ["Limited Edition: War Brig (Cupid Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "Stone": 50, "Red paint": 150, "White paint": 100 }, 400, 220, 150],
  ["Limited Edition: Sloop (Defiant Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Red paint": 20, "Lorandite": 5 }, 160, 60, 50],
  ["Limited Edition: Fanchuan (Dragon Class)", { "Iron": 150, "Sail cloth": 150, "Wood": 175, "Green paint": 50, "Lime paint": 30, "Yellow paint": 10 }, 200, 175, 75],
  ["Limited Edition: Sloop (Dream Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 66, "Purple paint": 20, "Light blue paint": 30, "Navy paint": 30, "White paint": 30, "Tellurium": 4, "Papagoite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Emerald Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Gold nuggets": 5, "Green paint": 80 }, 160, 60, 50],
  ["Limited Edition: Sloop (Explorer Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 100, "Brown paint": 60, "Grey paint": 20, "Leushite": 5, "Chalcocite": 5 }, 160, 60, 50],
  ["Limited Edition: Junk (Fortune Class)", { "Iron": 200, "Sail cloth": 200, "Wood": 400, "Maroon paint": 150, "Yellow paint": 70 }, 300, 175, 70],
  ["Limited Edition: Sloop (Frost Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66 }, 160, 60, 60],
  ["Limited Edition: Sloop (Funhouse Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Lorandite": 3, "Tellurium": 3, "Cubanite": 3, "Red paint": 30, "White paint": 30, "Yellow paint": 30 }, 160, 60, 50],
  ["Limited Edition: Sloop (Gingerbread Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Red paint": 60, "Lime paint": 40, "Masuyite": 4 }, 160, 60, 50],
  ["Limited Edition: War Brig (Gingerbread Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "Gold nuggets": 7, "Sugar cane": 25, "Lime paint": 50, "Red paint": 70 }, 350, 220, 150],
  ["Limited Edition: Sloop (Gunpowder Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Masuyite": 3, "Lorandite": 3, "Orange paint": 60, "Black paint": 5, "Brown paint": 40 }, 160, 60, 50],
  ["Limited Edition: Cutter (Harvest Class)", { "Iron": 100, "Sail cloth": 150, "Wood": 200, "Masuyite": 5, "Brown paint": 70, "Persimmon paint": 30 }, 250, 100, 75],
  ["Limited Edition: Sloop (Harvest Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Masuyite": 5, "Brown paint": 70, "Persimmon paint": 30 }, 160, 60, 50],
  ["Limited Edition: Sloop (Howl Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Leushite": 3, "Sincosite": 3, "Thorianite": 3, "Brown paint": 30, "Green paint": 30, "Black paint": 15 }, 160, 60, 50],
  ["Limited Edition: Sloop (Hunter Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 100, "Green paint": 60, "Navy paint": 30, "Blue paint": 40, "Papagoite": 5, "Sincosite": 5 }, 160, 60, 50],
  ["Limited Edition: War Brig (Imperial Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "Masuyite": 5, "Red paint": 50, "White paint": 70 }, 400, 220, 120],
  ["Limited Edition: War Frigate (Imperial Class)", { "Iron": 250, "Sail cloth": 400, "Wood": 650, "Masuyite": 10, "Red paint": 150, "White paint": 150 }, 700, 450, 250],
  ["Limited Edition: Sloop (Inferno Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Stone": 50, "Masuyite": 5, "Lorandite": 5, "Orange paint": 70, "Red paint": 70, "Yellow paint": 30 }, 160, 60, 50],
  ["Limited Edition: War Brig (Inferno Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "Masuyite": 10, "Lorandite": 10, "Stone": 100, "Orange paint": 140, "Red paint": 140, "Yellow paint": 60 }, 400, 200, 150],
  ["Limited Edition: Sloop (Jungle Class)", { "Iron": 40, "Sail cloth": 75, "Wood": 95, "Stone": 15, "Green paint": 40, "Sincosite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Lagoon Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Aqua paint": 60, "Green paint": 40, "Masuyite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Legendary Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Lorandite": 6, "Tellurium": 2, "Thorianite": 2, "Red paint": 60, "White paint": 15, "Black paint": 15 }, 160, 60, 50],
  ["Limited Edition: Sloop (Lovestruck Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Tellurium": 3, "Lorandite": 3, "White paint": 70, "Maroon paint": 30 }, 160, 60, 50],
  ["Limited Edition: Sloop (Mermaid Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Papagoite": 5, "Sincosite": 8, "Mint paint": 60, "Green paint": 40, "Lavender paint": 30 }, 160, 60, 50],
  ["Limited Edition: Grand Frigate (Midas Class)", { "Iron": 550, "Sail cloth": 600, "Wood": 1300, "Gold nuggets": 30 }, 1200, 1000, 700],
  ["Limited Edition: Sloop (Midas Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Gold nuggets": 10, "Maroon paint": 40, "White paint": 25 }, 160, 60, 100],
  ["Limited Edition: Sloop (Olympus Class)", { "Iron": 40, "Sail cloth": 75, "Wood": 95, "Stone": 15, "White paint": 60, "Light blue paint": 20, "Tellurium": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Phantom Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Masuyite": 5, "Grey paint": 100 }, 250, 0, 0],
  ["Limited Edition: War Frigate (Phantom Class)", { "Iron": 250, "Sail cloth": 400, "Wood": 650, "Masuyite": 10, "Grey paint": 300 }, 700, 450, 250],
  ["Limited Edition: War Galleon (Quest Class)", { "Iron": 210, "Lacquer": 15, "Sail cloth": 300, "Tan cloth": 180, "Wood": 550, "White paint": 60, "Blue paint": 60, "Tellurium": 10, "Papagoite": 10 }, 525, 350, 115],
  ["Limited Edition: Cutter (Rainbow Class)", { "Iron": 100, "Sail cloth": 150, "Wood": 200, "Red paint": 20, "Orange paint": 20, "Yellow paint": 20, "Green paint": 20, "Blue paint": 20, "Purple paint": 20, "White paint": 20 }, 250, 100, 75],
  ["Limited Edition: Sloop (Rainbow Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Red paint": 20, "Orange paint": 20, "Yellow paint": 20, "Green paint": 20, "Blue paint": 20, "Purple paint": 20, "White paint": 20 }, 160, 60, 50],
  ["Limited Edition: Sloop (Roister Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 66, "Red paint": 60, "Yellow paint": 35, "Grey paint": 80, "Cubanite": 8, "Chalcocite": 5, "Lorandite": 5, "Gold nuggets": 2 }, 160, 60, 50],
  ["Limited Edition: Sloop (Scrooge Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Maroon paint": 80, "Lorandite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Serpent Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Green paint": 60, "Red paint": 40, "Brown paint": 20, "Sincosite": 4, "Lorandite": 4, "Gold nuggets": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Shadow Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Black paint": 20, "Thorianite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Skelly Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Tellurium": 3, "Grey paint": 60, "Black paint": 5, "White paint": 40 }, 160, 60, 50],
  ["Limited Edition: War Brig (Skelly Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "White paint": 100, "Grey paint": 140, "Black paint": 10, "Tellurium": 7 }, 350, 220, 150],
  ["Limited Edition: Sloop (Smuggler Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Grey paint": 60, "Brown paint": 40, "Chalcocite": 3 }, 160, 60, 50],
  ["Limited Edition: War Brig (Smuggler Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 450, "Grey paint": 150, "Brown paint": 100, "Chalcocite": 3 }, 350, 220, 150],
  ["Limited Edition: Sloop (Steam Class)", { "Iron": 150, "Sail cloth": 75, "Wood": 66, "Maroon paint": 20, "Orange paint": 40, "Peach paint": 40, "Masuyite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Tiburon Class)", { "Iron": 60, "Sail cloth": 75, "Wood": 66, "Tellurium": 10, "Maroon paint": 40, "Navy paint": 30, "Red paint": 10, "White paint": 40 }, 160, 60, 50],
  ["Limited Edition: Sloop (Torrid Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Cubanite": 3, "Lorandite": 3, "Red paint": 30, "Maroon paint": 30, "Yellow paint": 30, "Gold nuggets": 2 }, 160, 60, 50],
  ["Limited Edition: Sloop (Tropic Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Persimmon paint": 20, "Green paint": 60, "Masuyite": 3, "Sincosite": 3 }, 160, 60, 50],
  ["Limited Edition: Sloop (Undead Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 100, "Green paint": 50, "Purple paint": 30, "Sincosite": 5 }, 160, 60, 50],
  ["Limited Edition: Sloop (Valkyrie Class)", { "Iron": 90, "Sail cloth": 75, "Wood": 66, "Blue paint": 80, "Grey paint": 80, "Papagoite": 8, "Chalcocite": 8 }, 160, 60, 50],
  ["Limited Edition: Sloop (Vampire Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Chalcocite": 5, "Red paint": 80, "Grey paint": 80 }, 160, 60, 50],
  ["Limited Edition: Baghlah (Verdant Class)", { "Iron": 150, "Sail cloth": 200, "Wood": 350, "Lemon paint": 60, "Lavender paint": 60, "White paint": 20, "Gold nuggets": 6 }, 300, 175, 50],
  ["Limited Edition: Cutter (Verdant Class)", { "Iron": 100, "Sail cloth": 150, "Wood": 200, "Gold nuggets": 5, "Lemon paint": 50, "Mint paint": 50 }, 250, 100, 75],
  ["Limited Edition: Sloop (Verdant Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "Lemon paint": 40, "Lavender paint": 40, "White paint": 10, "Gold nuggets": 5 }, 160, 60, 50],
  ["Limited Edition: Xebec (Wondrous Class)", { "Iron": 225, "Lacquer": 15, "Sail cloth": 325, "Tan cloth": 180, "Wood": 555, "Gold nuggets": 10, "Yellow paint": 75, "Red paint": 75, "Brown paint": 50 }, 600, 400, 150],
  ["Limited Edition: Sloop (Yuletide Class)", { "Iron": 50, "Sail cloth": 75, "Wood": 66, "White paint": 40, "Green paint": 40, "Red paint": 40, "Lorandite": 3, "Tellurium": 3, "Sincosite": 3, "Gold nuggets": 4 }, 160, 60, 50],
];
/** Limited paints whose recipe isn't known yet. */
export const NO_RECIPE_YET = ["Emerald paint", "Hot pink paint", "Ice blue paint", "Pumpkin paint", "Spring green paint", "Wine paint"];

/** The month each could be ordered in during 2026 (1 is January): what counts when the app can't ask the server. */
export const USUAL_MONTH: Record<string, number> = {
  "Ice blue paint": 1, "Hot pink paint": 2, "Emerald paint": 3, "Spring green paint": 4, "Banana paint": 5, "Periwinkle paint": 6, "Plum paint": 7, "Sea green paint": 8,
  "Chocolate paint": 9, "Pumpkin paint": 10, "Wine paint": 11, "Cranberry paint": 12, "Limited Edition: Sloop (Yuletide Class)": 12,
};

export type LimitedKind = "ship" | "paint";
/** What a name is, or null when it isn't written like the game writes limited editions. */
export const limitedKind = (item: string): LimitedKind | null => (/^Limited Edition: [A-Z][\w ]+ \([\w' -]+ Class\)$/.test(item) ? "ship" : /^[A-Z][a-z' -]+ paint$/.test(item) ? "paint" : null);
export const orderMakes = (kind: LimitedKind) => (kind === "paint" ? 12 : 1);

/** What the server says: what can be ordered now, and the recipes written on the admin page (they beat the ones above). */
export interface LimitedList { on: string[]; recipes: LimitedRow[] }
const count = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
/** Only what looks like a recipe gets through, whoever wrote it. */
export function cleanRow(r: unknown): LimitedRow | null {
  if (!Array.isArray(r) || typeof r[0] !== "string" || r[0].length > 80 || !limitedKind(r[0])) return null;
  const goods = r[1] && typeof r[1] === "object" ? Object.entries(r[1] as Record<string, unknown>) : [];
  if (!goods.length || goods.length > 20 || goods.some(([m, n]) => !/^[A-Z][A-Za-z' -]{1,39}$/.test(m) || !count(n, 100_000) || !n)) return null;
  const hours = [r[2], r[3], r[4]];
  return hours.every((h) => count(h, 100_000)) ? [r[0], Object.fromEntries(goods) as Record<string, number>, ...(hours as [number, number, number])] : null;
}
export function cleanList(x: unknown): LimitedList | null {
  const l = x as { on?: unknown; recipes?: unknown } | null;
  if (!l || !Array.isArray(l.on) || !Array.isArray(l.recipes)) return null;
  return { on: l.on.filter((i): i is string => typeof i === "string" && !!limitedKind(i)).slice(0, 300), recipes: l.recipes.slice(0, 300).map(cleanRow).filter((r) => r !== null) };
}
