// The damage counter, Plunderly-style: everything a ship takes is counted in the OTHER ship's
// cannonballs, because that's what you see in battle ("3 more large balls and we're maxed").
import { GUN_DAMAGE, shipById, type ShipType } from "./ships";

export type Side = "us" | "them";
export type HitKind = "shot" | "rock" | "ram";

export interface DamageEvent {
  side: Side; // the ship that took it
  kind: HitKind;
  count: number; // 1 or 2 for shots, 1 otherwise
  pair?: number; // a ram: both ships take it, as two linked events that are undone together
}

export interface DamageState {
  ourShip: string | null;
  enemyShip: string | null;
  enemyName: string | null;
  events: DamageEvent[];
}

export const newDamage = (prev?: Partial<DamageState>): DamageState => ({
  ourShip: prev?.ourShip ?? null,
  enemyShip: prev?.enemyShip ?? null,
  enemyName: prev?.enemyName ?? null,
  events: [],
});

export const other = (side: Side): Side => (side === "us" ? "them" : "us");
export const shipOf = (d: DamageState, side: Side) => shipById(side === "us" ? d.ourShip : d.enemyShip);

/** Damage taken in small-shot units: shots from the attacker's cannons, rams by the attacker, rocks by size. */
export function damageTaken(d: DamageState, side: Side): number {
  const self = shipOf(d, side);
  const attacker = shipOf(d, other(side));
  let total = 0;
  for (const e of d.events) {
    if (e.side !== side) continue;
    if (e.kind === "shot") total += e.count * (attacker ? GUN_DAMAGE[attacker.gun] : 1);
    else if (e.kind === "ram") total += e.count * (attacker?.ram ?? 0);
    else total += e.count * (self?.rock ?? 0);
  }
  return total;
}

export interface SideView {
  ship: ShipType | null;
  attacker: ShipType | null;
  /** Pillage max in the attacker's cannonballs (null until both ships are chosen). */
  maxAt: number | null;
  /** Damage taken, in the attacker's cannonballs. */
  shotsTaken: number;
  percent: number; // of the swordfight max
  maxed: boolean;
}

const tidy = (n: number) => Math.round(n * 100) / 100;

export function sideView(d: DamageState, side: Side): SideView {
  const ship = shipOf(d, side);
  const attacker = shipOf(d, other(side));
  const unit = attacker ? GUN_DAMAGE[attacker.gun] : 1;
  const taken = damageTaken(d, side);
  const maxAt = ship && attacker ? tidy(ship.maxSf / unit) : null;
  const shotsTaken = tidy(taken / unit);
  const percent = ship ? Math.round((taken / ship.maxSf) * 100) : 0;
  return { ship, attacker, maxAt, shotsTaken, percent, maxed: !!ship && taken >= ship.maxSf - 1e-9 };
}

export function addHit(d: DamageState, side: Side, kind: HitKind, count = 1) {
  if (kind === "ram") {
    // A ram hurts both ships (each takes the other ship's ram damage): one click counts it on both
    const pair = Math.max(0, ...d.events.map((e) => e.pair ?? 0)) + 1;
    d.events.push({ side, kind, count, pair }, { side: other(side), kind, count, pair });
    return;
  }
  d.events.push({ side, kind, count });
}

/** Removes the event at i, and its other half if it's a ram on both ships. */
function removeAt(d: DamageState, i: number) {
  const pair = d.events[i].pair;
  d.events.splice(i, 1);
  if (pair !== undefined) {
    const j = d.events.findIndex((e) => e.pair === pair);
    if (j >= 0) d.events.splice(j, 1);
  }
}

/** Undo the last click of this exact button (e.g. the last "Two Shots" on our ship). */
export function undoHit(d: DamageState, side: Side, kind: HitKind, count = 1): boolean {
  for (let i = d.events.length - 1; i >= 0; i--) {
    const e = d.events[i];
    if (e.side === side && e.kind === kind && e.count === count) {
      removeAt(d, i);
      return true;
    }
  }
  return false;
}

/** Undo the last click on one ship (any button), or on either ship if no side is given. */
export function undoLast(d: DamageState, side?: Side): boolean {
  for (let i = d.events.length - 1; i >= 0; i--) {
    if (!side || d.events[i].side === side) {
      removeAt(d, i);
      return true;
    }
  }
  return false;
}

/** Everything either window (or a shortcut) can ask the damage counter to do. */
export type DamageAction =
  | { type: "hit"; side: Side; kind: HitKind; count: number }
  | { type: "undo"; side: Side; kind: HitKind; count: number }
  | { type: "undoLast"; side?: Side }
  | { type: "pick"; side: Side; ship: string };

/** Applies an action. Returns true if anything changed. */
export function applyAction(d: DamageState, a: DamageAction): boolean {
  switch (a.type) {
    case "hit":
      addHit(d, a.side, a.kind, a.count);
      return true;
    case "undo":
      return undoHit(d, a.side, a.kind, a.count);
    case "undoLast":
      return undoLast(d, a.side);
    case "pick":
      if (a.side === "us") d.ourShip = a.ship;
      else d.enemyShip = a.ship;
      return true;
  }
}

function describeSide(label: string, v: SideView): string {
  if (v.maxAt === null) return `${label}: ${v.shotsTaken} shots`;
  return v.maxed ? `${label}: MAXED (${v.shotsTaken}/${v.maxAt})` : `${label}: ${v.shotsTaken}/${v.maxAt} (${v.percent}%)`;
}

export type PostStyle = "full" | "score";

/** One side in the short form: shots taken, or "max" once maxed. */
function shortSide(v: SideView): string {
  return v.maxed ? "max" : String(v.shotsTaken);
}

/** The score line for vessel chat or the clipboard, using only characters the app may type.
 *  "full": shots, max and percent for both ships. "score": just the score, enemy first as players say it
 *  (damage on them, then on us), like 2-0, max-5, max-max. */
export function damageMessage(d: DamageState, style: PostStyle = "full"): string {
  if (style === "score") return `${shortSide(sideView(d, "them"))}-${shortSide(sideView(d, "us"))}`;
  return `Damage - ${describeSide("us", sideView(d, "us"))}, ${describeSide("them", sideView(d, "them"))}`;
}
