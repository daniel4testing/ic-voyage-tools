// Jobber skills from a pirate's public Yoweb page. Only the duty puzzles officers hire for.

export const DUTY_SKILLS = [
  "Sailing", "Rigging", "Carpentry", "Patching", "Bilging", "Duty Navigation", "Gunning", "Swordfighting", "Rumble",
] as const;
export type DutySkill = (typeof DUTY_SKILLS)[number];

/** Standing, lowest to highest (YPPedia). */
export const STANDINGS = ["Able", "Proficient", "Distinguished", "Respected", "Master", "Renowned", "Grand-Master", "Legendary", "Ultimate"];
export const EXPERIENCE = ["Novice", "Neophyte", "Apprentice", "Narrow", "Broad", "Solid", "Weighty", "Expert", "Paragon", "Illustrious", "Sublime", "Revered", "Exalted", "Transcendent"];

export interface SkillRating { standing: string; experience: string | null; rank: number; archipelago?: string }

// How each skill is named on the page. On Yoweb the name is the skill icon's label (alt text);
// Duty Navigation is called "Navigating" there, and Rumble "Rumble".
const PAGE_NAMES: Record<DutySkill, string[]> = {
  Sailing: ["Sailing"], Rigging: ["Rigging"], Carpentry: ["Carpentry"], Patching: ["Patching"], Bilging: ["Bilging"],
  "Duty Navigation": ["Navigating", "Duty Navigation"], Gunning: ["Gunning"], Swordfighting: ["Swordfighting", "Sword Fighting"],
  Rumble: ["Rumble", "Rumbling"],
};

const strip = (html: string) =>
  html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const STAND_RE = STANDINGS.map((s) => s.replace("-", "[- ]?")).join("|");
const EXP_RE = EXPERIENCE.join("|");
const RATING = new RegExp(`(?:(${EXP_RE})\\s*/\\s*)?(${STAND_RE})(?![A-Za-z])`, "i");
const ARCHIPELAGO = new RegExp(`archipelago:\\s*(${STAND_RE})`, "i");

function rating(text: string): SkillRating | null {
  const m = RATING.exec(text);
  if (!m) return null;
  const norm = (x: string) => x.toLowerCase().replace(/[- ]/g, "");
  const standing = STANDINGS.find((st) => norm(st) === norm(m[2]))!;
  const a = ARCHIPELAGO.exec(text);
  return {
    standing,
    experience: m[1] ? EXPERIENCE.find((e) => e.toLowerCase() === m[1].toLowerCase()) ?? null : null,
    rank: STANDINGS.indexOf(standing),
    ...(a ? { archipelago: STANDINGS.find((st) => norm(st) === norm(a[1])) } : {}),
  };
}

/**
 * Reads duty-puzzle standings from a Yoweb pirate page. Each skill is a table row: the skill's icon
 * (named in its alt text) and, beside it, "Experience/Standing", sometimes followed by
 * "(archipelago: Standing)". The ocean-wide standing comes first and is the one used. If the page
 * isn't laid out that way, a plain-text reading ("Gunning … Broad/Master") is tried instead.
 */
export const parseSkills = (html: string) => readRatings(html, PAGE_NAMES);

/** The same for any puzzles, by the names each may have on the page. */
export function readRatings<T extends string>(html: string, names: Record<T, string[]>): Partial<Record<T, SkillRating>> {
  const out: Partial<Record<T, SkillRating>> = {}, all = Object.keys(names) as T[];
  const byName = new Map<string, T>();
  for (const sk of all) for (const n of names[sk]) byName.set(n.toLowerCase(), sk);

  // Yoweb's layout: one <tr> per skill.
  for (const row of html.split(/<tr\b/i).slice(1)) {
    const alt = /\balt="([^"]+)"/i.exec(row);
    const skill = alt ? byName.get(alt[1].trim().toLowerCase()) : undefined;
    if (!skill || out[skill]) continue;
    const afterIcon = row.slice(row.indexOf(alt![0]) + alt![0].length);
    const r = rating(strip(afterIcon));
    if (r) out[skill] = r;
  }
  if (Object.keys(out).length) return out;

  // Fallback: names written as text.
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(td|tr|p|div|li|th)>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
  for (const sk of all) {
    for (const name of names[sk]) {
      const m = new RegExp(`(?:^|[^A-Za-z])${name}[^A-Za-z]{0,40}?((?:(?:${EXP_RE})\\s*/\\s*)?(?:${STAND_RE})(?![A-Za-z]))`, "i").exec(text);
      const r = m ? rating(m[1]) : null;
      if (r) { out[sk] = r; break; }
    }
  }
  return out;
}
