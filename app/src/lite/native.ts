// Barnacle Lite: stands in for the app's native side (src-tauri), so main.ts runs in a browser as it is. It reads the chat
// log the player picked, through the browser's own file permission, and nothing leaves the page. What a page can't do
// (typing, the game's window, the game's own log, signing in) answers "nothing there", and lite.ts puts the Windows app's
// badge on it. Must be loaded before main.ts.
import { el } from "../util";

export interface Who { pirate: string; ocean: string }
/** A chat log that was picked: kept by the browser between visits, so the next one only needs a click. */
interface Kept { path: string; pirate: string; ocean: string }
type Handle = FileSystemFileHandle & {
  queryPermission(o: { mode: "read" }): Promise<PermissionState>;
  requestPermission(o: { mode: "read" }): Promise<PermissionState>;
};
const page = window as unknown as {
  showOpenFilePicker?: (o: object) => Promise<Handle[]>;
  __TAURI_INTERNALS__: object;
  __TAURI_EVENT_PLUGIN_INTERNALS__: object;
};

/** Chrome and Edge on a computer can read a file again and again as it grows. Firefox, Safari and phones can't. */
export const onPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
export const canReadLive = () => typeof page.showOpenFilePicker === "function" && !onPhone();
export const onWindows = () => /Windows/.test(navigator.userAgent);

const LAST = "ivt_lite_log";
const files = new Map<string, Handle | File>(); // by name: the page never learns where a file is
let following: Kept | null = null;

// ---------- Keeping the handle ----------

const DB = "barnacle-lite", STORE = "logs";
function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const db = open.result, ask = run(db.transaction(STORE, mode).objectStore(STORE));
      ask.onsuccess = () => { db.close(); done(ask.result); };
      ask.onerror = () => { db.close(); fail(ask.error); };
    };
  });
}

/** Last time's log, and whether the browser lets it be read without asking again. */
export async function lastLog(): Promise<(Kept & { allowed: boolean }) | null> {
  try {
    const kept = JSON.parse(localStorage.getItem(LAST) ?? "null") as Kept | null;
    if (!kept) return null;
    const handle = await store<Handle | undefined>("readonly", (s) => s.get(kept.path));
    if (!handle) return null;
    files.set(kept.path, handle);
    return { ...kept, allowed: (await handle.queryPermission({ mode: "read" })) === "granted" };
  } catch { return null; }
}

/** Asks the browser for the same file as last time. Only works from a click. */
export async function allowAgain(path: string): Promise<boolean> {
  const f = files.get(path);
  return !!f && "requestPermission" in f && (await f.requestPermission({ mode: "read" })) === "granted";
}

/** The browser's own box to pick a file. Null: closed without one. `again`: it's the file from before. */
export async function pickLog(): Promise<{ path: string; again: boolean } | null> {
  let handle: Handle;
  try {
    [handle] = await page.showOpenFilePicker!({ id: "chat-log", startIn: "documents", multiple: false });
  } catch (e) {
    if ((e as Error).name === "AbortError") return null;
    throw e;
  }
  const path = handle.name, before = files.get(path);
  const again = !!before && "isSameEntry" in before && (await before.isSameEntry(handle));
  files.set(path, handle);
  return { path, again };
}

/** A file that can only be read as it is now (the other browsers): enough for a look at the last pillage. */
export function readOnce(file: File): string {
  files.set(file.name, file);
  return file.name;
}

/** From here on this pirate is the one being followed, as if their game were open. */
export async function follow(path: string, who: Who): Promise<void> {
  following = { path, ...who };
  localStorage.setItem(LAST, JSON.stringify(following));
  const handle = files.get(path);
  // Without this the log has to be picked again next time, and that's all
  if (handle && !(handle instanceof File)) await store("readwrite", (s) => s.put(handle, path)).catch(() => {});
}

// ---------- Reading ----------

const MAX_CHUNK = 1 << 20;
const text = (b: ArrayBuffer) => new TextDecoder().decode(b); // ignores a byte order mark, and never throws

async function now(path: string): Promise<File> {
  const f = files.get(path);
  if (!f) throw "Choose your chat log again.";
  return f instanceof File ? f : f.getFile();
}
/** The game can write to the file between looking and reading, and then the browser refuses: look again. */
async function reading<T>(path: string, run: (f: File) => Promise<T>): Promise<T> {
  for (let tries = 0; ; tries++) {
    try { return await run(await now(path)); }
    catch (e) {
      const name = (e as Error)?.name;
      if (name === "NotReadableError" && tries < 3) continue;
      throw name === "NotAllowedError" ? "The browser stopped letting Barnacle read it. Choose your chat log again."
        : name === "NotFoundError" ? "That file isn't there any more. Choose your chat log again."
        : name ? "The browser can't read that file." : e;
    }
  }
}
const lastBreak = (b: Uint8Array) => b.lastIndexOf(10);

/** Whole lines from `offset` on; without one, only where the end is. The same rules as read_log in src-tauri. */
export const readLog = (path: string, offset: number | null) => reading(path, async (f) => {
  const start = offset !== null && offset <= f.size ? offset : f.size;
  if (start === f.size) return { text: "", offset: start, size: f.size };
  const bytes = await f.slice(start, start + MAX_CHUNK).arrayBuffer(), end = lastBreak(new Uint8Array(bytes)) + 1;
  if (!end && bytes.byteLength < MAX_CHUNK) return { text: "", offset: start, size: f.size };
  const take = end || bytes.byteLength;
  return { text: text(bytes.slice(0, take)), offset: start + take, size: f.size };
});
/** The end of the file, from the first whole line. */
export const readTail = (path: string, maxBytes: number) => reading(path, async (f) => {
  const start = Math.max(0, f.size - Math.min(maxBytes, 4 << 20)), bytes = await f.slice(start).arrayBuffer();
  const from = start ? new Uint8Array(bytes).indexOf(10) + 1 || bytes.byteLength : 0;
  return text(bytes.slice(from));
});

// ---------- Blocklists as a file ----------
// The same file as the app's (listfile.rs), so a list made here can go into the app.

type Entry = { pirate: string; ocean: string; reason?: string; expiresAt?: number };
const NOT_OURS = "That isn't a blocklist saved by Barnacle.";
const OCEANS = ["Cerulean", "Emerald", "Meridian", "Obsidian"];

function checked(list: unknown): Entry[] {
  const out = new Map<string, Entry>();
  for (const e of (Array.isArray(list) ? list : []).slice(0, 10_000) as Partial<Entry>[]) {
    const name = String(e?.pirate ?? "").trim(), ocean = OCEANS.find((o) => o.toLowerCase() === String(e?.ocean ?? "").toLowerCase());
    if (!ocean || !/^[a-z]{1,30}(-(east|west))?$/i.test(name)) continue;
    const pirate = name.split("-").map((p) => p[0].toUpperCase() + p.slice(1).toLowerCase()).join("-");
    const reason = typeof e.reason === "string" ? e.reason.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200).trim() : "";
    out.set(`${ocean} ${pirate}`, { pirate, ocean, ...(reason ? { reason } : {}), ...(Number.isFinite(e.expiresAt) && e.expiresAt! > 0 ? { expiresAt: e.expiresAt } : {}) });
  }
  return [...out.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, e]) => e);
}
function saveList(entries: unknown): string {
  const pirates = checked(entries);
  if (!pirates.length) throw "There's nobody to save.";
  const name = "Barnacle blocklist.json";
  const a = el("a", { download: name, href: URL.createObjectURL(new Blob([JSON.stringify({ format: "barnacle-blocklist", version: 1, pirates }, null, 2)], { type: "application/json" })) });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return name;
}
/** Any one file, read as it is now. */
export function pickOnce(accept = ""): Promise<File | null> {
  return new Promise((done) => {
    const input = el("input", { type: "file", accept });
    input.addEventListener("change", () => done(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => done(null));
    input.click();
  });
}
async function openList(): Promise<Entry[] | null> {
  const file = await pickOnce(".json");
  if (!file) return null;
  let data: { format?: string; version?: number; pirates?: unknown };
  try { data = file.size > 4 << 20 ? {} : JSON.parse((await file.text()).replace(/^\uFEFF/, "")); } catch { throw NOT_OURS; }
  if (data?.format !== "barnacle-blocklist") throw NOT_OURS;
  if (data.version !== 1) throw "That file is from a newer Barnacle. Reload this page first.";
  const pirates = checked(data.pirates);
  if (!pirates.length) throw "There are no pirates in that file.";
  return pirates;
}

// ---------- The rest ----------

/** The app's own "Are you sure?" box: a browser's would stop the page, and its clocks with it. */
function ask(o: { message: string; title?: string; buttons?: unknown }): Promise<string> {
  const pair = o.buttons as { OkCancelCustom?: [string, string]; OkCustom?: string } | string | undefined;
  const [yes, no] = pair === "YesNo" ? ["Yes", "No"] : typeof pair === "object" && pair.OkCancelCustom ? pair.OkCancelCustom : typeof pair === "object" && pair.OkCustom ? [pair.OkCustom, ""] : ["Ok", pair === "OkCancel" ? "Cancel" : ""];
  return new Promise((done) => {
    const back = document.activeElement as HTMLElement | null;
    const end = (answer: string) => { box.remove(); back?.focus?.(); done(answer); };
    const button = (label: string, className: string) => { const b = el("button", { type: "button", className, textContent: label }); b.addEventListener("click", () => end(label)); return b; };
    const ok = button(yes, "primary");
    const box = el("div", { className: "modal lite-ask" }, el("div", { className: "modal-box" }, el("h1", { textContent: o.title ?? "Barnacle" }), ...o.message.split("\n").filter(Boolean).map((t) => el("p", { textContent: t })),
      el("div", { className: "row" }, ok, ...(no ? [button(no, "link")] : []))));
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-modal", "true");
    box.addEventListener("keydown", (e) => { if (e.key === "Escape" && no) { e.stopPropagation(); end(no); } });
    document.body.append(box);
    ok.focus();
  });
}

/** Only a link of ours, or a coffee: the app's own code asks for them. */
const visit = (url: string) => { if (/^https:\/\//.test(url)) window.open(url, "_blank", "noopener"); };

type Args = Record<string, any>;
const COMMANDS: Record<string, (a: Args) => unknown> = {
  read_log: (a) => readLog(a.path, a.offset ?? null),
  read_log_tail: (a) => readTail(a.path, a.maxBytes),
  find_client_windows: () => (following ? [`Puzzle Pirates - ${following.pirate} on the ${following.ocean} ocean`] : []),
  client_in_front: () => false,
  idle_seconds: () => 0,
  find_client_logs: () => [], search_chat_logs: () => [], list_chat_logs: () => [],
  save_list_file: (a) => saveList(a.entries),
  open_list_file: () => openList(),
  open_history_window: () => { window.open("/try/app/history", "barnacle-history"); },
  /** Our server passes on the game's public list: the game's own page can't be read from another site's. */
  fetch_blockades: async (a) => {
    const res = await fetch(`/try/blockades?ocean=${encodeURIComponent(String(a.ocean).toLowerCase())}`);
    if (!res.ok) throw `the list didn't answer (${res.status})`;
    return res.text();
  },
  fix_info: () => ({ using: 0, waiting: null, notes: "" }),
  fix_check: () => ({ using: 0, waiting: null, notes: "" }),
  dock_to_client: () => "off",
  "plugin:app|version": () => import.meta.env.VITE_VERSION,
  "plugin:event|listen": () => 1,
  "plugin:dialog|message": (a) => ask(a as { message: string }),
  "plugin:opener|open_url": (a) => visit(String(a.url)),
};
/** Asked for, but only the Windows app has them: the parts they belong to carry its badge. */
const WINDOWS_ONLY = new Set(["game_command", "lists_api", "discord_notify", "start_login_listener", "fetch_pirate_page", "fetch_trophy_page", "open_page_window", "open_enemy_window", "plugin:global-shortcut|register"]);

let id = 0;
page.__TAURI_INTERNALS__ = {
  metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main", windowLabel: "main" } },
  transformCallback: () => ++id, unregisterCallback: () => {},
  invoke: async (cmd: string, args: Args = {}) => {
    if (WINDOWS_ONLY.has(cmd)) throw "Only the Windows app can do this.";
    return (await COMMANDS[cmd]?.(args)) ?? null;
  },
};
page.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
