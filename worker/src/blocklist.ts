import { pirateKey, type Ocean } from "./names";

/** The subset of Cloudflare D1 that this module uses (also easy to fake in tests). */
export interface DbStatement {
  bind(...values: unknown[]): DbStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes?: number; last_row_id?: number } }>;
}
export interface Db {
  prepare(sql: string): DbStatement;
}

export interface Actor {
  id: string;
  name: string;
}

export interface Entry {
  id: number;
  pirate: string;
  pirate_key: string;
  ocean: Ocean;
  reason: string;
  added_by_id: string;
  added_by_name: string;
  created_at: number;
  expires_at: number | null;
  removed_at: number | null;
  removed_by_id: string | null;
  removed_by_name: string | null;
  updated_at: number;
}

const SYSTEM: Actor = { id: "system", name: "expiry" };

export const isActive = (e: Entry, now: number) =>
  e.removed_at === null && (e.expires_at === null || e.expires_at > now);

/** Marks the list as changed (one-row version counter; see migration 0003). */
async function bumpVersion(db: Db) {
  try {
    await db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'blocklist_version'").run();
  } catch {
    // Migration 0003 not applied yet: listVersion falls back to the slower check.
  }
}

async function audit(db: Db, entryId: number, action: string, actor: Actor, now: number, detail: string | null = null) {
  await bumpVersion(db); // every change is audited, so this marks every change
  await db
    .prepare("INSERT INTO blocklist_audit (entry_id, action, actor_id, actor_name, at, detail) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(entryId, action, actor.id, actor.name, now, detail)
    .run();
}

function openEntry(db: Db, key: string, ocean: Ocean) {
  return db
    .prepare("SELECT * FROM blocklist_entries WHERE pirate_key = ? AND ocean = ? AND removed_at IS NULL")
    .bind(key, ocean)
    .first<Entry>();
}

/** An expired entry still holds the "one open entry" slot, so close it before adding or restoring. */
async function closeIfExpired(db: Db, entry: Entry | null, now: number): Promise<Entry | null> {
  if (!entry || isActive(entry, now)) return entry;
  await db
    .prepare("UPDATE blocklist_entries SET removed_at = ?, removed_by_id = ?, removed_by_name = ?, updated_at = ? WHERE id = ?")
    .bind(now, SYSTEM.id, SYSTEM.name, now, entry.id)
    .run();
  await audit(db, entry.id, "expire", SYSTEM, now);
  return null;
}

export type AddResult = { ok: true; entry: Entry } | { ok: false; error: "already_listed"; entry: Entry };

export async function addEntry(
  db: Db,
  input: { pirate: string; ocean: Ocean; reason: string; expiresAt: number | null },
  actor: Actor,
  now: number,
): Promise<AddResult> {
  const key = pirateKey(input.pirate);
  const existing = await closeIfExpired(db, await openEntry(db, key, input.ocean), now);
  if (existing) return { ok: false, error: "already_listed", entry: existing };

  const result = await db
    .prepare(
      `INSERT INTO blocklist_entries
         (pirate, pirate_key, ocean, reason, added_by_id, added_by_name, created_at, expires_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(input.pirate, key, input.ocean, input.reason, actor.id, actor.name, now, input.expiresAt, now)
    .run();
  const id = Number(result.meta.last_row_id);
  await audit(db, id, "add", actor, now);
  const entry = await db.prepare("SELECT * FROM blocklist_entries WHERE id = ?").bind(id).first<Entry>();
  return { ok: true, entry: entry! };
}

export type RemoveResult = { ok: true; entry: Entry } | { ok: false; error: "not_listed" };

export async function removeEntry(db: Db, pirate: string, ocean: Ocean, actor: Actor, now: number): Promise<RemoveResult> {
  const entry = await closeIfExpired(db, await openEntry(db, pirateKey(pirate), ocean), now);
  if (!entry) return { ok: false, error: "not_listed" };
  await db
    .prepare("UPDATE blocklist_entries SET removed_at = ?, removed_by_id = ?, removed_by_name = ?, updated_at = ? WHERE id = ?")
    .bind(now, actor.id, actor.name, now, entry.id)
    .run();
  await audit(db, entry.id, "remove", actor, now);
  return { ok: true, entry: { ...entry, removed_at: now, removed_by_id: actor.id, removed_by_name: actor.name, updated_at: now } };
}

export type RestoreResult =
  | { ok: true; entry: Entry }
  | { ok: false; error: "already_listed"; entry: Entry }
  | { ok: false; error: "nothing_to_restore" }
  | { ok: false; error: "expired"; entry: Entry };

/** Brings back the most recently removed entry for this pirate (removed by a person, not by expiry). */
export async function restoreEntry(db: Db, pirate: string, ocean: Ocean, actor: Actor, now: number): Promise<RestoreResult> {
  const key = pirateKey(pirate);
  const open = await closeIfExpired(db, await openEntry(db, key, ocean), now);
  if (open) return { ok: false, error: "already_listed", entry: open };

  const last = await db
    .prepare(
      `SELECT * FROM blocklist_entries
       WHERE pirate_key = ? AND ocean = ? AND removed_at IS NOT NULL AND removed_by_id != ?
       ORDER BY removed_at DESC, id DESC LIMIT 1`,
    )
    .bind(key, ocean, SYSTEM.id)
    .first<Entry>();
  if (!last) return { ok: false, error: "nothing_to_restore" };
  if (last.expires_at !== null && last.expires_at <= now) return { ok: false, error: "expired", entry: last };

  await db
    .prepare("UPDATE blocklist_entries SET removed_at = NULL, removed_by_id = NULL, removed_by_name = NULL, updated_at = ? WHERE id = ?")
    .bind(now, last.id)
    .run();
  await audit(db, last.id, "restore", actor, now);
  return { ok: true, entry: { ...last, removed_at: null, removed_by_id: null, removed_by_name: null, updated_at: now } };
}

export type ReasonResult = { ok: true; entry: Entry; previous: string } | { ok: false; error: "not_listed" };

/** Changes the reason on an entry that's currently on the list. The old reason stays in the audit log. */
export async function updateReason(
  db: Db, pirate: string, ocean: Ocean, reason: string, actor: Actor, now: number,
): Promise<ReasonResult> {
  const entry = await closeIfExpired(db, await openEntry(db, pirateKey(pirate), ocean), now);
  if (!entry) return { ok: false, error: "not_listed" };
  await db.prepare("UPDATE blocklist_entries SET reason = ?, updated_at = ? WHERE id = ?").bind(reason, now, entry.id).run();
  await audit(db, entry.id, "edit_reason", actor, now, entry.reason);
  return { ok: true, entry: { ...entry, reason, updated_at: now }, previous: entry.reason };
}

/** All entries for a pirate (any ocean unless given), newest first — for /block info. */
export async function history(db: Db, pirate: string, ocean: Ocean | null): Promise<Entry[]> {
  const key = pirateKey(pirate);
  const stmt = ocean
    ? db.prepare("SELECT * FROM blocklist_entries WHERE pirate_key = ? AND ocean = ? ORDER BY created_at DESC, id DESC").bind(key, ocean)
    : db.prepare("SELECT * FROM blocklist_entries WHERE pirate_key = ? ORDER BY created_at DESC, id DESC").bind(key);
  return (await stmt.all<Entry>()).results;
}

/** Everyone currently on the list, alphabetical. */
export async function listActive(db: Db, ocean: Ocean | null, now: number): Promise<Entry[]> {
  const base = `SELECT * FROM blocklist_entries
                WHERE removed_at IS NULL AND (expires_at IS NULL OR expires_at > ?)`;
  const stmt = ocean
    ? db.prepare(`${base} AND ocean = ? ORDER BY ocean, pirate_key`).bind(now, ocean)
    : db.prepare(`${base} ORDER BY ocean, pirate_key`).bind(now);
  return (await stmt.all<Entry>()).results;
}

/** Changes whenever the list does, so the app can tell whether its copy is stale. Reads one row. */
export async function listVersion(db: Db): Promise<string> {
  try {
    const row = await db.prepare("SELECT value FROM meta WHERE key = 'blocklist_version'").first<{ value: number }>();
    if (row) return `v${row.value}`;
  } catch {
    // Migration 0003 not applied yet.
  }
  const row = await db
    .prepare("SELECT COALESCE(MAX(updated_at), 0) AS v, COUNT(*) AS n FROM blocklist_entries")
    .first<{ v: number; n: number }>();
  return `${row?.v ?? 0}-${row?.n ?? 0}`;
}
