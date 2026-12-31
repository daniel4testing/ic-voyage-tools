-- The Crew League (src/crew-league.ts): how many battles each crew won, from the game's public battle records. Crews only:
-- no pirate's name, nothing from a player. The days are kept, for each crew's year.
CREATE TABLE IF NOT EXISTS league_oceans (
  ocean TEXT PRIMARY KEY,
  since TEXT NOT NULL,                  -- the first day whose battles were all read, 2027-01-01 (the game's days, California)
  listed_at INTEGER NOT NULL DEFAULT 0, -- when the list of crews last answered
  tried_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS league_crews (
  ocean TEXT NOT NULL,
  id INTEGER NOT NULL,                  -- the game's own number for the crew
  name TEXT NOT NULL,
  seen_at INTEGER NOT NULL,             -- when it was last on the list
  read_at INTEGER NOT NULL DEFAULT 0,   -- when its battle record last answered
  tried_at INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,    -- asked to be left out: not read and not shown
  PRIMARY KEY (ocean, id)
);
CREATE TABLE IF NOT EXISTS league_days (
  ocean TEXT NOT NULL,
  crew INTEGER NOT NULL,
  day TEXT NOT NULL,
  battles INTEGER NOT NULL,
  wins INTEGER NOT NULL,
  losses INTEGER NOT NULL,
  pvp_wins INTEGER NOT NULL,
  pvp_losses INTEGER NOT NULL,
  seconds INTEGER NOT NULL,             -- how long a battle took on average
  PRIMARY KEY (ocean, crew, day)
);
CREATE TABLE IF NOT EXISTS league_weeks (
  ocean TEXT NOT NULL,
  week TEXT NOT NULL,                   -- its Monday
  made_at INTEGER NOT NULL,
  crews TEXT NOT NULL,                  -- JSON: the finished table
  PRIMARY KEY (ocean, week)
);
