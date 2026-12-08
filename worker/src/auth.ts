import { userCanViewChannel } from "./access";
import {
  RECHECK_AFTER, SESSION_COOKIE, SESSION_TTL, cookie, parseCookies, readSession, signSession, type Session,
} from "./session";

export interface AuthEnv {
  DISCORD_APP_ID: string;
  DISCORD_CLIENT_SECRET: string;
  DISCORD_BOT_TOKEN: string;
  SESSION_SECRET: string;
  GUILD_ID: string;
  BLOCKLIST_CHANNEL_ID: string;
}

const STATE_COOKIE = "ivt_oauth_state";
const nowSeconds = () => Math.floor(Date.now() / 1000);

const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: location });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
};

const callbackUrl = (request: Request) => `${new URL(request.url).origin}/auth/callback`;

/** Sends the person to Discord's "Authorize" screen. */
export function startLogin(request: Request, env: AuthEnv): Response {
  const state = crypto.randomUUID();
  const url = new URL("https://discord.com/oauth2/authorize");
  url.search = new URLSearchParams({
    client_id: env.DISCORD_APP_ID,
    response_type: "code",
    redirect_uri: callbackUrl(request),
    scope: "identify",
    state,
    prompt: "none",
  }).toString();
  return redirect(url.toString(), [cookie(STATE_COOKIE, state, { maxAge: 600, path: "/auth" })]);
}

/** Discord sends the person back here after they authorize. */
export async function finishLogin(request: Request, env: AuthEnv): Promise<Response> {
  const url = new URL(request.url);
  const clearState = cookie(STATE_COOKIE, "", { maxAge: 0, path: "/auth" });
  const state = parseCookies(request.headers.get("Cookie"))[STATE_COOKIE];
  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) return redirect("/?error=login_failed", [clearState]);

  try {
    const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.DISCORD_APP_ID,
        client_secret: env.DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: callbackUrl(request),
      }),
    });
    if (!tokenRes.ok) return redirect("/?error=login_failed", [clearState]);
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const userRes = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${access_token}` } });
    if (!userRes.ok) return redirect("/?error=login_failed", [clearState]);
    const user = (await userRes.json()) as { id: string; username: string; global_name?: string | null };

    const allowed = await userCanViewChannel(user.id, env.GUILD_ID, env.BLOCKLIST_CHANNEL_ID, env.DISCORD_BOT_TOKEN);
    if (!allowed) return redirect("/?error=no_access", [clearState]);

    const now = nowSeconds();
    const session: Session = { uid: user.id, name: user.global_name || user.username, exp: now + SESSION_TTL, checked: now };
    const token = await signSession(session, env.SESSION_SECRET);
    return redirect("/", [clearState, cookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL })]);
  } catch {
    return redirect("/?error=login_failed", [clearState]);
  }
}

export function logout(): Response {
  return redirect("/", [cookie(SESSION_COOKIE, "", { maxAge: 0 })]);
}

export type ViewerResult =
  | { ok: true; session: Session; setCookie?: string }
  | { ok: false; status: 401 | 403; setCookie?: string };

/**
 * Who is asking, and are they still allowed? Access is re-confirmed with Discord every
 * 15 minutes, so removing someone from the channel takes effect quickly.
 */
export async function getViewer(request: Request, env: AuthEnv, now = nowSeconds()): Promise<ViewerResult> {
  const session = await readSession(parseCookies(request.headers.get("Cookie"))[SESSION_COOKIE], env.SESSION_SECRET, now);
  if (!session) return { ok: false, status: 401 };
  if (now - session.checked < RECHECK_AFTER) return { ok: true, session };

  const allowed = await userCanViewChannel(session.uid, env.GUILD_ID, env.BLOCKLIST_CHANNEL_ID, env.DISCORD_BOT_TOKEN);
  if (!allowed) return { ok: false, status: 403, setCookie: cookie(SESSION_COOKIE, "", { maxAge: 0 }) };
  const refreshed = { ...session, checked: now };
  return {
    ok: true,
    session: refreshed,
    setCookie: cookie(SESSION_COOKIE, await signSession(refreshed, env.SESSION_SECRET), { maxAge: session.exp - now }),
  };
}
