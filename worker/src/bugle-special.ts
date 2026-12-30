// 1.8: the Bugle's special edition: a one-off paper about a chat. The admin pastes the chat in a private page, Claude writes
// the words there, and the admin brings them here on the admin page, as a draft. This file decides what such a paper may be:
// plain words in the sizes a paper has, one of our own pictures, and names that can be taken off again. The private page
// uses this file too, so what it shows is what gets printed. The chat itself never comes here.
import { BUGLE_IS_OUT } from "./bugle-edition";
import { EDITION as E } from "./bugle-edition-jokes";
import { desk, longDate, mark, seeded, type Icon, type Issue } from "./bugle-press";
import { normalizePirateName } from "./names";

/** The front pictures a special edition can have, and what's in each. The kraken's isn't "kraken" mode here: there are no numbers. */
export const PICTURES: Record<string, string> = {
  battle: "Barney fires a cannon at a brigand ship with a skull on its black sail", bad: "Barney, sad and teary, while a brigand ship sails by", sunk: "Barney, sad, beside a mast sticking out of the water",
  king: "Barney fires a cannon at a royal ship with a crown", viking: "Barney fires a cannon at a viking longship", yeti: "Barney, cheering, and a big white yeti waving on a snowy shore",
  wreck: "Barney with a coin, and a grey shipwreck with gold and a chest", buried: "Barney with a coin, and a small island with a palm tree and a red X", forage: "Barney, cheering, and a small island with a palm tree",
  black: "Barney fires a cannon at an all-black ship under a green moon", vampire: "Barney fires a cannon at a dark red ship, under a red moon with bats", merchant: "Barney fires a cannon at a merchant ship with pale sails",
  kraken: "Barney fires a cannon at a purple kraken's arms", atlantis: "Barney with a coin, and a sunken Atlantean temple", gorgs: "Barney fires a cannon at a huge, cross mother gorgonyx (a shelled sea monster) with three baby gorgs",
};
export const ICONS = ["swords", "skull", "pirate", "star", "bottle", "compass", "scroll", "anchor", "book", "ball", "coin", "chest", "kraken"] as const satisfies readonly Icon[];
/** Sections a special edition has. */
export const SPECIAL_SECTIONS = ["story", "world", "ads", "notices"] as const;

type Pair = [string, string];
export interface Special {
  bugle: 1; name: string; where: string; picture: string; names: string[];
  head: string; sub: string; tag: string; price: string; caption: string; storyhead: string; quote: string;
  nums: Pair[]; story: string[]; file: Pair | null; list: [string, string, string][]; world: Pair[]; notices: Pair[];
}

const plain = (v: unknown, most: number) => (typeof v === "string" ? v : "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff[\]{}]+/g, " ").replace(/\s+/g, " ").trim().slice(0, most);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const pairs = (v: unknown, n: number, a: number, b: number): Pair[] => list(v).map((x): Pair => [plain(list(x)[0], a), plain(list(x)[1], b)]).filter(([h, t]) => h && t).slice(0, n);
/** A web address, also without https: a special edition has none. */
const ADDRESS = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|gg|io|app|here|me|co|ly|tv|xyz|link)\b/i;

/** A special edition as it may be printed, or in one sentence why not. */
export function cleanSpecial(v: unknown): Special | string {
  const x = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  if (x.bugle !== 1) return "That isn't a paper from the chat page.";
  const names = [...new Set(list(x.names).map((n) => plain(n, 40)))].filter(Boolean).slice(0, 12), odd = names.find((n) => !normalizePirateName(n));
  if (odd) return `"${odd}" isn't a pirate's name: one word, only letters. Use the pirate's name, or leave them out.`;
  const s: Special = {
    bugle: 1, name: plain(x.name, 24), where: plain(x.where, 60) || "a chat", picture: Object.hasOwn(PICTURES, String(x.picture)) ? String(x.picture) : "battle", names,
    head: plain(x.head, 90), sub: plain(x.sub, 160), tag: plain(x.tag, 90), price: plain(x.price, 40), caption: plain(x.caption, 160), storyhead: plain(x.storyhead, 50), quote: plain(x.quote, 160).replace(/"/g, "'"),
    nums: pairs(x.nums, 4, 8, 24), story: list(x.story).map((p) => plain(p, 600)).filter(Boolean).slice(0, 6), file: pairs([x.file], 1, 90, 320)[0] ?? null,
    list: list(x.list).map((r): [string, string, string] => { const [i, h, t] = list(r); return [(ICONS as readonly unknown[]).includes(i) ? String(i) : "star", plain(h, 40), plain(t, 240)]; }).filter(([, h, t]) => h && t).slice(0, 3),
    world: pairs(x.world, 3, 30, 260), notices: pairs(x.notices, 4, 30, 200),
  };
  const missing = (["name", "head", "sub", "tag", "price", "caption", "storyhead", "quote"] as const).find((k) => !s[k]);
  if (missing) return `The paper has nothing in "${missing}".`;
  if (s.story.length < 2) return "The story needs at least two parts.";
  if (s.nums.length < 2) return "The paper needs at least two numbers.";
  if (ADDRESS.test(JSON.stringify(s))) return "There's a web address in it. A paper can't have those.";
  return s;
}

const PAIR = /"([^"]+)"/g;
const flat = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[‘’`]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();
/** What the paper puts in quote marks that nobody said in the chat, word for word. Barney's own quote is Barney's. */
export function madeUp(s: Special, chat: string): string[] {
  const said = ` ${flat(chat)} `, words = [s.head, s.sub, s.tag, s.caption, s.storyhead, ...s.story, ...(s.file ?? []), ...s.list.flat(), ...s.world.flat(), ...s.notices.flat()];
  return [...new Set(words.flatMap((w) => [...w.replace(/[“”]/g, '"').matchAll(PAIR)].map((m) => m[1])))].filter((q) => flat(q) && !said.includes(` ${flat(q)} `));
}

/** The paper itself. The same words always give the same ads, so the private page shows what will be printed. */
export function pressSpecial(s: Special, day: string): Issue {
  const seed = [...JSON.stringify([s.head, s.story])].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7), d = desk(seeded(seed), {}, new Set(), []);
  // Longest first, so "Bart" doesn't break up "Bartholomew"
  const who = [...s.names].sort((a, b) => b.length - a.length), each = who.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${who.join("|")})(?![\\p{L}\\p{N}])`, "gu") : null;
  const t = (w: string) => (each ? w.replace(each, mark) : w), two = ([a, b]: Pair): Pair => [t(a), t(b)];
  const ads = BUGLE_IS_OUT ? [...E.ads, ...E.ads18] : E.ads;
  return {
    title: "The Barnacle Bugle", scene: s.picture, tag: t(s.tag), price: t(s.price), date: longDate(day), ocean: s.name, captain: "",
    head: t(s.head), sub: t(s.sub), caption: t(s.caption), storyhead: t(s.storyhead), quote: t(s.quote), closing: "", nums: s.nums, story: s.story.map(t),
    ex: s.list.map(([icon, label, story]) => ({ icon, label, story: t(story) })), stops: [], haul: [], wanted: [], legend: null,
    stop: s.file && { rare: true, label: "The Barney Files", head: t(s.file[0]), text: t(s.file[1]) }, notices: s.notices.map(two),
    edition: {
      special: true, ownHead: true, skip: [], note: `Made from ${s.where}. What pirates say in quote marks, they really said. Barney made up the rest, and none of it is news from the game's makers.`,
      world: s.world.map(two), ads: [0, 1, 2].map(() => d.pair(ads)), cta: BUGLE_IS_OUT ? "Get yer own ship in the news" : "Come aboard with Barney", how: d.pick(BUGLE_IS_OUT ? E.how18 : E.how),
      captainIntro: "", captains: [], jobIntro: "", jobs: [],
    },
  };
}
