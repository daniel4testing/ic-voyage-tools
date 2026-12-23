// The history window's background worker: it reads the saved pillages and does all the adding up, so the window
// itself stays smooth however long the history is. It ends when the window closes, and its memory with it.
import { historyView, type HistoryFilter, type HistoryView } from "./history-calc";
import { pillagesOf, type PillageRecord } from "./history-db";

export type Ask = { n: number; ask: "load"; who: string } | { n: number; ask: "view"; filter: HistoryFilter } | { n: number; ask: "pillage"; id: number };
export type Answer = { n: number; count?: number; view?: HistoryView; pillage?: PillageRecord | null; error?: string };

let records: PillageRecord[] = [];

self.onmessage = async (e: MessageEvent<Ask>) => {
  const m = e.data;
  const reply = (a: Omit<Answer, "n">) => (self as unknown as Worker).postMessage({ n: m.n, ...a });
  try {
    if (m.ask === "load") {
      records = (await pillagesOf(m.who)).sort((a, b) => b.endedAt - a.endedAt);
      reply({ count: records.length });
    } else if (m.ask === "view") reply({ view: historyView(records, m.filter, Date.now()) });
    else reply({ pillage: records.find((r) => r.id === m.id) ?? null });
  } catch (err) { reply({ error: String(err) }); }
};
