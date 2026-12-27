// Watching the game (2.0). While it's switched on, Barnacle looks at the game's window about twice a second, tells by the
// colours whether a shoppe's orders, staff or wages are open, and reads only those. Elsewhere in a
// shoppe it reads only the panel that says which shoppe it is. Anything else is dropped unread, and while
// you're in a puzzle it takes no picture at all. It's off every time the window opens, and stops by itself.
import { invoke } from "@tauri-apps/api/core";
import { allRows, scrolled, type Scrolled } from "./biz-scroll";
import { addsUp, look, type Known, type PageRead, type ShoppeReader } from "./biz-read";
import { findPanel, print, type Pixels } from "./biz-see";
import type { PanelRead } from "./biz-parse";
import type { Order } from "./biz-types";
import { PUZZLE_NOW } from "./biz-db";
import type { Place } from "./biz-copies";
import { findRecords, pageOpen } from "./biz-spots";
import type { StepKey } from "./biz-setup";

/** Twice a second, so Barney is there almost at once. On a slow PC it takes longer breaks: at most a fifth of the time is spent looking. */
const EVERY_MS = 500, STOP_AFTER_MS = 15 * 60_000, EMPTY_MS = 1500;

/** The picture as it comes from the app: width, height, pixels. Null: the game isn't being used right now. */
export function unpack(b: ArrayBuffer): Pixels | null {
  if (b.byteLength < 8) return null;
  const v = new DataView(b), width = v.getUint32(0, true), height = v.getUint32(4, true);
  return width * height * 4 === b.byteLength - 8 ? { data: new Uint8Array(b, 8), width, height } : null;
}

export interface Watcher { on: () => boolean; start: () => void; stop: (why?: string) => void; /** Looks again at which shoppe you're in, even when nothing changed. */ recheck: () => void; /** When a picture last showed which shoppe you're in. */ place: () => Place }
export function watcher(o: { reader: ShoppeReader; /** What was seen, before it's read. Null: nothing, because the game isn't in front, you're in a puzzle or it stopped. */ picture: (p: Pixels | null) => Promise<boolean>; known: () => Known; /** You went into another shoppe: which one isn't read yet. */ moving: () => void; /** You're in this shoppe. `page`: with one of its own pages open, which is read next. */ where: (panel: PanelRead, page: boolean) => string; page: (read: PageRead, whole: boolean | null) => Promise<void>; /** You opened a page again that still looks the way it was read. */ same: (panel: PanelRead, page: StepKey) => void; status: (text: string, reading?: boolean) => void }): Watcher {
  let timer = 0, running = false, turn = 0, lastKey = "", /** What that page was, when something on it could be read. */ lastWas: StepKey | null = null, emptyKey = "", emptySince = 0, lastPanel = 0, place = "", lastPage = 0, here: PanelRead | null = null, back = false, sure = 0, away = false, /** When a picture last showed the game without a page open and without the shoppe's panel: you may have gone somewhere else. */ walked = 0;
  let table: { shoppe: string; seen: Scrolled } | null = null;

  const stop = (why = "") => {
    running = false; turn++;
    clearTimeout(timer);
    lastKey = ""; lastWas = null; emptyKey = ""; lastPanel = 0; place = ""; here = null; back = false; sure = 0; away = false; walked = 0; table = null;
    void o.picture(null);
    o.reader.end();
    o.status(why);
  };
  /** Which shoppe you're in, read before anything else. True: it's another one than before. */
  async function settle(p: Pixels, panel: NonNullable<ReturnType<typeof findPanel>>, mine: number, page: boolean): Promise<boolean> {
    const at = print(p, panel.box);
    if (at === lastPanel) return false;
    sure = 0; // until it's known, nothing you copy goes to the shoppe from before
    o.moving();
    o.status("Reading which shoppe this is…", true);
    const read = await o.reader.where(p, panel, o.known());
    if (mine !== turn) return true;
    lastPanel = at; here = read; back = false;
    place = here ? o.where(here, page) : "";
    return true;
  }
  async function once(mine: number): Promise<void> {
    if (localStorage.getItem(PUZZLE_NOW)) { lastPage = Date.now(); void o.picture(null); return o.status("Paused while you're in a puzzle."); }
    const began = Date.now(), raw = await invoke<ArrayBuffer>("game_picture");
    if (mine !== turn) return;
    const p = unpack(raw), pointed = await o.picture(p);
    if (mine !== turn) return;
    const seen = p && !pointed ? look(p) : null;
    if (!p || !seen) {
      if (Date.now() - lastPage > STOP_AFTER_MS) return stop("Stopped watching: no shoppe page for 15 minutes.");
      // Which shoppe you're in, so what you copy there goes to the right one
      const panel = p && findPanel(p);
      if (p) away = true;
      if (p && !panel && !pageOpen(p) && !findRecords(p, true)) walked = began;
      if (p && panel) {
        if (await settle(p, panel, mine, false)) lastPage = Date.now();
        if (mine !== turn) return;
        // Back from one of its pages: it may have been added to your list there
        if (back && here) place = o.where(here, false);
        back = false;
        sure = began;
      }
      if (panel && place) return o.status(place);
      return o.status(p ? "Watching. Open a shoppe's orders, staff or wages in the game." : "Watching. Click on the game to go on.");
    }
    lastPage = Date.now();
    back = true;
    const other = !!seen.panel && await settle(p, seen.panel, mine, true), again = away;
    if (mine !== turn) return;
    if (seen.panel) sure = began;
    away = false;
    if (seen.key === lastKey && again && here && lastWas) o.same(here, lastWas);
    if (seen.key === lastKey) { if (other && place) o.status(place); return; }
    o.status("Reading…", true);
    const read = await o.reader.read(p, seen, o.known());
    if (mine !== turn) return;
    // The game can show the table a moment before what's in it: no orders counts once it stays that way
    if (read.orders && !read.orders.rows.length) {
      if (emptyKey !== seen.key) { emptyKey = seen.key; emptySince = began; }
      if (began - emptySince < EMPTY_MS) return;
    }
    emptyKey = "";
    lastKey = seen.key;
    lastWas = read.orders ? "orders" : read.staff ? "staff" : read.wages ? "wages" : null; // null: another table that looks like the orders
    if (!read.orders && !read.staff && !read.wages) return o.status("Watching. Open a shoppe's orders, staff or wages in the game.");
    if (!read.panel) return o.status("Barnacle can't see which shoppe this is. Click Shoppe on the game's wheel, on the right.");
    let whole: boolean | null = null;
    if (read.orders) {
      const shoppe = `${read.panel.name}|${read.panel.trade}`;
      if (read.orders.view) {
        table = { shoppe, seen: scrolled(table?.shoppe === shoppe ? table.seen : null, read.orders.view) };
        read.orders.rows = allRows(table.seen);
      }
      whole = addsUp(read.orders.rows, read.orders.escrow);
    }
    await o.page(read, whole);
  }
  const loop = async (mine: number) => {
    const began = performance.now();
    try { await once(mine); } catch (e) { if (mine === turn) o.status(`Couldn't look at the game (${String(e)}).`); }
    if (running && mine === turn) timer = window.setTimeout(() => void loop(mine), Math.max(EVERY_MS, Math.min(3000, (performance.now() - began) * 4)));
  };
  return {
    on: () => running,
    start: () => { if (running) return; running = true; lastPage = Date.now(); o.status("Watching. Open a shoppe's orders, staff or wages in the game."); void loop(++turn); },
    stop,
    recheck: () => { lastPanel = 0; },
    place: () => ({ at: sure, panel: here, walked }),
  };
}
