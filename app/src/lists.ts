// Blocklists: your own list (kept on this PC, optionally shared online) and the lists you've joined
// by invitation. Warnings come from every list that's switched on.
import { Blocklist, type BlockEntry } from "./matcher";

export interface ListEntry {
  pirate: string;
  ocean: string;
  reason?: string; // hidden if a shared list's owner chose names only
  addedBy?: string; // before 1.5.1: a Discord name. Never shown any more.
  by?: string; // the pirate who added them (shown in warnings as "listed by")
  addedAt: number;
  expiresAt?: number | null; // ms; a temporary entry stops warning at this time. null/missing: until removed
}

export const DAY_MS = 86_400_000;
export const MAX_DAYS = 365;

/** Whether a temporary entry has ended. */
export const ended = (e: { expiresAt?: number | null }, now = Date.now()) => e.expiresAt != null && e.expiresAt <= now;

/** Days between two times by the calendar on this PC (0: the same day, 1: the next day). */
const calendarDays = (from: number, to: number) => {
  const a = new Date(from); const b = new Date(to);
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY_MS);
};

/** "until 23:45 today", "until 23:45 tomorrow" or "until Sat 20 Dec" for a temporary entry, or ""
 *  for one that lasts until removed. Goes by the calendar, not by hours left: a 1-day entry added
 *  late in the evening ends tomorrow, though it has less than 24 hours to go (1.6.0 fix). */
export function untilText(expiresAt: number | null | undefined, now = Date.now()): string {
  if (expiresAt == null) return "";
  if (expiresAt - now <= 0) return "ended";
  const time = new Date(expiresAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const days = calendarDays(now, expiresAt);
  if (days === 0) return `until ${time} today`;
  if (days === 1) return `until ${time} tomorrow`;
  return `until ${new Date(expiresAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`;
}

/** Your own list. When shared, `sharedId` is its online copy, which is then the one that counts. */
export interface MyList {
  name: string;
  entries: ListEntry[];
  sharedId: string | null;
  etag?: string | null; // of the online copy, when shared
  showReasons?: boolean; // when shared: whether members see the reasons
}

/** A list you've joined (or another list you own, such as the flag's old list). */
export interface JoinedList {
  id: string;
  name: string;
  owner: string | null; // the owner's pirate name (null for a list made before 1.5.1, until their app fills it in)
  role: "owner" | "editor" | "member";
  showReasons: boolean;
  enabled: boolean;
  entries: ListEntry[];
  etag: string | null;
  invite?: string;
  members?: number;
}

export const MY_LIST = "My list";
export const DEFAULT_MY_LIST: MyList = { name: MY_LIST, entries: [], sharedId: null };
export const OCEANS = ["Cerulean", "Emerald", "Meridian", "Obsidian"] as const;

/** A pirate's name in the game's capitalisation ("yawnkeel-west" → "Yawnkeel-West"), or null. */
export function cleanPirate(input: string): string | null {
  const m = input.trim().match(/^([a-z]{1,30})(?:-(east|west))?$/i);
  if (!m) return null;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return m[2] ? `${cap(m[1])}-${cap(m[2])}` : cap(m[1]);
}

const same = (a: { pirate: string; ocean: string }, pirate: string, ocean: string) =>
  a.pirate.toLowerCase() === pirate.toLowerCase() && a.ocean === ocean;

/**
 * Adds a pirate, or updates their reason if they're already there. Returns the new list.
 * `expiresAt` in `e` sets how long it lasts (null: until removed); left out, an existing entry keeps its end.
 * Whoever added them first stays as "by".
 */
export function upsert(entries: ListEntry[], e: ListEntry): ListEntry[] {
  const i = entries.findIndex((x) => same(x, e.pirate, e.ocean));
  if (i < 0) return [...entries, e].sort((a, b) => a.pirate.localeCompare(b.pirate));
  const out = [...entries];
  out[i] = { ...out[i], reason: e.reason, pirate: e.pirate, ...("expiresAt" in e ? { expiresAt: e.expiresAt ?? null } : {}), by: out[i].by ?? e.by };
  return out;
}

/** Those that aren't on a list yet. The ones already there keep their own reason and end date. */
export const notListed = <T extends { pirate: string; ocean: string }>(wanted: T[], entries: ListEntry[]): T[] => {
  const key = (e: { pirate: string; ocean: string }) => `${e.ocean}:${e.pirate.toLowerCase()}`;
  const there = new Set(entries.map(key));
  return wanted.filter((e) => !there.has(key(e)));
};

/** The list without temporary entries that have ended. */
export const withoutEnded = (entries: ListEntry[], now = Date.now()) => entries.filter((e) => !ended(e, now));

export const without = (entries: ListEntry[], pirate: string, ocean: string) => entries.filter((x) => !same(x, pirate, ocean));
export const has = (entries: ListEntry[], pirate: string, ocean: string) => entries.some((x) => same(x, pirate, ocean));

/**
 * Everything to warn about: your list first, then every joined list that's switched on. A pirate on
 * several lists is warned about once, naming all of them (and the first reason given).
 */
export function combine(my: MyList, joined: JoinedList[], now = Date.now()): Blocklist {
  const out = new Map<string, BlockEntry>();
  const secs = (ms: number | null | undefined) => (ms == null ? null : Math.floor(ms / 1000));
  const add = (e: ListEntry, list: string) => {
    if (ended(e, now)) return;
    const k = `${e.ocean.toLowerCase()}:${e.pirate.toLowerCase()}`;
    const prev = out.get(k);
    if (prev) {
      if (!prev.list?.split(", ").includes(list)) prev.list = `${prev.list}, ${list}`;
      if (!prev.reason && e.reason) prev.reason = e.reason;
      if (!prev.addedBy && e.by) prev.addedBy = e.by;
      // On several lists: warned until the longest one ends (a permanent one wins)
      const end = secs(e.expiresAt);
      prev.expiresAt = prev.expiresAt === null || end === null ? null : Math.max(prev.expiresAt, end);
      return;
    }
    // "listed by" is always a pirate name: entries from before 1.5.1 only had a Discord name, so none is shown
    out.set(k, { pirate: e.pirate, ocean: e.ocean, reason: e.reason ?? "", addedBy: e.by ?? "", addedAt: e.addedAt, expiresAt: secs(e.expiresAt), list });
  };
  for (const e of my.entries) add(e, MY_LIST);
  for (const l of joined) if (l.enabled) for (const e of l.entries) add(e, l.name);
  return new Blocklist([...out.values()]);
}

/** Lists the person can add to: theirs, plus shared lists they own or edit. */
export function editableLists(joined: JoinedList[]): { id: string; name: string }[] {
  return [{ id: "my", name: MY_LIST }, ...joined.filter((l) => l.role !== "member").map((l) => ({ id: l.id, name: l.name }))];
}
