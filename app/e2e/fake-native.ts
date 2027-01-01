// A stand-in for the app's native side, so the interface can be tested in a normal browser.
// Each test describes the world: chat log files, open game windows, the blocklist and the server.
import type { Page } from "@playwright/test";

export interface World {
  files?: Record<string, string>; // chat log path → contents
  windows?: string[]; // game window titles, front first
  settings?: Record<string, string>; // localStorage to start with
  showGuide?: boolean;
  showNew?: boolean; // 2.0: the cards somebody sees the first time
  showTerms?: boolean; // a brand-new user who hasn't seen the setup guide (other tests skip it)
  blocklist?: { pirate: string; ocean: string; reason: string }[]; // seeds "My list" (on this PC)
  sharedLists?: FakeList[]; // the fake server's shared lists (joined: whether this person is in it)
  signedIn?: boolean;
  usingFix?: number; // 2.0: the small fix in use
  fixWaiting?: number; // and a newer one that was found
  slowReads?: number; // ms per log read, to land switches in the middle of reads
  label?: "main" | "enemy";
  clientLogs?: (string | { path: string; place?: string; modified?: number })[]; // game client logs in `files`
  limited?: { on: string[]; recipes: unknown[] }; // 2.0: the limited editions the server says can be ordered now
  duty?: Record<string, string>; // 2.0: the game's duty report files: "emerald:pengybr" → lines of JSON
  taxes?: Record<string, string>; // the Tax Rates page of each ocean
  market?: Record<string, string>; // each ocean's market list
  pages?: Record<string, string>; // Yoweb pages: "emerald:Pirate" → HTML
  trophies?: Record<string, string>;
  blockades?: Record<string, string>; // 1.6.5: an ocean's blockade JSON: "emerald" → JSON text
}

export const PENGYBR = "Puzzle Pirates - Pengybr on the Emerald ocean";
export const TANGBARREL = "Puzzle Pirates - Tangbarrel on the Emerald ocean";

/** Sets up the fake native side before the page loads. Calls are recorded in window.__calls. */
export async function fakeNative(page: Page, world: World) {
  await page.addInitScript((w: World) => {
    if (!sessionStorage.getItem("__seeded")) {
      localStorage.clear();
      if (!w.showGuide) localStorage.setItem("ivt_guide_done", "1");
      if (!w.showNew) for (const k of ["ivt_new_20", "ivt_new_18", "ivt_seen_history", "ivt_seen_page", "ivt_seen_business"]) localStorage.setItem(k, "1"); // 2.0's first-time cards
      localStorage.setItem("ivt_year_note_2027", "1"); // a test that wants it sets it to ""
      if (!w.showTerms) localStorage.setItem("ivt_terms_version", "2"); // terms already accepted, unless a test wants the screen
      if (w.blocklist?.length && !w.settings?.ivt_mylist) {
        localStorage.setItem("ivt_mylist", JSON.stringify({ name: "My list", sharedId: null,
          entries: w.blocklist.map((e) => ({ ...e, addedBy: "Tester", addedAt: 0 })) }));
      }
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
          case "fix_info": return { using: w.usingFix ?? 0, waiting: null, notes: "" }; // 2.0: small fixes to the pages
          case "fix_ready": g.__fixReady = (g.__fixReady ?? 0) + 1; return null;
          case "fix_check": g.__fixChecks = (g.__fixChecks ?? 0) + 1; return { using: w.usingFix ?? 0, waiting: w.fixWaiting ?? null, notes: w.fixWaiting ? "The Ignore box is on every item." : "" };
          // 1.9: the way to a phone. e2e/live.spec.ts plays the server; other tests have none
          case "live_open": case "live_send": case "live_close": return g.__live ? g.__live(cmd, a) : null;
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
          case "search_chat_logs": {
            // Like the real search: files named "<pirate>_<ocean>_…" in the usual folders, newest first
            const prefix = `${a.pirate}_${a.ocean}_`.toLowerCase();
            (g.__searches ??= []).push(a);
            return Object.keys(g.__files)
              .filter((p) => (p.split("\\").pop() ?? "").toLowerCase().startsWith(prefix))
              .map((path) => ({ path, place: /\\Documents\\/i.test(path) ? "Documents" : "your user folder", modified_ms: 0, size: g.__files[path].length }));
          }
          case "list_chat_logs": // 1.8: any pirate's chat log, newest first (the order they're given in)
            return Object.keys(g.__files)
              .filter((p) => /^[a-z]+(-(east|west))?_(cerulean|emerald|meridian|obsidian)_/i.test(p.split("\\").pop() ?? ""))
              .map((path) => ({ path, place: /\\Documents\\/i.test(path) ? "Documents" : "your user folder", modified_ms: Date.now(), size: g.__files[path].length }));
          case "find_chat_log": return Object.keys(g.__files).find((p) => p.toLowerCase().includes(`${a.pirate}_${a.ocean}`.toLowerCase())) ?? null;
          case "read_duty_reports": return (w.duty ?? {})[`${a.ocean}:${a.pirate.toLowerCase()}`] ?? null; // 2.0
          case "read_log_tail": return g.__files[a.path] ?? "";
          case "read_log": {
            if (w.slowReads) await new Promise((r) => setTimeout(r, w.slowReads));
            const f: string = g.__files[a.path] ?? "";
            const off = a.offset ?? f.length;
            return { text: f.slice(off), offset: f.length, size: f.length };
          }
          case "lists_api": {
            // A small stand-in for the Worker's shared lists
            const L: FakeList[] = (g.__lists ??= JSON.parse(JSON.stringify(w.sharedLists ?? [])));
            const body = a.json ? JSON.parse(a.json) : {};
            const reply = (status: number, data?: unknown, etag: string | null = null) => ({ status, body: data === undefined ? "" : JSON.stringify(data), etag });
            if (g.__banned) return reply(403, { error: "banned" }); // 1.6.0: an account banned under the terms
            if (a.path.startsWith("/api/handoff")) { // 1.6.0: short hand-off codes
              if (g.__handoffDown === "offline") throw "error sending request"; // tests: no internet
              if (g.__handoffDown === "expired") return reply(401, { error: "Sign in with Discord to get a short code." });
              const H: Record<string, string> = (g.__handoffs ??= {});
              if (a.method === "POST") { if (!a.token) return reply(401, { error: "Sign in" }); H["K7Q2M9XD"] = body.code; return reply(200, { ok: true, id: "BRN-K7Q2-M9XD" }); }
              const key = a.path.split("/").pop()!.toUpperCase().replace(/^BRN/, "").replace(/-/g, "");
              return H[key] ? reply(200, { ok: true, code: H[key] }) : reply(404, { error: "No hand-off with that code." });
            }
            if (a.path === "/api/remind") { // 1.8: one Discord DM when 2.0 is out
              if (g.__remindDown) throw "error sending request";
              if (!a.token || a.token === g.__endedToken) return reply(401, { error: "Sign in with Discord first." });
              if (a.method === "POST" && g.__dmClosed) return reply(409, { on: false, reason: "dm_closed" });
              if (a.method !== "GET") g.__remind = a.method === "POST";
              return reply(200, { on: !!g.__remind });
            }
            if (a.path.startsWith("/api/bugle")) { // 1.8: The Barnacle Bugle
              if (g.__bugleDown) throw "error sending request";
              if (!a.token) return reply(401, { error: "Sign in with Discord first." });
              (g.__bugles ??= []).push({ path: a.path, ...body });
              return reply(200, a.path.endsWith("/delete") ? { ok: true, deleted: true } : { ok: true, code: "abc234", headline: "Brigands ask for their hats back" });
            }
            if (a.path.startsWith("/api/pages")) { // 2.0: pirate pages, kept for the tab so a reload finds them
              if (!a.token) return reply(401, { error: "Sign in" });
              const P: any[] = JSON.parse(sessionStorage.getItem("__pages") ?? "[]"), keep = () => sessionStorage.setItem("__pages", JSON.stringify(P));
              const key = `${body.ocean}/${body.pirate}`.toLowerCase(), mine = P.find((p) => p.key === key);
              switch (a.path.slice("/api/pages".length)) {
                case "": return reply(200, { pages: P, waiting: g.__waiting ?? [] });
                case "/phrase": return reply(200, { phrase: "Barney the barnacle hums on the mast", seconds: 300 });
                case "/claim": {
                  if (g.__twoClaims) { g.__waiting = [key]; return reply(200, { waiting: true }); }
                  const page = { key, address: g.__address ?? key, ocean: body.ocean, pirate: body.pirate, on: false, paused: false, takenDown: false, look: null, content: null, updatedAt: 1 };
                  P.push(page); keep(); return reply(200, { page });
                }
                case "/save": if (g.__pagesDown) return reply(500, { error: "Something went wrong." }); if (!mine) return reply(404, { error: "No page" }); Object.assign(mine, { on: body.on, look: body.look, content: body.on ? body.content : null }); keep(); return reply(200, { page: mine });
                case "/delete": P.splice(P.indexOf(mine), 1); keep(); return reply(200, { ok: true });
              }
            }
            if (a.path.startsWith("/api/shoppes")) return (window as any).__shoppesApi ? (window as any).__shoppesApi({ ...a, body }) : reply(200, { account: "x", shoppes: [] }); // 2.0: shared shoppes (shoppe-sharing.spec.ts)
            if (a.path.startsWith("/api/phone")) { // 2.0: shoppe notifications on a phone
              if (!a.token) return reply(401, { error: "Sign in" });
              const F = JSON.parse(sessionStorage.getItem("__phone") ?? '{"on":false,"phones":[],"saved":null,"told":[]}'), done = (status: number, data: unknown) => { sessionStorage.setItem("__phone", JSON.stringify(F)); return reply(status, data); };
              switch (a.path.slice("/api/phone".length)) {
                case "": return reply(200, { on: F.on, phones: F.phones });
                case "/save": if (!F.on && !body.start) return reply(200, { gone: true }); F.on = true; F.saved = body; return done(200, { ok: true });
                case "/code": return reply(200, { code: "K7Q2-M9XD", seconds: 600 });
                case "/remove": F.phones = F.phones.filter((p: any) => p.id !== body.id); return done(200, { ok: true });
                case "/tell": F.told.push(body); return done(200, { ok: true, sent: 1 });
                case "/delete": F.on = false; F.phones = []; F.saved = null; return done(200, { ok: true });
              }
            }
            if (a.path === "/api/signout-everywhere") return g.__signoutDown ? reply(500, { error: "Something went wrong." }) : reply(200, { ok: true });
            const parts = a.path.split("/").filter(Boolean); // api, lists, id, what
            const [, , id, what] = parts;
            const meta = (l: FakeList) => ({ id: l.id, name: l.name, owner: l.owner, role: l.role, showReasons: l.showReasons, entries: l.entries.length, members: l.members.length, version: l.version, ...(l.role === "owner" ? { invite: l.invite } : {}) });
            const find = (i: string) => L.find((l) => l.id === i && l.joined);
            if (!id && a.method === "GET") return reply(200, { viewer: "Tester", lists: L.filter((l) => l.joined).map(meta) });
            if (!id && a.method === "POST") {
              const n = L.length + 1;
              (g.__shares ??= []).push(body);
              const l: FakeList = { id: `L${n}`, name: body.name, owner: body.ownerPirate ?? null, role: "owner", showReasons: body.showReasons !== false, invite: `https://lists.example/l/INVITE${n}xxxxxxxx`, joined: true, version: 1,
                entries: body.entries.map((e: any) => ({ ...e, addedAt: 1 })), members: [] };
              L.push(l);
              return reply(200, { id: l.id, invite: l.invite });
            }
            if (id === "me" && a.method === "POST") {
              (g.__me ??= []).push(body.pirate);
              for (const l of L) if (l.joined && l.role === "owner" && !l.owner) l.owner = body.pirate;
              return reply(200, { ok: true, pirate: body.pirate });
            }
            if (id === "check" && a.method === "POST") { // 1.6.1: one check for all your lists
              if (g.__noCheck) return reply(404, { error: "Not found" }); // a server from before 1.6.1
              const out: Record<string, string> = {};
              for (const [i, tag] of Object.entries(body.lists ?? {})) { const x = find(i); out[i] = !x ? "gone" : `"v${x.version}"` === tag ? "same" : "changed"; }
              return reply(200, { lists: out });
            }
            if (id === "join") {
              (g.__joins ??= []).push(body);
              const code = String(body.invite).split("/l/").pop();
              const l = L.find((x) => x.invite.endsWith(`/l/${code}`));
              if (!l) return reply(404, { error: "That invitation link doesn't work." });
              l.joined = true;
              return reply(200, { id: l.id, name: l.name });
            }
            const l = find(id);
            if (!l) return reply(404, { error: "That list doesn't exist." });
            if (what === "report" && a.method === "POST") {
              const already = (g.__reports ??= []).some((r: any) => r.id === id);
              g.__reports.push({ id, note: body.note });
              return reply(200, already ? { ok: true, already: true } : { ok: true });
            }
            if (!what && a.method === "GET") {
              const etag = `"v${l.version}"`;
              if (a.etag === etag) return reply(304, undefined, etag);
              const reasons = l.role !== "member" || l.showReasons;
              return reply(200, { id: l.id, name: l.name, role: l.role, owner: l.owner, showReasons: l.showReasons, version: l.version,
                entries: l.entries.filter((e) => !e.expiresAt || e.expiresAt > Date.now())
                  .map((e) => ({ pirate: e.pirate, ocean: e.ocean, addedAt: 1, expiresAt: e.expiresAt ?? null, ...(reasons ? { reason: e.reason, ...(e.by ? { by: e.by } : {}) } : {}) })) }, etag);
            }
            if (!what && a.method === "DELETE") { if (l.role !== "owner") return reply(403, { error: "Only the owner." }); L.splice(L.indexOf(l), 1); return reply(200, { ok: true }); }
            if (what === "change") {
              if (l.role === "member") return reply(403, { error: "Only the list's owner and editors can change it." });
              const old = l.entries.find((e) => e.pirate.toLowerCase() === String(body.pirate).toLowerCase() && e.ocean === body.ocean);
              l.entries = l.entries.filter((e) => e !== old);
              (g.__changes ??= []).push(body);
              if (body.action !== "remove") {
                const expiresAt = "days" in body ? (body.days ? Date.now() + body.days * 86_400_000 : null) : old?.expiresAt ?? null;
                l.entries.push({ pirate: body.pirate, ocean: body.ocean, reason: body.reason, by: old?.by ?? body.by, expiresAt });
              }
              l.version++;
              return reply(200, { ok: true });
            }
            if (what === "settings") {
              if (body.showReasons !== undefined) l.showReasons = body.showReasons;
              if (body.newInvite) l.invite = `${l.invite}N`;
              l.version++;
              return reply(200, { ok: true, invite: l.invite });
            }
            if (what === "members" && a.method === "GET") return reply(200, { members: l.members });
            if (what === "members") {
              // Like the 1.5.6 Worker: removed people stay listed as "removed" until the owner lets them back in
              if (body.role === "remove") l.members.forEach((m) => { if (m.id === body.userId) m.role = "removed"; });
              else if (body.role === "allow") l.members = l.members.filter((m) => m.id !== body.userId);
              else l.members.forEach((m) => { if (m.id === body.userId) m.role = body.role; });
              return reply(200, { ok: true });
            }
            if (what === "leave") { l.joined = false; return reply(200, { ok: true }); }
            return reply(404, { error: "Not found." });
          }
          case "open_list_file": return g.__listFile ?? null; // 1.8: the blocklist file the person opens
          case "save_list_file": return g.__saveAs ?? null; // the name they save it under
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
          case "dock_to_client": return g.__dockStatus ?? "docked"; // a test can say "none" (game closed)
          case "idle_seconds": return g.__idle ?? 5; // seconds since the last key or click (5: present, not typing)
          case "client_in_front": return g.__front ?? true;
          // The game window in front: the first one open, unless a test brings another forward
          case "front_client": return g.__frontTitle !== undefined ? g.__frontTitle : (g.__windows[0] ?? null);
          case "fetch_pirate_page": {
            const page = (w.pages ?? {})[`${a.ocean}:${a.pirate}`];
            if (!page) throw new Error("Yoweb answered 404");
            return page;
          }
          case "fetch_tax_page": {
            const page = (w.taxes ?? {})[a.ocean];
            if (!page) throw new Error("Yoweb answered 404");
            return page;
          }
          case "fetch_market_list": {
            const list = (w.market ?? {})[a.ocean];
            if (!list) throw new Error("Yoweb answered 503");
            return list;
          }
          case "fetch_limited": { // 2.0: the server's list of limited editions
            if (!w.limited) throw new Error("The server answered 503");
            return JSON.stringify(w.limited);
          }
          case "fetch_trophy_page": { // 1.8; a folded group's page is "ocean:Pirate:3"
            const page = (w.trophies ?? {})[`${a.ocean}:${a.pirate}${a.group === null ? "" : `:${a.group}`}`];
            if (!page) throw new Error("Yoweb answered 503");
            return page;
          }
          case "fetch_blockades": { // 1.6.5
            const json = (g.__blockades ?? w.blockades ?? {})[String(a.ocean).toLowerCase()]; // a test can swap the list in
            if (json === undefined) throw new Error("Yoweb answered 404");
            return json;
          }
          case "plugin:app|version": return "1.0.0";
          case "plugin:dialog|message": // the person clicks OK on confirm dialogs (or Cancel when __dialog says so)
            { const custom = a?.buttons?.OkCancelCustom ?? (a?.buttons?.ok ? [a.buttons.ok, a.buttons.cancel] : null);
              return g.__dialog === "cancel" ? (custom?.[1] ?? "Cancel") : (custom?.[0] ?? "Ok"); }
          case "plugin:dialog|open": return g.__pick ?? null; // the file the person picks
          case "start_login_listener": return 5123; // sign-in: the app's temporary local port
          case "watch_beside": return g.__beside ?? "none"; // 2.0: no game window to sit beside, unless a test says so
          case "watch_full": return null;
          case "game_tip": g.__tip = a.place; return null; // 2.0: where Barney's pop-up is over the game
          case "game_copy": { const c = g.__copy ?? { mark: 0, text: null }; return { mark: c.mark, text: a.after !== null && c.mark > a.after ? c.text : null }; } // 2.0: what the game last copied
          case "ship_list_picture": return g.__ahoy?.picture() ?? new ArrayBuffer(0); // 1.9: the Ahoy panel (ship-list.spec.ts)
          case "ship_list_scroll": return g.__ahoy?.scroll(a) ?? false;
          case "game_picture": return g.__picture ?? new ArrayBuffer(0); // 2.0: drawGame() in business-seed.ts puts one here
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

export interface FakeList {
  id: string;
  name: string;
  owner: string | null; // pirate name
  role: "owner" | "editor" | "member";
  showReasons: boolean;
  invite: string;
  joined: boolean;
  version: number;
  entries: { pirate: string; ocean: string; reason: string; by?: string; expiresAt?: number | null }[];
  members: { id: string; name: string | null; role: string }[];
}

/** Ticks a gunner on the Hunt tab, opening "Others aboard" first when they're folded there (beta.3). */
export async function tickGunner(page: Page, pirate: string) {
  const others = page.locator("#gunner-list details.others");
  if (await others.count() && !(await others.evaluate((d) => (d as HTMLDetailsElement).open))
    && await others.locator("label", { hasText: pirate }).count()) await others.locator("summary").click();
  await page.locator("#gunner-list label", { hasText: pirate }).click();
}

/** Picks a mode from the list in the top bar, as a player does. */
export async function toMode(page: Page, mode: "pillage" | "smh" | "shoppes"): Promise<void> {
  await page.click("#mode-btn");
  await page.click(`#mode-${mode}`);
}
