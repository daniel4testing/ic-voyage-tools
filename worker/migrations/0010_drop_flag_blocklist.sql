-- 1.6.0: the old flag blocklist is retired. Its pirates were copied into a shared list (Dec 13, plus the
-- last two on Dec 17), blocklists live in the app, and the /block command is gone. Apply after the Worker that no longer reads these tables is live.
DROP TABLE IF EXISTS blocklist_audit;
DROP TABLE IF EXISTS blocklist_entries;
DELETE FROM meta WHERE key IN ('blocklist_version', 'legacy_list');
