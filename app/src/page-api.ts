// My page (2.0): talking to the server, and putting the page together. Used by the My page window, and by the main window,
// which sends a page that's on again after each pillage.
import { gameBadges } from "./game-badges";
import { invoke } from "@tauri-apps/api/core";
import { cleanContent, dutyWithout, type Content, type Look, type ShoppeCard } from "../../worker/src/page-view";
import { getToken } from "./auth";
import { loadAll } from "./biz-db";
import type { Shoppe } from "./biz-types";
import { dutyStats, readDuty } from "./duty-stats";
import { historyWorker } from "./history-ask";
import { SHOPPES } from "./edition";
import { load, save } from "./util";
import { WORKER_URL } from "./config";

export interface MyPage { key: string; /** After barnacle.here/: the pirate's ocean and name, unless the admin changed it. */ address: string; ocean: string; pirate: string; on: boolean; paused: boolean; takenDown: boolean; /** Made before 2.0 came out. */ first?: boolean; look: Look | null; content: Content | null; updatedAt: number }
export interface Reply<T> { status: number; data: T & { error?: string } }
export async function pagesApi<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<Reply<T>> {
  const token = getToken();
  if (!token) return { status: 401, data: { error: "Sign in with Discord first." } as never };
  const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/pages${path}`, method, token, json: body === undefined ? null : JSON.stringify(body), etag: null });
  let data = null;
  try { data = JSON.parse(res.body); } catch { /* not JSON */ }
  return { status: res.status, data: data ?? { error: `The server answered ${res.status}.` } };
}

/** A link that shows one badge under it in Discord. */
export const badgeLink = (who: string, k: Kept, id: string) => `https://barnacle.here/${k.address ?? who.split("@").reverse().join("/").toLowerCase()}?badge=${id}`;
/** What the page says about a shoppe: your line, whether it's hiring, and which things it sells, with or without their prices. */
export interface Shown { about: string; hiring: boolean; sells: string[]; prices: boolean }
/** What this PC knows of each pirate's page. `shoppes`: the ones that show, by name and trade. */
export interface Kept { on: boolean; look: Look; shoppes: Record<string, Shown>; /** The Shoppes section was switched on from a shoppe, and the server doesn't know yet. */ turnOn?: boolean; /** After barnacle.here/, as the server last said. */ address?: string }
export const PAGES_KEY = "ivt_pages", KEY = PAGES_KEY;
export const kept = (who: string): Kept | null => load<Record<string, Kept>>(KEY, {})[who] ?? null;
export function keep(who: string, k: Kept | null) {
  const all = load<Record<string, Kept>>(KEY, {});
  if (k) all[who] = k; else delete all[who];
  save(KEY, all);
}
/** The pirate on this ocean whose page this PC keeps: the one being played, or else the first. */
export function pageOn(ocean: string, me: string): string | null {
  const all = Object.keys(load<Record<string, Kept>>(KEY, {})).filter((w) => w.endsWith(`@${ocean}`));
  return all.find((w) => w === `${me}@${ocean}`) ?? all[0] ?? null;
}
/** Something the shoppe sells right now: at its minimum the game stops selling it. */
export const onSale = (s: Shoppe, item: string) => s.stock.find((l) => l.item === item && l.sell !== null && l.have > l.min) ?? null;
export const shownAs = (c: ShoppeCard): Shown => ({ about: c.about, hiring: !!c.hiring, sells: (c.sells ?? []).map((x) => x.item), prices: !c.sells?.length || c.sells.some((x) => x.price !== null) });
export function cardOf(s: Shoppe, v: Shown): ShoppeCard {
  const sells = v.sells.flatMap((item) => { const l = onSale(s, item); return l ? [{ item, price: v.prices ? l.sell : null }] : []; });
  return { name: s.name, trade: s.trade, island: s.island || null, role: s.role, about: v.about, ...(v.hiring ? { hiring: true } : {}), ...(sells.length ? { sells } : {}), ...(sells.length && v.prices && s.stockAt ? { pricedAt: s.stockAt } : {}) };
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
    if (k.look.on.includes("duty")) {
      const text = await readDuty(who).catch(() => null), hide = k.look.hide ?? [];
      // None on this PC: the page keeps what another one sent
      out.duty = (text && dutyStats(text, hide, pcName(), Date.now())) || (before?.duty && dutyWithout(before.duty, hide));
    }
    if (k.look.on.includes("badges")) {
      const n = { ...(await w.ask({ ask: "badges" })).badges!, ...gameBadges() };
      out.badges = Object.entries(n).map(([id, n]) => ({ id, n })).filter((b) => !k.look.hideBadges?.includes(b.id)); // cleanContent leaves out the ones that aren't earned
    }
    if (k.look.on.includes("shoppes")) {
      const here = !SHOPPES ? [] : (await loadAll()).shoppes.filter((s) => s.ocean === who.split("@")[1]);
      // One that was put on the page from another PC stays as it was
      out.shoppes = Object.entries(k.shoppes).flatMap(([key, v]): ShoppeCard[] => {
        const s = here.find((x) => shoppeKey(x) === key), was = before?.shoppes?.find((x) => shoppeKey(x) === key);
        return s ? [cardOf(s, v)] : was ? [{ ...was, about: v.about, hiring: v.hiring || undefined }] : [];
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
/** Set when a badge's card opens My page: badges are switched on there. */
export const PAGE_BADGES = "ivt_page_badges";
export const PAGE_LISTEN = "ivt_page_phrase";
export interface Listen { who: string; phrase: string; until: number }
export const PAGE_CHANNEL = "barnacle-page";
export type PageNote = { said: string; who: string; at: string } | { signIn: true } | { signedIn: string | null };
