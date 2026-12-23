// Where the details of finished runs are kept (1.8): the app's own database on this PC (IndexedDB), not localStorage.
// A run is written by itself, without reading or rewriting the ones before it. Nothing is read back in 1.8.
import type { RunRecord } from "./run-details";

const STORE = "runs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("barnacle-history", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" }).createIndex("who", "who");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Opens the database for one change, then closes it again: the main window never keeps it open. */
async function change(work: (store: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      t.oncomplete = () => resolve();
      t.onerror = t.onabort = () => reject(t.error);
      work(t.objectStore(STORE));
    });
  } finally { db.close(); }
}

/** One change after the other, in the order they were asked for: an Undo can't overtake the save it undoes. */
let queue: Promise<void> = Promise.resolve();
const inOrder = (work: (store: IDBObjectStore) => void) => {
  const done = queue.then(() => change(work));
  queue = done.catch(() => undefined);
  return done;
};

/** Adds a run, or replaces it if it's already there (the last lines of a run come after its booty is divided). */
export const putRun = (run: RunRecord) => inOrder((s) => { s.put(run); });
export const removeRun = (id: string) => inOrder((s) => { s.delete(id); });
/** Every run of one pirate ("<pirate>@<ocean>"). */
export const clearRuns = (who: string) => inOrder((s) => {
  const r = s.index("who").openKeyCursor(IDBKeyRange.only(who));
  r.onsuccess = () => { const c = r.result; if (c) { s.delete(c.primaryKey); c.continue(); } };
});
