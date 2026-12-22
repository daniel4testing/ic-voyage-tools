// Ship data for the damage counter, from YPPedia's "Ship" article (Damage and Blockades tables).
// Every damage figure is in "small shot" units: a medium ball counts 1.5, a large ball 2.

export type Gun = "small" | "medium" | "large";
export type SizeClass = "small" | "medium" | "large" | "grand";

export interface ShipType {
  id: string;
  name: string;
  gun: Gun;
  shotsPerSide: number;
  movesPerTurn: number;
  maxCrew: number;
  maxSwabbies: number;
  mass: number;
  volume: number;
  sizeClass: SizeClass;
  maxSf: number; // damage at which the swordfight/rumble penalty is largest ("maxed")
  full: number; // full damage (sinks where sinking applies)
  ram: number; // damage this ship deals to whatever it rams
  rock: number; // damage this ship takes from a rock or the board edge
}

export const GUN_DAMAGE: Record<Gun, number> = { small: 1, medium: 1.5, large: 2 };

export const SHIPS: ShipType[] = [
  { id: "sloop", name: "Sloop", gun: "small", shotsPerSide: 1, movesPerTurn: 4, maxCrew: 7, maxSwabbies: 5, mass: 13500, volume: 20250, sizeClass: "small", maxSf: 6, full: 10, ram: 0.5, rock: 0.5 },
  { id: "cutter", name: "Cutter", gun: "small", shotsPerSide: 1, movesPerTurn: 4, maxCrew: 12, maxSwabbies: 10, mass: 40500, volume: 60750, sizeClass: "small", maxSf: 7.5, full: 12, ram: 0.5, rock: 0.625 },
  { id: "dhow", name: "Dhow", gun: "medium", shotsPerSide: 1, movesPerTurn: 4, maxCrew: 12, maxSwabbies: 10, mass: 13500, volume: 20250, sizeClass: "small", maxSf: 7.5, full: 12, ram: 0.5, rock: 0.625 },
  { id: "fanchuan", name: "Fanchuan", gun: "large", shotsPerSide: 1, movesPerTurn: 3, maxCrew: 12, maxSwabbies: 10, mass: 13500, volume: 20250, sizeClass: "small", maxSf: 7.875, full: 13.125, ram: 0.5, rock: 0.65625 },
  { id: "longship", name: "Longship", gun: "small", shotsPerSide: 2, movesPerTurn: 4, maxCrew: 15, maxSwabbies: 13, mass: 13500, volume: 20250, sizeClass: "medium", maxSf: 9, full: 15, ram: 0.5, rock: 0.75 },
  { id: "baghlah", name: "Baghlah", gun: "medium", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 18, maxSwabbies: 16, mass: 18000, volume: 27000, sizeClass: "medium", maxSf: 12, full: 20, ram: 1, rock: 1 },
  { id: "merchant-brig", name: "Merchant brig", gun: "medium", shotsPerSide: 1, movesPerTurn: 3, maxCrew: 20, maxSwabbies: 18, mass: 90000, volume: 135000, sizeClass: "medium", maxSf: 12, full: 20, ram: 1, rock: 1 },
  { id: "junk", name: "Junk", gun: "large", shotsPerSide: 1, movesPerTurn: 3, maxCrew: 18, maxSwabbies: 16, mass: 18000, volume: 27000, sizeClass: "medium", maxSf: 15, full: 25, ram: 1.5, rock: 1.25 },
  { id: "war-brig", name: "War brig", gun: "medium", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 30, maxSwabbies: 22, mass: 54000, volume: 81000, sizeClass: "medium", maxSf: 15, full: 25, ram: 2, rock: 1.25 },
  { id: "merchant-galleon", name: "Merchant galleon", gun: "large", shotsPerSide: 1, movesPerTurn: 3, maxCrew: 30, maxSwabbies: 28, mass: 270000, volume: 405000, sizeClass: "large", maxSf: 18, full: 30, ram: 2.5, rock: 1.5 },
  { id: "xebec", name: "Xebec", gun: "medium", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 45, maxSwabbies: 36, mass: 121500, volume: 182250, sizeClass: "large", maxSf: 21, full: 35, ram: 2.5, rock: 1.75 },
  { id: "war-galleon", name: "War galleon", gun: "large", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 40, maxSwabbies: 32, mass: 90000, volume: 135000, sizeClass: "large", maxSf: 15, full: 25, ram: 2.5, rock: 1.25 },
  { id: "war-frigate", name: "War frigate", gun: "large", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 75, maxSwabbies: 54, mass: 216000, volume: 324000, sizeClass: "large", maxSf: 30, full: 50, ram: 3, rock: 2.5 },
  { id: "grand-frigate", name: "Grand frigate", gun: "large", shotsPerSide: 2, movesPerTurn: 3, maxCrew: 159, maxSwabbies: 75, mass: 540000, volume: 810000, sizeClass: "grand", maxSf: 36, full: 60, ram: 4, rock: 3 },
];

const byId = new Map(SHIPS.map((s) => [s.id, s]));
export const shipById = (id: string | null | undefined) => (id ? byId.get(id) ?? null : null);

/**
 * The ship's picture on YPPedia ("Sloop_dock.png" etc.), loaded from YPPedia when shown rather
 * than stored in this app. Special:FilePath finds the file by name and can scale it.
 */
export function shipImageUrl(ship: ShipType, width: number): string {
  const file = `${ship.name.replace(/ /g, "_")}_dock.png`;
  return `https://yppedia.puzzlepirates.com/Special:FilePath/${encodeURIComponent(file)}?width=${width}`;
}

/**
 * The game's own code for each ship type, as the game log names it when you board
 * ("Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]").
 * The codes are the game's ship art folders (rsrc/bundles/components/vessel/components/navsail).
 * Anything after "_" is only the paint ("_rogue", "_dark"). Codes not listed here (rowboat,
 * harpoonboat and powderboat from kraken trips, cursed and ghost ships, sea monsters) aren't a ship
 * the Damage counter knows, so they're ignored.
 */
const GAME_CODES: Record<string, string> = {
  smsloop: "sloop",
  lgsloop: "cutter", // the game's "large sloop": not yet seen in a log
  dhow: "dhow",
  fanchuan: "fanchuan",
  longship: "longship",
  baghlah: "baghlah",
  merchbrig: "merchant-brig",
  junk: "junk",
  warbrig: "war-brig",
  merchgal: "merchant-galleon",
  xebec: "xebec",
  wargal: "war-galleon",
  warfrig: "war-frigate",
  grandfrig: "grand-frigate",
};

/** "smsloop_rogue" → the sloop; "harpoonboat" (a kraken boat) → null. */
export function shipFromGameCode(code: string): ShipType | null {
  const base = code.trim().toLowerCase().split("_")[0];
  return shipById(GAME_CODES[base] ?? null);
}

/** Matches the type in "You intercepted the Grand Frigate 'Relaxed Roach'!" */
export function shipFromLogType(type: string): ShipType | null {
  const t = type.trim().toLowerCase();
  return SHIPS.find((s) => s.name.toLowerCase() === t) ?? null;
}

/** How many shots of a size reach a damage amount (e.g. "max" for a sloop is 6 small, 4 medium, 3 large). */
export const inShots = (damage: number, gun: Gun) => damage / GUN_DAMAGE[gun];

/**
 * A simple side-view drawing for each size of ship: hull plus one mast for small ships,
 * two for medium, three for large, three taller ones for the grand frigate.
 */
export function shipIconSvg(ship: ShipType | null, size = 28): string {
  const masts = !ship ? 1 : { small: 1, medium: 2, large: 3, grand: 3 }[ship.sizeClass];
  const tall = ship?.sizeClass === "grand" ? 3 : 0;
  const xs = masts === 1 ? [16] : masts === 2 ? [12, 21] : [9, 16, 23];
  const sails = xs.map((x, i) => {
    const h = (i === Math.floor(masts / 2) ? 12 : 10) + tall;
    return `<line x1="${x}" y1="${19 - h}" x2="${x}" y2="20" stroke="currentColor" stroke-width="1.2"/>` +
      `<path d="M${x + 0.8} ${20 - h} q${4.2} ${h / 2.2} 0 ${h - 2.5} z" fill="currentColor" opacity="0.85"/>`;
  }).join("");
  const unknown = ship ? "" : `<text x="16" y="13" font-size="9" text-anchor="middle" fill="currentColor">?</text>`;
  return `<svg viewBox="0 0 32 28" width="${size}" height="${size * 0.875}" aria-hidden="true">${sails}` +
    `<path d="M3 20 h26 l-4 5.5 h-18 z" fill="currentColor"/>${unknown}</svg>`;
}
