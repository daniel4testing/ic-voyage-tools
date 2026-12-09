// The damage counter. Every click is kept as an event, so totals follow the chosen ships
// (changing a ship afterwards recalculates) and undo is exact.
import { GUN_DAMAGE, inShots, shipById, type ShipType } from "./ships";

export type DamageEvent = "shotUs" | "shotThem" | "ram" | "rockUs" | "rockThem";

export interface DamageState {
  ourShip: string | null; // ship id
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

export interface SideTotals {
  damage: number; // small-shot units
  shots: number;
  rams: number;
  rocks: number;
}

/** Damage each ship has taken. A ram hurts both ships: each takes the other's ram damage. */
export function totals(d: DamageState): { us: SideTotals; them: SideTotals } {
  const us = shipById(d.ourShip);
  const them = shipById(d.enemyShip);
  const count = (e: DamageEvent) => d.events.filter((x) => x === e).length;
  const shotUs = count("shotUs"), shotThem = count("shotThem"), rams = count("ram"), rockUs = count("rockUs"), rockThem = count("rockThem");
  return {
    us: {
      damage: shotUs * (them ? GUN_DAMAGE[them.gun] : 1) + rams * (them?.ram ?? 0) + rockUs * (us?.rock ?? 0),
      shots: shotUs, rams, rocks: rockUs,
    },
    them: {
      damage: shotThem * (us ? GUN_DAMAGE[us.gun] : 1) + rams * (us?.ram ?? 0) + rockThem * (them?.rock ?? 0),
      shots: shotThem, rams, rocks: rockThem,
    },
  };
}

/** Shots from `attacker` still needed for `target` to reach a damage level (rounded up, never below 0). */
export function shotsLeft(target: ShipType, attacker: ShipType, taken: number, level: "maxSf" | "full"): number {
  return Math.max(0, Math.ceil(inShots(target[level] - taken, attacker.gun) - 1e-9));
}

const pct = (n: number, of: number) => Math.min(999, Math.round((n / of) * 100));

/** The vessel chat line, using only characters the app is allowed to type. */
export function damageMessage(d: DamageState): string {
  const us = shipById(d.ourShip);
  const them = shipById(d.enemyShip);
  const t = totals(d);
  const side = (label: string, ship: ShipType | null, attacker: ShipType | null, taken: number) => {
    if (!ship) return `${label}: ${round(taken)} dmg`;
    const left = attacker ? shotsLeft(ship, attacker, taken, "maxSf") : null;
    const tail = taken >= ship.maxSf ? "MAXED" : left !== null ? `${left} ${left === 1 ? "shot" : "shots"} to max` : "";
    return `${label}: ${pct(taken, ship.maxSf)}% of max${tail ? ` (${tail})` : ""}`;
  };
  return `Damage - ${side("us", us, them, t.us.damage)}, ${side("them", them, us, t.them.damage)}`;
}

export const round = (n: number) => Math.round(n * 100) / 100;
