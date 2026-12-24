-- 2.0: pirate pages (barnacle.here/<ocean>/<pirate>), made in the app by players signed in with Discord.
-- key: "emerald/pengybr". content is what the page shows; it's emptied when the page is switched off. look is how it's
-- laid out (sections, picture, colour, motto), which stays. paused: two people claimed the pirate, until the admin settles
-- it; settled: it was, so a new claim can't pause it again. taken_down: hidden by the admin. address: where the page is; the same
-- as key unless the admin changed it.
CREATE TABLE pirate_pages (
  key TEXT PRIMARY KEY,
  address TEXT NOT NULL UNIQUE,
  ocean TEXT NOT NULL,
  pirate TEXT NOT NULL,
  owner TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  is_on INTEGER NOT NULL DEFAULT 0,
  paused INTEGER NOT NULL DEFAULT 0,
  settled INTEGER NOT NULL DEFAULT 0,
  taken_down INTEGER NOT NULL DEFAULT 0,
  look TEXT,
  content TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX pirate_pages_owner ON pirate_pages (owner);

-- Someone else who said the phrase as the same pirate. Deleted once it's settled.
CREATE TABLE pirate_page_claims (
  key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (key, user_id)
);

-- The Barney phrase to say in the game: one for each account, for five minutes.
CREATE TABLE pirate_page_phrases (
  user_id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  phrase TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Pirates who asked not to be named on other people's pages ("emerald/pengybr").
CREATE TABLE pirate_page_unnamed (
  key TEXT PRIMARY KEY,
  asked_at INTEGER NOT NULL
);
