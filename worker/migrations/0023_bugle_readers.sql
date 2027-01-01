-- The Barnacle Bugle, sent to whoever asks for it (src/bugle-news.ts).
-- Where Barnacle's bot posts each published paper: one channel of the Barnacle server, picked on the admin page.
CREATE TABLE IF NOT EXISTS bugle_channel (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  channel TEXT NOT NULL,
  name TEXT NOT NULL,
  news INTEGER NOT NULL DEFAULT 0 -- 1: an announcement channel, so posts are published to the servers that follow it
);
-- The bot's message about each paper, so that deleting the paper deletes the message too.
CREATE TABLE IF NOT EXISTS bugle_posts (
  code TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  message TEXT NOT NULL
);
-- Who gets each new paper. Players who asked, and only until they stop it.
CREATE TABLE IF NOT EXISTS bugle_readers (
  id TEXT PRIMARY KEY,            -- a Discord ID, or the address a phone's browser gave for notifications
  kind TEXT NOT NULL,             -- 'dm' or 'phone'
  channel TEXT,                   -- dm: the bot's own channel with them
  p256dh TEXT,                    -- phone: the keys only that phone can read with
  auth TEXT,
  ocean TEXT NOT NULL DEFAULT '', -- '': every ocean's papers
  told_at INTEGER NOT NULL,       -- papers published after this are still to come, seconds
  asked_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bugle_readers_told ON bugle_readers (told_at);
