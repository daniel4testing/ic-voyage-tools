-- 1.5.1: temporary entries in shared lists, and pirate names for who added each pirate, owners and members.
-- All four columns start empty for what was made before 1.5.1: those entries are permanent and show no "listed by",
-- and lists show no owner or member name until each person opens 1.5.1 with the game running.
-- Run once, before uploading the 1.5.1 files (the new Worker reads these columns).
ALTER TABLE shared_list_entries ADD COLUMN expires_at INTEGER;     -- ms; NULL = until removed
ALTER TABLE shared_list_entries ADD COLUMN added_by_pirate TEXT;   -- pirate name of whoever added it
-- Owners and members by pirate name too (the app fills these in): Discord names are never shown in the app
ALTER TABLE shared_lists ADD COLUMN owner_pirate TEXT;
ALTER TABLE shared_list_members ADD COLUMN pirate TEXT;
