-- 2.0: shoppe notifications on phones (src/phone.ts). Off unless a player switches them on in the app.
-- data: only names and dates (which shoppe, when its rent is due, whose badge or labor runs out), and for market alerts the
-- names of what each shoppe sells. Never coffers, prices, orders or notes. market: what the last look at the ocean's public
-- list showed, to notice a change. next_at: when the day's notification is due.
CREATE TABLE phone_people (
  user_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  market TEXT,
  oceans TEXT NOT NULL DEFAULT '',
  hour INTEGER NOT NULL,
  tz TEXT NOT NULL,
  next_at INTEGER NOT NULL,
  told_day TEXT,
  told INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX phone_people_next ON phone_people (next_at);

-- The phones themselves: the address their browser's maker gave for them, and the keys that only the phone can read with.
CREATE TABLE phones (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  label TEXT NOT NULL,
  tested_at INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL
);
CREATE INDEX phones_user ON phones (user_id);

-- The code that links a phone: one for each account, for ten minutes.
CREATE TABLE phone_codes (
  user_id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
);

-- The server's own key for sending notifications, made on first use. secret is encrypted with SESSION_SECRET.
CREATE TABLE phone_key (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  public TEXT NOT NULL,
  secret TEXT NOT NULL
);

-- The last look at each ocean's public market list. ocean '*': the admin stopped them all.
CREATE TABLE phone_market (
  ocean TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  note TEXT NOT NULL
);
