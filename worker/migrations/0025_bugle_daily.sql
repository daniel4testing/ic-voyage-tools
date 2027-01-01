-- The oceans the Bugle prints a draft for each day (src/bugle-daily.ts). `day`: the last one it did, so it's one a day.
CREATE TABLE IF NOT EXISTS bugle_daily (
  ocean TEXT PRIMARY KEY,
  day TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO bugle_daily (ocean) VALUES ('Emerald');
