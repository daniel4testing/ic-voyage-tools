export const OCEANS = ["Cerulean", "Emerald", "Meridian", "Obsidian"] as const;
export type Ocean = (typeof OCEANS)[number];

export function isOcean(value: string): value is Ocean {
  return (OCEANS as readonly string[]).includes(value);
}

// Pirate names are a single word of letters, optionally with an -East or -West
// suffix added after ocean merges (e.g. "Yawnkeel-West").
const NAME_RE = /^([a-z]+)(?:-(east|west))?$/i;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Returns the pirate name in the game's own capitalisation, or null if it can't be a pirate name. */
export function normalizePirateName(input: string): string | null {
  const match = input.trim().match(NAME_RE);
  if (!match) return null;
  const [, base, suffix] = match;
  if (base.length > 30) return null;
  return suffix ? `${capitalize(base)}-${capitalize(suffix)}` : capitalize(base);
}

export const pirateKey = (name: string) => name.toLowerCase();
