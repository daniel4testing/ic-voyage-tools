// The kinds of things each type of shoppe makes, in the order they're listed in: potions, paints and dyes, or limited edition
// ships, ships and bludgeons. The Costs tab groups its products by them, and lets you pick which ones to see.
import { limitedKind } from "../../worker/src/limited-data";
import { isLimited } from "./biz-limited";
import { isShip } from "./biz-tree";
import type { Trade } from "./biz-types";

type Kind = [name: string, is: RegExp | ((item: string) => boolean)];
const LAST = /./, limited = (item: string) => isLimited(item) || /^limited edition: /i.test(item);

/** The first one that fits counts, so the last one of each takes what's left. */
const KINDS: Partial<Record<Trade, Kind[]>> = {
  "Shipyard": [["Limited edition ships", (i) => limited(i) && (isShip(i) || limitedKind(i) === "ship")], ["Ships", (i) => isShip(i) || i === "Lifeboats"], ["Bludgeons", LAST]],
  "Apothecary": [
    ["Limited edition paints", limited], ["Paints", / paint$|^paint brush$/i], ["Enamels", / enamel$/i], ["Dyes", /^(blue|green|red|yellow) dye$|^kraken's blood$/i],
    ["Rum spice", /^rum spice$/i], ["Lacquer and varnish", /^(lacquer|varnish)$/i], ["Potions", LAST],
  ],
  "Weavery": [["Fine cloth", /^fine /i], ["Sail cloth and carpets", /^sail cloth$|carpet/i], ["Cloth", LAST]],
  "Iron monger": [["Cannon balls", /cannon balls$/i], ["Design kits", /design kit$/i], ["Swords", LAST]],
  "Distillery": [["Rum", /^(swill|grog|fine rum)$/i], ["Hemp oil", /^hemp oil$/i], ["Mugs", LAST]],
  "Tailor": [
    ["Hats and masks", /\b(hat|helmet|mask|crown|bandana|fez|laurel|headdress|shako|tiara|tricorne|turban|veil|wig)\b|^conquistador \(/i],
    ["Jackets and armor", /\b(jacket|coat|overcoat|cape|pelt|armor|chainmail)\b/i], ["Pants and skirts", /\b(pants|pantaloons|bloomers|knickers|kilt|dress bottom)\b/i],
    ["Shoes", /\b(boots|shoes|slippers)\b/i], ["Extras", /tattoo|^scarf\b|^belt and bracers|design kit$/i], ["Shirts and dresses", LAST],
  ],
  "Furnisher": [
    ["Ship parts", /\b(helm|cannons?|bilge pump|carpentry box|booty chest|figurehead)$|^(decorative cannon|.* figurehead) |^powder bag$|^ship's (bell|wheel)$/i],
    ["Beds, pillows and carpets", /\b(bed|bunk|cot|hammock|bedroll|sleeping mat|pillows?|carpet)\b/i],
    ["Chairs and benches", /\b(chair|bench|sofa|stool|throne)\b/i], ["Tables and desks", /\b(tables?|desk)\b/i],
    ["Lamps and candles", /\b(lamp|lantern|candles|candelabra)\b/i],
    ["Banners and pictures", /\b(banner|flag|tapestry|painting|portrait|posters?|scroll|calendar)\b|\bmap$/i],
    ["Chests, crates and shelves", /\b(chest|crate|barrels?|trunk|shelf|bookcase|dresser|wardrobe|cabinet|case|cashbox|rack|bag|jars|bushel)\b/i],
    ["Food and drink", /\b(meal|feast|drinks|rumjugs?|pie|cake|strawberries|hearts|bonbons|meat|glasses|sake|tea set|gingerbread|gingerpirates|place setting|bowl of fruit|pet food)\b/i],
    ["Plants", /\b(plants?|planter|palm|bonsai|tree|fir|holly|wreath|wolfsbane|pumpkin|jack-o'-lantern|cornucopia)\b/i],
    ["Decorations", LAST],
  ],
};
/** In the order a list has them: what a shoppe is mostly known for comes first. */
const ORDER: Partial<Record<Trade, string[]>> = {
  "Apothecary": ["Potions", "Limited edition paints", "Paints", "Enamels", "Dyes", "Rum spice", "Lacquer and varnish"],
  "Weavery": ["Cloth", "Fine cloth", "Sail cloth and carpets"], "Iron monger": ["Cannon balls", "Swords", "Design kits"], "Distillery": ["Rum", "Mugs", "Hemp oil"],
  "Tailor": ["Hats and masks", "Shirts and dresses", "Jackets and armor", "Pants and skirts", "Shoes", "Extras"],
};

/** The kinds a type of shoppe makes, in order. */
export const kindsOf = (t: Trade): string[] => ORDER[t] ?? (KINDS[t] ?? []).map(([name]) => name);
/** What kind of thing this is, at that type of shoppe. */
export const kindIn = (t: Trade, item: string): string => (KINDS[t] ?? []).find(([, is]) => (typeof is === "function" ? is(item) : is.test(item)))?.[0] ?? "";
