-- 1.8: "Remind me" on the Shoppes coming soon screen. One Discord DM when 2.0 is out, then the row is deleted (src/remind.ts).
CREATE TABLE IF NOT EXISTS reminders (
  user_id TEXT PRIMARY KEY,   -- Discord ID
  asked_at INTEGER NOT NULL   -- seconds
);
CREATE INDEX IF NOT EXISTS reminders_asked ON reminders (asked_at);
-- The admin's "2.0 is out" is the row 'remind_go' in meta (its time), so nothing is sent before it's there.
