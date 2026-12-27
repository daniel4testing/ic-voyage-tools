// Where the details of finished runs are kept (1.8): the app's own database on this PC (IndexedDB), not localStorage.
// A run is written by itself, without reading or rewriting the ones before it. Only the history window and its worker
// read them all. What the player adds or corrects (2.0) is in a database of its own, beside the runs.
import type { RunRecord } from "./run-details";
import { mergeEdit, type EditPatch, type RunEdit } from "./run-edits";

const RUNS = { name: "barnacle-history", store: "runs" };
const EDITS = { name: "barnacle-history-edits", store: "edits" };
type Db = typeof RUNS;

function open(db: Db): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(db.name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(db.store, { keyPath: "id" }).createIndex("who", "who");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Opens the database for one change, then closes it again: the main window never keeps it open. */
async function change(where: Db, work: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open(where);
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(where.store, "readwrite");
      t.oncomplete = () => resolve();
      t.onerror = t.onabort = () => reject(t.error);
      work(t.objectStore(where.store));
    });
  } finally { db.close(); }
}

/** One change after the other, in the order they were asked for: an Undo can't overtake the save it undoes. */
let queue: Promise<void> = Promise.resolve();
const inOrder = (where: Db, work: (store: IDBObjectStore) => void) => {
  const done = queue.then(() => change(where, work));
  queue = done.catch(() => undefined);
  return done;
};
const clear = (where: Db, who: string) => inOrder(where, (s) => {
  const r = s.index("who").openKeyCursor(IDBKeyRange.only(who));
  r.onsuccess = () => { const c = r.result; if (c) { s.delete(c.primaryKey); c.continue(); } };
});

/** Adds a run, or replaces it if it's already there (the last lines of a run come after its booty is divided). */
export const putRun = (run: RunRecord) => inOrder(RUNS, (s) => { s.put(run); });
/** Adds many at once: past runs read from an old chat log. */
export const putRuns = (runs: RunRecord[]) => inOrder(RUNS, (s) => { for (const r of runs) s.put(r); });
/** The same for what was added to them, from a saved file. */
export const putEdits = (edits: RunEdit[]) => inOrder(EDITS, (s) => { for (const e of edits) s.put(e); });
export const removeRun = (id: string) => inOrder(RUNS, (s) => { s.delete(id); });
/** Every run of one pirate ("<pirate>@<ocean>"), with what was added to them. */
export async function clearRuns(who: string) { await clear(RUNS, who); await clear(EDITS, who); }

/** Adds to or corrects a run, leaving what was there from before. */
export const editRun = (id: string, who: string, patch: EditPatch) => inOrder(EDITS, (s) => {
  const r = s.get(id);
  r.onsuccess = () => { s.put(mergeEdit(r.result as RunEdit | undefined, id, who, patch)); };
});
/** Gone for good, with what was added to them. */
export async function eraseRuns(ids: string[]) {
  await inOrder(RUNS, (s) => { for (const id of ids) s.delete(id); });
  await inOrder(EDITS, (s) => { for (const id of ids) s.delete(id); });
}

async function all<T>(where: Db, who: string): Promise<T[]> {
  const db = await open(where);
  try {
    return await new Promise((resolve, reject) => {
      const r = db.transaction(where.store).objectStore(where.store).index("who").getAll(who);
      r.onsuccess = () => resolve(r.result as T[]);
      r.onerror = () => reject(r.error);
    });
  } finally { db.close(); }
}
export const runsOf = (who: string) => all<RunRecord>(RUNS, who);
export const editsOf = (who: string) => all<RunEdit>(EDITS, who);

/** Tells the other window that something was saved or changed. */
export const HISTORY_CHANNEL = "barnacle-history";
export function historyChanged() { const c = new BroadcastChannel(HISTORY_CHANNEL); c.postMessage(1); c.close(); }
/** Whose history the window shows; the main window sets it before opening the window. */
export const HISTORY_WHO = "ivt_history_window";
/** Which kind it opens on, when opened from a hunt's tab. */
export const HISTORY_KIND = "ivt_history_kind";
