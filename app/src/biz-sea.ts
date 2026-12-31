// Barnacle for Business: how far islands are from each other, what spawns where, and what a ship can carry. The maps are in
// ocean-maps.ts; everything here is counted from those, in leagues by the shortest known route.
import { OCEAN_MAPS } from "./ocean-maps";

export interface Isle { name: string; /** Its archipelago. Ferries are free inside one. */ group: string; x: number; y: number; spawns: string[] }
interface Sea { isles: Map<string, Isle>; at: Map<string, string>; next: Map<string, string[]>; lines: [number, number, number, number][] }
const seas = new Map<string, Sea>();
function sea(ocean: string): Sea | null {
  const had = seas.get(ocean), map = OCEAN_MAPS[ocean];
  if (had || !map) return had ?? null;
  const s: Sea = { isles: new Map(), at: new Map(), next: new Map(), lines: [] };
  for (const [name, group, x, y, spawns] of map.islands) { s.isles.set(name, { name, group, x, y, spawns: spawns ? spawns.split(", ") : [] }); s.at.set(`${x},${y}`, name); }
  const join = (a: string, b: string) => s.next.set(a, [...(s.next.get(a) ?? []), b]);
  for (const [k, dx, dy] of [["A", 1, 1], ["S", 1, -1], ["V", 2, 0]] as const) for (const t of map[k].split(" ")) {
    const [x, y0] = t.split(",").map(Number), y = k === "S" ? y0 + 1 : y0; // an S starts at the bottom of its square
    s.lines.push([x, y, x + dx, y + dy]);
    join(`${x},${y}`, `${x + dx},${y + dy}`); join(`${x + dx},${y + dy}`, `${x},${y}`);
  }
  seas.set(ocean, s);
  return s;
}
export const hasMap = (ocean: string) => !!OCEAN_MAPS[ocean];
export const isle = (ocean: string, name: string): Isle | null => sea(ocean)?.isles.get(name) ?? null;
export const isles = (ocean: string): Isle[] => [...(sea(ocean)?.isles.values() ?? [])];
/** The leagues to draw, as lines between points of the map. */
export const seaLines = (ocean: string) => sea(ocean)?.lines ?? [];

const known = new Map<string, Map<string, { d: number; from: string }>>();
function walk(ocean: string, from: string) {
  const key = `${ocean}|${from}`, had = known.get(key), s = sea(ocean), i = s?.isles.get(from);
  if (had) return had;
  const start = i ? `${i.x},${i.y}` : "", out = new Map(i ? [[start, { d: 0, from: "" }]] : []), queue = i ? [start] : [];
  for (const u of queue) for (const v of s!.next.get(u) ?? []) if (!out.has(v)) { out.set(v, { d: out.get(u)!.d + 1, from: u }); queue.push(v); }
  known.set(key, out);
  return out;
}
/** Null: one of them isn't on the map. */
export function leagues(ocean: string, a: string, b: string): number | null {
  const to = isle(ocean, b);
  return to ? walk(ocean, a).get(`${to.x},${to.y}`)?.d ?? null : null;
}
/** The points a ship passes between two islands, for the map. */
export function path(ocean: string, a: string, b: string): [number, number][] {
  const to = isle(ocean, b), seen = walk(ocean, a), out: [number, number][] = [];
  for (let at = to ? `${to.x},${to.y}` : ""; at && seen.has(at); at = seen.get(at)!.from) out.push(at.split(",").map(Number) as [number, number]);
  return out.reverse();
}
/** The shortest way that calls at all of these and ends at home, with the farthest leg first. Null: one isn't on the map. */
export function route(ocean: string, stops: string[], home: string): { stops: string[]; leagues: number } | null {
  let best: { stops: string[]; leagues: number } | null = stops.length ? null : { stops: [], leagues: 0 };
  const go = (done: string[], left: string[], sum: number) => {
    if (!left.length) { const last = leagues(ocean, done[done.length - 1], home); if (last !== null && (!best || sum + last < best.leagues)) best = { stops: done, leagues: sum + last }; return; }
    for (const x of left) { const d = done.length ? leagues(ocean, done[done.length - 1], x) : 0; if (d !== null) go([...done, x], left.filter((y) => y !== x), sum + d); }
  };
  if (stops.length) go([], stops, 0);
  return best;
}

// ---------- Ships and weights (YPPedia) ----------

/** Swabbies who take an empty ship somewhere, 5 PoE each a league, and the hold in kilos and litres. */
export const HULLS: Record<string, { swabbies: number; kg: number; litres: number }> = {
  "Sloop": { swabbies: 5, kg: 13_500, litres: 20_250 }, "Cutter": { swabbies: 7, kg: 40_500, litres: 60_750 }, "Dhow": { swabbies: 7, kg: 13_500, litres: 20_250 }, "Fanchuan": { swabbies: 7, kg: 13_500, litres: 20_250 },
  "Longship": { swabbies: 9, kg: 13_500, litres: 20_250 }, "Baghlah": { swabbies: 10, kg: 18_000, litres: 27_000 }, "Junk": { swabbies: 10, kg: 18_000, litres: 27_000 }, "Merchant brig": { swabbies: 12, kg: 90_000, litres: 135_000 },
  "War brig": { swabbies: 14, kg: 54_000, litres: 81_000 }, "Merchant galleon": { swabbies: 19, kg: 270_000, litres: 405_000 }, "War galleon": { swabbies: 20, kg: 90_000, litres: 135_000 }, "Xebec": { swabbies: 22, kg: 121_500, litres: 182_250 },
  "War frigate": { swabbies: 33, kg: 216_000, litres: 324_000 }, "Grand frigate": { swabbies: 46, kg: 540_000, litres: 810_000 },
};
export const swabbieFare = (ship: string) => 5 * (HULLS[ship] ?? HULLS.Sloop).swabbies;
const KG: Record<string, number> = {
  "Iron": 7.8, "Stone": 2.6, "Kraken's ink": 0.1, "Small cannon balls": 7.1, "Madder": 0.4, "Old man's beard": 0.8, "Yarrow": 0.2, "Sassafras": 0.5, "Iris root": 0.3, "Weld": 0.3, "Broom flower": 0.2, "Lobelia": 0.2,
  "Pokeweed berries": 0.3, "Indigo": 0.7, "Elderberries": 0.7, "Cowslip": 0.7, "Lily of the valley": 0.3, "Nettle": 0.3, "Butterfly weed": 0.1, "Lorandite": 5.5, "Leushite": 4.4, "Tellurium": 6.2, "Thorianite": 0.1, "Chalcocite": 5.7,
  "Cubanite": 4.7, "Serandite": 3.4, "Papagoite": 3.3, "Sincosite": 3, "Masuyite": 5.1, "Gold nuggets": 0.4,
};
const BULKY: Record<string, [kg: number, litres: number]> = { "Sugar cane": [50, 100], "Hemp": [125, 250], "Wood": [175, 250], "Medium cannon balls": [14.2, 2], "Large cannon balls": [21.3, 3], "Lifeboats": [25, 100] };
/** One of a thing, in kilos and litres. What isn't in the list counts as one of each, like most of what shoppes make. */
export const weight = (item: string): [kg: number, litres: number] => BULKY[item] ?? [KG[item] ?? (/ cloth$/.test(item) ? 0.7 : / paint$/.test(item) ? 1.2 : / enamel$/.test(item) ? 5 : 1), 1];
/** How much of the hold this takes: 1 is all of it. */
export function hold(ship: string, load: { item: string; qty: number }[]): number {
  const h = HULLS[ship] ?? HULLS.Sloop, sum = load.reduce(([k, l], x) => { const [kg, litres] = weight(x.item); return [k + kg * x.qty, l + litres * x.qty]; }, [0, 0]);
  return Math.max(sum[0] / h.kg, sum[1] / h.litres);
}
