// The damage counter: hits, rams and rocks for our ship and the enemy, entered by hand.

export type Side = "us" | "them";
export type Hit = "hit" | "ram" | "rock";

export interface DamageState {
  enemy: string | null;
  us: Record<Hit, number>;
  them: Record<Hit, number>;
  history: { side: Side; hit: Hit }[]; // for undo
}

const zero = (): Record<Hit, number> => ({ hit: 0, ram: 0, rock: 0 });
export const newDamage = (enemy: string | null = null): DamageState => ({ enemy, us: zero(), them: zero(), history: [] });

export function add(d: DamageState, side: Side, hit: Hit) {
  d[side][hit]++;
  d.history.push({ side, hit });
}

export function undo(d: DamageState): boolean {
  const last = d.history.pop();
  if (!last) return false;
  d[last.side][last.hit] = Math.max(0, d[last.side][last.hit] - 1);
  return true;
}

function describe(t: Record<Hit, number>): string {
  const parts: string[] = [`${t.hit} ${t.hit === 1 ? "hit" : "hits"}`];
  if (t.ram) parts.push(`${t.ram} ${t.ram === 1 ? "ram" : "rams"}`);
  if (t.rock) parts.push(`${t.rock} ${t.rock === 1 ? "rock" : "rocks"}`);
  return parts.join(" ");
}

/** The vessel chat line, kept to plain characters the app is allowed to type. */
export function damageMessage(d: DamageState): string {
  return `Damage - us: ${describe(d.us)}, them: ${describe(d.them)}`;
}
