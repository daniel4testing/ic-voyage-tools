-- What goods cost on each island, one line a day for each ocean, for a market history page (src/market-isles.ts). Only the best
-- price of each island from the game's public market list: no shoppe's name, no owner, nothing from a player. Deleted after 400 days.
CREATE TABLE IF NOT EXISTS market_isles (
  ocean TEXT NOT NULL,
  day TEXT NOT NULL,      -- UTC, 2027-01-02
  prices TEXT NOT NULL,   -- JSON: the islands, and for each commodity [island, price, ...] of who sells lowest and who pays most
  PRIMARY KEY (ocean, day)
);
