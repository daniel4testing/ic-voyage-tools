import type { WarningEvent } from "./logparse";

export interface BlockEntry {
  pirate: string;
  ocean: string;
  reason: string;
  addedBy: string;
  addedAt: number;
  expiresAt: number | null;
  list?: string; // which list(s) it's on, e.g. "My list" or "My list, IC blocklist"
}

export type PlankState = "sending" | "sent" | "done" | "skipped" | "failed";

export interface Alert {
  id: number;
  kind: WarningEvent["kind"];
  pirate: string;
  ocean: string;
  reason: string;
  addedBy: string;
  list?: string; // which list(s) flagged them
  time: string; // game time from the log line
  at: number; // when the app saw it (ms)
  plank?: { state: PlankState; note: string; at: number };
}

const key = (ocean: string, pirate: string) => `${ocean.toLowerCase()}:${pirate.toLowerCase()}`;

/** Fast lookups by ocean and pirate, ignoring entries that have expired. */
export class Blocklist {
  private byKey = new Map<string, BlockEntry>();

  constructor(entries: BlockEntry[] = []) {
    for (const e of entries) this.byKey.set(key(e.ocean, e.pirate), e);
  }

  get size() {
    return this.byKey.size;
  }

  countForOcean(ocean: string | null, nowSec = Date.now() / 1000) {
    let n = 0;
    for (const e of this.byKey.values()) if ((!ocean || e.ocean === ocean) && (e.expiresAt === null || e.expiresAt > nowSec)) n++;
    return n;
  }

  find(ocean: string, pirate: string, nowSec = Date.now() / 1000): BlockEntry | null {
    const e = this.byKey.get(key(ocean, pirate));
    if (!e || (e.expiresAt !== null && e.expiresAt <= nowSec)) return null;
    return e;
  }
}

/**
 * Decides whether a log event should raise a warning. The same pirate and event kind only
 * warns once every two minutes, so people hopping on and off don't spam the officer.
 */
export class AlertMaker {
  private lastSeen = new Map<string, number>();
  private nextId = 1;
  constructor(private repeatAfterMs = 2 * 60_000) {}

  /**
   * Someone left the ship or was planked: their next boarding must warn again, even within two
   * minutes (a planked pirate coming straight back is exactly what the warning is for).
   */
  forget(pirate: string) {
    const p = pirate.toLowerCase();
    for (const key of [...this.lastSeen.keys()]) if (key.startsWith("boarded:") && key.endsWith(`:${p}`)) this.lastSeen.delete(key);
  }

  check(event: WarningEvent, list: Blocklist, ocean: string | null, self: string | null, now = Date.now()): Alert | null {
    if (!ocean) return null;
    if (self && event.pirate.toLowerCase() === self.toLowerCase()) return null;
    const entry = list.find(ocean, event.pirate, now / 1000);
    if (!entry) return null;
    const dedupe = `${event.kind}:${key(ocean, event.pirate)}`;
    const last = this.lastSeen.get(dedupe);
    if (last !== undefined && now - last < this.repeatAfterMs) return null;
    this.lastSeen.set(dedupe, now);
    return {
      id: this.nextId++,
      kind: event.kind,
      pirate: entry.pirate,
      ocean: entry.ocean,
      reason: entry.reason,
      addedBy: entry.addedBy,
      list: entry.list,
      time: event.time,
      at: now,
    };
  }
}

/**
 * Old warnings close by themselves: 1 minute after the game confirms the plank, or after the time
 * chosen in Settings. A plank still being typed or waiting for the game's answer keeps its warning.
 */
export function alertExpired(a: Alert, now: number, clearMinutes: number): boolean {
  if (a.plank?.state === "done") return now - a.plank.at >= 60_000;
  if (a.plank?.state === "sending" || a.plank?.state === "sent") return false;
  return clearMinutes > 0 && now - a.at >= clearMinutes * 60_000;
}
/** Splits streamed text into whole lines. */
export function splitLines(text: string): string[] {
  return text.split("\n").map((l) => l.replace(/\r$/, "")).filter((l) => l.length > 0);
}
