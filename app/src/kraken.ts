// Kraken Hunt (1.8): one lair entry at a time, who brought what, and the bombing count. No screen and no files
// here: it takes lines from the game's two logs and works everything out from the list of what happened, so lines
// read late, twice (after a restart) or from two games at once always give the same answer.
//
// What the logs say (watched live on Dec 19 2026):
// - An entry starts with "N lifeboats have been removed from yer hold…" and ends about 30:00–30:20 later.
// - Other pirates' treasure is logged when it reaches the ship ("Jo loaded 1 unit of kraken's ink safely aboard
//   the X"). Your own never is: only "Ye've picked up…". It got home if your boat's trip then ended normally in the
//   game log; not if you sank first, or if the trip only ended because the whole entry did.
// - A game misses other pirates' loads in the second its own boat docks or sinks, so with two games open, both logs
//   are read and the same load is counted once.
// And on a solo bombing run (Dec 22 2026):
// - Going in with swabbies there's no lifeboats line: the first boat trip is the start.
// - The game log says "Kraken head sinking." about 7 s after the turn whose keg did it, and "Kraken head surfacing."
//   with the fifth turn after that one. Everyone out in a boat gets both lines, not only the bomber.
// - A keg that hits while the head is still down starts the five turns over, with no line of its own. What shows it is
//   every tentacle sinking in the same instant (10 of them then; a keg elsewhere sank one or two, each at its own
//   moment). In turns 1 and 2 there are no tentacles, so there the only sign is that the head doesn't come back.
import { chunk } from "./pillage";

export const LOOTS = ["eggs", "pods", "ink", "other"] as const;
export type Loot = (typeof LOOTS)[number];
export type Counts = Record<Loot, number>;
export const noLoot = (): Counts => ({ eggs: 0, pods: 0, ink: 0, other: 0 });

export const ENTRY_MS = 30 * 60_000;
/** Purser Pete comes 3 or 4 s after the boats go out and takes about 14 s; answers can take longer. */
const PETE_MS = 90_000;
export const TURN_MS = 20_000;
/** No end line by now (the game was closed, or you were thrown out): the entry is over anyway. */
const ENTRY_OVER_MS = 32 * 60_000;
/** Two logs, or the two kinds of log, put the same moment this far apart at most. */
/** The boats go out in the same second as the entry starts, or a moment before the game log says yours is out. */
export const BOATS_OUT_MS = 10_000;
const SAME_START_MS = 90_000;
const SAME_LOAD_MS = 5_000;
/** A trip that ends this close to the entry's end didn't dock: the lair closed. */
const NEAR_END_MS = 4_000;
/** Wait this long before counting a docked boat, so the entry's end (or your sinking) has time to be read. */
const SETTLE_MS = 5_000;
/** This many sinking in the same instant is the head being hit again, not a keg among the tentacles. */
const SWEEP = 4;
/** As many as this is always the head: 8 to 12 went down each time in the runs of Dec 22 and 25 2026, and never 4 to 7. */
const SURE_SWEEP = 8;
export const HEAD_TURNS = 5;

// ---------- Reading the logs ----------

export type KrakenEvent =
  | { kind: "start"; t: number; boats: number }
  | { kind: "end"; t: number }
  /** Purser Pete checks a manifest before the entry really begins. `done`: he's finished. */
  | { kind: "pete"; t: number; done: boolean }
  | { kind: "load"; t: number; pirate: string; loot: Loot; n: number; ship: string }
  | { kind: "pickup"; t: number; pirate: string; loot: Loot; n: number }
  | { kind: "lair"; t: number; name: string | null }
  /** Someone left the ship: at the start of an entry, that's everyone going out in the boats. */
  | { kind: "left"; t: number; pirate: string }
  | { kind: "over"; t: number; why: string }
  // From the game's own log, about one of your own boats:
  | { kind: "out"; t: number; pirate: string }
  | { kind: "home"; t: number; pirate: string }
  | { kind: "sunk"; t: number; pirate: string }
  | { kind: "turn"; t: number; pirate: string }
  /** That turn's moves have finished playing: everyone is setting the next ones. */
  | { kind: "played"; t: number; pirate: string }
  /** The head goes down. `mine`: that pirate is in a powder boat, so it's most likely their keg. */
  | { kind: "headdown"; t: number; pirate: string; mine: boolean }
  | { kind: "headup"; t: number; pirate: string }
  | { kind: "boat"; t: number; pirate: string; code: string };

const NAME = "[A-Z][a-z]+(?:-(?:East|West))?";
const LEFT = new RegExp(`^(${NAME}) has left the vessel\\.$`);
const START = /^(\d+|An?|One) lifeboats? (?:has|have) been removed from yer hold\b/i;
const END = /^(?:.+ disengaged from the battle\.|A displeased kraken dips into the dark depths and disappears\.)$/;
const LOAD = new RegExp(`^(${NAME}) loaded (\\d+|an?|one) (.+?) safely aboard the (.+?)[.!]?$`);
const PICKUP = /^Ye've picked up (\d+|an?|one) (.+?)\. Return to a safe zone to keep this treasure!$/;
const EXPLORING = /^This vessel is now Exploring (.+)\.$/;
const VOYAGE = /^This vessel is now ([A-Z][A-Za-z ,'-]{1,60})\.$/;
const CHAT_LINE = /^\[(\d{2}):(\d{2}):(\d{2})\] (.*?)\r?$/;
const GAME_LINE = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2}):(\d{3}) [A-Z]+ (?:[A-Za-z]+\.doLog: )?(.*?)\r?$/;

const amount = (s: string) => Number(s) || 1; // "a", "an", "one"

export function lootOf(item: string): Loot {
  if (/\begg/i.test(item)) return "eggs";
  if (/\bpods?\b/i.test(item)) return "pods";
  if (/\bink\b/i.test(item)) return "ink";
  return "other"; // cuttle boxes, tentacle lockers, chests
}

/** Lairs have random names, "Adjective Noun of Somewhere": "the Slime-wreathed Fiend of the Yawning Abyss". */
export function lairName(place: string): string | null {
  const m = /^(?:the )?([A-Z][A-Za-z-]+ [A-Z][A-Za-z]+ of .+)$/.exec(place);
  return m ? m[1] : null;
}

/** One chat message (without its time), from the log of `pirate`. */
export function krakenChat(text: string, t: number, pirate: string): KrakenEvent | null {
  let m = START.exec(text);
  if (m) return { kind: "start", t, boats: amount(m[1]) };
  if (END.test(text)) return { kind: "end", t };
  if (text === "The purser is checking a manifest before we engage. Stand by.") return { kind: "pete", t, done: false };
  if (text === "Manifest checked. Back to it!") return { kind: "pete", t, done: true };
  m = LEFT.exec(text);
  if (m) return { kind: "left", t, pirate: m[1] };
  m = LOAD.exec(text);
  if (m) return { kind: "load", t, pirate: m[1], loot: lootOf(m[3]), n: amount(m[2]), ship: m[4] };
  m = PICKUP.exec(text);
  if (m) return { kind: "pickup", t, pirate, loot: lootOf(m[2]), n: amount(m[1]) };
  m = EXPLORING.exec(text);
  if (m) return { kind: "lair", t, name: lairName(m[1]) };
  m = VOYAGE.exec(text);
  if (m) return { kind: "over", t, why: `The ship is now ${m[1]}` };
  if (text === "The booty has been divided!") return { kind: "over", t, why: "The booty was divided" };
  if (text.startsWith("Ye hop on the ferry and are whisked away to ")) return { kind: "over", t, why: "You took a ferry" };
  return null;
}

/**
 * Chat lines carry only a time of day. The last line is taken as the most recent moment with that time, and the
 * ones before it count back from there, a day at a time when the clock jumps up. Lines before the last log-in
 * ("====== 2026/12/19 ======") are left out: the game started over there.
 */
export function chatEvents(lines: string[], now: number, pirate: string): KrakenEvent[] {
  const login = lines.map((l) => /^={4,} \d{4}\/\d{1,2}\/\d{1,2} ={4,}\r?$/.test(l)).lastIndexOf(true);
  const out: KrakenEvent[] = [];
  let day = new Date(now);
  let next = now + 60_000; // the time of the line after this one (the clocks are the same PC's)
  for (let i = lines.length - 1; i > login; i--) {
    const m = CHAT_LINE.exec(lines[i]);
    if (!m) continue;
    const at = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Number(m[1]), Number(m[2]), Number(m[3])).getTime();
    let t = at(day);
    if (t > next + 60_000) { day = new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1); t = at(day); }
    next = t;
    const e = krakenChat(m[4], t, pirate);
    if (e) out.push(e);
  }
  return out.reverse();
}

/** The game log's lines about your boat. Each boat trip is a small battle of its own in there. */
export class GameLogReader {
  private inLair = false;
  private vessel = -1;
  private bomber = false;
  private headDownAt = -Infinity;
  private sinks = { t: 0, n: 0 };
  constructor(readonly pirate: string) {}
  read(line: string): KrakenEvent | null {
    const m = GAME_LINE.exec(line);
    if (!m) return null;
    const [y, mo, d, h, mi, s, ms] = m.slice(1, 8).map(Number);
    const t = new Date(y, mo - 1, d, h, mi, s, ms).getTime();
    const text = m[8], pirate = this.pirate;
    if (text === "Enabling environment mod for skirmish [mod=kraken]") { this.inLair = true; return { kind: "out", t, pirate }; }
    let r = /^Vessel change \[ovid=-?\d+, nvid=(-?\d+)\]$/.exec(text);
    if (r) { this.vessel = Number(r[1]); return null; }
    r = /^Got vessel object \[vobj=(.+) \((\d+), .*, ([a-z]+boat)(?:_\w+)?\)\]$/.exec(text);
    if (r) {
      if (r[1] !== pirate && Number(r[2]) !== this.vessel) return null;
      this.bomber = r[3] === "powderboat";
      return { kind: "boat", t, pirate, code: r[3] };
    }
    // Read between two boat trips as well: someone else's keg can land while your boat is docked
    if (text.startsWith("Starting sink animation.")) {
      this.sinks = { t, n: this.sinks.t === t ? this.sinks.n + 1 : 1 };
      const recent = t - this.headDownAt <= (HEAD_TURNS + 1) * TURN_MS;
      if (this.headDownAt === -Infinity || this.sinks.n !== (recent ? SWEEP : SURE_SWEEP)) return null;
      this.headDownAt = t;
      return { kind: "headdown", t, pirate, mine: this.bomber };
    }
    if (!this.inLair) return null;
    if (text === "Executing skirmish hands...") return { kind: "turn", t, pirate };
    if (text === "Hand execution finished.") return { kind: "played", t, pirate };
    if (text === "Kraken head sinking.") { this.headDownAt = t; return { kind: "headdown", t, pirate, mine: this.bomber }; }
    if (text === "Kraken head surfacing.") { this.headDownAt = -Infinity; return { kind: "headup", t, pirate }; }
    if (text === "Player sinking.") return { kind: "sunk", t, pirate };
    if (/^Skirmish should finish\b/.test(text)) { this.inLair = false; return { kind: "home", t, pirate }; }
    return null;
  }
}

// ---------- The run and its entries ----------

/** What an entry keeps: loads and your own boats' comings and goings. */
export type EntryEvent = Extract<KrakenEvent, { kind: "load" | "pickup" | "out" | "home" | "sunk" | "headdown" }>;

export interface KrakenEntry {
  startedAt: number;
  endedAt: number | null;
  /** The start line was never seen: the clock runs from the first boat trip, so it may be a little late. */
  approx?: boolean;
  /** No end line came: closed by the clock. */
  timedOut?: boolean;
  /** Purser Pete held the start: the 30 minutes run from when he's done (null: still checking). */
  pete?: { from: number; to: number | null };
  lair: string | null;
  ship: string | null;
  events: EntryEvent[];
  /** Your corrections by hand (−/+), added to the count. */
  fix: Record<string, Counts>;
  /** Heads you sank that only your press of Head down told about; the game log's are in `events`. */
  bombs: number;
  /** Who pressed, for those. */
  pressedBy?: string;
  /** Who was bombing, picked by hand: every keg of the entry counts for them. */
  bomber?: string;
  /** Who went out in the boats, to pick the bomber from: a bomber brings no treasure, so may be nowhere else. */
  crew?: string[];
  /** Taken over from the entry before, so it gives way if your own powder boat hits the head. */
  sameBomber?: boolean;
  /** Your correction by hand of how often the kraken was sunk, added to the count. */
  sunkFix?: number;
}

export interface KrakenRun {
  entries: KrakenEntry[];
  lair: string | null;
  /** Lines up to this moment belong to a run that's already finished. */
  since: number;
  over: { at: number; why: string } | null;
  /** Who left the ship just now, for an entry that's about to start. */
  leaving?: { pirate: string; t: number }[];
}

export const newRun = (since = 0, lair: string | null = null): KrakenRun => ({ entries: [], lair, since, over: null });
export const openEntry = (run: KrakenRun): KrakenEntry | null => { const e = run.entries.at(-1); return e && e.endedAt === null ? e : null; };

const covers = (e: KrakenEntry, t: number) => t >= e.startedAt - NEAR_END_MS && t <= (e.endedAt ?? Infinity) + NEAR_END_MS;
const addEntry = (run: KrakenRun, startedAt: number, ship: string | null, approx?: boolean) => {
  const bomber = run.entries.at(-1)?.bomber;
  const e: KrakenEntry = { startedAt, endedAt: null, lair: run.lair, ship, events: [], fix: {}, bombs: 0, ...(approx ? { approx } : {}), ...(bomber ? { bomber, sameBomber: true } : {}) };
  const out = (run.leaving ?? []).filter((x) => Math.abs(startedAt - x.t) <= BOATS_OUT_MS).map((x) => x.pirate);
  if (out.length) e.crew = [...new Set(out)];
  delete run.leaving;
  run.entries.push(e);
  run.over = null;
};

/**
 * Takes one event into the run. `ship`: the one you're aboard, if known. `old`: from before Barnacle was watching, when
 * a lone boat trip says too little to start an entry from. Returns whether anything changed.
 */
export function applyKraken(run: KrakenRun, e: KrakenEvent, ship: string | null = null, old = false): boolean {
  if (e.t <= run.since || e.kind === "turn" || e.kind === "played" || e.kind === "boat" || e.kind === "headup") return false;
  const last = run.entries.at(-1);
  if (e.kind === "lair") {
    if (run.lair === e.name) return false;
    run.lair = e.name;
    return true;
  }
  if (e.kind === "over") return false; // the caller decides what ends a run
  if (e.kind === "start") {
    const same = run.entries.find((x) => Math.abs(x.startedAt - e.t) <= SAME_START_MS);
    if (same) {
      if (!same.approx) return false;
      same.startedAt = e.t;
      delete same.approx;
      return true;
    }
    if (last && e.t < last.startedAt) return false; // an older entry, read again
    if (last && last.endedAt === null) last.endedAt = Math.min(e.t, entryEnds(last));
    addEntry(run, e.t, ship);
    return true;
  }
  if (e.kind === "end") {
    if (!last || e.t < last.startedAt || (last.endedAt !== null && !last.timedOut) || e.t > entryEnds(last) + ENTRY_OVER_MS - ENTRY_MS) return false;
    last.endedAt = e.t;
    delete last.timedOut;
    return true;
  }
  if (e.kind === "left") {
    // During the entry too: someone who came aboard late and rows out
    if (last && last.endedAt === null && e.t >= last.startedAt - BOATS_OUT_MS) {
      if (last.crew?.includes(e.pirate)) return false;
      last.crew = [...(last.crew ?? []), e.pirate];
      return true;
    }
    run.leaving = [...(run.leaving ?? []).filter((x) => e.t - x.t <= BOATS_OUT_MS), { pirate: e.pirate, t: e.t }];
    return false;
  }
  if (e.kind === "pete") {
    // Pete comes in other battles too: only the check right after the boats go out is this one
    if (!last || last.endedAt !== null || e.t < last.startedAt - PETE_MS || e.t > last.startedAt + PETE_MS) return false;
    if (!e.done) { if (last.pete) return false; last.pete = { from: e.t, to: null }; return true; }
    if (!last.pete || last.pete.to !== null) return false;
    last.pete.to = e.t;
    return true;
  }
  let entry = run.entries.filter((x) => covers(x, e.t)).at(-1);
  if (!entry) {
    // A boat trip with no entry around it: the start line was missed
    if (old || e.kind !== "out" || (last && e.t < (last.endedAt ?? Infinity) + SAME_LOAD_MS)) return false;
    addEntry(run, e.t, ship, true);
    entry = run.entries.at(-1)!;
  }
  if (e.kind === "load") {
    if (entry.ship && entry.ship !== e.ship) return false; // your other game is on another ship
    entry.ship ??= e.ship;
    if (entry.events.some((x) => x.kind === "load" && x.pirate === e.pirate && x.loot === e.loot && Math.abs(x.t - e.t) <= SAME_LOAD_MS)) return false;
  } else if (e.kind === "headdown") {
    if (e.mine && entry.sameBomber) { delete entry.bomber; delete entry.sameBomber; }
    // Every open game logs it: once is enough, and it's yours if either pirate is the bomber
    const same = entry.events.find((x) => x.kind === "headdown" && Math.abs(x.t - e.t) <= SAME_LOAD_MS);
    if (same?.kind === "headdown") {
      if (same.mine || !e.mine) return false;
      same.mine = true;
      same.pirate = e.pirate;
      return true;
    }
  } else if (entry.events.some((x) => x.kind === e.kind && x.t === e.t && x.pirate === e.pirate)) return false;
  entry.events.push(e);
  entry.events.sort((a, b) => a.t - b.t);
  return true;
}

/** Closes an entry whose end line never came. Returns whether it did. */
export function timeOutEntry(run: KrakenRun, now: number): boolean {
  const e = openEntry(run);
  if (!e || now - entryEnds(e) < ENTRY_OVER_MS - ENTRY_MS) return false;
  e.endedAt = entryEnds(e);
  e.timedOut = true;
  return true;
}

/** With Pete, the entry of Dec 19 2026 ended 30:00 to the second after "Manifest checked", 30:17 after the boats went out. */
export const entryEnds = (e: KrakenEntry) => (e.pete?.to ?? e.startedAt) + ENTRY_MS;
/** Pete is checking: the clock waits. If his last line never comes (the log was cut off), it goes on without him. */
export const peteChecking = (e: KrakenEntry, now: number) => !!e.pete && e.pete.to === null && now - e.pete.from < PETE_MS;
export const entryLeft = (e: KrakenEntry, now: number) => (peteChecking(e, now) ? ENTRY_MS : Math.min(ENTRY_MS, Math.max(0, entryEnds(e) - now)));

// ---------- Counting ----------

/** One of your own pirates in one entry. */
export interface OwnBoat {
  picked: number;
  delivered: number;
  boat: Loot[]; // aboard your boat right now
  lostSunk: Counts;
  lostTime: Counts;
  /** Pickups nobody can check: that pirate's game log isn't linked. */
  unsure: number;
}

export interface Tally { rows: { pirate: string; own: boolean; counts: Counts }[]; total: Counts; own: Record<string, OwnBoat> }

const sum = (c: Counts) => LOOTS.reduce((s, l) => s + c[l], 0);
/** A boat has room for one treasure and one unit of ink. */
const slot = (l: Loot) => (l === "ink" ? "ink" : "treasure");

function ownBoat(entry: KrakenEntry, pirate: string, now: number): { boat: OwnBoat; counts: Counts } {
  const events = entry.events.filter((e) => e.pirate === pirate);
  const counts = noLoot();
  const b: OwnBoat = { picked: 0, delivered: 0, boat: [], lostSunk: noLoot(), lostTime: noLoot(), unsure: 0 };
  const watched = events.some((e) => e.kind === "out" || e.kind === "home" || e.kind === "sunk");
  const aboard = new Map<string, { loot: Loot; n: number }>();
  const delivered: { loot: Loot; t: number }[] = [];
  const deliver = (loot: Loot, n: number, t: number) => { counts[loot] += n; b.delivered += n; delivered.push({ loot, t }); };
  for (const e of events) {
    if (e.kind === "pickup") {
      const old = aboard.get(slot(e.loot));
      if (old) b.unsure += old.n; // one more than fits: what became of the first wasn't seen
      b.picked += e.n;
      aboard.set(slot(e.loot), { loot: e.loot, n: e.n });
    } else if (e.kind === "load") {
      // Your other game saw you load it: sure, whatever this game's log says
      if (delivered.some((d) => d.loot === e.loot && Math.abs(d.t - e.t) <= SAME_LOAD_MS)) continue;
      if (aboard.get(slot(e.loot))?.loot === e.loot) aboard.delete(slot(e.loot));
      deliver(e.loot, e.n, e.t);
    } else if (e.kind === "sunk") {
      for (const x of aboard.values()) b.lostSunk[x.loot] += x.n;
      aboard.clear();
    } else if (e.kind === "home") {
      if (entry.endedAt !== null && Math.abs(entry.endedAt - e.t) <= NEAR_END_MS) continue; // the lair closed, not a dock
      if (now - e.t < SETTLE_MS) continue;
      if (events.some((x) => x.kind === "sunk" && x.t >= e.t && x.t - e.t <= SETTLE_MS)) continue; // it ended by sinking
      for (const x of aboard.values()) deliver(x.loot, x.n, e.t);
      aboard.clear();
    }
  }
  for (const x of aboard.values()) {
    if (entry.endedAt === null) b.boat.push(x.loot);
    else if (watched) b.lostTime[x.loot] += x.n;
    else b.unsure += x.n;
  }
  return { boat: b, counts };
}

/** Who brought what in one entry. `own`: your pirates; they're listed even with nothing. */
export function tallyEntry(entry: KrakenEntry, own: string[], now: number): Tally {
  const mine = [...new Set([...own, ...entry.events.filter((e) => e.kind !== "load").map((e) => e.pirate)])];
  const by = new Map<string, Counts>();
  const boats: Record<string, OwnBoat> = {};
  for (const p of mine) {
    const r = ownBoat(entry, p, now);
    boats[p] = r.boat;
    by.set(p, r.counts);
  }
  for (const e of entry.events) {
    if (e.kind !== "load" || mine.includes(e.pirate)) continue;
    const c = by.get(e.pirate) ?? noLoot();
    c[e.loot] += e.n;
    by.set(e.pirate, c);
  }
  for (const [p, fix] of Object.entries(entry.fix)) {
    const c = by.get(p) ?? noLoot();
    for (const l of LOOTS) c[l] = Math.max(0, c[l] + fix[l]);
    by.set(p, c);
  }
  return finish(by, mine, boats);
}

function finish(by: Map<string, Counts>, mine: string[], own: Record<string, OwnBoat>): Tally {
  const rows = [...by].map(([pirate, counts]) => ({ pirate, own: mine.includes(pirate), counts }))
    .sort((a, b) => b.counts.eggs - a.counts.eggs || sum(b.counts) - sum(a.counts) || a.pirate.localeCompare(b.pirate));
  const total = noLoot();
  for (const r of rows) for (const l of LOOTS) total[l] += r.counts[l];
  return { rows, total, own };
}

/** The whole run: every entry added up. */
export function tallyRun(run: KrakenRun, own: string[], now: number): Tally {
  const by = new Map<string, Counts>();
  const boats: Record<string, OwnBoat> = {};
  for (const entry of run.entries) {
    const t = tallyEntry(entry, own, now);
    for (const r of t.rows) {
      const c = by.get(r.pirate) ?? noLoot();
      for (const l of LOOTS) c[l] += r.counts[l];
      by.set(r.pirate, c);
    }
    for (const [p, b] of Object.entries(t.own)) {
      const o = boats[p] ??= { picked: 0, delivered: 0, boat: [], lostSunk: noLoot(), lostTime: noLoot(), unsure: 0 };
      o.picked += b.picked; o.delivered += b.delivered; o.unsure += b.unsure; o.boat = b.boat;
      for (const l of LOOTS) { o.lostSunk[l] += b.lostSunk[l]; o.lostTime[l] += b.lostTime[l]; }
    }
  }
  return finish(by, Object.keys(boats), boats);
}

/** −/+ on your own count. Never below zero. */
export function fixLoot(entry: KrakenEntry, pirate: string, loot: Loot, to: number, own: string[], now: number) {
  const shown = tallyEntry(entry, own, now).rows.find((r) => r.pirate === pirate)?.counts[loot] ?? 0;
  const fix = entry.fix[pirate] ??= noLoot();
  fix[loot] += Math.max(0, Math.round(to)) - shown;
}

/** Yours, from the ship totals on the game's left panel: the ship's, less what everyone else brought. */
export function mineFromTotals(entry: KrakenEntry, pirate: string, totals: Partial<Counts>, own: string[], now: number): Partial<Counts> {
  const t = tallyEntry(entry, own, now);
  const me = t.rows.find((r) => r.pirate === pirate)?.counts ?? noLoot();
  const out: Partial<Counts> = {};
  for (const l of LOOTS) if (totals[l] !== undefined) out[l] = Math.max(0, totals[l]! - (t.total[l] - me[l]));
  return out;
}

// ---------- Words ----------

const LABEL: Record<Loot, [string, string]> = { eggs: ["egg", "eggs"], pods: ["pod", "pods"], ink: ["ink", "ink"], other: ["other", "other"] };
/** "4 eggs, 2 pods, 5 ink": only what there is, or "nothing yet". */
export const lootText = (c: Counts, sep = ", ", none = "nothing yet") =>
  LOOTS.filter((l) => c[l] > 0).map((l) => `${c[l]} ${LABEL[l][c[l] === 1 ? 0 : 1]}`).join(sep) || none;

/**
 * How often the kraken was sunk. `named`: how many of those `by` hit; the game's log doesn't say who threw a keg, only
 * whether you were in the powder boat, unless the bomber was picked by hand. `mine`: how many were your own pirates'.
 */
export interface Sunk { n: number; by: string[]; named: number; mine: number }

export function headsSunk(entry: KrakenEntry, own: string[]): Sunk {
  const heads = entry.events.filter((x) => x.kind === "headdown");
  const yours = heads.filter((x) => x.mine);
  const seen = heads.length + entry.bombs;
  const n = Math.max(0, seen + (entry.sunkFix ?? 0));
  if (entry.bomber) return { n, by: n ? [entry.bomber] : [], named: n, mine: own.includes(entry.bomber) ? n : 0 };
  const hit = yours.length + entry.bombs;
  const mine = hit === seen && hit ? n : Math.min(n, hit);
  return { n, by: mine ? [...new Set([...yours.map((x) => x.pirate), ...(entry.bombs && entry.pressedBy ? [entry.pressedBy] : [])])] : [], named: mine, mine };
}
/** Picks who was bombing; null: whoever the log says. */
export function setBomber(entry: KrakenEntry, pirate: string | null) {
  delete entry.sameBomber;
  if (pirate) entry.bomber = pirate; else delete entry.bomber;
}
export function fixSunk(entry: KrakenEntry, to: number) {
  entry.sunkFix = (entry.sunkFix ?? 0) + Math.max(0, Math.round(to)) - headsSunk(entry, []).n;
}
export function runSunk(run: KrakenRun, own: string[]): Sunk {
  const all = run.entries.map((e) => headsSunk(e, own)).filter((s) => s.n);
  const sum = (k: "n" | "named" | "mine") => all.reduce((t, s) => t + s[k], 0);
  return { n: sum("n"), by: [...new Set(all.flatMap((s) => s.by))], named: sum("named"), mine: sum("mine") };
}
/** "17 times by Pengybr", "once", "3 times (2 by Pengybr)" when an unknown bomber's keg hit too */
export function sunkText(s: Sunk) {
  const n = s.n === 1 ? "once" : `${s.n} times`;
  if (!s.by.length) return n;
  const by = `by ${s.by.join(" and ")}`;
  return s.named === s.n ? `${n} ${by}` : `${n} (${s.named} ${by})`;
}

export function runSummary(run: KrakenRun, own: string[], now: number) {
  const t = tallyRun(run, own, now);
  const top = (l: Loot) => {
    const best = Math.max(0, ...t.rows.map((r) => r.counts[l]));
    return best ? { pirates: t.rows.filter((r) => r.counts[l] === best).map((r) => r.pirate), n: best } : null;
  };
  const lostSunk = noLoot(), lostTime = noLoot();
  for (const b of Object.values(t.own)) for (const l of LOOTS) { lostSunk[l] += b.lostSunk[l]; lostTime[l] += b.lostTime[l]; }
  return {
    entries: run.entries.length, total: t.total, topEggs: top("eggs"), topPods: top("pods"), lostSunk, lostTime,
    bombs: runSunk(run, own).mine, sunk: runSunk(run, own),
    minutes: Math.round(run.entries.reduce((s, e) => s + ((e.endedAt ?? now) - e.startedAt), 0) / 60_000),
  };
}

/** The run in one line for vessel chat (two if the names are long). */
export function runLines(run: KrakenRun, own: string[], now: number, max = 120): string[] {
  const s = runSummary(run, own, now);
  const best = (l: string, x: { pirates: string[]; n: number } | null) => (x ? [`most ${l}: ${x.pirates.join(" and ")} with ${x.n}`] : []);
  return chunk(`Kraken run, ${s.entries} ${s.entries === 1 ? "entry" : "entries"}`,
    [...lootText(s.total, "|", "no treasure").split("|"), ...best("eggs", s.topEggs), ...best("pods", s.topPods), ...(s.sunk.n ? [`kraken sunk ${sunkText(s.sunk)}`] : [])], max);
}

/** One entry, pirate by pirate, for vessel chat. */
export function entryLines(run: KrakenRun, index: number, own: string[], now: number, max = 120): string[] {
  const rows = tallyEntry(run.entries[index], own, now).rows.filter((r) => sum(r.counts));
  const label = `Kraken entry ${index + 1}`;
  const sunk = headsSunk(run.entries[index], own);
  const parts = [...(rows.length ? rows.map((r) => `${r.pirate} ${lootText(r.counts, " ")}`) : ["no treasure"]), ...(sunk.n ? [`kraken sunk ${sunkText(sunk)}`] : [])];
  return chunk(label, parts, max);
}

/** The game's "Break in" counter as typed: "18:40", "1840" or "18.40", up to 30:00. */
export function parseBreakIn(text: string): number | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(text.trim()) ?? /^(\d{1,2})(\d{2})$/.exec(text.trim());
  if (!m || Number(m[2]) > 59) return null;
  const ms = (Number(m[1]) * 60 + Number(m[2])) * 1000;
  return ms <= ENTRY_MS ? ms : null;
}

// ---------- Bombing: five turns from head down to the wave ----------

/**
 * Turn N here is the 20 seconds before the Nth set of moves after the keg's is played. The tentacles come back once the
 * third set has played out, so they're there from turn 4, and the guards from turn 5; the head rises with the fifth.
 * It was the same on every head of two runs (Dec 22 and 25 2026). The head is up before turn 5's own moves are played,
 * so moves planned in turn 5 are too late to get away: "OOZ" (out of zone) is said in turn 4, when bombers call it themselves.
 */
export const BOMB_TEXT = {
  down: "Kraken down! Tentacles back in 3 turns.",
  4: "OOZ next!",
  5: "Head up next!",
  sunk: "Bomber sunk! No bombing for now.",
} as const;

/** Said just before the keg lands: which of the turn's four moves the head is likely to be hit on. */
export const CALL_MOVES = [1, 2, 3, 4] as const;

/** The lines Barnacle says, in Barney's words. {move}: 1 to 4. */
export const LINES = { ...BOMB_TEXT, move: "Down {move}! The head goes down on move {move} of this turn." } as const;
export type Line = keyof typeof LINES;
/** The player's own words for some of them. */
export type Words = Partial<Record<Line, string>>;
/** The longest message the native side types (is_safe_message in src-tauri/src/lib.rs, which takes the same signs). */
export const LINE_MAX = 120;
/** What's left of a player's words once it can be typed: no signs the native side refuses, and no other command. */
export const typeable = (s: string) => s.normalize("NFKD").replace(/[–—]/g, "-").replace(/[^A-Za-z0-9 :,.\-()/%!]/g, "").replace(/\s+/g, " ").replace(/(^| )[/ ]+/g, "$1").trim().slice(0, LINE_MAX).trim();
const withMove = (text: string, move?: number) => text.replaceAll("{move}", String(move ?? ""));

/** A line you can say with a shortcut. */
export type Said = keyof typeof BOMB_TEXT | `move${(typeof CALL_MOVES)[number]}`;
/** What's typed or copied for it. Words with nothing typeable in them count as none. */
export function saidText(what: Said, words: Words = {}): string {
  const move = typeof what === "string" && what.startsWith("move") ? Number(what.slice(4)) : undefined;
  const line = (move ? "move" : what) as Line;
  return typeable(withMove(words[line] ?? "", move)) || withMove(LINES[line], move);
}

/** `from`: when turn 1 began, the game turn that was played just before the head went down. */
export interface Bomb { downAt: number; from: number }

export function headDown(turns: number[], now: number): Bomb {
  const last = turns.filter((t) => t <= now).at(-1);
  return { downAt: now, from: last !== undefined && now - last < TURN_MS ? last : now };
}

/**
 * Which of the five turns it is. The game plays a turn every 20 s and logs it, so the count moves with those lines;
 * without them (no game log) it moves with the clock from when you pressed.
 */
export function bombView(b: Bomb, turns: number[], now: number): { turn: number; leftMs: number; synced: boolean; late: boolean } {
  const played = turns.filter((t) => t > b.from + TURN_MS / 4 && t <= now);
  const last = played.at(-1) ?? b.from;
  const synced = turns.some((t) => t <= now && now - t < TURN_MS + 4_000);
  const since = now - last;
  // In step: the next turn's line may take a second or two to be read, so the count waits for it
  const extra = synced ? 0 : Math.floor(since / TURN_MS);
  const turn = 1 + played.length + extra;
  const leftMs = synced ? Math.max(0, TURN_MS - since) : TURN_MS - (since % TURN_MS);
  return { turn: Math.min(turn, HEAD_TURNS), leftMs: turn > HEAD_TURNS ? 0 : leftMs, synced, late: turn > HEAD_TURNS };
}
