-- 1.8: what goods cost on each ocean, one line a day, for the Bugle's ocean edition (src/bugle-market.ts). Only sums from the
-- game's public market list: no shoppe's name, no owner, nothing from a player. Deleted after 400 days.
CREATE TABLE IF NOT EXISTS market_days (
  ocean TEXT NOT NULL,
  day TEXT NOT NULL,                  -- UTC, 2026-12-29
  tries INTEGER NOT NULL DEFAULT 1,   -- how often it was asked that day
  goods TEXT NOT NULL DEFAULT '',     -- JSON: each commodity's usual low price and how many shoppes sell it. Empty: no answer yet
  places TEXT NOT NULL DEFAULT '',    -- JSON: each commodity's cheapest and dearest island. Only kept for the newest day
  PRIMARY KEY (ocean, day)
);
