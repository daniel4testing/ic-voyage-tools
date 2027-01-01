-- The Blockade League (src/blockade-league.ts): every finished blockade, from the game's public list. Flags only: no pirate's
-- name, nothing from a player. Kept for good. A flag that asks to be left out isn't shown.
CREATE TABLE IF NOT EXISTS blockades (
  ocean TEXT NOT NULL,
  id INTEGER NOT NULL,         -- the game's own number for the blockade
  weekend TEXT NOT NULL,       -- its Saturday, 2027-01-09 (the game's days, California)
  ended_at INTEGER NOT NULL,   -- seconds
  island TEXT NOT NULL,
  island_id INTEGER NOT NULL,
  winner INTEGER NOT NULL,     -- which of the sides, from 0
  flags TEXT NOT NULL,         -- ",10,20,": the flags' numbers, to find a flag's blockades
  sides TEXT NOT NULL,         -- JSON: each side's flag, whether it attacked, its rounds won and its points in the last round
  PRIMARY KEY (ocean, id)
);
CREATE INDEX IF NOT EXISTS blockades_weekend ON blockades (ocean, weekend);
CREATE TABLE IF NOT EXISTS blockade_hidden (
  ocean TEXT NOT NULL,
  flag INTEGER NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (ocean, flag)
);
