// My page (2.0): talking to the server, and putting the page together. Used by the My page window, and by the main window,
// which sends a page that's on again after each pillage.
import { invoke } from "@tauri-apps/api/core";
import { cleanContent, type Content, type Look, type ShoppeCard } from "../../worker/src/page-view";
import { getToken } from "./auth";
import { loadAll } from "./biz-db";
import { historyWorker } from "./history-ask";
import { load, save } from "./util";
import { WORKER_URL } from "./config";

export interface MyPage { key: string; ocean: string; pirate: string; on: boolean; paused: boolean; takenDown: boolean; look: Look | null; content: Content | null; updatedAt: number }
export interface Reply<T> { status: number; data: T & { error?: string } }
export async function pagesApi<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<Reply<T>> {
  const token = getToken();
  if (!token) return { status: 401, data: { error: "Sign in with Discord first." } as never };
  const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/pages${path}`, method, token, json: body === undefined ? null : JSON.stringify(body), etag: null });
  let data = null;
  try { data = JSON.parse(res.body); } catch { /* not JSON */ }
  return { status: res.status, data: data ?? { error: `The server answered ${res.status}.` } };
}

/** What this PC knows of each pirate's page. `shoppes`: the ones that show, by name and trade, with their line. */
export interface Kept { on: boolean; look: Look; shoppes: Record<string, string> }
const KEY = "ivt_pages";
export const kept = (who: string): Kept | null => load<Record<string, Kept>>(KEY, {})[who] ?? null;
export function keep(who: string, k: Kept | null) {
  const all = load<Record<string, Kept>>(KEY, {});
  if (k) all[who] = k; else delete all[who];
  save(KEY, all);
}
export const shoppeKey = (s: { name: string; trade: string }) => `${s.name}|${s.trade}`;

/** Which PC this is, for the server: a random name, made here once. */
function pcName(): string {
  let id = localStorage.getItem("ivt_page_pc");
  if (!id) localStorage.setItem("ivt_page_pc", (id = crypto.randomUUID().slice(0, 12)));
  return id;
}

/** Everything the sections that are on show, from the history and the shoppes on this PC. */
export async function buildContent(who: string, k: Kept, before: Content | null): Promise<Content> {
  const w = historyWorker();
  try {
    await w.ask({ ask: "load", who });
    const counted = (await w.ask({ ask: "page", on: k.look.on })).page!;
    const out: Content = { ...counted, pc: pcName() };
    if (k.look.on.includes("shoppes")) {
      const here = (await loadAll()).shoppes.filter((s) => s.ocean === who.split("@")[1]);
      // One that was put on the page from another PC stays as it was
      out.shoppes = Object.entries(k.shoppes).flatMap(([key, about]): ShoppeCard[] => {
        const s = here.find((x) => shoppeKey(x) === key), was = before?.shoppes?.find((x) => shoppeKey(x) === key);
        return s ? [{ name: s.name, trade: s.trade, island: s.island || null, role: s.role, about }] : was ? [{ ...was, about }] : [];
      });
    }
    return cleanContent(out, k.look.on) ?? out;
  } finally { w.end(); }
}
export async function sendPage(who: string, k: Kept, before: Content | null) {
  const [pirate, ocean] = who.split("@");
  return pagesApi<{ page: MyPage }>("POST", "/save", { pirate, ocean, on: k.on, look: k.look, content: k.on ? await buildContent(who, k, before) : null });
}

// ---------- Between the windows ----------

/** localStorage: whose page the window is about, and what to listen for in the chat log. */
export const PAGE_WHO = "ivt_page_window";
export const PAGE_LISTEN = "ivt_page_phrase";
export interface Listen { who: string; phrase: string; until: number }
export const PAGE_CHANNEL = "barnacle-page";
export type PageNote = { said: string; who: string; at: string } | { signIn: true } | { signedIn: string | null };
