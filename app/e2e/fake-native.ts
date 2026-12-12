// A stand-in for the app's native side, so the interface can be tested in a normal browser.
// Each test describes the world: chat log files, open game windows, the blocklist and the server.
import type { Page } from "@playwright/test";

export interface World {
  files?: Record<string, string>; // chat log path → contents
  windows?: string[]; // game window titles, front first
  settings?: Record<string, string>; // localStorage to start with
  showGuide?: boolean; // a brand-new user who hasn't seen the setup guide (other tests skip it)
  blocklist?: { pirate: string; ocean: string; reason: string }[];
  signedIn?: boolean;
  slowReads?: number; // ms per log read, to land switches in the middle of reads
  label?: "main" | "enemy";
  clientLogs?: (string | { path: string; place?: string; modified?: number })[]; // game client logs in `files`
  pages?: Record<string, string>; // Yoweb pages: "emerald:Pirate" → HTML
}

export const PENGYBR = "Puzzle Pirates - Pengybr on the Emerald ocean";
export const TANGE = "Puzzle Pirates - Tange on the Emerald ocean";

/** Sets up the fake native side before the page loads. Calls are recorded in window.__calls. */
export async function fakeNative(page: Page, world: World) {
  await page.addInitScript((w: World) => {
    if (!sessionStorage.getItem("__seeded")) {
      localStorage.clear();
      if (!w.showGuide) localStorage.setItem("ivt_guide_done", "1");
      for (const [k, v] of Object.entries(w.settings ?? {})) localStorage.setItem(k, v);
      if (w.signedIn) localStorage.setItem("ivt_token", "test-token");
      sessionStorage.setItem("__seeded", "1");
    }
    const g = window as any;
    g.__files = { ...(w.files ?? {}) };
    g.__windows = [...(w.windows ?? [])];
    g.__blocklist = [...(w.blocklist ?? [])].map((e) => ({ ...e, addedBy: "Tester", addedAt: 0, expiresAt: null }));
    g.__calls = [] as [string, any][];
    g.__listeners = {} as Record<string, ((e: unknown) => void)[]>;
    g.__deliver = (event: string, payload: unknown) => (g.__listeners[event] ?? []).forEach((cb: any) => cb({ event, id: 1, payload }));
    g.__append = (path: string, text: string) => { g.__files[path] = (g.__files[path] ?? "") + text; };
    let n = 1;
    g.__TAURI_INTERNALS__ = {
      transformCallback: (cb: unknown) => { const id = n++; g[`_cb${id}`] = cb; return id; },
      metadata: { currentWindow: { label: w.label ?? "main" }, currentWebview: { label: w.label ?? "main" } },
      invoke: async (cmd: string, a: any) => {
        g.__calls.push([cmd, a]);
        switch (cmd) {
          case "plugin:event|listen": (g.__listeners[a.event] ??= []).push(g[`_cb${a.handler}`]); return 1;
          case "find_client_windows": return g.__windows;
          case "game_command": {
            // Typing takes time, like the real thing (key by key): record when each starts and ends
            const span = { start: Date.now(), end: 0, command: a.command };
            (g.__typed ??= []).push(span);
            if (g.__typingMs) await new Promise((r) => setTimeout(r, g.__typingMs));
            span.end = Date.now();
            return null;
          }
          case "find_client_logs": {
            // Like the real search: known places plus a chosen folder; newest session first
            const known = [...(w.clientLogs ?? []), ...(g.__extraClientLogs ?? [])].map((x: any) => (typeof x === "string" ? { path: x } : x));
            const chosen = a?.extra ? Object.keys(g.__files).filter((p) => p.startsWith(a.extra + "\\") && /\\yohoho[^\\]*\.log$/i.test(p)).map((path) => ({ path, place: "chosen folder" })) : [];
            const list = [...known, ...chosen].map((f: any) => {
              const n = /yohoho_(\d+)\.log$/i.exec(f.path);
              return { path: f.path, place: f.place ?? "standard", modified_ms: g.__staleDates ? 0 : (f.modified ?? (n ? Number(n[1]) : Date.now())), size: (g.__files[f.path] ?? "").length, started_ms: n ? Number(n[1]) : null };
            });
            return list.sort((x: any, y: any) => Math.max(y.started_ms ?? 0, y.modified_ms) - Math.max(x.started_ms ?? 0, x.modified_ms));
          }
          case "find_chat_log": return Object.keys(g.__files).find((p) => p.toLowerCase().includes(`${a.pirate}_${a.ocean}`.toLowerCase())) ?? null;
          case "read_log_tail": return g.__files[a.path] ?? "";
          case "read_log": {
            if (w.slowReads) await new Promise((r) => setTimeout(r, w.slowReads));
            const f: string = g.__files[a.path] ?? "";
            const off = a.offset ?? f.length;
            return { text: f.slice(off), offset: f.length, size: f.length };
          }
          case "fetch_blocklist":
            return { status: 200, etag: `"${g.__blocklist.length}-${JSON.stringify(g.__blocklist).length}"`, refreshed_token: null,
              body: JSON.stringify({ viewer: "Tester", entries: g.__blocklist }) };
          case "blocklist_change": {
            const body = JSON.parse(a.json);
            const i = g.__blocklist.findIndex((e: any) => e.pirate.toLowerCase() === String(body.pirate).toLowerCase() && e.ocean === body.ocean);
            if (body.action === "add") {
              if (i >= 0) return { status: 422, body: JSON.stringify({ ok: false, message: `${g.__blocklist[i].pirate} is already on the list.` }) };
              const pirate = String(body.pirate).charAt(0).toUpperCase() + String(body.pirate).slice(1).toLowerCase();
              g.__blocklist.push({ pirate, ocean: body.ocean, reason: body.reason, addedBy: "Tester", addedAt: 0, expiresAt: null });
              return { status: 200, body: JSON.stringify({ ok: true, posted: true, pirate }) };
            }
            if (i < 0 && body.action !== "restore") return { status: 422, body: JSON.stringify({ ok: false, message: "isn't on the list." }) };
            if (body.action === "remove") { g.__removed = g.__blocklist.splice(i, 1)[0]; }
            if (body.action === "restore" && g.__removed) g.__blocklist.push(g.__removed);
            if (body.action === "reason") g.__blocklist[i].reason = body.reason;
            return { status: 200, body: JSON.stringify({ ok: true, posted: true, pirate: body.pirate }) };
          }
          case "discord_notify": {
            (g.__dms ??= []).push(JSON.parse(a.json).lines);
            return g.__notifyReply ?? { status: 200, body: JSON.stringify({ ok: true, sent: JSON.parse(a.json).lines.length }) };
          }
          case "dock_to_client": return "docked";
          case "idle_seconds": return g.__idle ?? 1;
          case "client_in_front": return g.__front ?? true;
          // The game window in front: the first one open, unless a test brings another forward
          case "front_client": return g.__frontTitle !== undefined ? g.__frontTitle : (g.__windows[0] ?? null);
          case "fetch_pirate_page": {
            const page = (w.pages ?? {})[`${a.ocean}:${a.pirate}`];
            if (!page) throw new Error("Yoweb answered 404");
            return page;
          }
          case "plugin:app|version": return "1.0.0";
          case "plugin:dialog|message": return "Ok"; // the person clicks OK on confirm dialogs
          case "plugin:dialog|open": return g.__pick ?? null; // the file the person picks
          default: return null;
        }
      },
    };
    (navigator.clipboard as any).writeText = async (t: string) => { g.__clipboard = t; };
  }, world);
}

export const calls = (page: Page, cmd: string) =>
  page.evaluate((c) => (window as any).__calls.filter(([n]: [string]) => n === c).map(([, a]: [string, unknown]) => a), cmd);

export const append = (page: Page, path: string, text: string) =>
  page.evaluate(([p, t]) => (window as any).__append(p, t), [path, text]);
