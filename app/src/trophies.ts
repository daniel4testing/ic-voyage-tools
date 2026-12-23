// Kraken trophies from a pirate's public Yoweb trophy page (1.8). Each kind of trophy is a ladder: only the highest
// step matters. Names and numbers from YPPedia (Trophy: Kraken).

export type Ladder = "eggs" | "bombs" | "ink" | "chests";
export const LADDERS: { id: Ladder; name: string; short: string; steps: [string, number][] }[] = [
  { id: "eggs", name: "Eggs", short: "Eggs", steps: [["One-eyed Jack", 12], ["Flailing Flan", 48], ["Deviled Eggs", 144], ["Hard Boiled", 360]] },
  { id: "bombs", name: "Bombing", short: "Bombs", steps: [["Kraken Skulls", 20], ["Krak Head", 200], ["Boom! Headshot", 800]] },
  { id: "ink", name: "Ink", short: "Ink", steps: [["Ink Splotch", 50], ["Rorschach", 250], ["Seal of Ink", 1000]] },
  { id: "chests", name: "Chests", short: "Chests", steps: [["Hoard Burglar", 50], ["Hoard Thief", 200], ["Hoard Raider", 1000], ["Hoard Bandit", 2500]] },
];

/** The highest step reached in each ladder, counting from 1. No entry: none of that ladder's trophies. */
export type Best = Partial<Record<Ladder, number>>;

export interface TrophyPage {
  best: Best;
  any: boolean;      // the page has at least one trophy (Yoweb shows an empty page for a pirate that doesn't exist)
  folded: number[];  // groups shown only after clicking "Show" (Hidden, usually): the number in that link
}

/** Reads a trophy page. Returns null if it isn't one (Yoweb down for maintenance, for example). */
export function parseTrophies(html: string): TrophyPage | null {
  if (!/<title>[^<]*Trophy Collection/i.test(html)) return null;
  const best: Best = {};
  let any = false;
  // Only the name under a trophy's picture: the groups' headings are bold too, and players choose those.
  for (const m of html.matchAll(/\/rsrc\/trophies\/[^>]*>(?:\s|<!--[\s\S]*?-->|<br\s*\/?>)*<b>([^<]+)<\/b>/gi)) {
    any = true;
    const name = m[1].trim().toLowerCase();
    for (const l of LADDERS) {
      const step = l.steps.findIndex(([n]) => n.toLowerCase() === name) + 1;
      if (step) best[l.id] = Math.max(best[l.id] ?? 0, step);
    }
  }
  const folded = [...new Set([...html.matchAll(/href="index\.wm\?pirate=[A-Za-z-]+&(?:amp;)?expand=(\d{1,2})"/g)].map((m) => Number(m[1])))];
  return { best, any: any || folded.length > 0, folded };
}

export interface TrophyEntry {
  at: number;
  best: Best;
  any: boolean;
  folded: number[]; // still to read
  error?: string;
}

const DAY_MS = 24 * 3_600_000;
const RETRY_MS = 3_600_000;
/** A page has one Hidden group; more than this isn't worth the requests. */
const MAX_FOLDED = 2;
const topped = (b: Best) => LADDERS.every((l) => b[l.id] === l.steps.length);

export const isFresh = (e: TrophyEntry | undefined, now: number) => !!e && now - e.at < (e.error ? RETRY_MS : DAY_MS);

/** Which page to read next for a pirate: "first", a folded group's number, or null when there's nothing to do. */
export function nextPage(e: TrophyEntry | undefined, now: number): "first" | number | null {
  if (!isFresh(e, now)) return "first";
  return e!.error ? null : e!.folded[0] ?? null;
}

/** What we know after reading a page. */
export function addPage(old: TrophyEntry | undefined, which: "first" | number, page: TrophyPage | null, now: number): TrophyEntry {
  if (!page) return failed(old, which, "Yoweb didn't answer with a trophy page", now);
  if (which === "first") return { at: now, best: page.best, any: page.any, folded: topped(page.best) ? [] : page.folded.slice(0, MAX_FOLDED) };
  const best = { ...old?.best };
  for (const l of LADDERS) if (page.best[l.id]) best[l.id] = Math.max(best[l.id] ?? 0, page.best[l.id]!);
  return { at: old?.at ?? now, best, any: true, folded: topped(best) ? [] : (old?.folded ?? []).filter((n) => n !== which) };
}

/** Yoweb didn't answer: what was read before is kept, and it's tried again in an hour. */
export const failed = (old: TrophyEntry | undefined, which: "first" | number, error: string, now: number): TrophyEntry =>
  ({ best: old?.best ?? {}, any: old?.any ?? false, folded: which === "first" ? [] : old?.folded ?? [], at: now, error });
