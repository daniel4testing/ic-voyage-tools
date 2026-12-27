// What the player adds to a saved run or corrects in it (2.0). It's kept beside the run, never in it: the game's own
// numbers stay as they were, so any of them can be put back.
import { SHIPS } from "./ships";
import type { AtlantisRun, KrakenRunRecord, PillageRun, RunBattle, RunRecord } from "./run-details";

/** What was in the booty before porting: the chat log never says, so it's typed in or read from a screenshot. */
export interface Booty { sunken: number | null; ancient: number | null; antediluvian: number | null; poe: number | null }
export const BOXES = ["sunken", "ancient", "antediluvian"] as const;
export const BOX_NAMES = { sunken: "Sunken boxes", ancient: "Ancient lockers", antediluvian: "Antediluvian chests" } as const;

export interface RunEdit {
  id: string;
  who: string;
  route?: string;
  from?: string;
  to?: string;
  /** Whose run it was, when the log didn't say (or said it wrong). */
  runBy?: string;
  /** Kraken's blood, who navigated and a note, by battle (0 is the first). */
  kb?: Record<number, boolean>;
  nav?: Record<number, string>;
  notes?: Record<number, string>;
  /** Pirates on each side: the log doesn't say. */
  us?: Record<number, number>;
  them?: Record<number, number>;
  booty?: Booty;
  /** Corrections, by field ("share", "b.2.cut"). The game's own value stays in the run. */
  set?: Record<string, string | number | string[]>;
  /** Left out of the pirate page. */
  hidden?: boolean;
  /** In "Recently deleted" since then. */
  deletedAt?: number;
}

/** A change to an edit: undefined takes a field out again. Fields that hold several values are replaced whole. */
export type EditPatch = Partial<Omit<RunEdit, "id" | "who">>;
export function mergeEdit(old: RunEdit | undefined, id: string, who: string, patch: EditPatch): RunEdit {
  const out = { ...old, ...patch, id, who } as Record<string, unknown>;
  for (const k of Object.keys(out)) if (out[k] === undefined || out[k] === "") delete out[k];
  return out as unknown as RunEdit;
}

// ---------- The run as shown ----------

export interface ShownBattle extends RunBattle { won: boolean; kb: boolean | null; nav: string | null; note: string | null; us: number | null; them: number | null; hits: number }
export interface ShownExtras {
  /** You ran it, it isn't known yet, or the name of who did. */
  owner: "me" | "ask" | "other";
  route: string | null;
  from: string | null;
  to: string | null;
  booty: Booty | null;
  label: "all" | "some" | null;
  /** Your PoE from the run, as the game gave it to you. */
  own: number;
  hidden: boolean;
  deletedAt: number | null;
}
export type ShownPillage = Omit<PillageRun, "battles"> & ShownExtras & { battles: ShownBattle[] };
export type ShownAtlantis = AtlantisRun & ShownExtras;
export type ShownKraken = KrakenRunRecord & ShownExtras & { entryCount: number };
export type Shown = ShownPillage | ShownAtlantis | ShownKraken;

const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** The numbers the game gave for a run, by the name an edit uses for each. */
export function gameNumbers(run: RunRecord): Record<string, number | string> {
  const out: Record<string, number | string | null | undefined> = { minutes: run.minutes, share: run.share };
  if (run.kind === "pillage") run.battles.forEach((b, i) => {
    out[`b.${i}.cut`] = b.cut;
    out[`b.${i}.plunder`] = b.plunder;
    out[`b.${i}.greedies`] = total(b.greedies);
  });
  else {
    out.chestPoe = run.chestPoe;
    if (run.chests) { out["chests.opened"] = run.chests.opened; out["chests.poe"] = run.chests.poe; out["chests.aside"] = run.chests.aside; }
  }
  if (run.kind === "atlantis") {
    out.segments = run.segments;
    out.treasure = run.treasure;
    out.citadels = run.citadels;
  }
  if (run.kind === "kraken") {
    out.entryCount = run.entries.length;
    out.lairMinutes = run.lairMinutes;
    out.bombs = run.bombs;
    for (const [p, c] of Object.entries(run.loot)) for (const l of ["eggs", "pods", "ink", "other"] as const) out[`loot.${p}.${l}`] = c[l];
  }
  return Object.fromEntries(Object.entries(out).filter((e): e is [string, number | string] => e[1] !== null && e[1] !== undefined));
}
/** Names and lists: changing them never adds a label. */
const PLAIN = /^(ship|vessel|place|lair|aboard|b\.\d+\.(enemy|ship))$/;

/** "Manually edited": every number the game gave was changed. "Some numbers edited": at least one number was. */
export function editLabel(run: RunRecord, edit: RunEdit | undefined): Shown["label"] {
  const changed = Object.keys(edit?.set ?? {}).filter((k) => !PLAIN.test(k));
  if (!changed.length) return null;
  return Object.keys(gameNumbers(run)).every((k) => changed.includes(k)) ? "all" : "some";
}

/** A run with the player's additions and corrections on top. */
export function shown(run: RunRecord, edit: RunEdit | undefined): Shown {
  const set = edit?.set ?? {};
  const num = <T extends number | null | undefined>(k: string, game: T) => (typeof set[k] === "number" ? (set[k] as number) : game);
  const text = <T extends string | null>(k: string, game: T) => (typeof set[k] === "string" ? (set[k] as string) : game);
  const me = run.who.split("@")[0].toLowerCase();
  const runBy = edit?.runBy ?? run.runBy;
  const chests = run.chests || "chests.opened" in set || "chests.poe" in set
    ? { opened: num("chests.opened", run.chests?.opened ?? 0), items: run.chests?.items ?? 0, poe: num("chests.poe", run.chests?.poe ?? 0), aside: num("chests.aside", run.chests?.aside ?? 0) } : null;
  const base = {
    runBy, minutes: num("minutes", run.minutes), share: num("share", run.share), ship: text("ship", run.ship), chests, chestPoe: num("chestPoe", run.chestPoe),
    aboard: Array.isArray(set.aboard) ? (set.aboard as string[]) : run.aboard,
    owner: runBy === null ? "ask" as const : runBy.toLowerCase() === me ? "me" as const : "other" as const,
    route: edit?.route ?? null, from: edit?.from ?? null, to: edit?.to ?? null, booty: edit?.booty ?? null, label: editLabel(run, edit), hidden: !!edit?.hidden, deletedAt: edit?.deletedAt ?? null,
  };
  if (run.kind === "pillage") {
    const battles = run.battles.map((b, i): ShownBattle => {
      const result = text(`b.${i}.result`, b.result) as RunBattle["result"];
      const won = result === "won";
      return { ...b, result, won, enemy: text(`b.${i}.enemy`, b.enemy), ship: text(`b.${i}.ship`, b.ship),
        cut: won ? num(`b.${i}.cut`, b.cut) : null, plunder: won ? num(`b.${i}.plunder`, b.plunder) : null, hits: num(`b.${i}.greedies`, total(b.greedies)),
        kb: edit?.kb?.[i] ?? null, nav: edit?.nav?.[i] ?? null, note: edit?.notes?.[i] ?? null, us: edit?.us?.[i] ?? null, them: edit?.them?.[i] ?? null };
    });
    return { ...run, ...base, battles, own: battles.reduce((s, b) => s + (b.cut ?? 0), 0) + (base.share ?? 0) };
  }
  if (run.kind === "atlantis") {
    const treasure = num("treasure", run.treasure);
    return { ...run, ...base, place: text("place", run.place), segments: num("segments", run.segments), treasure, citadels: num("citadels", run.citadels), own: treasure + (base.share ?? 0) + base.chestPoe };
  }
  const loot = structuredClone(run.loot);
  for (const [k, v] of Object.entries(set)) {
    const m = /^loot\.(.+)\.(eggs|pods|ink|other)$/.exec(k);
    if (m && typeof v === "number") (loot[m[1]] ??= { eggs: 0, pods: 0, ink: 0, other: 0 })[m[2] as "eggs"] = v;
  }
  return { ...run, ...base, lair: text("lair", run.lair), loot, entryCount: num("entryCount", run.entries.length), lairMinutes: num("lairMinutes", run.lairMinutes), bombs: num("bombs", run.bombs),
    own: (base.share ?? 0) + base.chestPoe };
}

/** "War Brig" (the chat log) or "war-brig" (Barnacle) → "War brig". A ship Barnacle doesn't know keeps the game's name. */
export function shipName(s: string | null): string | null {
  if (!s) return null;
  const id = s.trim().toLowerCase().replace(/ /g, "-");
  return SHIPS.find((x) => x.id === id)?.name ?? s;
}
