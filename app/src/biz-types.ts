// Barnacle for Business (2.0): what's kept about shoppes and stalls. It's all on this PC (biz-db.ts).

import type { Source } from "./biz-tree";

export const TRADES = ["Apothecary", "Distillery", "Furnisher", "Iron monger", "Shipyard", "Tailor", "Weavery", "Estate agent"] as const;
export type Trade = (typeof TRADES)[number];

/** How big it is, with how many managers it can have (YPPedia). */
export const SIZES = {
  upgraded: { name: "Upgraded shoppe", managers: 5 },
  shoppe: { name: "Shoppe", managers: 5 },
  deluxe: { name: "Deluxe stall", managers: 2 },
  medium: { name: "Medium stall", managers: 1 },
  small: { name: "Small stall", managers: 0 },
} as const;
export type Size = keyof typeof SIZES;

/** Whether it's a stall in a bazaar: a stall is lost after two weeks without rent, a shoppe after four. */
export const isStall = (s: Pick<Shoppe, "size">) => s.size !== "shoppe" && s.size !== "upgraded";

export const LABORS = ["basic", "skilled", "expert"] as const;
export type Labor = (typeof LABORS)[number];
export type PerLabor<T> = Record<Labor, T>;

/** One line of the shoppe's Manage Prices table, with what's in the hold. A price is null when it's switched off. */
export interface StockLine { item: string; have: number; buy: number | null; sell: number | null; use: number | null; min: number; max: number }

/** One line of the game's Products table: everything the shoppe can make, whether it takes orders for it, and what it adds to the price of an order (or takes off). */
export interface Product { key: string; name: string; on: boolean; adjust: number }

/** One line of the orders table. `ready` is the game's own words: "Ready", "8 hours", "A long time", "Abandoned". */
export interface Order { buyer: string; item: string; qty: number; last: string; ready: string; escrow: number | null; /** Barnacle isn't sure it read this line right. */ unsure?: true }

/** Something you decided to order in the game: Barnacle only reminds. */
export interface Reminder { id: string; item: string; qty: number; why: string; at: number }
/** Something the shoppe needs in its hold for a reminder. */
export interface Need { id: string; item: string; qty: number; why: string; at: number }

/** What there is to bring up to date from the game, page by page. */
export type StepKey = "orders" | "wages" | "staff" | "prices" | "inventory" | "products" | "records";
/** When a page was last brought up to date, also when nothing on it had changed. `who`: somebody you share the shoppe with. Without it, it was you. */
export interface Look { at: number; who?: string }

export interface Shoppe {
  id: string;
  ocean: string;
  name: string;
  /** What it was called before it got another name in the game. */
  was?: string[];
  trade: Trade;
  size: Size;
  island: string;
  role: "owner" | "manager";
  owner: string;
  managers: string[];
  notes: string;
  /** What an hour of each labor costs. */
  wages: PerLabor<number | null>;
  /** What it charges a buyer for an hour of each labor. */
  charged?: PerLabor<number | null>;
  products?: Product[];
  productsAt?: number;
  /** How you get each material here and your own price for it. Every shoppe has its own. */
  own: Record<string, Source>;
  /** The most labor an hour, from the Staff page in the game. Null: what its type and size give (`limitOf`). */
  throughput: number | null;
  rent: number | null;
  /** The day the rent is due next (the start of that day). */
  rentDue: number | null;
  stock: StockLine[];
  stockAt: number | null;
  coffers: number | null;
  /** When the coffers were read. */
  coffersAt: number | null;
  /** The newest line of its Building Records in the ledger. */
  recordsAt: number | null;
  orders: Order[];
  ordersAt: number | null;
  /** How many orders the game's table has; fewer were read when it wasn't scrolled to the end. */
  ordersTotal: number;
  reminders: Reminder[];
  needs: Need[];
  /** What isn't kept in stock on purpose, whatever its minimum says. */
  ignored?: string[];
  /** What isn't compared with other shoppes' prices, like something you keep for yourself behind a high price. */
  uncompared?: string[];
  /** What brings in less than it costs on purpose, so there's no warning (the keys of biz-loss.ts). */
  atLoss?: string[];
  /** It only supplies your other shoppes, so its profit isn't in its Barnacle Health. */
  supplies?: boolean;
  seen?: Partial<Record<StepKey, Look>>;
  changedAt: number;
}

/** The puzzle behind each trade's labor. The others have no puzzle yet, so anyone can do any of their labor (YPPedia). */
export const PUZZLES: Partial<Record<Trade, string>> = { Apothecary: "Alchemistry", Distillery: "Distilling", "Iron monger": "Blacksmithing", Shipyard: "Shipwrightery", Weavery: "Weaving" };
export const PUZZLE_TRADES = Object.keys(PUZZLES) as Trade[];
/** A pirate at one crafting puzzle, the same for every shoppe of that trade. `level` is the best labor they can do: it covers the ones below. */
export interface Craft { level: Labor | null; /** When their labor stops unless they puzzle again. */ renewBy: number | null }
export interface Job { shoppe: string; /** What they're paid, where it isn't what the shoppe pays now: the game keeps what was offered the day they took the job. */ pay?: PerLabor<number | null> }
/** A labor badge: the day it turns to dust, or just that they have one. */
export type Badge = { dusts: number } | "yes" | null;
export interface Helper { id: string; ocean: string; pirate: string; badge: Badge; /** The badge is a deluxe one: 72 hours a day instead of 24. */ deluxe?: boolean; jobs: Job[]; /** Your own words about them, like whose alt they are. */ notes?: string; crafts: Partial<Record<Trade, Craft>>; /** When their public page was read for the levels. */ levelsAt?: number; changedAt: number }
/** Something you're working towards: goods to have, PoE in the coffers, or both. */
export interface Goal { id: string; ocean: string; name: string; /** The day it has to be there (the start of it). */ by: number | null; items: { item: string; qty: number }[]; poe: number | null; /** The shoppes that help. */ shoppes: string[]; changedAt: number }
export const craftOf = (h: Helper, t: Trade): Craft => h.crafts?.[t] ?? { level: null, renewBy: null };

/** The most labor an hour of each kind, by size: small, medium and deluxe stall, shoppe, upgraded. Basic is also the most of all kinds together (YPPedia). */
const LIMITS: Record<Trade, [string, string, string]> = {
  "Apothecary": ["3 4 5 10 15", "2 2 2 10 15", "1 1 2 10 15"], "Distillery": ["5 8 10 20 30", "2 4 4 20 30", "1 2 3 20 30"],
  "Furnisher": ["15 22 30 60 90", "6 9 12 60 90", "2 4 9 60 90"], "Iron monger": ["4 6 8 15 23", "2 3 4 15 23", "1 2 3 15 23"],
  "Shipyard": ["11 17 23 45 68", "5 7 10 45 68", "2 4 7 45 68"], "Tailor": ["4 6 8 15 23", "2 3 4 15 23", "1 2 3 15 23"],
  "Weavery": ["4 6 8 15 23", "2 3 4 15 23", "1 2 3 15 23"], "Estate agent": ["0 0 0 45 90", "0 0 0 45 90", "0 0 0 45 90"],
};
const BY_SIZE: Size[] = ["small", "medium", "deluxe", "shoppe", "upgraded"];
export function limitOf(trade: Trade, size: Size): PerLabor<number> {
  const [basic, skilled, expert] = LIMITS[trade].map((l) => Number(l.split(" ")[BY_SIZE.indexOf(size)]));
  return { basic, skilled, expert };
}
/** The size with this much labor an hour: no two sizes of a trade have the same. */
export const sizeWith = (trade: Trade, throughput: number) => BY_SIZE.find((z) => limitOf(trade, z).basic === throughput) ?? null;

/** A pirate can have three jobs, and six on the Dark Seas (Obsidian). */
export const mostJobs = (ocean: string) => (ocean === "obsidian" ? 6 : 3);
/** Cerulean is played with a subscription: labor needs no badge there. */
export const hasBadges = (ocean: string) => ocean !== "cerulean";
/** A pirate who doesn't log in for this long loses all their jobs. */
export const AWAY_DAYS = 10;
export const BADGE_DAYS = 30;
export const LABOR_DAYS = 31;

export const newShoppe = (v: Pick<Shoppe, "ocean" | "name" | "trade"> & Partial<Shoppe>): Shoppe => ({
  id: crypto.randomUUID(), size: "shoppe", island: "", role: "owner", owner: "", managers: [], notes: "",
  wages: { basic: null, skilled: null, expert: null }, throughput: null, rent: null, rentDue: null, stock: [], stockAt: null, coffers: null, coffersAt: null, recordsAt: null,
  orders: [], ordersAt: null, ordersTotal: 0, reminders: [], needs: [], own: {}, changedAt: Date.now(), ...v,
});

/** Midnight at the start of a day, `add` days later. */
export const dayStart = (t: number, add = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); return d.getTime(); };
/** How many days until a day: 0 is today, negative has passed. */
export const daysTo = (day: number, now: number) => Math.round((dayStart(day) - dayStart(now)) / 86_400_000);
