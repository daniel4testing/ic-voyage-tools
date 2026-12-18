-- 1.6.0: short hand-off codes. A pillage handed to another officer, kept for 24 hours, then deleted.
CREATE TABLE IF NOT EXISTS handoffs (
  id TEXT PRIMARY KEY,         -- the short code, without its BRN- prefix and dashes
  owner TEXT NOT NULL,         -- Discord ID of the officer who made it (for the hourly limit)
  data TEXT NOT NULL,          -- the app's long hand-off code, unread by the Worker
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS handoffs_owner ON handoffs (owner, created_at);
CREATE INDEX IF NOT EXISTS handoffs_created ON handoffs (created_at);
