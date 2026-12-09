import type { LogEvent } from "./logparse";

export type BattleResult = "ongoing" | "checking" | "won" | "lost" | "disengaged" | "sunk";

export interface Battle {
  id: number;
  enemy: string;
  startedAt: string; // game time
  result: BattleResult;
  melee: boolean;
  greedies: Record<string, number>; // pirate → greedy hits in this battle
  plunder?: number; // PoE the victors took (ours when won, theirs when lost)
}

export interface Pillage {
  startedAt: string | null;
  ended: boolean; // the booty has been divided
  endedAt?: string;
  battles: Battle[];
  /** Who was planked or left during the pillage (last status wins). */
  crew: Record<string, "aboard" | "left" | "planked">;
}

const emptyPillage = (): Pillage => ({ startedAt: null, ended: false, battles: [], crew: {} });

/**
 * Follows a pillage from the chat log: battles, their results, and greedy hits per pirate.
 * A win is "The victors plundered…" followed right away by "Ye received … initial cut".
 * The same plunder line without the initial cut is a loss.
 */
export class PillageTracker {
  pillage: Pillage;
  private nextId: number;
  private linesSincePlunder = 0;

  constructor(saved?: Pillage) {
    this.pillage = saved ?? emptyPillage();
    this.nextId = Math.max(0, ...this.pillage.battles.map((b) => b.id)) + 1;
  }

  reset() {
    this.pillage = emptyPillage();
  }

  /** Switches to another pirate's saved pillage (or a fresh one). */
  loadPillage(saved?: Pillage | null) {
    this.pillage = saved ?? emptyPillage();
    this.nextId = Math.max(0, ...this.pillage.battles.map((b) => b.id)) + 1;
  }

  private get current(): Battle | undefined {
    const last = this.pillage.battles.at(-1);
    return last && (last.result === "ongoing" || last.result === "checking") ? last : undefined;
  }

  private startBattle(enemy: string, time: string): Battle {
    this.settleCheck();
    if (this.pillage.ended) this.reset(); // a new pillage began without the usual mode line
    const battle: Battle = { id: this.nextId++, enemy, startedAt: time, result: "ongoing", melee: false, greedies: {} };
    this.pillage.battles.push(battle);
    this.pillage.startedAt ??= time;
    return battle;
  }

  /** A plunder line not followed by an initial cut means we lost. */
  private settleCheck() {
    const c = this.current;
    if (c?.result === "checking") c.result = "lost";
  }

  /** Call for every log line read, event or not. Returns true if anything changed. */
  line(event: LogEvent | null): boolean {
    if (this.current?.result === "checking" && ++this.linesSincePlunder > 3) {
      this.settleCheck();
      if (!event) return true;
    }
    if (!event) return false;

    switch (event.kind) {
      case "pillageStart":
        if (this.pillage.ended || this.pillage.battles.length === 0) {
          this.reset();
          this.pillage.startedAt = event.time;
          return true;
        }
        return false;
      case "battleStart":
        this.startBattle(event.enemy, event.time);
        return true;
      case "melee": {
        const battle = this.current ?? this.startBattle(event.enemy, event.time);
        battle.melee = true;
        return true;
      }
      case "greedy": {
        const battle = this.current ?? this.startBattle(event.target, event.time);
        battle.greedies[event.pirate] = (battle.greedies[event.pirate] ?? 0) + 1;
        return true;
      }
      case "plundered":
        if (this.current) {
          this.current.plunder = event.amount;
          this.current.result = "checking";
          this.linesSincePlunder = 0;
          return true;
        }
        return false;
      case "initialCut":
        if (this.current?.result === "checking") {
          this.current.result = "won";
          return true;
        }
        return false;
      case "reclaimed":
        this.settleCheck();
        return true;
      case "disengaged":
        if (this.current?.result === "ongoing") {
          this.current.result = "disengaged";
          return true;
        }
        return false;
      case "sunk":
        if (this.current) {
          this.current.result = "sunk";
          return true;
        }
        return false;
      case "bootyDivided":
        this.settleCheck();
        if (this.pillage.battles.length === 0 && this.pillage.startedAt === null) return false;
        this.pillage.ended = true;
        this.pillage.endedAt = event.time;
        return true;
      case "boarded":
        this.pillage.crew[event.pirate] = "aboard";
        return false;
      case "left":
        if (this.pillage.crew[event.pirate] !== "planked") this.pillage.crew[event.pirate] = "left";
        return false;
      case "planked":
        this.pillage.crew[event.pirate] = "planked";
        return false;
      default:
        return false;
    }
  }
}

// ---------- Greedy pay ----------

export interface PayRules {
  mode: "perGreedy" | "pot";
  rate: number; // PoE per greedy hit (perGreedy)
  pot: number; // total PoE to share (pot)
  minGreedies: number; // fewer than this gets nothing
  cap: number; // most one pirate can get; 0 = no cap
  battles: "won" | "all"; // which battles' greedies count
  excludePlanked: boolean;
  excludeLeft: boolean;
}

export const DEFAULT_RULES: PayRules = {
  mode: "perGreedy",
  rate: 5000,
  pot: 100000,
  minGreedies: 1,
  cap: 0,
  battles: "won",
  excludePlanked: true,
  excludeLeft: false,
};

export interface Payout {
  pirate: string;
  greedies: number;
  pay: number;
  note: string; // why someone gets nothing, if they don't
}

/** Greedy hits per pirate in the battles the rules count. */
export function countGreedies(p: Pillage, battles: PayRules["battles"]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const b of p.battles) {
    if (battles === "won" && b.result !== "won") continue;
    for (const [pirate, n] of Object.entries(b.greedies)) counts[pirate] = (counts[pirate] ?? 0) + n;
  }
  return counts;
}

export function computePayouts(p: Pillage, rules: PayRules, self: string | null): Payout[] {
  const counts = countGreedies(p, rules.battles);
  const rows: Payout[] = Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([pirate, greedies]) => ({ pirate, greedies, pay: 0, note: "" }));

  for (const r of rows) {
    const status = p.crew[r.pirate];
    if (self && r.pirate.toLowerCase() === self.toLowerCase()) r.note = "You";
    else if (rules.excludePlanked && status === "planked") r.note = "Planked";
    else if (rules.excludeLeft && status === "left") r.note = "Left the ship";
    else if (r.greedies < rules.minGreedies) r.note = `Fewer than ${rules.minGreedies}`;
  }

  const qualifying = rows.filter((r) => !r.note);
  const total = qualifying.reduce((sum, r) => sum + r.greedies, 0);
  for (const r of qualifying) {
    let pay = rules.mode === "perGreedy" ? r.greedies * rules.rate : total > 0 ? Math.floor((rules.pot * r.greedies) / total) : 0;
    if (rules.cap > 0) pay = Math.min(pay, rules.cap);
    r.pay = Math.max(0, Math.floor(pay));
  }
  return rows;
}

// ---------- Greedy count for vessel chat ----------

const listCounts = (counts: Record<string, number>) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([pirate, n]) => `${pirate} ${n}`);

/** Splits "label: a, b, c" into lines short enough to type into chat. */
function chunk(label: string, items: string[], max: number): string[] {
  const lines: string[] = [];
  let line = `${label}:`;
  for (const item of items) {
    const next = line.endsWith(":") ? `${line} ${item}` : `${line}, ${item}`;
    if (next.length > max && !line.endsWith(":")) {
      lines.push(line);
      line = `${label} (cont.): ${item}`;
    } else line = next;
  }
  if (!line.endsWith(":")) lines.push(line);
  return lines;
}

/**
 * The post-battle greedy count: this battle's greedies, then the running total for the pillage
 * (counting the battles the pay rules count). Each line fits the chat limit.
 */
export function greedyCountLines(p: Pillage, battle: Battle | null, battles: PayRules["battles"], max = 120): string[] {
  const lines: string[] = [];
  if (battle) {
    const items = listCounts(battle.greedies);
    lines.push(...(items.length ? chunk("Greedies this battle", items, max) : ["Greedies this battle: none"]));
  }
  const total = listCounts(countGreedies(p, battles));
  if (total.length) lines.push(...chunk("Greedy total", total, max));
  return lines;
}

// ---------- End-of-pillage summary ----------

export interface PillageSummary {
  battles: number;
  won: number;
  lost: number;
  plunder: number; // from won battles
  greedies: number;
  top: { pirate: string; greedies: number } | null;
  minutes: number | null;
  paid: number;
}

const toSeconds = (t: string) => {
  const [h, m, s] = t.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

export function summarize(p: Pillage, paid: Record<string, number>): PillageSummary {
  const won = p.battles.filter((b) => b.result === "won");
  const counts = countGreedies(p, "all");
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const start = p.startedAt ?? p.battles[0]?.startedAt ?? null;
  let minutes: number | null = null;
  if (start && p.endedAt) {
    let secs = toSeconds(p.endedAt) - toSeconds(start);
    if (secs < 0) secs += 86400; // went past midnight
    minutes = Math.round(secs / 60);
  }
  return {
    battles: p.battles.length,
    won: won.length,
    lost: p.battles.filter((b) => b.result === "lost" || b.result === "sunk").length,
    plunder: won.reduce((s, b) => s + (b.plunder ?? 0), 0),
    greedies: Object.values(counts).reduce((s, n) => s + n, 0),
    top: top ? { pirate: top[0], greedies: top[1] } : null,
    minutes,
    paid: Object.values(paid).reduce((s, n) => s + n, 0),
  };
}

const fmtPoe = (n: number) => n.toLocaleString("en-US");
const fmtTime = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

/** The summary as chat lines, each short enough to type. */
export function summaryLines(s: PillageSummary): string[] {
  const first = [`Pillage summary: ${s.battles} ${s.battles === 1 ? "battle" : "battles"}, ${s.won} won, ${s.lost} lost`];
  if (s.minutes !== null) first.push(`in ${fmtTime(s.minutes)}`);
  const second = [`Plunder ${fmtPoe(s.plunder)} PoE`, `${s.greedies} ${s.greedies === 1 ? "greedy" : "greedies"}`];
  if (s.top) second.push(`top greedy: ${s.top.pirate} (${s.top.greedies})`);
  return [`${first.join(" ")}.`, `${second.join(", ")}.`];
}
