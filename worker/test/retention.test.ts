// 1.6.0: how long data is kept (docs/PRIVACY.md). Idle shared lists after 2 years, flag blocklist history
// after 12 months, dealt-with reports after 90 days; "last used" is noted at most once a day.
import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Db, DbStatement } from "../src/blocklist";
import { joinList, getList } from "../src/lists";
import { cleanup, cleanupIfDue } from "../src/retention";

function fakeD1(): { db: Db; raw: Database.Database } {
  const raw = new Database(":memory:");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) raw.exec(readFileSync(new URL(f, dir), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return { db: { prepare: (sql) => statement(sql) }, raw };
}

const DAY = 86_400;
const NOW = 1_800_000_000; // seconds
const count = (raw: Database.Database, t: string) => (raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;

function addList(raw: Database.Database, id: string, lastUsedDaysAgo: number | null) {
  const t = (NOW - (lastUsedDaysAgo ?? 800) * DAY) * 1000;
  raw.prepare("INSERT INTO shared_lists (id, owner, owner_name, name, invite, show_reasons, version, created_at, last_used) VALUES (?, 'o', 'O', ?, ?, 1, ?, ?, ?)")
    .run(id, id, `inv-${id}`, t, t, lastUsedDaysAgo === null ? null : t);
  raw.prepare("INSERT INTO shared_list_entries (list_id, pirate, pirate_key, ocean, reason, added_by_name, added_at) VALUES (?, 'Bob', 'bob', 'Emerald', 'r', 'O', ?)").run(id, t);
  raw.prepare("INSERT INTO shared_list_members (list_id, user_id, name, role, joined_at) VALUES (?, 'm', 'M', 'member', ?)").run(id, t);
  raw.prepare("INSERT INTO list_reports (list_id, reporter_id, reporter_name, reported_at) VALUES (?, 'r', 'R', ?)").run(id, NOW - DAY);
}

function addFlag(raw: Database.Database, pirate: string, { removedDaysAgo = null as number | null, expiresDaysAgo = null as number | null, createdDaysAgo = 10 } = {}) {
  const at = (d: number | null) => (d === null ? null : NOW - d * DAY);
  const r = raw.prepare(`INSERT INTO blocklist_entries (pirate, pirate_key, ocean, reason, added_by_id, added_by_name, created_at, expires_at, removed_at, removed_by_id, removed_by_name, updated_at)
    VALUES (?, ?, 'Emerald', 'r', 'a', 'A', ?, ?, ?, ?, ?, ?)`).run(pirate, pirate.toLowerCase(), at(createdDaysAgo), at(expiresDaysAgo), at(removedDaysAgo),
    removedDaysAgo === null ? null : "a", removedDaysAgo === null ? null : "A", NOW);
  const id = Number(r.lastInsertRowid);
  raw.prepare("INSERT INTO blocklist_audit (entry_id, action, actor_id, actor_name, at) VALUES (?, 'add', 'a', 'A', ?)").run(id, at(createdDaysAgo));
  if (removedDaysAgo !== null) raw.prepare("INSERT INTO blocklist_audit (entry_id, action, actor_id, actor_name, at) VALUES (?, 'remove', 'a', 'A', ?)").run(id, at(removedDaysAgo));
  return id;
}

describe("retention", () => {
  it("deletes shared lists unused for over 2 years, with everything in them, and keeps the rest", async () => {
    const { db, raw } = fakeD1();
    addList(raw, "idle", 731);
    addList(raw, "used", 729);
    addList(raw, "old-no-date", null); // made long ago, never noted as used: its last change counts
    await cleanup(db, NOW);
    expect(raw.prepare("SELECT id FROM shared_lists").all()).toEqual([{ id: "used" }]);
    for (const t of ["shared_list_entries", "shared_list_members", "list_reports"]) expect(count(raw, t)).toBe(1);
  });

  it("flag blocklist: removed or ended entries go with their history after 12 months; active ones stay", async () => {
    const { db, raw } = fakeD1();
    addFlag(raw, "Gone", { removedDaysAgo: 400, createdDaysAgo: 500 });
    addFlag(raw, "Ended", { expiresDaysAgo: 370, createdDaysAgo: 400 });
    const recent = addFlag(raw, "Recent", { removedDaysAgo: 30, createdDaysAgo: 40 });
    const active = addFlag(raw, "Active", { createdDaysAgo: 600 });
    await cleanup(db, NOW);
    expect(raw.prepare("SELECT pirate FROM blocklist_entries ORDER BY pirate").all()).toEqual([{ pirate: "Active" }, { pirate: "Recent" }]);
    // the active entry's 600-day-old "add" is history too; the recent removal's history stays
    expect(raw.prepare("SELECT entry_id, action FROM blocklist_audit ORDER BY id").all()).toEqual([
      { entry_id: recent, action: "add" }, { entry_id: recent, action: "remove" },
    ]);
    expect(active).toBeGreaterThan(0);
  });

  it("deletes reports 90 days after they're dealt with; open ones stay", async () => {
    const { db, raw } = fakeD1();
    const add = (resolvedDaysAgo: number | null) => raw.prepare("INSERT INTO list_reports (list_id, reporter_id, reporter_name, reported_at, resolved_at) VALUES ('x', 'r', 'R', ?, ?)")
      .run(NOW - 200 * DAY, resolvedDaysAgo === null ? null : NOW - resolvedDaysAgo * DAY);
    add(null); add(91); add(89);
    await cleanup(db, NOW);
    expect(raw.prepare("SELECT resolved_at FROM list_reports ORDER BY id").all()).toEqual([{ resolved_at: null }, { resolved_at: NOW - 89 * DAY }]);
  });

  it("runs at most once a day", async () => {
    const { db, raw } = fakeD1();
    await cleanupIfDue(db, NOW);
    addList(raw, "idle", 731);
    await cleanupIfDue(db, NOW + 7200); // two hours later: not due
    expect(count(raw, "shared_lists")).toBe(1);
    await cleanupIfDue(db, NOW + DAY + 1);
    expect(count(raw, "shared_lists")).toBe(0);
  });

  it("opening or joining a list notes it as used, at most once a day", async () => {
    const { db, raw } = fakeD1();
    addList(raw, "l", 300);
    const lastUsed = () => (raw.prepare("SELECT last_used FROM shared_lists").get() as { last_used: number }).last_used;
    await getList(db, { id: "o", name: "O" }, "l");
    const first = lastUsed();
    expect(first).toBeGreaterThan(Date.now() - 5000);
    raw.prepare("UPDATE shared_lists SET last_used = ?").run(first - 3_600_000); // an hour ago
    await joinList(db, { id: "n", name: "N" }, "inv-l", Date.now());
    expect(lastUsed()).toBe(first - 3_600_000); // already noted today
  });
});
