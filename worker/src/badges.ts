// 1.9: badges on pirate pages: which there are, what each level takes, and the medals. The server, the app and the site's build
// all use this one list. They're for what the game has no trophies for: runs you led, streaks, best runs, and your crew.

export interface Badge {
  id: string;
  name: string;
  /** One of the pictures a pirate page has (worker/scripts/build-help.mjs). */
  icon: string;
  /** What's counted, after "How to earn it". */
  how: string;
  /** With the player's number, or a level's. */
  line: (n: string) => string;
  /** For bronze, silver and gold. One number: there's only one of it. */
  steps: number[];
  /** Also on the page's Sea monsters tab. */
  sea?: true;
  /** From Barney's waiting game, which people find by themselves: the app says nothing about these before that. */
  game?: true;
  /** Stays "???" until it's earned. */
  secret?: true;
}
/** Given by the server, from the page's own date: a PC can't ask for it. */
export const FIRST = "first";
export const BADGES: Badge[] = [
  { id: FIRST, name: "First Barnacles", icon: "cheer.svg", how: "Make your page before Barnacle 2.0 comes out", line: () => "Page made before 2.0", steps: [1] },
  { id: "helm", name: "At the Helm", icon: "sloop.png", how: "Pillages you led", line: (n) => `${n} pillages led`, steps: [10, 50, 250] },
  { id: "more", name: "One More Battle", icon: "war-brig.png", how: "Battles won in one pillage", line: (n) => `${n} battles won in one pillage`, steps: [8, 12, 20] },
  { id: "dry", name: "Dry Boots", icon: "skull.svg", how: "Battles won in a row", line: (n) => `${n} battles won in a row`, steps: [10, 25, 50] },
  { id: "pockets", name: "Heavy Pockets", icon: "coins.svg", how: "PoE, your own cut from one pillage", line: (n) => `${n} PoE from one pillage`, steps: [10_000, 25_000, 50_000] },
  { id: "watch", name: "Set Your Watch", icon: "compass.svg", how: "Weeks in a row with a run you led", line: (n) => `${n} weeks in a row with a run`, steps: [4, 12, 26] },
  { id: "deep", name: "Into the Deep", icon: "chest.svg", how: "Atlantis runs you led", line: (n) => `${n} Atlantis runs led`, steps: [5, 25, 100], sea: true },
  { id: "ink", name: "Inky Fingers", icon: "kraken.svg", how: "Ink your crew brought in one kraken run", line: (n) => `${n} ink in one kraken run`, steps: [50, 100, 200], sea: true },
  { id: "lights", name: "Lights Out", icon: "keg.svg", how: "Kraken heads you bombed", line: (n) => `${n} kraken heads bombed`, steps: [5, 25, 100], sea: true },
  { id: "company", name: "Good Company", icon: "pirate.svg", how: "Different pirates who sailed with you", line: (n) => `${n} pirates sailed along`, steps: [25, 100, 500] },
  { id: "old", name: "Old Shipmates", icon: "bottle.svg", how: "Runs you led with the same pirate aboard", line: (n) => `${n} runs with one shipmate`, steps: [10, 25, 100] },
  { id: "help", name: "Happy to Help", icon: "anchorlight.svg", how: "Runs you jobbed on", line: (n) => `${n} runs jobbed on`, steps: [10, 50, 200] },
  { id: "wait", name: "Worth the Wait", icon: "game-boat.svg", how: "Points in Barney's game", line: (n) => `${n} points in Barney's game`, steps: [500, 1500, 5000], game: true },
  { id: "glitter", name: "All That Glitters", icon: "game-sail.svg", how: "", line: () => "An ending of Barney's game", steps: [1], game: true, secret: true },
  { id: "keep", name: "Can We Keep It?", icon: "game-tentacle.svg", how: "", line: () => "An ending of Barney's game", steps: [1], game: true, secret: true },
  { id: "boo", name: "Boo to You Too", icon: "game-lantern.svg", how: "", line: () => "An ending of Barney's game", steps: [1], game: true, secret: true },
  { id: "shh", name: "Shh", icon: "calm.svg", how: "", line: () => "A secret of Barney's game", steps: [1], game: true, secret: true },
];
/** What a PC sends, and what's kept: the number. The level always follows from it. */
export interface Earned { id: string; n: number }

export const LEVELS = ["", "bronze", "silver", "gold"];
export const badge = (id: unknown): Badge | null => BADGES.find((b) => b.id === id) ?? null;
/** 0: not earned yet. */
export const levelOf = (b: Badge, n: number) => b.steps.filter((s) => n >= s).length;
/** "Inky Fingers, silver", or only the name when there's one of it. */
export const badgeName = (b: Badge, level: number) => (b.steps.length > 1 ? `${b.name}, ${LEVELS[level]}` : b.name);
export const badgeLine = (b: Badge, n: number) => b.line(Math.round(n).toLocaleString("en-US"));
/** The medal, among a pirate page's pictures. */
export const medalFile = (b: Badge, level: number) => `badge-${b.id}-${level}.svg`;
/** The picture Discord shows under a link to one badge (docs/site/badge, made by worker/scripts/badge-cards.mjs). */
export const cardFile = (b: Badge, level: number) => `${b.id}-${level}.png`;
/** For a secret one that isn't earned yet. */
export const SECRET = "badge-secret.svg";
/** Every level of every badge. */
export const EVERY = BADGES.flatMap((b) => b.steps.map((step, i) => ({ badge: b, level: i + 1, step })));

/** The first ones first, then the highest levels. */
export const inOrder = (l: Earned[]): { badge: Badge; level: number; n: number }[] =>
  l.flatMap((e) => { const b = badge(e.id), level = b ? levelOf(b, e.n) : 0; return b && level ? [{ badge: b, level, n: e.n }] : []; })
    .sort((a, b) => Number(b.badge.id === FIRST) - Number(a.badge.id === FIRST) || b.level - a.level || BADGES.indexOf(a.badge) - BADGES.indexOf(b.badge));

const RIMS = [["#c98a4b", "#7c4a1e"], ["#d5dde0", "#7d8b92"], ["#f0d64a", "#94781a"]];
/** A small barnacle on the rim: one more for each level. */
const shell = ([x, y]: number[]) => `<g transform="translate(${x} ${y})"><path d="M-7 6L-3.4-5H3.4L7 6z" fill="#ebead5" stroke="#2a2208" stroke-width="1.6" stroke-linejoin="round"/><path d="M-1.6-5L-2.4 6M1.6-5L2.4 6" stroke="#8d8f74"/></g>`;
const SHELLS = [[], [[50, 92]], [[41, 91], [59, 91]], [[32, 89], [50, 92], [68, 89]]];

/** A pixel icon's squares, centred in the medal; squares of one colour side by side are one. */
function squares(svg: string): string {
  const all = [...svg.matchAll(/<rect x='(\d+)' y='(\d+)' width='1' height='1' fill='(#\w+)'\/>/g)].map((m) => ({ x: +m[1], y: +m[2], w: 1, c: m[3] })).sort((a, b) => a.y - b.y || a.x - b.x);
  const runs: typeof all = [];
  for (const r of all) { const l = runs.at(-1); if (l && l.y === r.y && l.c === r.c && l.x + l.w === r.x) l.w++; else runs.push({ ...r }); }
  const x0 = Math.min(...all.map((r) => r.x)), y0 = Math.min(...all.map((r) => r.y)), w = Math.max(...all.map((r) => r.x)) + 1 - x0, h = Math.max(...all.map((r) => r.y)) + 1 - y0, u = Math.min(46 / Math.max(w, h), 4.4);
  return `<g shape-rendering="crispEdges" transform="translate(${(50 - (w * u) / 2).toFixed(2)} ${(49 - (h * u) / 2).toFixed(2)}) scale(${u.toFixed(3)})">${runs.map((r) => `<path fill="${r.c}" d="M${r.x - x0} ${r.y - y0}h${r.w}v1.02h-${r.w}z"/>`).join("")}</g>`;
}
/** `icon`: the picture's own file, as text (SVG) or as a data: address (PNG). */
export function medal(b: Badge, level: number, icon: string): string {
  const one = b.steps.length === 1, [light, dark] = RIMS[one ? 2 : level - 1];
  // Barney keeps his own drawing exactly (docs/BARNEY.md); it's only placed here
  const inside = icon.startsWith("data:") ? `<image href="${icon}" x="20" y="19" width="60" height="60" style="image-rendering:pixelated"/>`
    : icon.includes("<rect x='") ? squares(icon) : icon.replace("<svg", '<svg x="17" y="16" width="66" height="66"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 102"><circle cx="50" cy="50" r="46" fill="${dark}" stroke="#2a2208" stroke-width="2.5"/><circle cx="50" cy="50" r="42" fill="${light}"/><circle cx="50" cy="50" r="35" fill="#123243" stroke="#2a2208" stroke-width="2"/>${inside}${(one ? [] : SHELLS[level]).map(shell).join("")}</svg>`;
}
