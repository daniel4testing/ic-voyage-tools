// 1.7, security audit L3 and L4: "Sign out everywhere", and how fast one account can call the server.
import type { Db } from "./db";
import type { Session } from "./session";

const noTable = (err: unknown) => /no such table/i.test(err instanceof Error ? err.message : String(err));

/** Whether this sign-in was made before its owner used "Sign out everywhere". */
export async function isSignedOut(db: Db, s: Session): Promise<boolean> {
  try {
    const row = await db.prepare("SELECT signed_out_at FROM sign_outs WHERE user_id = ?").bind(s.uid).first<{ signed_out_at: number }>();
    return !!row && s.checked <= row.signed_out_at; // "checked" is when they signed in
  } catch (err) {
    if (noTable(err)) return false; // migration 0012 not run yet: nobody can have used it
    throw err;
  }
}

/** Refuses every sign-in this account has made until now. */
export async function signOutEverywhere(db: Db, uid: string, now: number): Promise<void> {
  await db.prepare("INSERT INTO sign_outs (user_id, signed_out_at) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET signed_out_at = excluded.signed_out_at").bind(uid, now).run();
}

/** Cloudflare's rate limiters (wrangler.toml, [[ratelimits]]). They count in memory; nothing is stored. */
export interface LimitEnv {
  NOTIFY_LIMIT?: RateLimit;
  API_LIMIT?: RateLimit;
}

/** Whether this account is calling too fast. A limiter that's missing or fails never blocks anyone. */
export async function tooFast(env: LimitEnv, pathname: string, uid: string): Promise<boolean> {
  const limiter = pathname === "/api/notify" ? env.NOTIFY_LIMIT : env.API_LIMIT;
  if (!limiter) return false;
  try {
    return !(await limiter.limit({ key: uid })).success;
  } catch {
    return false;
  }
}
