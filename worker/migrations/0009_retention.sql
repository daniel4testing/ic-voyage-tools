-- 1.6.0: how long data is kept (docs/PRIVACY.md). A shared list remembers when it was last used
-- (opened, synced, changed or joined; updated at most once a day), so a list nobody has used for
-- over 2 years can be deleted. Times are ms, like the rest of the shared lists.
ALTER TABLE shared_lists ADD COLUMN last_used INTEGER;
UPDATE shared_lists SET last_used = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE last_used IS NULL;
CREATE INDEX IF NOT EXISTS shared_lists_last_used ON shared_lists (last_used);
