-- 1.5.6 (security audit M1): people an owner removed from a shared list can't rejoin with the same invite link.
-- The owner can let them back in from the members list. Run once, before uploading the 1.5.6 Worker.
CREATE TABLE IF NOT EXISTS shared_list_removed (
  list_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  pirate TEXT,              -- their pirate name when removed, so the owner can recognise them
  removed_at INTEGER NOT NULL,
  PRIMARY KEY (list_id, user_id)
);
