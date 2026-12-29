-- 1.8: The Barnacle Bugle: one newspaper page for each pillage or hunt (src/bugle.ts). Deleted 30 days after it was made.
CREATE TABLE IF NOT EXISTS bugles (
  code TEXT PRIMARY KEY,       -- barnacle.here/bugle/<code>
  owner TEXT NOT NULL,         -- Discord ID of the captain's account, never shown
  run TEXT NOT NULL,           -- the app's own id for the run: sending it again keeps the same issue
  issue TEXT NOT NULL,         -- the finished issue (JSON), pirates' names in [[ ]]
  keys TEXT NOT NULL,          -- which jokes it used (JSON), so the next issues use others
  hidden TEXT NOT NULL DEFAULT '[]', -- lower-case names taken off this issue (JSON)
  created_at INTEGER NOT NULL, -- seconds
  UNIQUE (owner, run)
);
CREATE INDEX IF NOT EXISTS bugles_created ON bugles (created_at);
CREATE INDEX IF NOT EXISTS bugles_owner ON bugles (owner, created_at);

-- The last week's finished blockades on each ocean, for the Bugle's jokes (src/bugle-blockades.ts). Public results only.
CREATE TABLE IF NOT EXISTS blockade_news (
  ocean TEXT PRIMARY KEY,
  at INTEGER NOT NULL,         -- the last look at the game's public list, seconds
  results TEXT NOT NULL DEFAULT '[]'
);
