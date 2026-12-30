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
  /** Corrections made by hand to the damage counter's wins and losses (− and +). */
  scoreFix?: { wins: number; losses: number };
  /** The ship the pillage is on, from "Going aboard the X...". */
  vessel?: string;
}

/**
 * Wins and losses for the damage counter: this pillage's battles, each counted once, plus any
 * corrections made by hand. A new pillage starts from 0–0.
 */
export function pillageScore(p: Pillage): { wins: number; losses: number } {
  const won = p.battles.filter((b) => b.result === "won").length;
  const lost = p.battles.filter((b) => b.result === "lost" || b.result === "sunk").length;
  return { wins: Math.max(0, won + (p.scoreFix?.wins ?? 0)), losses: Math.max(0, lost + (p.scoreFix?.losses ?? 0)) };
}

/** A − or + click: changes the correction so the shown number moves by `delta` (never below 0). */
export function fixScore(p: Pillage, key: "wins" | "losses", delta: number) {
  const now = pillageScore(p)[key];
  const target = Math.max(0, now + delta);
  const fix = p.scoreFix ?? { wins: 0, losses: 0 };
  p.scoreFix = { ...fix, [key]: fix[key] + (target - now) };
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
  /** The ship you're aboard now. */
  private vessel: string | undefined;
  /**
   * Since the last pillage started, you logged in again, took a ferry or boarded another ship: the
   * next "This vessel is now Pillaging" is a new pillage, even if the last one's booty division was missed.
   */
  private fresh = false;

  constructor(saved?: Pillage) {
    // A pillage saved by 1.6.5-beta.3 or older that ended with no battles (set to Pillaging, then the booty divided):
    // nothing to keep, so it shows as no pillage
    this.pillage = saved && !(saved.ended && saved.battles.length === 0) ? saved : emptyPillage();
    this.nextId = Math.max(0, ...this.pillage.battles.map((b) => b.id)) + 1;
  }

  reset() {
    this.pillage = emptyPillage();
  }

  /** Switches to another pirate's saved pillage (or a fresh one). */
  loadPillage(saved?: Pillage | null) {
    // A pillage saved by 1.6.5-beta.3 or older that ended with no battles (set to Pillaging, then the booty divided):
    // nothing to keep, so it shows as no pillage
    this.pillage = saved && !(saved.ended && saved.battles.length === 0) ? saved : emptyPillage();
    this.nextId = Math.max(0, ...this.pillage.battles.map((b) => b.id)) + 1;
  }

  private get current(): Battle | undefined {
    const last = this.pillage.battles.at(-1);
    return last && (last.result === "ongoing" || last.result === "checking") ? last : undefined;
  }

  private startBattle(enemy: string, time: string): Battle {
    this.settleCheck();
    if (this.pillage.ended) { this.reset(); this.fresh = false; } // a new pillage began without the usual mode line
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
        if (this.pillage.ended || this.pillage.battles.length === 0 || this.fresh) {
          this.reset();
          this.pillage.startedAt = event.time;
          if (this.vessel) this.pillage.vessel = this.vessel;
          this.fresh = false;
          return true;
        }
        return false;
      case "session":
      case "ferry":
        if (this.pillage.battles.length) this.fresh = true;
        return false;
      case "goingAboard":
        // Another ship, or a ship after battles on an unknown one (the app started mid-pillage)
        if (this.pillage.battles.length && this.pillage.vessel !== event.vessel) this.fresh = true;
        this.vessel = event.vessel;
        if (!this.pillage.vessel && this.pillage.battles.length === 0) this.pillage.vessel = event.vessel;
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
        // Set to Pillaging, then divided with no battle (e.g. docked straight away): nothing to keep, start over
        if (this.pillage.battles.length === 0) { this.reset(); return true; }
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
  rate: number; // PoE per greedy hit
  minGreedies: number; // fewer than this gets nothing
  cap: number; // most one pirate can get; 0 = no cap
  battles: "won" | "all"; // which battles' greedies count
  excludePlanked: boolean;
  excludeLeft: boolean;
  // Top basher bonus: extra pay for whoever got the most greedy hits
  bonusOn?: boolean;
  bonusAmount?: number;
  bonusWhen?: "battle" | "pillage"; // the top of each battle, or of the whole pillage
  bonusTies?: "each" | "split"; // a tie: everyone tied gets the bonus, or they share it
}

export const DEFAULT_RULES: PayRules = {
  rate: 5000,
  minGreedies: 1,
  cap: 0,
  battles: "won",
  excludePlanked: true,
  excludeLeft: false,
  bonusOn: false,
  bonusAmount: 10000,
  bonusWhen: "pillage",
  bonusTies: "each",
};

/**
 * Pay limits (security audit M2). Normal: what any pillage needs. Higher: only when the officer turns on
 * "Allow higher pay" on their own PC, and never above it. The switch is never part of a hand-off code.
 */
export const PAY_LIMITS = {
  normal: { rate: 5_000, bonus: 100_000 },
  higher: { rate: 15_000, bonus: 500_000 },
} as const;
export const limitsFor = (allowHigher: boolean) => (allowHigher ? PAY_LIMITS.higher : PAY_LIMITS.normal);

/** What in these rules goes over the limits, in words ("15,000 per greedy (limit 5,000)"); empty when fine. */
export function overLimits(rules: Pick<PayRules, "rate" | "bonusOn" | "bonusAmount">, allowHigher: boolean): string[] {
  const lim = limitsFor(allowHigher);
  const out: string[] = [];
  const n = (x: number) => x.toLocaleString("en-US");
  if (rules.rate > lim.rate) out.push(`${n(rules.rate)} per greedy (limit ${n(lim.rate)})`);
  if (rules.bonusOn && (rules.bonusAmount ?? 0) > lim.bonus) out.push(`a ${n(rules.bonusAmount ?? 0)} bonus (limit ${n(lim.bonus)})`);
  return out;
}

/** Rules brought within the limits (for the officer's own form and anything saved before the limits). */
export function withinLimits(rules: PayRules, allowHigher: boolean): PayRules {
  const lim = limitsFor(allowHigher);
  return { ...rules, rate: Math.min(rules.rate, lim.rate), bonusAmount: Math.min(rules.bonusAmount ?? 0, lim.bonus) };
}

/**
 * Pay rules from outside (a hand-off code, an old save): every field checked, nothing else kept.
 * Null when they aren't sensible rules at all. Pot mode is gone (1.5.6): rules using it are refused.
 */
export function parseRules(x: unknown): PayRules | null {
  if (typeof x !== "object" || x === null) return null;
  const r = x as Record<string, unknown>;
  if (r.mode !== undefined && r.mode !== "perGreedy") return null;
  const whole = (v: unknown, max: number) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
  if (!whole(r.rate, 50_000_000) || !whole(r.minGreedies, 1_000) || !whole(r.cap, 50_000_000)) return null;
  if (r.battles !== "won" && r.battles !== "all") return null;
  if (typeof r.excludePlanked !== "boolean" || typeof r.excludeLeft !== "boolean") return null;
  if (r.bonusOn !== undefined && typeof r.bonusOn !== "boolean") return null;
  if (r.bonusAmount !== undefined && !whole(r.bonusAmount, 1_000_000_000_000)) return null;
  if (r.bonusWhen !== undefined && r.bonusWhen !== "battle" && r.bonusWhen !== "pillage") return null;
  if (r.bonusTies !== undefined && r.bonusTies !== "each" && r.bonusTies !== "split") return null;
  return {
    rate: r.rate as number, minGreedies: r.minGreedies as number, cap: r.cap as number, battles: r.battles as PayRules["battles"],
    excludePlanked: r.excludePlanked as boolean, excludeLeft: r.excludeLeft as boolean,
    bonusOn: (r.bonusOn as boolean | undefined) ?? false, bonusAmount: (r.bonusAmount as number | undefined) ?? DEFAULT_RULES.bonusAmount,
    bonusWhen: (r.bonusWhen as PayRules["bonusWhen"]) ?? "pillage", bonusTies: (r.bonusTies as PayRules["bonusTies"]) ?? "each",
  };
}

export interface Payout {
  pirate: string;
  greedies: number; // counted for pay
  pay: number; // greedy pay plus any bonus
  note: string; // why someone gets nothing, if they don't
  bonus?: number; // top basher bonus included in pay
  bonusFor?: string; // e.g. "top basher" or "top basher in 2 battles"
  live?: number; // greedies in the battle still being fought (not counted for pay yet)
}

/** The battle being fought right now (its result isn't in yet), if any. */
export const currentBattle = (p: Pillage): Battle | null => {
  const last = p.battles.at(-1);
  return last && (last.result === "ongoing" || last.result === "checking") ? last : null;
};

/** Greedy hits per pirate in the battles the rules count. */
export function countGreedies(p: Pillage, battles: PayRules["battles"]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const b of p.battles) {
    if (battles === "won" && b.result !== "won") continue;
    for (const [pirate, n] of Object.entries(b.greedies)) counts[pirate] = (counts[pirate] ?? 0) + n;
  }
  return counts;
}

/**
 * Who gets paid what. Greedies count from the battles the rules count; the battle still being fought
 * is shown live (`live`) but only counts once its result is in. The top basher bonus goes to the
 * qualifying pirate(s) with the most greedy hits, per battle or over the whole pillage.
 */
export function computePayouts(p: Pillage, rules: PayRules, self: string | null): Payout[] {
  const counts = countGreedies(p, rules.battles);
  const now = currentBattle(p);
  const live = now ? now.greedies : {};
  // While a battle is being fought, "all battles" would already count it: keep it live instead.
  if (now && rules.battles === "all") for (const [pirate, n] of Object.entries(now.greedies)) counts[pirate] = (counts[pirate] ?? 0) - n;

  const names = new Set([...Object.keys(counts).filter((k) => counts[k] > 0), ...Object.keys(live)]);
  const rows: Payout[] = [...names]
    .map((pirate) => ({ pirate, greedies: counts[pirate] ?? 0, pay: 0, note: "", ...(live[pirate] ? { live: live[pirate] } : {}) }))
    .sort((a, b) => (b.greedies + (b.live ?? 0)) - (a.greedies + (a.live ?? 0)) || a.pirate.localeCompare(b.pirate));

  const excluded = (pirate: string): string => {
    const status = p.crew[pirate];
    if (self && pirate.toLowerCase() === self.toLowerCase()) return "You";
    if (rules.excludePlanked && status === "planked") return "Planked";
    if (rules.excludeLeft && status === "left") return "Left the ship";
    return "";
  };
  for (const r of rows) {
    r.note = excluded(r.pirate);
    if (!r.note && r.greedies < rules.minGreedies) r.note = r.greedies === 0 && r.live ? "This battle isn't over yet" : `Fewer than ${rules.minGreedies}`;
  }

  const qualifying = rows.filter((r) => !r.note);
  const total = qualifying.reduce((sum, r) => sum + r.greedies, 0);
  for (const r of qualifying) {
    // Never above the highest allowed rate, whatever was saved or handed over
    let pay = r.greedies * Math.min(Math.max(0, rules.rate), PAY_LIMITS.higher.rate);
    if (rules.cap > 0) pay = Math.min(pay, rules.cap);
    r.pay = Math.max(0, Math.floor(pay));
  }

  // Top basher bonus (on top of greedy pay, not limited by the cap)
  const amount = Math.min(Math.max(0, Math.floor(rules.bonusAmount ?? 0)), PAY_LIMITS.higher.bonus);
  if (rules.bonusOn && amount > 0) {
    const ok = new Set(qualifying.map((r) => r.pirate));
    const award = (tops: string[], label: string) => {
      const each = rules.bonusTies === "split" ? Math.floor(amount / tops.length) : amount;
      for (const t of tops) {
        const r = rows.find((x) => x.pirate === t)!;
        r.bonus = (r.bonus ?? 0) + each;
        r.pay += each;
        r.bonusFor = label;
      }
    };
    const topOf = (c: Record<string, number>) => {
      const eligible = Object.entries(c).filter(([pirate, n]) => n > 0 && ok.has(pirate));
      const best = Math.max(0, ...eligible.map(([, n]) => n));
      return best > 0 ? eligible.filter(([, n]) => n === best).map(([pirate]) => pirate) : [];
    };
    if (rules.bonusWhen === "battle") {
      // The top greedier of each finished battle that counts gets the bonus for that battle
      const timesTop: Record<string, number> = {};
      for (const b of p.battles) {
        if (b === now || (rules.battles === "won" && b.result !== "won")) continue;
        const tops = topOf(b.greedies);
        if (!tops.length) continue;
        award(tops, "");
        for (const t of tops) timesTop[t] = (timesTop[t] ?? 0) + 1;
      }
      for (const r of rows) if (timesTop[r.pirate]) r.bonusFor = `top basher in ${timesTop[r.pirate]} ${timesTop[r.pirate] === 1 ? "battle" : "battles"}`;
    } else {
      const tops = topOf(Object.fromEntries(qualifying.map((r) => [r.pirate, r.greedies])));
      if (tops.length) award(tops, tops.length > 1 ? "top basher (tied)" : "top basher");
    }
  }
  return rows;
}

/**
 * What each pirate is still owed: what they've earned so far, minus what they've already been paid.
 * Paying after each battle is common, so a pirate paid earlier can be owed more after the next one.
 */
export function owedOf(row: Payout, paid: Record<string, number>): number {
  return Math.max(0, row.pay - (paid[row.pirate] ?? 0));
}

/** Greedies in one battle, most first: for the "This battle" view. */
export function battleGreedies(b: Battle | null | undefined): { pirate: string; greedies: number }[] {
  if (!b) return [];
  return Object.entries(b.greedies).filter(([, n]) => n > 0).map(([pirate, greedies]) => ({ pirate, greedies }))
    .sort((a, c) => c.greedies - a.greedies || a.pirate.localeCompare(c.pirate));
}

// ---------- Greedy count for vessel chat ----------

const listCounts = (counts: Record<string, number>) =>
  Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([pirate, n]) => `${pirate} ${n}`);

/** Splits "label: a, b, c" into lines short enough to type into chat. */
export function chunk(label: string, items: string[], max: number): string[] {
  const lines: string[] = [];
  let line = `${label}:`;
  for (const item of items) {
    const next = line.endsWith(":") ? `${line} ${item}` : `${line}, ${item}`;
    if (next.length > max && !line.endsWith(":")) {
      lines.push(line);
      line = item; // the next line just carries on with the list
    } else line = next;
  }
  if (!line.endsWith(":")) lines.push(line);
  return lines;
}

/** The post-battle greedy count: this battle's greedies only. Each line fits the chat limit. */
export function greedyBattleLines(battle: Battle, max = 120): string[] {
  const items = listCounts(battle.greedies);
  return items.length ? chunk("Greedies this battle", items, max) : ["Greedies this battle: none"];
}

/** The running total for the pillage (the battles the pay rules count), posted when the officer asks. */
export function greedyTotalLines(p: Pillage, battles: PayRules["battles"], max = 120): string[] {
  const total = listCounts(countGreedies(p, battles));
  return total.length ? chunk("Greedy total", total, max) : [];
}

// ---------- End-of-pillage summary ----------

export interface PillageSummary {
  battles: number;
  won: number;
  lost: number;
  plunder: number; // from won battles
  greedies: number;
  top: { pirate: string; greedies: number } | null;
  /** Which battles the greedies were counted from: the same as the pay rules. */
  greedyBattles?: PayRules["battles"];
  minutes: number | null;
  paid: number;
}

const toSeconds = (t: string) => {
  const [h, m, s] = t.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

/** The pillage summary. Greedies are counted the same way as the pay rules (won battles only, or all). */
export function summarize(p: Pillage, paid: Record<string, number>, battles: PayRules["battles"] = "all"): PillageSummary {
  const won = p.battles.filter((b) => b.result === "won");
  const counts = countGreedies(p, battles);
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
    greedyBattles: battles,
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
  const second = [`Plunder ${fmtPoe(s.plunder)} PoE`, `${s.greedies} ${s.greedies === 1 ? "greedy" : "greedies"}${s.greedyBattles === "won" && s.lost > 0 ? " in won battles" : ""}`];
  if (s.top) second.push(`top greedy: ${s.top.pirate} (${s.top.greedies})`);
  return [`${first.join(" ")}.`, `${second.join(", ")}.`];
}
