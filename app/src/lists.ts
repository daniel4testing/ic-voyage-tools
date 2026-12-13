// Blocklists: your own list (kept on this PC, optionally shared online) and the lists you've joined
// by invitation. Warnings come from every list that's switched on.
import { Blocklist, type BlockEntry } from "./matcher";

export interface ListEntry {
  pirate: string;
  ocean: string;
  reason?: string; // hidden if a shared list's owner chose names only
  addedBy?: string;
  addedAt: number;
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
  owner: string;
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

/** A pirate's name in the game's capitalisation ("yassenn-west" → "Yassenn-West"), or null. */
export function cleanPirate(input: string): string | null {
  const m = input.trim().match(/^([a-z]{1,30})(?:-(east|west))?$/i);
  if (!m) return null;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return m[2] ? `${cap(m[1])}-${cap(m[2])}` : cap(m[1]);
}

const same = (a: { pirate: string; ocean: string }, pirate: string, ocean: string) =>
  a.pirate.toLowerCase() === pirate.toLowerCase() && a.ocean === ocean;

/** Adds a pirate, or updates their reason if they're already there. Returns the new list. */
export function upsert(entries: ListEntry[], e: ListEntry): ListEntry[] {
  const i = entries.findIndex((x) => same(x, e.pirate, e.ocean));
  if (i < 0) return [...entries, e].sort((a, b) => a.pirate.localeCompare(b.pirate));
  const out = [...entries];
  out[i] = { ...out[i], reason: e.reason, pirate: e.pirate };
  return out;
}

export const without = (entries: ListEntry[], pirate: string, ocean: string) => entries.filter((x) => !same(x, pirate, ocean));
export const has = (entries: ListEntry[], pirate: string, ocean: string) => entries.some((x) => same(x, pirate, ocean));

/**
 * Everything to warn about: your list first, then every joined list that's switched on. A pirate on
 * several lists is warned about once, naming all of them (and the first reason given).
 */
export function combine(my: MyList, joined: JoinedList[]): Blocklist {
  const out = new Map<string, BlockEntry>();
  const add = (e: ListEntry, list: string) => {
    const k = `${e.ocean.toLowerCase()}:${e.pirate.toLowerCase()}`;
    const prev = out.get(k);
    if (prev) {
      if (!prev.list?.split(", ").includes(list)) prev.list = `${prev.list}, ${list}`;
      if (!prev.reason && e.reason) prev.reason = e.reason;
      return;
    }
    out.set(k, { pirate: e.pirate, ocean: e.ocean, reason: e.reason ?? "", addedBy: e.addedBy ?? "", addedAt: e.addedAt, expiresAt: null, list });
  };
  for (const e of my.entries) add(e, MY_LIST);
  for (const l of joined) if (l.enabled) for (const e of l.entries) add(e, l.name);
  return new Blocklist([...out.values()]);
}

/** Lists the person can add to: theirs, plus shared lists they own or edit. */
export function editableLists(joined: JoinedList[]): { id: string; name: string }[] {
  return [{ id: "my", name: MY_LIST }, ...joined.filter((l) => l.role !== "member").map((l) => ({ id: l.id, name: l.name }))];
}
