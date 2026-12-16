import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { WORKER_URL } from "./config";

const TOKEN_KEY = "ivt_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export type SignInResult = { ok: true } | { ok: false; error: "no_access" | "login_failed" | "timeout" | "banned" };

/**
 * Opens Discord sign-in in the browser. The Worker sends the browser back to a temporary
 * local address the app is listening on, carrying the app's token.
 */
export async function signIn(): Promise<SignInResult> {
  const state = crypto.randomUUID().replace(/-/g, "");
  const port = await invoke<number>("start_login_listener");

  const result = new Promise<SignInResult>((resolve) => {
    const timer = setTimeout(() => {
      void stop.then((f) => f());
      resolve({ ok: false, error: "timeout" });
    }, 300_000);
    const stop = listen<string>("login-callback", (event) => {
      clearTimeout(timer);
      void stop.then((f) => f());
      const q = new URLSearchParams(event.payload);
      if (q.get("state") !== state) return resolve({ ok: false, error: "login_failed" });
      const token = q.get("token");
      if (token) {
        setToken(token);
        return resolve({ ok: true });
      }
      const e = q.get("error");
      resolve({ ok: false, error: e === "no_access" || e === "banned" ? e : "login_failed" });
    });
  });

  await openUrl(`${WORKER_URL}/auth/app?port=${port}&state=${state}`);
  return result;
}
