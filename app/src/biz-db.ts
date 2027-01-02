// Where shoppes and staff are kept: the app's own database on this PC (IndexedDB), apart from the pillage history.
// Both windows read it; a message tells the other one when something changed.
import { TRADES, SIZES, newShoppe, type Goal, type Helper, type Shoppe } from "./biz-types";
import { withoutScraps, type Ledger } from "./biz-ledger";
import type { Link, Put } from "./biz-share";
import type { Source } from "./biz-tree";

const NAME = "barnacle-business";
export interface Usual extends Source { item: string }
interface Kept { shoppes: Shoppe; staff: Helper; usual: Usual; ledger: Ledger; shared: Link; goals: Goal }
type Store = keyof Kept;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(NAME, 4);
    // 2 added the ledger, 3 the shoppes that are shared, 4 the goals
    r.onupgradeneeded = () => { for (const s of ["shoppes", "staff", "usual", "ledger", "shared", "goals"]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: s === "usual" ? "item" : "id" }); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export const BUSINESS_CHANNEL = "barnacle-business";
let queue: Promise<void> = Promise.resolve();
/** All of it is saved, or none of it. One change after the other. */
function change(stores: Store[], work: (get: (s: Store) => IDBObjectStore) => void, tell = () => true): Promise<void> {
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
    if (!tell()) return;
    const c = new BroadcastChannel(BUSINESS_CHANNEL); c.postMessage(stores.includes("ledger") ? "ledger" : "all"); c.close();
  });
  queue = done.catch(() => undefined);
  return done;
}

export const saveAll = (v: { shoppes?: Shoppe[]; staff?: Helper[]; usual?: Usual[]; goals?: Goal[] }) => change(["shoppes", "staff", "usual", "goals"], (get) => {
  for (const s of v.shoppes ?? []) get("shoppes").put({ ...s, changedAt: Date.now() });
  for (const h of v.staff ?? []) get("staff").put({ ...h, changedAt: Date.now() });
  for (const u of v.usual ?? []) get("usual").put(u);
  for (const g of v.goals ?? []) get("goals").put({ ...g, changedAt: Date.now() });
});
/** Your own prices and ways once counted at every shoppe. A shoppe saved back then starts with a copy of them, and is on its own from there. */
export const separated = (s: Shoppe, usual: Usual[]): Shoppe => (s.own ? s : { ...s, own: Object.fromEntries(usual.map(({ item, ...u }) => [item, u])) });
const separateAll = () => change(["shoppes", "usual"], (get) => {
  const list = get("shoppes").getAll(), usual = get("usual").getAll();
  usual.onsuccess = () => { for (const s of list.result as Shoppe[]) if (!s.own) get("shoppes").put(separated(s, usual.result as Usual[])); };
});
export const forgetUsual = (item: string) => change(["usual"], (get) => { get("usual").delete(item); });
export const removeGoal = (id: string) => change(["goals"], (get) => { get("goals").delete(id); });
export const removeHelper = (id: string) => change(["staff"], (get) => { get("staff").delete(id); });
/** A shoppe's records, with what they changed about the shoppe itself. No lines: its records are deleted. */
export const saveLedger = (l: Ledger, s: Shoppe) => change(["ledger", "shoppes"], (get) => { if (l.lines.length) get("ledger").put(l); else get("ledger").delete(l.id); get("shoppes").put({ ...s, changedAt: Date.now() }); });
/** Deletes a shoppe, its records, the jobs there and its part in the goals. Staff who work nowhere else stay on the list. */
export const removeShoppe = (id: string, staff: Helper[], goals: Goal[]) => change(["shoppes", "staff", "ledger", "shared", "goals"], (get) => {
  for (const g of goals) { const left = g.shoppes.filter((x) => x !== id); if (left.length) get("goals").put({ ...g, shoppes: left }); else get("goals").delete(g.id); }
  get("shoppes").delete(id);
  get("shared").delete(id);
  get("ledger").delete(id);
  for (const h of staff) if (h.jobs.some((j) => j.shoppe === id)) get("staff").put({ ...h, jobs: h.jobs.filter((j) => j.shoppe !== id) });
});

/** What this PC knows about each shoppe it shares, by the shoppe's id. */
export async function loadLinks(): Promise<Map<string, Link>> {
  const db = await open();
  try { return new Map(await new Promise<[string, Link][]>((resolve, reject) => { const r = db.transaction("shared").objectStore("shared").getAll(); r.onsuccess = () => resolve((r.result as Link[]).map((l) => [l.id, l])); r.onerror = () => reject(r.error); })); }
  finally { db.close(); }
}
export const saveLink = (l: Link) => change(["shared"], (get) => { get("shared").put(l); });
export const removeLink = (id: string) => change(["shared"], (get) => { get("shared").delete(id); });
/** Reads a shoppe with everything around it and saves what `work` makes of it, with nothing in between: a change made
 *  meanwhile in a window can't get lost. */
export async function within(id: string, work: (now: { shoppe: Shoppe | null; staff: Helper[]; usual: Usual[]; goals: Goal[]; ledger: Ledger | undefined; link: Link | undefined }) => { put?: Put; ledger?: Ledger; link?: Link }): Promise<void> {
  let failed: unknown = null, touched = false;
  const all: Store[] = ["shoppes", "staff", "usual", "ledger", "shared", "goals"];
  await change(all, (get) => {
    const got: IDBRequest[] = [get("shoppes").get(id), get("staff").getAll(), get("usual").getAll(), get("ledger").get(id), get("shared").get(id), get("goals").getAll()];
    let left = got.length;
    for (const r of got) r.onsuccess = () => {
      if (--left) return;
      try {
        const [shoppe, staff, usual, ledger, link, goals] = got.map((x) => x.result), out = work({ shoppe: shoppe ? newShoppe(separated(shoppe, usual)) : null, staff, usual, goals, ledger: ledger && withoutScraps(ledger), link });
        if (out.put) { get("shoppes").put(out.put.shoppe); for (const h of out.put.staff) get("staff").put({ ...h, changedAt: Date.now() }); for (const g of out.put.goals) get("goals").put(g); for (const g of out.put.noGoals) get("goals").delete(g); touched = true; }
        if (out.ledger) { if (out.ledger.lines.length) get("ledger").put(out.ledger); else get("ledger").delete(id); touched = true; }
        if (out.link) { get("shared").put(out.link); touched = true; }
      } catch (e) { failed = e; got[0].transaction!.abort(); }
    };
  }, () => touched).catch((e) => { throw failed ?? e; });
}

export interface Everything { shoppes: Shoppe[]; staff: Helper[]; usual: Usual[]; goals: Goal[] }
export async function loadAll(): Promise<Everything> {
  let got = await readAll();
  if (got.shoppes.some((s) => !s.own)) { await separateAll(); got = await readAll(); }
  return got;
}
async function readAll(): Promise<Everything> {
  const db = await open();
  try {
    const all = <S extends Store>(s: S) => new Promise<Kept[S][]>((resolve, reject) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => resolve(r.result as Kept[S][]); r.onerror = () => reject(r.error); });
    const [shoppes, staff, usual, goals] = await Promise.all([all("shoppes"), all("staff"), all("usual"), all("goals")]);
    // Saved by an older version, perhaps: anything it didn't have yet starts empty
    return { shoppes: shoppes.filter((s) => TRADES.includes(s.trade)).map((s) => newShoppe({ ...s, own: s.own, size: s.size in SIZES ? s.size : "shoppe" })).sort((a, b) => a.name.localeCompare(b.name)), staff: staff.sort((a, b) => a.pirate.localeCompare(b.pirate)), usual, goals: goals.sort((a, b) => (a.by ?? Infinity) - (b.by ?? Infinity) || a.name.localeCompare(b.name)) };
  } finally { db.close(); }
}
/** Every shoppe's records. Apart from the rest, because they grow: only the ledger's own pages need them. */
export async function loadLedgers(): Promise<Map<string, Ledger>> {
  const db = await open();
  try { return new Map(await new Promise<[string, Ledger][]>((resolve, reject) => { const r = db.transaction("ledger").objectStore("ledger").getAll(); r.onsuccess = () => resolve((r.result as Ledger[]).map((l) => [l.id, withoutScraps(l)])); r.onerror = () => reject(r.error); })); }
  finally { db.close(); }
}
/** Who is playing ("<pirate>@<ocean>"); the main window sets it before opening this one. */
export const BUSINESS_WHO = "ivt_business_window";
/** Which shoppes the list "Set up this shoppe" was put away for. */
export const BUSINESS_SETUP = "ivt_business_setup";
/** The side of the game the shoppe window takes while it watches: the one this window isn't on. The main window sets it. */
export const BUSINESS_SIDE = "ivt_business_side";
/** "off": Barney doesn't point at things in the game while it's watched. */
export const BUSINESS_TIPS = "ivt_business_tips";
/** When each thing was last copied in the game, per shoppe, so he only asks for what's old. */
export const BUSINESS_COPIED = "ivt_business_copied";
/** What's written on the game's tabs and buttons, by how each one looks: it's read once, and known at once after that. */
export const BUSINESS_LABELS = "ivt_business_labels";
/** What Barney's pop-up over the game says right now, for its window (tip.html). */
export const BUSINESS_TIP = "ivt_business_tip";
/** In localStorage while the pirate being followed is in a puzzle: the main window knows it from the game's log. */
export const PUZZLE_NOW = "ivt_in_puzzle";
/** Where the main window wants Barnacle for Business to open: on a page, or watching the game. Used once, and only right away. */
export const BUSINESS_GO = "ivt_business_go";
export interface BusinessGo { page: "shoppes" | "goals" | "ledger" | null; watch: boolean; at: number; /** An invite that was opened from its page on barnacle.here. */ invite?: string }
