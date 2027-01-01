// How long data is kept (docs/PRIVACY.md, "How long we keep it"). No timer does it: the
// cleanup runs inside ordinary requests, at most once a day, and never makes a request fail.
//   shared lists nobody has used for over 2 years: deleted, with everything in them
//   pirate pages not changed for over 2 years: deleted
//   issues of the Barnacle Bugle: deleted 30 days after they were made, or a year for an ocean or special edition
//   phone notifications: deleted 180 days after the app last sent the dates
//   reminders for 2.0: deleted when they're sent, or after a year
//   daily totals of the page to try Barnacle: deleted after 400 days
//   reports: deleted 90 days after they're dealt with
// (Hand-off codes go after 24 hours and contact-form limits after a day, in their own files.)

import type { Db } from "./db";
import { cleanBugles } from "./bugle";
import { cleanShoppes } from "./shared-shoppes";
import { cleanPhones } from "./phone";
import { cleanTry } from "./try-count";
import { cleanReminders } from "./remind";
import { APP_TOKEN_TTL } from "./session";

const DAY_S = 86_400;
export const RETENTION = { idleListDays: 730, idlePageDays: 730, resolvedReportDays: 90 } as const;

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

  // 2.0: pirate pages nobody has changed or switched on for over 2 years, and phrases that have run out (seconds)
  await db.batch([
    db.prepare("DELETE FROM pirate_page_claims WHERE key IN (SELECT key FROM pirate_pages WHERE updated_at < ?)").bind(now - RETENTION.idlePageDays * DAY_S),
    db.prepare("DELETE FROM pirate_pages WHERE updated_at < ?").bind(now - RETENTION.idlePageDays * DAY_S),
    db.prepare("DELETE FROM pirate_page_phrases WHERE expires_at < ?").bind(now),
    ...cleanPhones(db, now), ...cleanShoppes(db, now), cleanReminders(db, now), cleanBugles(db, now), cleanTry(db, now),
  ]).catch(() => {}); // the tables aren't there yet (migrations 0013 to 0020, not all run)

  // Reports: 90 days after the maintainer dealt with them (seconds). "Sign out everywhere": after 30 days the sign-ins it
  // ended have run out anyway. Together in one trip to the database
  const reports = () => db.prepare("DELETE FROM list_reports WHERE resolved_at IS NOT NULL AND resolved_at < ?").bind(now - RETENTION.resolvedReportDays * DAY_S);
  await db.batch([reports(), db.prepare("DELETE FROM sign_outs WHERE signed_out_at < ?").bind(now - APP_TOKEN_TTL)])
    .catch(() => reports().run()); // sign_outs isn't there yet (migration 0012 not run)
}
