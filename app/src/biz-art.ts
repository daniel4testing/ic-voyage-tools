// The pictures of Barnacle for Business (2.0): each shoppe from the inside, the goods, the staff, and Barney keeping shop.
// All our own drawings. The rooms are made by scripts/shoppe-scenes.py; the goods and the pirates are drawn here, pixel by
// pixel. Barney's faces are the locked ones (docs/BARNEY.md).
import { optionsOf, picksIn } from "./biz-colors";
import { isShip, recipeOf } from "./biz-tree";
import BARNEY from "../../docs/barney/barney-master.svg?raw";
import { BARNEY_CHEER, BARNEY_COFFEE_GRUMPY, BARNEY_COFFEE_HUNGRY, BARNEY_COFFEE_SAD, BARNEY_COIN, BARNEY_SLEEPY } from "./barney-faces";
import type { Due } from "./biz-due";
import { SAYINGS, type Mood } from "./biz-sayings";
import type { Trade } from "./biz-types";
import { el } from "./util";

const ROOMS = import.meta.glob<string>("./shoppe-pics/*.png", { eager: true, query: "?url", import: "default" });
const roomUrl = (t: Trade) => ROOMS[`./shoppe-pics/${t.toLowerCase().replace(" ", "-")}.png`];
const BOAT = ROOMS["./shoppe-pics/boat.png"];
/** Where Barney's middle is, in the room's own pixels. */
const BARNEY_AT: Record<Trade, number> = { Apothecary: 106, Distillery: 101, Furnisher: 97, "Iron monger": 99, Shipyard: 103, Tailor: 99, Weavery: 103, "Estate agent": 101 };

/** Day, evening or night outside the shoppe's window, by the clock on this PC. */
export const light = (now = new Date()) => { const h = now.getHours(); return h >= 7 && h < 17 ? "day" : h >= 20 || h < 5 ? "night" : "dusk"; };

/** The inside of a shoppe. `mark` floats over Barney: something needs you, or is ready. */
export function room(t: Trade, size: "hero" | "card" | "mini", mark: "!" | "coin" | "" = ""): HTMLElement {
  const pic = el("i", { className: "room-pic" }), sky = el("i", { className: "room-sky" }), boat = el("i", { className: "room-boat" });
  pic.style.backgroundImage = `url("${roomUrl(t)}")`;
  boat.style.backgroundImage = `url("${BOAT}")`;
  const box = el("div", { className: `room ${size} ${light()}` }, el("div", { className: "room-in" }, sky, ...(size === "mini" ? [] : [boat]), pic, ...(mark ? [el("i", { className: `room-mark ${mark === "!" ? "now" : "coin"}`, textContent: mark === "!" ? "!" : "" })] : [])));
  box.style.setProperty("--barney", String(BARNEY_AT[t]));
  box.ariaHidden = "true";
  return box;
}

// ---------- Barney ----------

const FACES: Record<Mood, string> = { calm: BARNEY, cheer: BARNEY_CHEER, sleepy: BARNEY_SLEEPY, coin: BARNEY_COIN, hungry: BARNEY_COFFEE_HUNGRY, sad: BARNEY_COFFEE_SAD, grumpy: BARNEY_COFFEE_GRUMPY };
export function face(mood: Mood): HTMLElement {
  const f = el("span", { className: `bz-face m-${mood}` });
  f.innerHTML = FACES[mood]; // our own fixed drawing, no outside text
  f.ariaHidden = "true";
  return f;
}
/** Barney with something to say. */
export const talk = (mood: Mood, words: string, ...more: Node[]) => el("div", { className: "talk" }, face(mood), el("div", { className: "bubble" }, el("p", { textContent: words }), ...more));

/** The same line all day, another one tomorrow. */
export const today = <T>(list: T[], key: string): T => { const d = new Date(); let n = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate(); for (const c of key) n = (n * 31 + c.charCodeAt(0)) >>> 0; return list[n % list.length]; };
/** What Barney makes of a shoppe, or of all of them (no trade). The most urgent thing decides. */
export function saying(due: Due[], trade: Trade | null, key = ""): { mood: Mood; words: string } {
  const d = due[0], kind = !d ? null : d.page === "overview" ? (/was due/.test(d.text) ? "late" : "rent") : d.page === "staff" ? "staff" : d.page === "restock" ? "restock" : d.page === "costs" ? "loss" : d.level === "good" ? "ready" : "order";
  if (!kind) return trade ? today([...SAYINGS.fine, { mood: "calm" as const, words: SAYINGS.trade[trade] }, { mood: "calm" as const, words: SAYINGS.trade[trade] }], key) : today(SAYINGS.fine, key);
  return today(SAYINGS[kind], key);
}

// ---------- The goods ----------

/** 1, 2 and 3 are the thing's own colour, dark to light; the rest are fixed. The dark edge is added around it. */
const SHAPES = {
  cloth: ["............", "..22222222..", ".2333333321.", ".2222222211.", ".1111111111.", ".2333333321.", ".2222222211.", ".1111111111.", ".2333333321.", ".2222222211.", ".1111111111.", "............"],
  dye: ["............", "....bbbb....", "....wccw....", "....wccw....", "...wc..cw...", "..w3222cw...", "..w32222cw..", ".w3222222cw.", ".w3222221cw.", ".w2222211cw.", "..wccccccw..", "............"],
  paint: ["............", "...gggggg...", "..g......g..", ".g........g.", ".lmmmmmmmmg.", ".l33333321g.", ".lm2m2222mg.", ".lm2mm2mmmg.", ".lmm2mm2mmg.", ".lmmmmmmmmg.", "..mmmmmmgg..", "............"],
  enamel: ["............", "...bbbbbb...", "...eeeeee...", "..e222222c..", "..e322222c..", "..eeeeeeec..", "..eo2222oc..", "..eo2222oc..", "..eeeeeeec..", "..e322221c..", "..ecccccc...", "............"],
  jug: ["............", "....bb......", "....22......", "....33......", "...222233...", "..22222..3..", ".3222222.3..", ".3kk2kk2.3..", ".322222233..", ".322222211..", "..2222211...", "............"],
  mug: ["............", "...wwwwww...", "..wwwwwwww..", "..w3w332ww..", "..23233221..", "..232332213.", "..232332213.", "..232332213.", "..23233221..", "..23233221..", "..11111111..", "............"],
  ball1: ["............", "............", "............", "....mmmg....", "...mllmgg...", "...mlmmgg...", "...mmmggg...", "...gmgggg...", "....gggg....", "............", "............", "............"],
  ball2: ["............", "............", "...mmmmg....", "..mllmmgg...", "..mlmmmmgg..", "..mmmmmmgg..", "..mmmmmggg..", "..gmmmgggg..", "...ggggggg..", "....ggggg...", "............", "............"],
  ball3: ["............", "....mmmm....", "..mmlllmmg..", "..mllmmmmgg.", ".mmlmmmmmgg.", ".mmmmmmmmgg.", ".mmmmmmmggg.", ".gmmmmmmggg.", "..gmmmgggg..", "..ggggggg...", "....gggg....", "............"],
  ingot: ["............", "............", "............", "....llllll..", "...lmmmmmg..", "..lmmmmmgg..", ".llllllllgg.", ".mmmmmmmmgg.", ".mmmmmmmmg..", ".gggggggg...", "............", "............"],
  wood: ["............", "............", ".....ooob...", "...oooobeb..", ".oooooobeeb.", ".ooobooobeb.", ".oooooooob..", ".obooooobeb.", ".oooobobeeb.", ".bbooooobeb.", "...bbbbbbb..", "............"],
  cane: ["............", ".hh...hh....", "..hh.hh..h..", "...3h3..hh..", "...2.3hh3...", "...3.2..2...", "...2.3..3...", "...1.2..2...", "...3.1..3...", "...2.3..1...", "...1.2..2...", "............"],
  hemp: [".....h......", ".....h......", "..h..hh..h..", "..hh.hh.hh..", "...hhhhhh...", ".hh.hhhh.hh.", "..hhhhhhhh..", "...hhhhhh...", ".....hh.....", ".....h......", ".....h......", "............"],
  flower: ["............", "...22.22....", "..2332332...", "..233y332...", "...2yyy2....", "..233y332...", "..2332332.h.", "...22h22.hh.", ".hh..h..hh..", "..hh.h.hh...", "....hhh.....", "............"],
  berries: ["............", ".....h......", "...h.hhh....", "....hh......", "...22.22....", "..2321232...", "..2212221...", "...11222....", "...232132...", "...221221...", "....1.11....", "............"],
  leaf: ["............", "........hh..", "......hhhh..", "....hhHhhhh.", "...hhHhhhh..", "..hhHhhhhh..", "..hHhhhhh...", "..Hhhhhh....", "..Hhhh......", ".H..........", "H...........", "............"],
  root: ["....h.h.....", "...hhhhh....", "....hhh.....", "....322.....", "...32222....", "...32221....", "....3221....", "....2211....", ".....221....", ".....21.....", ".....1......", "............"],
  gem: ["............", "............", ".....33.....", "...3333.2...", "..33333222..", "..23332221..", ".3223322211.", ".322222211..", "..22222111..", "...222111...", "............", "............"],
  nuggets: ["............", "............", "............", "....33......", "...3322.....", "...222133...", "....113322..", "..33..2221..", ".33223.11...", ".22221222...", "..111..11...", "............"],
  drop: ["............", ".....2......", ".....22.....", "....322.....", "....3222....", "...32222....", "..3222222...", "..3222221...", "..3222221...", "..2222211...", "...22111....", "............"],
  boat: ["............", "............", "............", "......o.....", ".....oo.....", "o....o.....o", "eeeeeeeeeeee", ".oooooooooo.", ".obbbbbbbbo.", "..oooooooo..", "............", "............"],
  tin: ["............", "...bbbb.....", "...3222.....", "..322221....", "..322221....", "..eeeeee....", "..e2222e....", "..eeeeee....", "..322221....", "..322221....", "..111111....", "............"],
  crate: ["............", ".oooooooooo.", ".ob......bo.", ".oobeeeeboo.", ".oeobeebobo.", ".oeeobboebo.", ".oeeboobebo.", ".oebooeebbo.", ".oboeeebobo.", ".ooooooooob.", "............", "............"],
  sword: ["..........ll", ".........lml", "........lml.", ".......lml..", "......lml...", ".22..lml....", ".322lml.....", "..222l......", "...322......", "..b1.22.....", ".bb...1.....", "bb.........."],
  club: ["............", "......222...", ".....23322..", ".....232222.", ".....222221.", "....e222211.", "...e1.2211..", "..oe........", ".oob........", "oob.........", "ob..........", "............"],
  shirt: ["............", "...22ee22...", "..2232ee222.", ".2222222222.", "222322222122", "22.32222212.", "2..32222211.", "...32222211.", "...32222211.", "...32222111.", "...22222111.", "............"],
  hat: ["............", "............", "....2222....", "...233222...", "..23322221..", "..23222221..", "..yyyyyyyy..", "..22222211..", "122222222211", ".1222222111.", "............", "............"],
  legs: ["............", "..bbbyybbb..", "..22222222..", "..23222212..", "..23222212..", "..232..212..", "..232..212..", "..232..212..", "..232..212..", "..222..211..", "..222..211..", "............"],
  boot: ["............", "...22222....", "...32221....", "...32221....", "...32221....", "...32221....", "...322222...", "...3222222..", "...32222221.", "...bbbbbbbb.", "...bb...bbb.", "............"],
  bottle: ["............", ".....bb.....", ".....ww.....", ".....wc.....", "....w22c....", "...w3222c...", "..w322221c..", "..w322221c..", "..w222211c..", "...w2211c...", "....cccc....", "............"],
  chair: ["............", "..ob........", "..o2........", "..o2........", "..o32.......", "..o322......", "..ooooooob..", "..o222222b..", "..ob....ob..", "..ob....ob..", "..ob....ob..", "............"],
} as const;
const FIXED: Record<string, string> = { k: "#2a1a0e", g: "#606874", m: "#8f98a4", l: "#d3dade", w: "#e6ecee", c: "#b9cbd3", b: "#6b4a24", o: "#a8763a", e: "#e9dcb8", y: "#f0d64a", h: "#4f8a4a", H: "#8cc46c" };
const COLOURS: Record<string, string> = { aqua: "#3fb5b0", banana: "#f2df7a", black: "#3a3f48", blue: "#3f74b8", brown: "#87552c", chocolate: "#5c3420", cranberry: "#b03048", gold: "#dba832", green: "#3f8a46", grey: "#8a9096", lavender: "#a998d4", lemon: "#f3ea55",
  "light blue": "#86bce4", "light green": "#8ccf80", lime: "#a6d63c", magenta: "#c43a92", maroon: "#7c2436", mint: "#96dcb8", navy: "#26386e", "navy blue": "#26386e", orange: "#e6832c", peach: "#f2b48c", periwinkle: "#8090dc", persimmon: "#dc5c30", pink: "#ee9cba", plum: "#743a68",
  purple: "#74429a", red: "#c43c34", rose: "#d85a78", "sea green": "#2f8f78", tan: "#c8a474", violet: "#8c50c0", white: "#e8e6da", yellow: "#ecca38" };
type Shape = keyof typeof SHAPES;
/** Everything whose picture its name alone doesn't give away. */
const KNOWN: Record<string, [Shape, string]> = {
  "Swill": ["jug", "#8a8f6a"], "Grog": ["mug", "#c88a3a"], "Fine rum": ["jug", "#c4622e"], "Rum Spice": ["tin", "#b8462e"], "Hemp oil": ["tin", "#9aa03c"], "Varnish": ["tin", "#c47a2c"], "Lacquer": ["tin", "#7a2c24"],
  "Small cannon balls": ["ball1", "#000000"], "Medium cannon balls": ["ball2", "#000000"], "Large cannon balls": ["ball3", "#000000"], "Lifeboats": ["boat", "#000000"], "Cubanite": ["gem", "#d8a848"], "Masuyite": ["gem", "#e07838"], "Stone": ["ball2", "#000000"], "Sail cloth": ["cloth", "#e8e0c4"],
  "Iron": ["ingot", "#000000"], "Wood": ["wood", "#000000"], "Sugar cane": ["cane", "#b8c46a"], "Hemp": ["hemp", "#000000"], "Kraken's blood": ["drop", "#a02c5c"], "Kraken's ink": ["drop", "#4a3a7c"],
  "Elderberries": ["berries", "#3c3a7a"], "Pokeweed berries": ["berries", "#7a2a5a"], "Allspice": ["berries", "#8a5a34"], "Madder": ["root", "#c0483c"], "Iris root": ["root", "#c4a884"], "Sassafras": ["leaf", "#000000"], "Nettle": ["leaf", "#000000"],
  "Old man's beard": ["leaf", "#000000"], "Weld": ["flower", "#e4cc3c"], "Broom flower": ["flower", "#f0c02c"], "Butterfly weed": ["flower", "#ea7a2c"], "Cowslip": ["flower", "#f0dc5c"], "Indigo": ["flower", "#4a4ab0"], "Lily of the valley": ["flower", "#f0f0ea"],
  "Lobelia": ["flower", "#5a6ce0"], "Yarrow": ["flower", "#e8d8dc"], "Gold nuggets": ["nuggets", "#e4b42c"], "Chalcocite": ["gem", "#5a6070"], "Leushite": ["gem", "#3c3c48"], "Lorandite": ["gem", "#c8323c"], "Papagoite": ["gem", "#3c8cd4"],
  "Serandite": ["gem", "#ec8c74"], "Sincosite": ["gem", "#5ca848"], "Tellurium": ["gem", "#a8b0b8"], "Thorianite": ["gem", "#54483c"],
};
/** The shape and colour of a thing. A crate for what Barnacle has no picture of. */
export function looks(item: string): { shape: Shape; colour: string } {
  const known = KNOWN[item] ?? (isShip(item) ? KNOWN.Lifeboats : undefined);
  if (known) return { shape: known[0], colour: known[1] };
  const line = optionsOf(item);
  if (line) { const some = looks(line.find((o) => / (blue|red) /i.test(` ${o} `)) ?? line[0]); return { ...some, colour: "#b0a890" }; }
  const made = recipeOf(item);
  if (made?.toOrder) {
    // The first color that was picked; without one, a plain one
    const pick = made.colors && picksIn(item)?.picks[0], tint = (pick && COLOURS[pick]) || (made.colors ? "#b0a890" : "#a8763a"), wear = /\b(hat|helm|helmet|bandana|turban|tricorne|conquistador|crown|fez|wig|shako|pelt|mask|tiara|scarf|laurel|headdress|veil)\b(?! armor)/i;
    const shape: Shape = made.trade === "Iron monger" ? (/kit$/.test(item) ? "tin" : "sword") : made.trade === "Shipyard" ? "club" : made.trade === "Distillery" ? "mug" : made.trade === "Apothecary" ? (/brush/i.test(item) ? "crate" : "bottle")
      : made.trade === "Weavery" || /kit$/.test(item) ? "tin" : made.trade === "Tailor" ? (/boots|shoes|slippers/i.test(item) ? "boot" : /pants|pantaloons|knickers|kilt|bottom|bloomers|wrap|gown/i.test(item) ? "legs" : wear.test(item) && !/blouse|vest|shirt|bodice/i.test(item) ? "hat" : "shirt") : /chair|throne|bench|stool|seat|couch|sofa/i.test(item) ? "chair" : "crate";
    return { shape, colour: tint };
  }
  const m = /^(?:fine )?(.+) (cloth|dye|paint|enamel)$/i.exec(item), c = m && COLOURS[m[1].toLowerCase()];
  return m && c ? { shape: m[2].toLowerCase() as Shape, colour: c } : { shape: "crate", colour: "#000000" };
}

const mix = (hex: string, to: number, by: number) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - by) + to * by).toString(16).padStart(2, "0")).join("")}`;
/** A 12 by 12 drawing as a picture, with the dark edge around it. */
function pixels(rows: readonly string[], colour: (c: string) => string | undefined): string {
  const at = (x: number, y: number) => { const c = rows[y]?.[x]; return c && c !== "." && c !== " " ? c : ""; };
  let out = "";
  for (let y = -1; y <= rows.length; y++) for (let x = -1; x <= 12; x++) {
    const c = at(x, y), fill = c ? colour(c) : at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1) ? "#2a1a0e" : "";
    if (fill) out += `<path fill="${fill}" d="M${x + 1} ${y + 1}h1v1h-1z"/>`;
  }
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 ${rows.length + 2}" shape-rendering="crispEdges">${out}</svg>`)}`;
}
const drawn = new Map<string, string>();
const once = (key: string, make: () => string) => { let u = drawn.get(key); if (!u) drawn.set(key, (u = make())); return u; };
export function goods(item: string, cls = ""): HTMLImageElement {
  const { shape, colour } = looks(item), own: Record<string, string> = { "1": mix(colour, 0, 0.3), "2": colour, "3": mix(colour, 255, 0.35) };
  return el("img", { className: `goods ${cls}`, alt: "", src: once(`${shape}${colour}`, () => pixels(SHAPES[shape], (c) => own[c] ?? FIXED[c])) });
}
/** An item's name with its picture, for a table. */
export const thing = (item: string, words = item) => el("span", { className: "thing" }, goods(item), el("b", { textContent: words }));

// ---------- The staff ----------

const HEAD = ["............", "..ssssssss..", ".ssssssssss.", ".sswkssswks.", ".sswkssswks.", ".ssssSssssS.", "..sssSSsss..", "..ssmmmmss..", "...ssssss...", "..aaaSSaaa..", ".aaaaaaaaaa.", ".aAaaaaaaAa."];
const TOPS: Record<string, string[]> = {
  bandana: ["..tttttttt..", ".ttTttTttTtt", ".tttttttttTt"], tricorn: ["...tttttt...", "tttttttttttt", ".TyTyTyTyTT."], cap: ["..tttttttt..", ".tTTTTTTTTt.", ".tttttttttt."],
  hair: ["..rrrrrrrr..", ".rrRrrrrRrr.", ".rrrRrrRrrr."], hood: [".tttttttttt.", "tttTTTTTTttt", "ttTssssssTtt"], mop: [".rRrrRrrRrr.", "rrrrrRrrrrrr", "rrRrsrrsrRrr"],
};
const SKIN = ["#f0c8a0", "#dca478", "#b87c4e", "#8a5632", "#f4d8bc"], HAIR = ["#3a2418", "#7a4424", "#c8862e", "#a83a20", "#8a8a8a", "#1c1c24"], WEAR = ["#c43c34", "#3f74b8", "#3f8a46", "#74429a", "#dba832", "#2f8f78", "#3a3f48", "#d85a78"];
/** A little pirate, always the same one for the same name. It isn't what they look like in the game. */
export function mate(name: string): HTMLImageElement {
  let h = 2166136261;
  for (const c of name.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const take = (n: number) => { h = (Math.imul(h, 48271) + 11) >>> 0; return (h >>> 8) % n; };
  const top = Object.keys(TOPS)[take(6)], skin = SKIN[take(5)], hair = HAIR[take(6)], hat = WEAR[take(8)], shirt = WEAR[take(8)], patch = take(5) === 0, scruff = take(4) === 0;
  const rows = [...TOPS[top], ...HEAD.slice(3)].map((r, y) => (patch && (y === 3 || y === 4) ? `${r.slice(0, 7)}kkk${r.slice(10)}` : patch && y === 2 && top === "hair" ? r : scruff && y === 8 ? "...rrrrrr..." : r));
  const colour: Record<string, string> = { s: skin, S: mix(skin, 0, 0.2), w: "#ffffff", k: "#2a1a0e", m: "#8a3a34", a: shirt, A: mix(shirt, 0, 0.3), t: hat, T: mix(hat, 0, 0.28), y: "#f0d64a", r: hair, R: mix(hair, 255, 0.2) };
  return el("img", { className: "mate", alt: "", src: once(`mate:${name.toLowerCase()}`, () => pixels(rows, (c) => colour[c])) });
}
export const person = (name: string) => el("span", { className: "thing" }, mate(name), el("b", { textContent: name }));
