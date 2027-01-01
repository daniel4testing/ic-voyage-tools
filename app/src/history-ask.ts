// Talking to the history worker, from either window.
import { gameBadges } from "./game-badges";
import type { Answer, Ask } from "./history-worker";
import type { Summary } from "./history-calc";

export function historyWorker() {
  const worker = new Worker(new URL("./history-worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, (a: Answer) => void>();
  let n = 0, broken: string | null = null;
  worker.onmessage = (e: MessageEvent<Answer>) => { waiting.get(e.data.n)?.(e.data); waiting.delete(e.data.n); };
  worker.onerror = (e) => { broken = e.message || "the history couldn't be read"; for (const [id, done] of waiting) done({ n: id, error: broken }); waiting.clear(); };
  return {
    ask: (m: Ask) => new Promise<Answer>((resolve, reject) => {
      if (broken) return reject(new Error(broken));
      const id = ++n;
      waiting.set(id, (a) => (a.error ? reject(new Error(a.error)) : resolve(a)));
      worker.postMessage({ ...m, n: id });
    }),
    end: () => worker.terminate(),
  };
}

/** A few numbers for the main window. The worker ends right after, and its memory with it. */
export async function askSummary(who: string): Promise<Summary> {
  const w = historyWorker();
  try {
    await w.ask({ ask: "load", who });
    return (await w.ask({ ask: "summary" })).summary!;
  } finally { w.end(); }
}

/** The number for each badge (1.9), the same way. */
export async function askBadges(who: string): Promise<Record<string, number>> {
  const w = historyWorker();
  try {
    await w.ask({ ask: "load", who });
    return { ...(await w.ask({ ask: "badges" })).badges!, ...gameBadges() };
  } finally { w.end(); }
}
