// Past pillages and Atlantis runs, read back from an old chat log (2.0). Runs in the history worker.
// It replays the log through the same trackers the app follows a pillage with, on the days written in the log.
import { crewFromLines, nextCrew } from "./crew";
import { NOT_ABOARD, nextAboard, parseLine } from "./logparse";
import { PillageTracker } from "./pillage";
import { RunBook, type PillageRun, type RunRecord } from "./run-details";

const HOUR = 3_600_000;
const DATE = /^={4,} (\d{4})\/(\d{1,2})\/(\d{1,2}) ={4,}$/;
const TIME = /^\[(\d\d):(\d\d):(\d\d)\]/;

export class OldLog {
  private found = new Map<string, RunRecord>();
  private tracker = new PillageTracker();
  private crew = crewFromLines([]);
  private aboard = NOT_ABOARD;
  private enemy: string | null = null;
  /** Midnight of the day being read; null until the log names one. */
  private day: number | null = null;
  private last = 0;
  private book: RunBook;

  /** `ships`: which type each ship is, as far as Barnacle has learned. */
  constructor(private who: string, ships: Record<string, string>) {
    const me = who.split("@")[0];
    this.book = new RunBook({
      who: () => who, me: () => me, vessel: () => this.aboard.vessel, ship: () => (this.aboard.vessel ? ships[this.aboard.vessel] ?? null : null),
      crew: () => { const m = Object.values(this.crew.members).filter((x) => x.status === "aboard"); return { aboard: m.map((x) => x.pirate), jobbers: m.filter((x) => x.role === "jobber").map((x) => x.pirate) }; },
      put: (r) => void this.found.set(r.id, r), remove: (id) => void this.found.delete(id), keep: () => {},
    });
  }

  read(lines: string[]) {
    for (const line of lines) {
      const d = DATE.exec(line);
      if (d) { this.day = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3])).getTime(); this.last = this.day; }
      const t = TIME.exec(line);
      if (t && this.day !== null) {
        const at = (day: number) => new Date(day).setHours(Number(t[1]), Number(t[2]), Number(t[3]), 0);
        // Past midnight: the log only writes the date when you log in
        if (at(this.day) < this.last - HOUR) { const x = new Date(this.day); x.setDate(x.getDate() + 1); this.day = x.getTime(); }
        this.last = Math.max(this.last, at(this.day));
      }
      const e = parseLine(line);
      const before = this.tracker.pillage, endedBefore = before.ended;
      this.tracker.line(e);
      if (!e || this.day === null) continue;
      if (e.kind === "battleStart") this.enemy = e.enemy;
      if (e.kind === "bootyDivided" && !endedBefore && this.tracker.pillage.battles.length) this.book.pillage(this.tracker.pillage, 0, this.last, true);
      this.book.line(e, before, this.tracker.pillage, this.last);
      this.aboard = nextAboard(this.aboard, e, this.enemy);
      this.crew = nextCrew(this.crew, e);
    }
  }

  /**
   * Pillages already in the history with another day or another pirate's name: before 1.8.0-beta.5.3 the division of a
   * later hunt could be taken for theirs. The same battles at the same times are the same pillage. They keep their id,
   * so what the player added to them stays.
   */
  corrections(known: RunRecord[]): PillageRun[] {
    const key = (r: RunRecord) => (r.kind === "pillage" ? r.battles.map((b) => `${b.at} ${b.enemy}`).join("|") : null);
    const right = new Map<string, PillageRun>();
    for (const r of this.found.values()) if (r.kind === "pillage" && r.divided) right.set(key(r)!, tidy(r) as PillageRun);
    const out: PillageRun[] = [];
    for (const k of known) {
      const r = k.kind === "pillage" && k.divided ? right.get(key(k)!) : undefined;
      if (!r || k.kind !== "pillage" || Math.abs(k.endedAt - r.endedAt) < HOUR / 4) continue;
      out.push({ ...k, startedAt: r.startedAt, endedAt: r.endedAt, minutes: r.minutes, runBy: r.runBy, share: r.share, chests: r.chests, chestPoe: r.chestPoe,
        vessel: r.vessel ?? k.vessel, aboard: r.aboard, jobbers: r.jobbers });
    }
    return out;
  }

  /** The runs found that aren't in the history yet. Only those whose division is in the log: for the rest nobody can say whose they were. */
  runs(known: RunRecord[]): RunRecord[] {
    const out: RunRecord[] = [];
    for (const r of this.found.values()) {
      if (!r.divided) continue;
      const run = tidy(r);
      run.id = `old:${this.who}:${run.kind}:${run.endedAt}`; // the same run gets the same id if the log is read again
      const same = (k: RunRecord) => k.kind === run.kind && (k.id === run.id || Math.abs(k.endedAt - run.endedAt) < HOUR / 4);
      if (!known.some(same) && !out.some(same)) out.push(run);
    }
    return out;
  }
}

/** Lengths that can't be right: a pillage left "running" while you did something else. */
function tidy(r: RunRecord): RunRecord {
  const run = structuredClone(r);
  if (run.kind !== "pillage" || run.startedAt === null) return run;
  const at = (time: string) => { const m = /^(\d\d):(\d\d):(\d\d)$/.exec(time); if (!m) return run.endedAt; const d = new Date(run.endedAt).setHours(+m[1], +m[2], +m[3], 0); return d > run.endedAt + 60_000 ? d - 24 * HOUR : d; };
  const times = run.battles.map((b) => at(b.at));
  if (times[0] - run.startedAt > HOUR) run.startedAt = times[0]; // set to Pillaging long before sailing
  const all = [...times, run.endedAt];
  const long = all.some((t, i) => i > 0 && (t - all[i - 1] > 3 * HOUR || t < all[i - 1] - 60_000)); // over a day, the clock times fold over
  if (long) { run.startedAt = null; run.minutes = null; } else run.minutes = Math.round((run.endedAt - run.startedAt) / 60_000);
  return run;
}
