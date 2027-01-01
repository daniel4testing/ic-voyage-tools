-- 1.8: how many people try Barnacle in their browser (barnacle.here/try), as one number a day for each thing counted
-- (src/try-count.ts). Only totals: nothing about who, where from, or what they did next. Deleted after 400 days.
CREATE TABLE IF NOT EXISTS try_days (
  day TEXT NOT NULL,             -- UTC, 2026-12-29
  what TEXT NOT NULL,            -- visit, demo, log, get, or how long it stayed open: m1, m5, m15, m60
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, what)
);
