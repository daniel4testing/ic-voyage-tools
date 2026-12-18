-- 1.6.0: moderation for the public release (terms of use).
-- Run once, before uploading the 1.6.0 Worker.

-- Discord accounts blocked from the online features: signing in, shared lists, Discord DMs.
CREATE TABLE IF NOT EXISTS banned_users (
  user_id TEXT PRIMARY KEY,
  name TEXT,                -- their Discord name when banned, to recognise them in the admin page
  reason TEXT,              -- a note for the admin, never shown to anyone else
  banned_at INTEGER NOT NULL
);

-- Reports of shared lists, from members (in the app) or the contact form.
CREATE TABLE IF NOT EXISTS list_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  reporter_name TEXT,
  note TEXT,
  reported_at INTEGER NOT NULL,
  resolved_at INTEGER       -- set when the admin has dealt with it
);
CREATE INDEX IF NOT EXISTS list_reports_open ON list_reports (resolved_at, reported_at);

-- When each person last used the contact form: only to limit how often they can send.
-- No message text is kept. Rows older than a day are deleted as new ones arrive.
CREATE TABLE IF NOT EXISTS contact_sent (
  user_id TEXT NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS contact_sent_user ON contact_sent (user_id, sent_at);
