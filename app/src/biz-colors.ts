// Barnacle for Business: things the buyer picks the colors of. "Cutlass" is the basic recipe, with "Enamel, first color" in it;
// "Cutlass (red, black)" is the same one with its colors picked, and says exactly what goes in. A color can stay open: "any".
export type Kind = "cloth" | "fine cloth" | "enamel" | "paint" | "herb";

const ALL = ["aqua", "black", "blue", "brown", "gold", "green", "grey", "lavender", "lemon", "light blue", "light green", "lime", "magenta", "maroon", "mint", "navy", "orange", "peach", "persimmon", "pink", "purple", "red", "rose", "tan", "violet", "white", "yellow"];
/** Swords and bludgeons come in fewer colors than the rest (YPPedia, Color). */
const SWORD = ["black", "blue", "green", "orange", "purple", "red", "white", "yellow"];
const BLUDGEON = ["aqua", "black", "blue", "brown", "gold", "green", "grey", "lime", "maroon", "navy", "orange", "pink", "purple", "red", "tan", "white"];
const HERBS = ["broom flower", "butterfly weed", "cowslip", "elderberries", "indigo", "iris root", "lily of the valley", "lobelia", "madder", "nettle", "old man's beard", "pokeweed berries", "sassafras", "weld", "yarrow"];

/** The colors a thing comes in, by the shoppe that makes it and what's colored. */
export const colorsFor = (trade: string, kind: Kind): string[] => (kind === "herb" ? HERBS : trade === "Iron monger" ? SWORD : trade === "Shipyard" ? BLUDGEON : ALL);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Fine red cloth", "Light blue enamel". */
export const goodsIn = (kind: Kind, color: string) => cap(kind === "herb" ? color : kind === "fine cloth" || kind === "cloth" ? `${kind === "cloth" ? "" : "fine "}${color === "navy" ? "navy blue" : color} cloth` : `${color} ${kind}`);

/** A color that isn't picked yet: a line of the recipe that could be any of these. */
const open = new Map<string, string[]>();
export const ANY = "any";
const NTH = ["first", "second", "third"];
export function openLine(trade: string, kind: Kind, nth: number, of: number): string {
  const what = cap(kind), name = kind === "herb" ? "Any herb" : of > 1 ? `${what}, ${NTH[nth]} color` : `${what}, any color`;
  // Swords and bludgeons have fewer colors, so their lines have other names than the ones for mugs and furniture
  const line = trade === "Iron monger" ? name.replace(what, `Sword ${what.toLowerCase()}`) : trade === "Shipyard" ? name.replace(what, `Bludgeon ${what.toLowerCase()}`) : name;
  if (!open.has(line)) open.set(line, colorsFor(trade, kind).map((c) => goodsIn(kind, c)));
  return line;
}
/** What a color that isn't picked yet could be. Null for everything else. */
export const optionsOf = (item: string): string[] | null => open.get(item) ?? null;
/** The cheapest of those, by whatever `price` says. Null when none has a price. */
export function cheapest(item: string, price: (item: string) => number | null): { item: string; price: number } | null {
  let best: { item: string; price: number } | null = null;
  for (const o of optionsOf(item) ?? []) { const p = price(o); if (p !== null && (!best || p < best.price)) best = { item: o, price: p }; }
  return best;
}

/** "Cutlass" with red and nothing yet: "Cutlass (red, any)". With nothing picked at all it's just "Cutlass". */
export const colored = (base: string, picks: (string | null)[]) => (picks.some(Boolean) ? `${base} (${picks.map((p) => p ?? ANY).join(", ")})` : base);
/** The other way round, for a base that has this many colors. */
export function picksIn(item: string): { base: string; picks: (string | null)[] } | null {
  const m = /^(.+) \(([^()]+)\)$/.exec(item);
  return m && { base: m[1], picks: m[2].split(", ").map((p) => (p === ANY ? null : p)) };
}
