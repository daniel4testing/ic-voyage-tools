-- 1.7: "Sign out everywhere" (security audit L3). Sign-ins made up to signed_out_at (Unix seconds) are refused
-- for that account. A row is deleted after 30 days, when every sign-in it covers has run out anyway.
CREATE TABLE IF NOT EXISTS sign_outs (
  user_id TEXT PRIMARY KEY,
  signed_out_at INTEGER NOT NULL
);
