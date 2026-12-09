-- Allow reason edits in the audit log and keep the old reason in "detail".
CREATE TABLE blocklist_audit_new (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id   INTEGER NOT NULL REFERENCES blocklist_entries (id),
  action     TEXT    NOT NULL CHECK (action IN ('add', 'remove', 'restore', 'expire', 'edit_reason')),
  actor_id   TEXT    NOT NULL,
  actor_name TEXT    NOT NULL,
  at         INTEGER NOT NULL,
  detail     TEXT
);
INSERT INTO blocklist_audit_new (id, entry_id, action, actor_id, actor_name, at)
  SELECT id, entry_id, action, actor_id, actor_name, at FROM blocklist_audit;
DROP TABLE blocklist_audit;
ALTER TABLE blocklist_audit_new RENAME TO blocklist_audit;
CREATE INDEX ix_blocklist_audit_entry ON blocklist_audit (entry_id);
