// "Save to a file" and "Load a file" in the full history (2.0): the way to move your history to another PC. Loading only
// ever adds: a run that's already here, and what you added to it, stays as it is.
import type { RunRecord } from "./run-details";
import { shown, type RunEdit } from "./run-edits";

export interface HistoryFile { barnacle: "history"; v: 1; who: string; savedAt: number; runs: RunRecord[]; edits: RunEdit[] }
export const historyFile = (who: string, runs: RunRecord[], edits: RunEdit[], now: number): HistoryFile => ({ barnacle: "history", v: 1, who, savedAt: now, runs, edits });
export const fileName = (who: string, now: number) => { const d = new Date(now), n = (x: number) => String(x).padStart(2, "0"); return `Barnacle history ${who.replace("@", " ")} ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}.json`; };

const obj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const num = (x: unknown) => typeof x === "number" && Number.isFinite(x);
const maybe = (x: unknown, type: "number" | "string") => x === null || x === undefined || (type === "number" ? num(x) : typeof x === "string");
const nums = (x: unknown) => obj(x) && Object.values(x).every(num);
const names = (x: unknown) => Array.isArray(x) && x.every((n) => typeof n === "string");

/** A run as Barnacle writes it: the file may have been changed, or come from somebody else. */
function goodRun(r: unknown, who: string): r is RunRecord {
  if (!obj(r) || typeof r.id !== "string" || r.who !== who || !num(r.endedAt) || !names(r.aboard) || !names(r.jobbers) || !num(r.chestPoe)) return false;
  if (!["startedAt", "minutes", "share"].every((k) => maybe(r[k], "number")) || !["vessel", "ship", "runBy"].every((k) => maybe(r[k], "string")) || !(r.chests === null || nums(r.chests))) return false;
  if (r.kind === "pillage") return num(r.paid) && Array.isArray(r.battles) && r.battles.every((b) => obj(b) && typeof b.at === "string" && typeof b.enemy === "string" && maybe(b.ship, "string") && maybe(b.result, "string") && maybe(b.plunder, "number") && maybe(b.cut, "number") && nums(b.greedies));
  if (r.kind === "atlantis") return maybe(r.place, "string") && num(r.segments) && num(r.treasure) && num(r.gunnerPay) && nums(r.citadel) && maybe(r.citadels, "number") && nums(r.mercenaries);
  return r.kind === "kraken" && maybe(r.lair, "string") && num(r.lairMinutes) && num(r.bombs) && Array.isArray(r.entries) && r.entries.every((e) => obj(e) && num(e.startedAt) && maybe(e.endedAt, "number")) && obj(r.loot) && Object.values(r.loot).every(nums) && nums(r.lostSunk) && nums(r.lostTime);
}
function goodEdit(e: unknown, run: RunRecord): e is RunEdit {
  if (!obj(e) || e.id !== run.id || e.who !== run.who || !["route", "from", "to", "runBy"].every((k) => maybe(e[k], "string")) || !maybe(e.deletedAt, "number")) return false;
  if (!["set", "kb", "nav", "notes", "us", "them"].every((k) => e[k] === undefined || e[k] === null || obj(e[k])) || !(e.booty === undefined || e.booty === null || obj(e.booty))) return false;
  if (e.booty && !Object.values(e.booty).every((x) => maybe(x, "number"))) return false;
  if (["nav", "notes"].some((k) => e[k] && !Object.values(e[k]).every((x) => maybe(x, "string"))) || ["us", "them"].some((k) => e[k] && !Object.values(e[k]).every((x) => maybe(x, "number")))) return false;
  if (e.set && !Object.values(e.set).every((x) => num(x) || typeof x === "string" || names(x))) return false;
  try { shown(run, e as RunEdit); return true; } catch { return false; }
}

export type Loaded = { error: string } | { runs: RunRecord[]; edits: RunEdit[]; already: number; bad: number };
/** What a file adds to the history that's here. */
export function readHistoryFile(text: string, who: string, runsHere: RunRecord[], editsHere: RunEdit[]): Loaded {
  let f: unknown;
  try { f = JSON.parse(text); } catch { /* said below */ }
  if (!obj(f) || f.barnacle !== "history" || !Array.isArray(f.runs) || !Array.isArray(f.edits)) return { error: "That isn't a history file from Barnacle." };
  if (f.v !== 1) return { error: "That file is from a newer Barnacle. Update this one first." };
  if (f.who !== who) return { error: `That file is ${typeof f.who === "string" ? `the history of ${f.who.replace("@", " on ").slice(0, 60)}` : "for another pirate"}. Play that pirate, then open the history again.` };
  const here = new Set(runsHere.map((r) => r.id)), edited = new Set(editsHere.map((e) => e.id));
  const good = new Map<string, RunRecord>();
  let bad = 0;
  for (const r of f.runs) if (goodRun(r, who)) good.set(r.id, r); else bad++;
  const runs = [...good.values()].filter((r) => !here.has(r.id));
  const edits = f.edits.filter((e): e is RunEdit => { const run = obj(e) && typeof e.id === "string" ? good.get(e.id) : undefined; return !!run && !edited.has(run.id) && goodEdit(e, run); });
  return { runs, edits, already: good.size - runs.length, bad };
}
