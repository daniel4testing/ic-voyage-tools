// Every finished pillage in detail, for the full history window. Kept in the app's own database (IndexedDB) instead of
// localStorage: a pillage is added by itself, without reading or rewriting the ones before it, and nothing is
// loaded until the history window asks.

export interface HistoryBattle { at: string; enemy: string; won: boolean; plunder: number; kb: number; greedies: Record<string, number> }
export interface PillageRecord {
  id?: number;
  /** "<pirate>@<ocean>", as in the other saved keys. */
  who: string;
  endedAt: number;
  minutes: number | null;
  vessel: string | null;
  ship: string | null;
  from: string | null;
  to: string | null;
  paid: number;
  battles: HistoryBattle[];
  aboard: string[];
}

/** Tells an open history window that a pillage was added. */
export const HISTORY_CHANNEL = "barnacle-history";
/** Whose history the window shows; the main window sets it before opening the window. */
export const HISTORY_WHO = "ivt_history_window";

const STORE = "pillages";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("barnacle-history", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true }).createIndex("who", "who");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Adds pillages, then closes the database again: the main window never keeps it open. */
export async function addPillages(records: PillageRecord[]): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      for (const r of records) t.objectStore(STORE).add(r);
      t.oncomplete = () => resolve();
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally { db.close(); }
}

export async function pillagesOf(who: string): Promise<PillageRecord[]> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const r = db.transaction(STORE).objectStore(STORE).index("who").getAll(who);
      r.onsuccess = () => resolve(r.result as PillageRecord[]);
      r.onerror = () => reject(r.error);
    });
  } finally { db.close(); }
}

export async function clearPillages(who: string): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction(STORE, "readwrite");
      const r = t.objectStore(STORE).index("who").openKeyCursor(IDBKeyRange.only(who));
      r.onsuccess = () => { const c = r.result; if (c) { t.objectStore(STORE).delete(c.primaryKey); c.continue(); } };
      t.oncomplete = () => resolve();
      t.onerror = t.onabort = () => reject(t.error);
    });
  } finally { db.close(); }
}
