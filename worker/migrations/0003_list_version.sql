-- One row that changes whenever the blocklist does, so "has anything changed?" reads one row
-- instead of the whole list.
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT OR IGNORE INTO meta (key, value)
  SELECT 'blocklist_version', COALESCE(MAX(updated_at), 0) FROM blocklist_entries;
