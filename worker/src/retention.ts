// How long data is kept (docs/PRIVACY.md, "How long we keep it"). There's no scheduled job: the
// cleanup runs inside ordinary requests, at most once a day, and never makes a request fail.
//   shared lists nobody has used for over 2 years: deleted, with everything in them
//   flag blocklist: removed or ended entries and change history older than 12 months: deleted
//   reports: deleted 90 days after they're dealt with
// (Hand-off codes go after 24 hours and contact-form limits after a day, in their own files.)

import type { Db } from "./blocklist";

const DAY_S = 86_400;
export const RETENTION = { idleListDays: 730, flagHistoryDays: 365, resolvedReportDays: 90 } as const;

let lastLook = 0; // per Worker instance, so the database is asked at most once an hour

/** Runs the cleanup if it hasn't run in the last day. `now` is in seconds. */
export async function cleanupIfDue(db: Db, now: number): Promise<void> {
  if (now - lastLook < 3600) return;
  lastLook = now;
  try {
    const row = await db.prepare("SELECT value FROM meta WHERE key = 'cleanup_at'").first<{ value: number }>();
    if (row && now - row.value < DAY_S) return;
    await db.prepare("INSERT INTO meta (key, value) VALUES ('cleanup_at', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(now).run();
    await cleanup(db, now);
  } catch (err) {
    console.warn("Cleanup didn't finish:", err instanceof Error ? err.message : err);
  }
}

export async function cleanup(db: Db, now: number): Promise<void> {
  // Shared lists: no new entries, removals or use for over 2 years (ms in these tables)
  const idleSince = (now - RETENTION.idleListDays * DAY_S) * 1000;
  const idle = (await db.prepare("SELECT id FROM shared_lists WHERE COALESCE(last_used, version, created_at) < ?").bind(idleSince).all<{ id: string }>()).results;
  for (const { id } of idle) {
    for (const t of ["shared_list_entries", "shared_list_members", "shared_list_removed", "list_reports"]) {
      await db.prepare(`DELETE FROM ${t} WHERE list_id = ?`).bind(id).run();
    }
    await db.prepare("DELETE FROM shared_lists WHERE id = ?").bind(id).run();
  }

  // Flag blocklist: entries removed or ended over 12 months ago go with their history; older history of the rest goes too
  const flagCutoff = now - RETENTION.flagHistoryDays * DAY_S;
  const old = "(removed_at IS NOT NULL AND removed_at < ?) OR (removed_at IS NULL AND expires_at IS NOT NULL AND expires_at < ?)";
  await db.prepare(`DELETE FROM blocklist_audit WHERE entry_id IN (SELECT id FROM blocklist_entries WHERE ${old})`).bind(flagCutoff, flagCutoff).run();
  await db.prepare(`DELETE FROM blocklist_entries WHERE ${old}`).bind(flagCutoff, flagCutoff).run();
  await db.prepare("DELETE FROM blocklist_audit WHERE at < ?").bind(flagCutoff).run();

  // Reports: 90 days after the maintainer dealt with them (seconds)
  await db.prepare("DELETE FROM list_reports WHERE resolved_at IS NOT NULL AND resolved_at < ?").bind(now - RETENTION.resolvedReportDays * DAY_S).run();
}
