-- Shared blocklists: each player's own list lives in their app; one they choose to share is kept
-- here, with its entries and the people who joined it by invitation. Lists are never browsable:
-- only someone with the invitation link can join one.
CREATE TABLE IF NOT EXISTS shared_lists (
  id           TEXT PRIMARY KEY,           -- random
  owner        TEXT NOT NULL,              -- Discord user ID
  owner_name   TEXT NOT NULL,
  name         TEXT NOT NULL,
  invite       TEXT NOT NULL UNIQUE,       -- random; the invitation link's secret
  show_reasons INTEGER NOT NULL DEFAULT 1, -- 0: members see names only
  version      INTEGER NOT NULL,           -- changes whenever the list does
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shared_lists_by_owner ON shared_lists (owner);

CREATE TABLE IF NOT EXISTS shared_list_entries (
  list_id       TEXT NOT NULL,
  pirate        TEXT NOT NULL,
  pirate_key    TEXT NOT NULL,
  ocean         TEXT NOT NULL,
  reason        TEXT NOT NULL,
  added_by_name TEXT NOT NULL,
  added_at      INTEGER NOT NULL,
  PRIMARY KEY (list_id, pirate_key, ocean)
);

CREATE TABLE IF NOT EXISTS shared_list_members (
  list_id   TEXT NOT NULL,
  user_id   TEXT NOT NULL,
  name      TEXT NOT NULL,
  role      TEXT NOT NULL,                 -- 'editor' or 'member'
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (list_id, user_id)
);
CREATE INDEX IF NOT EXISTS shared_list_members_by_user ON shared_list_members (user_id);
