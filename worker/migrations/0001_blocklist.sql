-- Blocklist entries. A pirate is "active" on the list when removed_at IS NULL
-- and expires_at is NULL or in the future. Times are Unix seconds.
CREATE TABLE blocklist_entries (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pirate          TEXT    NOT NULL,              -- display form, e.g. "Yawnkeel-West"
  pirate_key      TEXT    NOT NULL,              -- lowercase form used for matching
  ocean           TEXT    NOT NULL,
  reason          TEXT    NOT NULL,
  added_by_id     TEXT    NOT NULL,              -- Discord user id
  added_by_name   TEXT    NOT NULL,
  created_at      INTEGER NOT NULL,
  expires_at      INTEGER,
  removed_at      INTEGER,
  removed_by_id   TEXT,
  removed_by_name TEXT,
  updated_at      INTEGER NOT NULL
);

-- Only one non-removed entry per pirate and ocean.
CREATE UNIQUE INDEX ux_blocklist_open ON blocklist_entries (pirate_key, ocean) WHERE removed_at IS NULL;
CREATE INDEX ix_blocklist_updated ON blocklist_entries (updated_at);

-- Every change, so nothing is lost when someone removes a name.
CREATE TABLE blocklist_audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id   INTEGER NOT NULL REFERENCES blocklist_entries (id),
  action     TEXT    NOT NULL CHECK (action IN ('add', 'remove', 'restore', 'expire')),
  actor_id   TEXT    NOT NULL,
  actor_name TEXT    NOT NULL,
  at         INTEGER NOT NULL
);
CREATE INDEX ix_blocklist_audit_entry ON blocklist_audit (entry_id);
