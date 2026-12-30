// Counts what each badge is about (1.9; the badges are in worker/src/badges.ts). Runs in the history worker. Only the game's own
// numbers: a correction made by hand in the full history doesn't count, and neither does a run that's deleted or hidden from the page.
import type { RunRecord } from "./run-details";
import type { RunEdit } from "./run-edits";

const most = (l: number[]) => l.reduce((a, b) => Math.max(a, b), 0);
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
/** The player's own week, Monday to Sunday, as a number that goes up by one. */
const weekOf = (t: number) => { const d = new Date(t); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000 + 3) / 7); };
/** The longest row of numbers that follow each other. */
function longest(weeks: number[]): number {
  let best = 0, now = 0, last = -Infinity;
  for (const w of [...new Set(weeks)].sort((a, b) => a - b)) { now = w === last + 1 ? now + 1 : 1; last = w; best = Math.max(best, now); }
  return best;
}

/** The number for each badge, by its id. */
export function countBadges(runs: RunRecord[], edits: RunEdit[]): Record<string, number> {
  const out = new Set(edits.filter((e) => e.hidden || e.deletedAt !== undefined).map((e) => e.id));
  const all = runs.filter((r) => !out.has(r.id)).sort((a, b) => a.endedAt - b.endedAt);
  const me = (r: RunRecord) => r.who.split("@")[0].toLowerCase(), led = all.filter((r) => r.runBy?.toLowerCase() === me(r));
  const pillages = led.flatMap((r) => (r.kind === "pillage" && r.battles.length ? [r] : [])), krakens = led.flatMap((r) => (r.kind === "kraken" ? [r] : []));
  let row = 0, bestRow = 0;
  for (const b of pillages.flatMap((p) => p.battles)) { row = b.result === "won" ? row + 1 : 0; bestRow = Math.max(bestRow, row); }
  const mates = new Map<string, number>();
  for (const r of led) for (const p of new Set(r.aboard.map((x) => x.toLowerCase()))) if (p !== me(r)) mates.set(p, (mates.get(p) ?? 0) + 1);
  return {
    helm: pillages.length,
    more: most(pillages.map((p) => p.battles.filter((b) => b.result === "won").length)),
    dry: bestRow,
    pockets: most(pillages.map((p) => sum(p.battles.map((b) => b.cut ?? 0)) + (p.share ?? 0))),
    watch: longest(led.map((r) => weekOf(r.endedAt))),
    deep: led.filter((r) => r.kind === "atlantis").length,
    ink: most(krakens.map((r) => sum(Object.values(r.loot).map((c) => c.ink)))),
    lights: sum(all.map((r) => (r.kind === "kraken" ? r.bombs : 0))), // your own, also as a jobber
    company: mates.size,
    old: most([...mates.values()]),
    help: all.filter((r) => r.runBy && r.runBy.toLowerCase() !== me(r)).length,
  };
}
