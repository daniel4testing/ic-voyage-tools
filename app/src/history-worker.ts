// The history window's background worker: it reads the saved runs and does all the adding up, so the window stays
// smooth however long the history is. The main window starts one for a moment when it needs a few numbers.
import { KEEP_DELETED_MS, historyView, runTable, showAll, summary, type HistoryFilter, type HistoryView, type Summary } from "./history-calc";
import { OldLog } from "./old-log";
import { editRun, editsOf, eraseRuns, putRuns, runsOf } from "./run-db";
import { mergeEdit, type EditPatch, type RunEdit, type Shown } from "./run-edits";
import type { RunRecord } from "./run-details";
import type { Section } from "../../worker/src/page-view";
import { countBadges } from "./badge-count";
import { pageContent } from "./page-stats";

export type Ask =
  | { ask: "load"; who: string }
  | { ask: "view"; filter: HistoryFilter }
  | { ask: "run"; id: string }
  | { ask: "edit"; edits: { id: string; patch: EditPatch }[] }
  | { ask: "erase"; ids: string[] }
  | { ask: "table"; filter: HistoryFilter }
  | { ask: "summary" }
  | { ask: "old"; text: string; ships?: Record<string, string> }
  | { ask: "old-done" }
  | { ask: "badges" }
  | { ask: "page"; on: Section[] };
export type Answer = { n: number; error?: string; view?: HistoryView; run?: RunRecord | null; edit?: RunEdit | null; text?: string; summary?: Summary; added?: number; corrected?: number; page?: ReturnType<typeof pageContent>; badges?: Record<string, number> };

let who = "", runs: RunRecord[] = [], edits: RunEdit[] = [];
let list: Shown[] | null = null;
let old: OldLog | null = null;
const all = () => (list ??= showAll(runs, edits));

async function load(whose: string) {
  who = whose;
  [runs, edits] = await Promise.all([runsOf(who), editsOf(who)]);
  list = null;
  // "Recently deleted" keeps a run for 30 days
  const old = edits.filter((e) => e.deletedAt !== undefined && Date.now() - e.deletedAt > KEEP_DELETED_MS).map((e) => e.id);
  if (old.length) await erase(old);
}
async function erase(ids: string[]) {
  await eraseRuns(ids);
  const gone = new Set(ids);
  runs = runs.filter((r) => !gone.has(r.id));
  edits = edits.filter((e) => !gone.has(e.id));
  list = null;
}

self.onmessage = async (e: MessageEvent<Ask & { n: number }>) => {
  const m = e.data;
  const reply = (a: Omit<Answer, "n">) => (self as unknown as Worker).postMessage({ n: m.n, ...a });
  try {
    switch (m.ask) {
      case "load": await load(m.who); reply({}); break;
      case "view": reply({ view: historyView(all(), m.filter, Date.now()) }); break;
      case "run": reply({ run: runs.find((r) => r.id === m.id) ?? null, edit: edits.find((x) => x.id === m.id) ?? null }); break;
      case "edit":
        for (const { id, patch } of m.edits) {
          await editRun(id, who, patch);
          edits = [...edits.filter((x) => x.id !== id), mergeEdit(edits.find((x) => x.id === id), id, who, patch)];
        }
        list = null;
        reply({});
        break;
      case "erase": await erase(m.ids); reply({}); break;
      case "table": reply({ text: runTable(m.filter.kind, historyView(all(), { ...m.filter, rows: Infinity }, Date.now()).rows) }); break;
      case "old": (old ??= new OldLog(who, m.ships ?? {})).read(m.text.split(/\r?\n/)); reply({}); break;
      case "old-done": { const fixed = old?.corrections(runs) ?? [], ids = new Set(fixed.map((r) => r.id)), now = [...runs.filter((r) => !ids.has(r.id)), ...fixed], found = old?.runs(now) ?? []; await putRuns([...fixed, ...found]); reply({ added: found.length, corrected: fixed.length }); break; }
      case "page": reply({ page: pageContent(all(), m.on, Date.now()) }); break;
      case "badges": reply({ badges: countBadges(runs, edits) }); break;
      case "summary": reply({ summary: summary(all(), Date.now()) }); break;
    }
  } catch (err) { reply({ error: String(err) }); }
};
