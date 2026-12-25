-- 2.0: limited edition ships and paints, switched on and off on the admin page (src/limited.ts) so the app doesn't need an
-- update every month. Nothing about players is kept here.
CREATE TABLE IF NOT EXISTS limited_items (
  item TEXT PRIMARY KEY,           -- the name the game gives it
  available INTEGER NOT NULL DEFAULT 0,
  recipe TEXT,                     -- [name, materials, basic, skilled, expert] as JSON, when it was written on the admin page
  changed_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO limited_items (item, available, changed_at) VALUES ('Limited Edition: Sloop (Yuletide Class)', 1, 0), ('Cranberry paint', 1, 0);
