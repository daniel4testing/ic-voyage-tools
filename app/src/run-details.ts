// The details of each pillage, Atlantis run and kraken run (1.8), saved for the full history page to come.
// It follows the chat log beside the pillage and hunt trackers and never changes what they count.
import type { Expedition, LogEvent } from "./logparse";
import type { Battle, Pillage } from "./pillage";
import { tallyRun, runSummary, type Counts, type KrakenRun } from "./kraken";

export type RunKind = "pillage" | "atlantis" | "kraken";
/** Atlantis booty boxes. */
export interface Boxes { sunken: number; ancient: number; antediluvian: number }

interface RunBase {
  id: string;
  v: 1;
  /** "<pirate>@<ocean>", as in the other saved keys. */
  who: string;
  startedAt: number | null;
  endedAt: number;
  minutes: number | null;
  vessel: string | null;
  ship: string | null;
  /** The pirate who divided the booty: whose run it was. Null: not seen (you left first, or ended it by hand). */
  runBy: string | null;
  /** The booty's division was seen. */
  divided: boolean;
  aboard: string[];
  jobbers: string[];
  /** Your own cut at the division, from the game. */
  share: number | null;
  /** "The crew opens 12 chests…": the whole ship's. */
  chests: { opened: number; items: number; poe: number; aside: number } | null;
  /** Your own PoE from those chests. */
  chestPoe: number;
}
/** `cut`: your own initial cut, from the game. Null: the game didn't say. */
export interface RunBattle { at: string; enemy: string; ship: string | null; result: Battle["result"]; plunder: number | null; cut: number | null; greedies: Record<string, number> }
export interface PillageRun extends RunBase { kind: "pillage"; paid: number; battles: RunBattle[] }
export interface AtlantisRun extends RunBase { kind: "atlantis"; place: string | null; segments: number; treasure: number; gunnerPay: number; citadel: Boxes; /** Citadels won (1.9; runs saved by 1.8 don't have it). */ citadels?: number; mercenaries: Boxes }
export interface KrakenRunRecord extends RunBase {
  kind: "kraken"; lair: string | null; lairMinutes: number; bombs: number;
  entries: { startedAt: number; endedAt: number | null }[];
  loot: Record<string, Counts>; lostSunk: Counts; lostTime: Counts;
}
export type RunRecord = PillageRun | AtlantisRun | KrakenRunRecord;

/** What the log has said about the voyage so far. Saved, so a restart carries on. */
export interface RunNotes {
  id: string;
  /** The pillage's own id: it stays when you board another ship meanwhile, like the pillage itself. */
  pillageId: string;
  voyage: "pillage" | "hunt" | null;
  /** Which sea monster hunt it is, once a line gives it away: every hunt starts with the same "Exploring the…". */
  hunt: "atlantis" | "other" | null;
  vessel: string | null;
  place: string | null;
  startedAt: number | null;
  lastAt: number | null;
  /** Set to Pillaging after a hunt, booty not divided yet. The game does that by itself when the ship leaves, seconds
   * before "Evading": it's only another voyage once there's a battle. */
  pillageSet?: boolean;
  /** On a pillage: its battles or "now Pillaging" were seen, and you haven't left it. The game writes some of the hunts'
   * lines there too (wolf boxes, lavish lockers, treasure hauled aboard, the mercenaries' share). */
  pillaging?: boolean;
  /** When the ship left the hunt. The last segment's lines can still come a few minutes later. */
  leftAt?: number;
  segments: number;
  segmentAt: number | null;
  treasure: number;
  citadel: Boxes;
  /** Citadels won: each one's boxes come in lines right after each other. */
  citadels?: number;
  citadelAt?: number;
  mercenaries: Boxes;
  runBy: string | null;
  divided: boolean;
  share: number | null;
  chests: RunBase["chests"];
  chestPoe: number;
  /** By battle number: what the pillage tracker doesn't keep. */
  battles: Record<number, { ship?: string; cut?: number }>;
  /** For the Barnacle Bugle (bugle.ts): expeditions, by how many battles came before, and what else happened. */
  news?: { ex: { what: Expedition; king?: string; after: number }[]; rumOut?: boolean; sunk?: boolean };
  /** Finished runs of this voyage. Lines that still come (cuts, chests) are added to them. */
  runs: { pillage?: PillageRun; atlantis?: AtlantisRun; kraken?: KrakenRunRecord };
  /** The kinds that are in the database. */
  written: RunKind[];
}

const noBoxes = (): Boxes => ({ sunken: 0, ancient: 0, antediluvian: 0 });
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
export function newNotes(keep: Partial<RunNotes> = {}): RunNotes {
  const id = keep.id ?? newId();
  return {
    id, pillageId: `${id}:pillage`, voyage: null, hunt: null, vessel: null, place: null, startedAt: null, lastAt: null, segments: 0, segmentAt: null, treasure: 0,
    citadel: noBoxes(), mercenaries: noBoxes(), runBy: null, divided: false, share: null, chests: null, chestPoe: 0, battles: {}, runs: {}, written: [], ...keep,
  };
}

/** The last time the clock showed `time` ("20:17:46"): a line read when catching up can be hours old. */
export function pastTime(time: string, now: number): number {
  const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(time);
  if (!m) return now;
  const d = new Date(now);
  d.setHours(Number(m[1]), Number(m[2]), Number(m[3]), 0);
  if (d.getTime() > now + 60_000) d.setDate(d.getDate() - 1);
  return Math.min(d.getTime(), now);
}

/** A segment writes up to three lines (treasure, the mercenaries' share, restocking) within moments of each other. */
const SAME_SEGMENT_MS = 3 * 60_000;
const SAME_CITADEL_MS = 60_000;
/** Longer than a segment is left to run, shorter than sailing out and hauling again. */
const LAST_SEGMENT_MS = 12 * 60_000;
/** After the division, these mean another voyage has begun. */
const NEXT_VOYAGE = new Set<LogEvent["kind"]>(["pillageStart", "huntStart", "voyageChange", "battleStart", "melee", "greedy", "treasure", "segmentEnd", "boxesAboard", "goingAboard", "jobAccepted", "ferry", "session"]);
const HUNT_LINE = new Set<LogEvent["kind"]>(["treasure", "segmentEnd", "boxesAboard"]);

export interface RunHost {
  who(): string;
  /** The followed pirate's name, left out of the crew. */
  me(): string | null;
  ship(): string | null;
  vessel(): string | null;
  crew(): { aboard: string[]; jobbers: string[] };
  put(run: RunRecord): void;
  remove(id: string): void;
  keep(notes: RunNotes): void;
}

export class RunBook {
  notes: RunNotes;
  /** What was last written of each kind, so nothing is written twice. */
  private last: Partial<Record<RunKind, string>> = {};
  constructor(private host: RunHost, saved?: RunNotes | null) { this.notes = newNotes(saved ?? {}); }

  /** Another pirate is followed. */
  load(saved: RunNotes | null) { this.notes = newNotes(saved ?? {}); }

  /** The pillage was cleared by hand or replaced by a handed-over one. */
  restart() { this.notes = newNotes(); this.host.keep(this.notes); }

  /** History was cleared: nothing already finished is written again. */
  forget() { this.notes.runs = {}; this.notes.written = []; this.notes.id = newId(); this.notes.pillageId = `${this.notes.id}:pillage`; this.host.keep(this.notes); }

  /** A run was ended by mistake (Undo): out of the database, and its counts carry on. */
  drop(kind: RunKind) {
    delete this.notes.runs[kind];
    this.flush();
  }

  /** Call for every event, after the pillage tracker has taken it. `before`: the tracker's pillage until then. Returns whether anything changed. */
  line(e: LogEvent, before: Pillage, after: Pillage, now = Date.now()): boolean {
    const old = this.notes;
    const at = "time" in e && e.time ? pastTime(e.time, now) : now;
    let changed = false;

    // Another pillage took the place of this one. (Battles on a hunt also do that to yesterday's pillage: the hunt goes on.)
    if (before !== after && e.kind !== "bootyDivided") {
      if (before.battles.length && !before.ended) this.pillage(before, 0, pastTime(before.battles.at(-1)!.startedAt, now), false, true);
      if (old.voyage === "hunt" || old.segments) Object.assign(this.notes, { battles: {}, pillageId: `${newId()}:pillage` });
      else this.notes = newNotes({ vessel: old.vessel });
      changed = true;
    }
    const n = this.notes;
    const onHunt = n.voyage === "hunt" || n.segments > 0;
    const next = n.divided ? NEXT_VOYAGE.has(e.kind)
      : (n.runs.atlantis && HUNT_LINE.has(e.kind) && !(n.leftAt !== undefined && Math.abs(at - n.leftAt) < LAST_SEGMENT_MS))
      || (onHunt && (e.kind === "ferry" || e.kind === "jobAccepted" || (e.kind === "goingAboard" && !!n.vessel && e.vessel !== n.vessel)))
      || (!!n.pillageSet && (e.kind === "battleStart" || e.kind === "melee" || e.kind === "huntStart"))
      || (e.kind === "huntStart" && (n.voyage === "pillage" || !!n.runs.pillage));
    if (next) {
      if (!n.divided && n.segments && !n.runs.atlantis) this.atlantis(0, 0, n.lastAt ?? at); // left before the division
      this.notes = this.next();
      if (n.pillageSet && e.kind !== "huntStart") this.notes.voyage = "pillage";
      changed = true;
    }
    return this.take(e, after, at) || changed;
  }

  private take(e: LogEvent, pillage: Pillage, at: number): boolean {
    const n = this.notes;
    const battle = () => { const b = pillage.battles.at(-1); return b ? (n.battles[b.id] ??= {}) : null; };
    switch (e.kind) {
      case "goingAboard": if (e.vessel !== n.vessel) delete n.pillaging; n.vessel = e.vessel; break;
      case "ferry": case "jobAccepted":
        if (!n.pillaging) return false;
        delete n.pillaging;
        break;
      case "pillageStart":
        if (n.voyage === "hunt" || n.segments) { n.pillageSet = true; n.leftAt = at; } else { n.voyage = "pillage"; n.pillaging = true; }
        break;
      case "voyageChange":
        if (n.voyage !== "hunt" && !n.segments) return false;
        delete n.pillageSet;
        n.leftAt ??= at;
        break;
      case "huntStart": n.voyage = "hunt"; n.place = e.place ?? n.place; n.startedAt ??= at; delete n.leftAt; delete n.pillaging; break;
      case "battleStart": {
        const b = battle();
        if (b) b.ship = e.shipType;
        // Treasure hauled aboard before the first battle, on a voyage nothing else says is a hunt: a pillage's
        if (n.voyage !== "hunt" && !n.hunt) Object.assign(n, { pillaging: true, segments: 0, segmentAt: null, treasure: 0 });
        break;
      }
      case "initialCut": { const b = battle(); if (b && e.amount !== undefined) b.cut = e.amount; break; }
      case "treasure": if (n.pillaging) return false; n.treasure += e.amount; this.segment(at); break;
      case "segmentEnd":
        if (n.pillaging && !e.took) return false;
        delete n.pillaging;
        this.segment(at);
        if (e.took) { n.hunt ??= "atlantis"; add(n.mercenaries, e.took); }
        break;
      case "boxesAboard":
        if (n.pillaging && !e.boxes) return false;
        delete n.pillaging;
        n.hunt ??= e.boxes ? "atlantis" : "other";
        if (e.boxes) {
          add(n.citadel, e.boxes);
          if (n.citadelAt === undefined || Math.abs(at - n.citadelAt) > SAME_CITADEL_MS) n.citadels = (n.citadels ?? 0) + 1;
          n.citadelAt = at;
        }
        break;
      case "expedition": {
        const news = (n.news ??= { ex: [] }), after = pillage.ended ? 0 : pillage.battles.length;
        // The end of the same wreck or treasure: no battle since
        if (news.ex.length < 12 && !news.ex.some((x) => x.what === e.what && x.after === after)) news.ex.push({ what: e.what, after, ...(e.king ? { king: e.king } : {}) });
        break;
      }
      case "rumOut": (n.news ??= { ex: [] }).rumOut = true; break;
      case "sunk": (n.news ??= { ex: [] }).sunk = true; break;
      case "bootyDividing": n.runBy = e.pirate; break;
      case "bootyDivided":
        n.divided = true;
        if (n.segments && !n.runs.atlantis) this.atlantis(0, 0, at);
        break;
      case "divisionCut": n.share = (n.share ?? 0) + e.amount; break;
      case "chestsOpened": n.chests = { opened: e.opened, items: e.items, poe: e.poe, aside: e.aside }; break;
      case "chestPoe":
        if (e.from === "atlantean") n.hunt ??= "atlantis"; else if (e.from !== "kraken" && !n.pillaging) n.hunt ??= "other";
        n.chestPoe += e.amount;
        break;
      default: return false;
    }
    this.flush();
    return true;
  }

  /** Another voyage: a fresh start, except for the pillage, which the tracker decides about. */
  private next() { const { vessel, battles, pillageId } = this.notes; return newNotes({ vessel, battles, pillageId }); }

  private segment(at: number) {
    const n = this.notes;
    if (n.segmentAt === null || Math.abs(at - n.segmentAt) > SAME_SEGMENT_MS) { n.segments++; n.segmentAt = at; }
    n.startedAt ??= at;
    n.lastAt = at;
  }

  private base(startedAt: number | null, endedAt: number, divided: boolean): RunBase {
    const n = this.notes;
    const me = this.host.me()?.toLowerCase();
    const crew = this.host.crew();
    return {
      id: n.id, v: 1, who: this.host.who(), startedAt, endedAt, minutes: startedAt === null ? null : Math.max(0, Math.round((endedAt - startedAt) / 60_000)),
      vessel: this.host.vessel() ?? n.vessel, ship: this.host.ship(), runBy: null, divided,
      aboard: crew.aboard.filter((p) => p.toLowerCase() !== me), jobbers: crew.jobbers.filter((p) => p.toLowerCase() !== me),
      share: null, chests: null, chestPoe: 0,
    };
  }

  /** A pillage is over (only call it once for each: the division of a later hunt isn't this pillage's): the booty was divided, it was ended by hand, or the next one began (`gone`: by then you may be on another ship). */
  pillage(p: Pillage, paid: number, endedAt: number, divided: boolean, gone = false) {
    if (!p.battles.length) return;
    const base = this.base(pastTime(p.startedAt ?? p.battles[0].startedAt, endedAt), endedAt, divided);
    if (gone) Object.assign(base, { vessel: null, ship: null, aboard: [], jobbers: [] });
    const names = new Set([...base.aboard, ...Object.keys(p.crew), ...p.battles.flatMap((b) => Object.keys(b.greedies))]);
    names.delete(this.host.me() ?? "");
    this.notes.runs.pillage = {
      ...base, id: this.notes.pillageId, kind: "pillage", vessel: p.vessel ?? base.vessel, aboard: [...names], paid,
      battles: p.battles.map((b) => ({
        at: b.startedAt, enemy: b.enemy, ship: this.notes.battles[b.id]?.ship ?? null, result: b.result, plunder: b.plunder ?? null,
        cut: this.notes.battles[b.id]?.cut ?? null, greedies: { ...b.greedies },
      })),
    };
    this.flush();
  }

  /** Greedies are usually paid after the division. */
  paid(amount: number) {
    const run = this.notes.runs.pillage;
    if (!run || run.paid === amount) return;
    run.paid = amount;
    this.flush();
  }

  /** A hunt is over. It's kept only if the log shows it was Atlantis. `clock`: segments counted by the hunt clock. */
  atlantis(clock: number, gunnerPay: number, endedAt = Date.now(), startedAt: number | null = null) {
    const n = this.notes;
    const base = this.base(startedAt ?? n.startedAt, endedAt, n.divided);
    n.runs.atlantis = {
      ...base, id: `${base.id}:atlantis`, kind: "atlantis", place: n.place, segments: Math.max(clock, n.segments), treasure: n.treasure, gunnerPay,
      citadel: n.citadel, citadels: n.citadels ?? 0, mercenaries: n.mercenaries,
    };
    this.flush();
  }

  kraken(run: KrakenRun, own: string[], endedAt: number) {
    if (!run.entries.length) return;
    if (this.notes.runs.kraken) this.notes = this.next();
    const base = this.base(run.entries[0].startedAt, endedAt, this.notes.divided);
    const s = runSummary(run, own, endedAt);
    this.notes.runs.kraken = {
      ...base, id: `${base.id}:kraken`, kind: "kraken", vessel: run.entries.find((e) => e.ship)?.ship ?? base.vessel, lair: run.lair, lairMinutes: s.minutes, bombs: s.bombs,
      entries: run.entries.map((e) => ({ startedAt: e.startedAt, endedAt: e.endedAt })),
      loot: Object.fromEntries(tallyRun(run, own, endedAt).rows.map((r) => [r.pirate, { ...r.counts }])), lostSunk: s.lostSunk, lostTime: s.lostTime,
    };
    this.flush();
  }

  /** The Atlantis run going on, or the one that just ended: where its booty is saved. Null: none, or another hunt. */
  atlantisId(): string | null {
    const n = this.notes;
    return n.hunt !== "other" && !n.runs.kraken && (n.segments || n.runs.atlantis) ? `${n.id}:atlantis` : null;
  }
  /** Its booty was filled in by hand: Atlantis, then, even if no line has said so yet. */
  isAtlantis() { this.notes.hunt ??= "atlantis"; this.flush(); }
  /** Counts corrected by hand after the run was over. */
  krakenFixed(run: KrakenRun, own: string[]) {
    const kept = this.notes.runs.kraken;
    if (!kept || kept.kind !== "kraken" || kept.endedAt !== run.over?.at) return;
    kept.loot = Object.fromEntries(tallyRun(run, own, kept.endedAt).rows.map((r) => [r.pirate, { ...r.counts }]));
    kept.bombs = runSummary(run, own, kept.endedAt).bombs;
    this.flush();
  }

  /** Haunted Seas and Cursed Isles aren't kept yet, and battles on a hunt aren't a pillage. */
  private wanted(kind: RunKind): boolean {
    const n = this.notes;
    if (!n.runs[kind]) return false;
    // A brigand on the way to a hunt, and nothing won: part of the hunt
    if (kind === "pillage" && n.voyage === "hunt" && !n.runs.pillage!.battles.some((b) => b.result === "won")) return false;
    if (kind === "pillage") return !n.hunt && !n.segments && !n.runs.kraken;
    return kind === "kraken" || n.hunt === "atlantis";
  }

  /** Brings the finished runs up to date with the notes, in the database too. */
  private flush() {
    const n = this.notes;
    for (const kind of ["pillage", "atlantis", "kraken"] as const) {
      const run = n.runs[kind];
      if (run && this.wanted(kind)) {
        Object.assign(run, { runBy: n.runBy, divided: run.divided || n.divided, share: n.share, chests: n.chests, chestPoe: n.chestPoe });
        if (run.kind === "atlantis") Object.assign(run, { place: n.place, segments: Math.max(run.segments, n.segments), treasure: n.treasure, citadel: { ...n.citadel }, citadels: n.citadels ?? 0, mercenaries: { ...n.mercenaries } });
        const now = JSON.stringify(run);
        if (this.last[kind] === now && n.written.includes(kind)) continue;
        this.last[kind] = now;
        if (!n.written.includes(kind)) n.written.push(kind);
        this.host.put(structuredClone(run));
      } else if (n.written.includes(kind)) {
        n.written = n.written.filter((k) => k !== kind);
        this.host.remove(kind === "pillage" ? n.pillageId : `${n.id}:${kind}`);
      }
    }
    this.host.keep(n);
  }
}

function add(to: Boxes, more: Partial<Boxes>) {
  for (const k of ["sunken", "ancient", "antediluvian"] as const) to[k] += more[k] ?? 0;
}
