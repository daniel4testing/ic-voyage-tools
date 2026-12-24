-- 1.7: the Barneys on players' Discord profiles, managed on the admin page (src/barneys.ts).
-- Nothing about players is kept here.

-- Barneys uploaded on the admin page (the built-in ones are files on the site). The GIF is kept as base64.
CREATE TABLE IF NOT EXISTS barney_art (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  gif TEXT NOT NULL,
  added_at INTEGER NOT NULL
);

-- Which Barney shows on which days. Days are "YYYY-MM-DD", or "MM-DD" when it comes back every year.
CREATE TABLE IF NOT EXISTS barney_schedule (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barney TEXT NOT NULL,
  slot TEXT NOT NULL,          -- "usual" or "blockade"
  from_day TEXT NOT NULL,
  to_day TEXT NOT NULL,        -- included
  yearly INTEGER NOT NULL DEFAULT 0
);
INSERT INTO barney_schedule (barney, slot, from_day, to_day, yearly) VALUES ('santa', 'usual', '12-15', '01-06', 1);

-- A Barney shown right now whatever the schedule says: to beta versions ("beta") or to everyone ("all").
CREATE TABLE IF NOT EXISTS barney_now (
  channel TEXT PRIMARY KEY,
  barney TEXT NOT NULL,
  until INTEGER                -- seconds; empty: until it's stopped
);
