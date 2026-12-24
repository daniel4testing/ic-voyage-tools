import type { Db } from "./db";
import { isBanned } from "./moderation";
import {
  APP_TOKEN_TTL, SESSION_COOKIE, SESSION_TTL, cookie, parseCookies, readSession, signSession, type Session,
} from "./session";

export interface AuthEnv {
  DB?: Db;
  ADMIN_DISCORD_ID?: string;
  /** 1.6.0: the Barnacle Discord server. Players who tick "Join the Barnacle server" at sign-in are
   *  added to it, so the bot shares a server with them and can send their Discord DMs. */
  BARNACLE_GUILD_ID?: string;
  DISCORD_APP_ID: string;
  DISCORD_CLIENT_SECRET: string;
  DISCORD_BOT_TOKEN: string;
  SESSION_SECRET: string;
  /** No longer used (1.6.0): the old flag blocklist channel check is gone. */
  GUILD_ID?: string;
  BLOCKLIST_CHANNEL_ID?: string;
}

const STATE_COOKIE = "ivt_oauth_state";
/** Set when the sign-in was started by the desktop app: "port:appState". */
const APP_RETURN_COOKIE = "ivt_app_return";
/** Set when the app's sign-in should also add the player to the Barnacle server. */
const JOIN_COOKIE = "ivt_join";
/** Set when the sign-in is for the contact form (help site) or the admin page. */
const PURPOSE_COOKIE = "ivt_purpose";
const nowSeconds = () => Math.floor(Date.now() / 1000);

const redirect = (location: string, cookies: string[] = []) => {
  const headers = new Headers({ Location: location });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
};

const callbackUrl = (request: Request) => `${new URL(request.url).origin}/auth/callback`;

function discordAuthorize(request: Request, env: AuthEnv, extraCookies: string[] = [], join = false): Response {
  const state = crypto.randomUUID();
  const url = new URL("https://discord.com/oauth2/authorize");
  url.search = new URLSearchParams({
    client_id: env.DISCORD_APP_ID,
    response_type: "code",
    redirect_uri: callbackUrl(request),
    // "guilds.join" only when the player ticked "Join the Barnacle server": it lets the bot add them there
    scope: join ? "identify guilds.join" : "identify",
    state,
    prompt: "none",
  }).toString();
  return redirect(url.toString(), [cookie(STATE_COOKIE, state, { maxAge: 600, path: "/auth" }), ...extraCookies]);
}

/** Web page: sends the person to Discord's "Authorize" screen. */
export function startLogin(request: Request, env: AuthEnv): Response {
  const purpose = new URL(request.url).searchParams.get("for");
  return discordAuthorize(request, env, [
    cookie(APP_RETURN_COOKIE, "", { maxAge: 0, path: "/auth" }),
    cookie(PURPOSE_COOKIE, purpose === "contact" || purpose === "admin" ? purpose : "", { maxAge: purpose ? 600 : 0, path: "/auth" }),
  ]);
}

/**
 * Desktop app: the app opens /auth/app?port=…&state=… in the browser. After Discord, the
 * browser is sent back to the app's temporary local address with the app's token.
 */
export function startAppLogin(request: Request, env: AuthEnv): Response {
  const params = new URL(request.url).searchParams;
  const port = Number(params.get("port"));
  const appState = params.get("state") ?? "";
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || !/^[A-Za-z0-9-]{8,64}$/.test(appState)) {
    return new Response("This sign-in link is broken. Start the sign-in again from the app.", { status: 400 });
  }
  const join = params.get("join") === "1" && !!env.BARNACLE_GUILD_ID;
  return discordAuthorize(request, env, [
    cookie(APP_RETURN_COOKIE, `${port}:${appState}`, { maxAge: 600, path: "/auth" }),
    cookie(JOIN_COOKIE, join ? "1" : "", { maxAge: join ? 600 : 0, path: "/auth" }),
  ], join);
}

/** Discord sends the person back here after they authorize. */
export async function finishLogin(request: Request, env: AuthEnv): Promise<Response> {
  const url = new URL(request.url);
  const cookies = parseCookies(request.headers.get("Cookie"));
  const clear = [cookie(STATE_COOKIE, "", { maxAge: 0, path: "/auth" }), cookie(APP_RETURN_COOKIE, "", { maxAge: 0, path: "/auth" }), cookie(PURPOSE_COOKIE, "", { maxAge: 0, path: "/auth" }), cookie(JOIN_COOKIE, "", { maxAge: 0, path: "/auth" })];
  const purpose = cookies[PURPOSE_COOKIE] === "contact" || cookies[PURPOSE_COOKIE] === "admin" ? cookies[PURPOSE_COOKIE] as "contact" | "admin" : null;

  const appReturn = /^(\d{4,5}):([A-Za-z0-9-]{8,64})$/.exec(cookies[APP_RETURN_COOKIE] ?? "");
  const fail = (error: "login_failed" | "no_access" | "banned") =>
    appReturn
      ? redirect(`http://127.0.0.1:${appReturn[1]}/callback?error=${error}&state=${appReturn[2]}`, clear)
      : redirect(purpose ? `/${purpose}?error=${error}` : `/?error=${error}`, clear);

  const state = cookies[STATE_COOKIE];
  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) return fail("login_failed");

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
    if (!tokenRes.ok) return fail("login_failed");
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const userRes = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${access_token}` } });
    if (!userRes.ok) return fail("login_failed");
    const user = (await userRes.json()) as { id: string; username: string; global_name?: string | null };
    // 1.6.0: accounts banned for breaking the terms can't sign in to anything
    if (env.DB && (await isBanned(env.DB, user.id))) return fail("banned");
    const now0 = nowSeconds();
    const name0 = user.global_name || user.username;
    if (purpose && !appReturn) {
      // Contact form: any Discord account. Admin page: the admin's account only (checked again on the page).
      if (purpose === "admin" && user.id !== env.ADMIN_DISCORD_ID) return fail("no_access");
      const s: Session = { uid: user.id, name: name0, exp: now0 + SESSION_TTL, checked: now0, kind: purpose };
      return redirect(`/${purpose}`, [...clear, cookie(SESSION_COOKIE, await signSession(s, env.SESSION_SECRET), { maxAge: SESSION_TTL })]);
    }

    // 1.6.0: no flag channel check any more (the old flag blocklist and its page are gone). Without the
    // app or a purpose (contact form, admin page) there's nothing to sign in to: back to the help site.
    if (!appReturn) return redirect("https://barnacle.here/", clear);

    const now = nowSeconds();
    const name = user.global_name || user.username;
    const token = await signSession({ uid: user.id, name, exp: now + APP_TOKEN_TTL, checked: now, kind: "app" }, env.SESSION_SECRET);
    const back = new URLSearchParams({ token, state: appReturn[2] });
    if (cookies[JOIN_COOKIE] === "1" && env.BARNACLE_GUILD_ID) back.set("joined", await joinBarnacleServer(env, user.id, access_token));
    return redirect(`http://127.0.0.1:${appReturn[1]}/callback?${back}`, clear);
  } catch {
    return fail("login_failed");
  }
}

/**
 * Adds the player to the Barnacle server with the sign-in's one-time access token (Discord's
 * "guilds.join"). The token is used for this one call and never stored. "joined": added now;
 * "already": was a member; "failed": Discord said no (banned there, in too many servers, …).
 */
async function joinBarnacleServer(env: AuthEnv, uid: string, accessToken: string): Promise<"joined" | "already" | "failed"> {
  try {
    const res = await fetch(`https://discord.com/api/v10/guilds/${env.BARNACLE_GUILD_ID}/members/${uid}`, {
      method: "PUT",
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: accessToken }),
    });
    if (res.status === 201) return "joined";
    if (res.status === 204) return "already";
    console.warn(`Adding a player to the Barnacle server failed: Discord ${res.status}`); // no IDs in logs
    return "failed";
  } catch {
    return "failed";
  }
}

/** The "Sign out" button on the contact and admin pages. Only from our own pages, so no other site can press it. */
export function logout(request: Request, back: string): Response {
  if (request.headers.get("Origin") !== new URL(request.url).origin) return new Response("Use the Sign out button on the page.", { status: 403 });
  return new Response(null, { status: 303, headers: { Location: back, "Set-Cookie": cookie(SESSION_COOKIE, "", { maxAge: 0 }) } });
}

/** Desktop app, from "Authorization: Bearer <token>". */
/**
 * Anyone signed in to the app (shared lists check membership themselves).
 */
export async function getAppUser(request: Request, env: AuthEnv, now = nowSeconds()): Promise<{ uid: string; name: string } | null> {
  const auth = request.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : undefined;
  const session = await readSession(token, env.SESSION_SECRET, now);
  return session && session.kind === "app" ? { uid: session.uid, name: session.name } : null;
}

