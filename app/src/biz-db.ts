// Where shoppes and staff are kept: the app's own database on this PC (IndexedDB), apart from the pillage history.
// Both windows read it; a message tells the other one when something changed.
import { TRADES, SIZES, newShoppe, type Helper, type Shoppe } from "./biz-types";
import type { Ledger } from "./biz-ledger";
import type { Source } from "./biz-tree";

const NAME = "barnacle-business";
export interface Usual extends Source { item: string }
interface Kept { shoppes: Shoppe; staff: Helper; usual: Usual; ledger: Ledger }
type Store = keyof Kept;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(NAME, 2);
    // 2 added the ledger
    r.onupgradeneeded = () => { for (const s of ["shoppes", "staff", "usual", "ledger"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: s === "usual" ? "item" : "id" }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export const BUSINESS_CHANNEL = "barnacle-business";
let queue: Promise<void> = Promise.resolve();
/** All of it is saved, or none of it. One change after the other. */
function change(stores: Store[], work: (get: (s: Store) => IDBObjectStore) => void): Promise<void> {
  const done = queue.then(async () => {
    const db = await open();
    try {
      await new Promise<void>((resolve, reject) => {
        const t = db.transaction(stores, "readwrite");
        t.oncomplete = () => resolve();
        t.onerror = t.onabort = () => reject(t.error);
        work((s) => t.objectStore(s));
      });
    } finally { db.close(); }
    const c = new BroadcastChannel(BUSINESS_CHANNEL); c.postMessage(stores.includes("ledger") ? "ledger" : "all"); c.close();
  });
  queue = done.catch(() => undefined);
  return done;
}

export const saveAll = (v: { shoppes?: Shoppe[]; staff?: Helper[]; usual?: Usual[] }) => change(["shoppes", "staff", "usual"], (get) => {
  for (const s of v.shoppes ?? []) get("shoppes").put({ ...s, changedAt: Date.now() });
  for (const h of v.staff ?? []) get("staff").put({ ...h, changedAt: Date.now() });
  for (const u of v.usual ?? []) get("usual").put(u);
});
export const forgetUsual = (item: string) => change(["usual"], (get) => { get("usual").delete(item); });
export const removeHelper = (id: string) => change(["staff"], (get) => { get("staff").delete(id); });
/** A shoppe's records, with what they changed about the shoppe itself. No lines: its records are deleted. */
export const saveLedger = (l: Ledger, s: Shoppe) => change(["ledger", "shoppes"], (get) => { if (l.lines.length) get("ledger").put(l); else get("ledger").delete(l.id); get("shoppes").put({ ...s, changedAt: Date.now() }); });
/** Deletes a shoppe, its records, and the jobs there. Staff who work nowhere else stay on the list. */
export const removeShoppe = (id: string, staff: Helper[]) => change(["shoppes", "staff", "ledger"], (get) => {
  get("shoppes").delete(id);
  get("ledger").delete(id);
  for (const h of staff) if (h.jobs.some((j) => j.shoppe === id)) get("staff").put({ ...h, jobs: h.jobs.filter((j) => j.shoppe !== id) });
});

export interface Everything { shoppes: Shoppe[]; staff: Helper[]; usual: Usual[] }
export async function loadAll(): Promise<Everything> {
  const db = await open();
  try {
    const all = <S extends Store>(s: S) => new Promise<Kept[S][]>((resolve, reject) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => resolve(r.result as Kept[S][]); r.onerror = () => reject(r.error); });
    const [shoppes, staff, usual] = await Promise.all([all("shoppes"), all("staff"), all("usual")]);
    // Saved by an older version, perhaps: anything it didn't have yet starts empty
    return { shoppes: shoppes.filter((s) => TRADES.includes(s.trade)).map((s) => newShoppe({ ...s, size: s.size in SIZES ? s.size : "shoppe" })).sort((a, b) => a.name.localeCompare(b.name)), staff: staff.sort((a, b) => a.pirate.localeCompare(b.pirate)), usual };
  } finally { db.close(); }
}
/** Every shoppe's records. Apart from the rest, because they grow: only the ledger's own pages need them. */
export async function loadLedgers(): Promise<Map<string, Ledger>> {
  const db = await open();
  try { return new Map(await new Promise<[string, Ledger][]>((resolve, reject) => { const r = db.transaction("ledger").objectStore("ledger").getAll(); r.onsuccess = () => resolve((r.result as Ledger[]).map((l) => [l.id, l])); r.onerror = () => reject(r.error); })); }
  finally { db.close(); }
}
/** Who is playing ("<pirate>@<ocean>"); the main window sets it before opening this one. */
export const BUSINESS_WHO = "ivt_business_window";
/** In localStorage while the pirate being followed is in a puzzle: the main window knows it from the game's log. */
export const PUZZLE_NOW = "ivt_in_puzzle";
