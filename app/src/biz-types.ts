// Barnacle for Business (2.0): what's kept about shoppes and stalls. It's all on this PC (biz-db.ts).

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

export const LABORS = ["basic", "skilled", "expert"] as const;
export type Labor = (typeof LABORS)[number];
export type PerLabor<T> = Record<Labor, T>;

/** One line of the shoppe's Manage Prices table, with what's in the hold. A price is null when it's switched off. */
export interface StockLine { item: string; have: number; buy: number | null; sell: number | null; use: number | null; min: number; max: number }

/** One line of the orders table. `ready` is the game's own words: "Ready", "8 hours", "A long time", "Abandoned". */
export interface Order { buyer: string; item: string; qty: number; last: string; ready: string; escrow: number | null; /** Barnacle isn't sure it read this line right. */ unsure?: true }

/** Something you decided to order in the game: Barnacle only reminds. */
export interface Reminder { id: string; item: string; qty: number; why: string; at: number }
/** Something the shoppe needs in its hold for a reminder. */
export interface Need { id: string; item: string; qty: number; why: string; at: number }

export interface Shoppe {
  id: string;
  ocean: string;
  name: string;
  trade: Trade;
  size: Size;
  island: string;
  role: "owner" | "manager";
  owner: string;
  managers: string[];
  notes: string;
  /** What an hour of each labor costs. */
  wages: PerLabor<number | null>;
  /** The most labor an hour, from the Staff page in the game. */
  throughput: number | null;
  rent: number | null;
  /** The day the rent is due next (the start of that day). */
  rentDue: number | null;
  stock: StockLine[];
  stockAt: number | null;
  coffers: number | null;
  orders: Order[];
  ordersAt: number | null;
  /** How many orders the game's table has; fewer were read when it wasn't scrolled to the end. */
  ordersTotal: number;
  reminders: Reminder[];
  needs: Need[];
  changedAt: number;
}

/** The puzzle behind each trade's labor. The others have no puzzle yet, so anyone can do any of their labor (YPPedia). */
export const PUZZLES: Partial<Record<Trade, string>> = { Apothecary: "Alchemistry", Distillery: "Distilling", "Iron monger": "Blacksmithing", Shipyard: "Shipwrightery", Weavery: "Weaving" };
export const PUZZLE_TRADES = Object.keys(PUZZLES) as Trade[];
/** A pirate at one crafting puzzle, the same for every shoppe of that trade. `level` is the best labor they can do: it covers the ones below. */
export interface Craft { level: Labor | null; /** When their labor stops unless they puzzle again. */ renewBy: number | null }
export interface Job { shoppe: string }
/** A labor badge: the day it turns to dust, or just that they have one. */
export type Badge = { dusts: number } | "yes" | null;
export interface Helper { id: string; ocean: string; pirate: string; badge: Badge; jobs: Job[]; crafts: Partial<Record<Trade, Craft>>; /** When their public page was read for the levels. */ levelsAt?: number; changedAt: number }
export const craftOf = (h: Helper, t: Trade): Craft => h.crafts?.[t] ?? { level: null, renewBy: null };

export const MOST_JOBS = 3; // 6 on Dark Seas, which Barnacle doesn't cover
export const BADGE_DAYS = 30;
export const LABOR_DAYS = 31;

export const newShoppe = (v: Pick<Shoppe, "ocean" | "name" | "trade"> & Partial<Shoppe>): Shoppe => ({
  id: crypto.randomUUID(), size: "shoppe", island: "", role: "owner", owner: "", managers: [], notes: "",
  wages: { basic: null, skilled: null, expert: null }, throughput: null, rent: null, rentDue: null, stock: [], stockAt: null, coffers: null,
  orders: [], ordersAt: null, ordersTotal: 0, reminders: [], needs: [], changedAt: Date.now(), ...v,
});

/** Midnight at the start of a day, `add` days later. */
export const dayStart = (t: number, add = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + add); return d.getTime(); };
/** How many days until a day: 0 is today, negative has passed. */
export const daysTo = (day: number, now: number) => Math.round((dayStart(day) - dayStart(now)) / 86_400_000);
