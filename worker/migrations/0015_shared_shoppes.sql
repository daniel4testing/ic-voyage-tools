-- 2.0: a shoppe that several people run together (src/shared-shoppes.ts). What's in it (data), and everybody's name, is
-- locked in the app before it's sent. The key travels only inside the invite code, so none of it can be read here.
CREATE TABLE shared_shoppes (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used INTEGER NOT NULL
);
CREATE INDEX shared_shoppes_owner ON shared_shoppes (owner);

-- Two parts, so a change to one doesn't send the other again: the shoppe itself, and its Building Records.
CREATE TABLE shared_shoppe_parts (
  shoppe_id TEXT NOT NULL,
  part TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (shoppe_id, part)
);

CREATE TABLE shared_shoppe_people (
  shoppe_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (shoppe_id, user_id)
);
CREATE INDEX shared_shoppe_people_user ON shared_shoppe_people (user_id);

-- An invite: found by a fingerprint of its code. key: the shoppe's key, locked with the code itself, which never comes here.
CREATE TABLE shared_shoppe_invites (
  code TEXT PRIMARY KEY,
  shoppe_id TEXT NOT NULL UNIQUE,
  key TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
