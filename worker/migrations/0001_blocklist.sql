
CREATE TABLE blocklist_entries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pirate          TEXT    NOT NULL,
  pirate_key      TEXT    NOT NULL,
  ocean           TEXT    NOT NULL,
  reason          TEXT    NOT NULL,
  added_by_id     TEXT    NOT NULL,
  added_by_name   TEXT    NOT NULL,
  created_at      INTEGER NOT NULL,
  expires_at      INTEGER,
  removed_at      INTEGER,
  removed_by_id   TEXT,
  removed_by_name TEXT,
  updated_at      INTEGER NOT NULL
);


CREATE UNIQUE INDEX ux_blocklist_open ON blocklist_entries (pirate_key, ocean) WHERE removed_at IS NULL;
CREATE INDEX ix_blocklist_updated ON blocklist_entries (updated_at);

CREATE TABLE blocklist_audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id   INTEGER NOT NULL REFERENCES blocklist_entries (id),
  action     TEXT    NOT NULL CHECK (action IN ('add', 'remove', 'restore', 'expire')),
  actor_id   TEXT    NOT NULL,
  actor_name TEXT    NOT NULL,
  at         INTEGER NOT NULL
);

CREATE INDEX ix_blocklist_audit_entry ON blocklist_audit (entry_id);
