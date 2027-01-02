// What the game's own duty reports add up to, for a pirate page (2.0). The game keeps them in a file when the player switches
// that on in its options: one line of JSON for each report, only their own. Nothing here goes further than the totals.
import { invoke } from "@tauri-apps/api/core";
import { STATIONS, type Duty, type Station } from "../../worker/src/page-view";

/** Where a report's ratings are the ship's own, 0 (Booched) to 5 (Incredible). Labor, and the werewolf isle with a scale of its own, use the same station names. */
const ABOARD = ["voyage", "atlantis", "blockade", "flotilla", "haunted_seas"];
const ISLE = "werewolf_isle";
const WEEKS = 8;
/** Fewer than this say little about how somebody does at a station, so it isn't on the page yet. */
const ENOUGH = 10;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const nums = (v: unknown, n: number) => (Array.isArray(v) ? Array.from({ length: n }, (_, i) => whole(v[i])) : null);
const add = (to: number[], more: number[]) => more.forEach((x, i) => { to[i] += x; });
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
/** A day of the player's own, as noon UTC of it: the page never says the hour. */
const noon = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12);
const monday = (t: number) => { const d = new Date(t); return noon(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))); };

/** The totals of a duty report file, without the stations in `hide`. Null: no report in it can be read. */
export function dutyStats(text: string, hide: Station[], pc: string, now: number, enough = ENOUGH): Duty | null {
  const rated = new Map<Station, number[]>(), tokens = new Map<Station, number[]>(), weeks = new Map<number, number>();
  const haul = [0, 0, 0], isle = [0, 0, 0], shown = (s: Station) => !hide.includes(s);
  let reports = 0, since = Infinity, cannons = 0, other = 0;
  for (const line of new Set(text.split("\n"))) { // the same line twice: a copy of the game's folder
    let r: Raw;
    try { r = obj(JSON.parse(line)); } catch { continue; } // the game may be halfway through writing the last one
    const at = whole(r.timestamp), source = String(r.source ?? ""), stations = Object.entries(obj(r.stations));
    if (!at || at > now + 86_400_000 || !stations.length) continue;
    reports++;
    since = Math.min(since, at);
    for (const [name, raw] of stations) {
      const s = obj(raw), rating = s.performance, found = nums(s["m.plundered_chests"], 3), hauled = nums(s["m.treasure_hauled"], 3);
      if (source === ISLE) { if (found && shown("forage")) add(isle, found); continue; }
      if (found && shown("forage")) other += sum(found);
      if (!ABOARD.includes(source) || !(name in STATIONS) || name === "forage" || !shown(name as Station)) continue;
      const id = name as Station;
      if (typeof rating === "number" && Number.isInteger(rating) && rating >= 0 && rating <= 5) { const l = rated.get(id) ?? [0, 0, 0, 0, 0, 0]; l[rating]++; rated.set(id, l); }
      const moves = nums(s.maneuver_tokens, 4); // the game writes seven: nothing says yet what the last three are
      if (moves) { const l = tokens.get(id) ?? [0, 0, 0, 0]; add(l, moves); tokens.set(id, l); }
      if (hauled) { if (source === "atlantis") add(haul, hauled); else other += sum(hauled); }
      if (id === "gunnery") { const n = whole(s.cannons_loaded), w = monday(at); cannons += n; weeks.set(w, (weeks.get(w) ?? 0) + n); }
    }
  }
  if (!reports) return null;
  const last = monday(now), first = Math.max(monday(since), last - (WEEKS - 1) * 7 * 86_400_000);
  return {
    pc, reports, since: noon(new Date(since)),
    stations: (Object.keys(STATIONS) as Station[]).flatMap((id) => {
      const l = rated.get(id);
      if (!l || sum(l) < enough) return [];
      const n = sum(l), best = l.reduce((b, x, i) => (x > 0 ? i : b), 0);
      let usual = 0;
      for (let seen = l[0]; seen < n / 2; seen += l[usual]) usual++;
      return [{ id, n, usual, best, bestN: l[best], strong: l[4] + l[5], ...(tokens.has(id) ? { tokens: tokens.get(id)! } : {}) }];
    }),
    ...(cannons ? { cannons, weeks: Array.from({ length: Math.round((last - first) / (7 * 86_400_000)) + 1 }, (_, i) => { const at = first + i * 7 * 86_400_000; return { at, n: weeks.get(at) ?? 0 }; }) } : {}),
    ...(sum(haul) ? { haul } : {}), ...(sum(isle) ? { isle } : {}), ...(other ? { other } : {}),
  };
}

/** The pirate's file, or null when the game hasn't made one. */
export async function readDuty(who: string): Promise<string | null> {
  const [pirate, ocean] = who.split("@"), name = pirate.replace(/-(east|west)$/i, (_, x: string) => `-${x[0].toUpperCase()}${x.slice(1).toLowerCase()}`);
  return invoke<string | null>("read_duty_reports", { ocean, pirate: name, extra: localStorage.getItem("ivt_client_log_dir") });
}
