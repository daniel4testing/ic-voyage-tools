// Watching the game (2.0). While it's switched on, Barnacle looks at the game's window about twice a second, tells by the
// colours whether a shoppe's orders, staff or wages are open, and reads only those. Elsewhere in a
// shoppe it reads only the panel that says which shoppe it is. Anything else is dropped unread, and while
// you're in a puzzle it takes no picture at all. It's off every time the window opens, and stops by itself.
import { invoke } from "@tauri-apps/api/core";
import { allRows, scrolled, type Scrolled } from "./biz-scroll";
import { addsUp, look, type Known, type Seen, type PageRead, type ShoppeReader } from "./biz-read";
import { findPanel, print, type Pixels } from "./biz-see";
import type { PanelRead } from "./biz-parse";
import type { Order } from "./biz-types";
import { PUZZLE_NOW } from "./biz-db";
import type { Place } from "./biz-copies";
import { findRecords, pageOpen } from "./biz-spots";
import type { StepKey } from "./biz-setup";

/** Twice a second, so Barney is there almost at once. On a slow PC it takes longer breaks: at most a fifth of the time is spent looking. */
const EVERY_MS = 500, STOP_AFTER_MS = 15 * 60_000, EMPTY_MS = 1500;

/** While it reads a page. Barney asks for it, so the page isn't gone or moved before he's sure of it. */
const HOLD = "Hold still! Don't click, scroll or leave this screen until I'm done.";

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
    o.status("Seeing which shoppe this is. Hold still, stay on this screen.", true);
    const read = await o.reader.where(p, panel, o.known());
    if (mine !== turn) return true;
    lastPanel = at; here = read; back = false;
    place = here ? o.where(here, page) : "";
    return true;
  }
  /** This picture is of the shoppe that was read last. Its panel is gone while you look at your crew or your things on the
   *  game's wheel, and that's fine as long as you never were outside a page without it: then you can't have gone elsewhere. */
  const stillHere = (p: Pixels, seen: Seen) => !!here && (seen.panel ? print(p, seen.panel.box) === lastPanel : walked <= sure);
  /** While a page of the orders is being read, you go on scrolling: what comes by is kept, to be read next. It stops at anything
   *  else than that same table in that same shoppe. Only pictures with something new are kept, and never more than a few. */
  async function gather(p: Pixels, seen: Seen, more: { p: Pixels; seen: Seen }[], mine: number, done: () => boolean) {
    const high = (s: Seen) => (s.table!.bottom - s.table!.rowTop) / s.table!.rowHeight;
    let last = seen, before = seen, wait = EVERY_MS;
    while (seen.table?.total && stillHere(p, seen)) {
      await new Promise((ok) => setTimeout(ok, wait));
      if (done() || mine !== turn || localStorage.getItem(PUZZLE_NOW)) return;
      const began = performance.now(), next = unpack(await invoke<ArrayBuffer>("game_picture")), now = next && look(next);
      if (done() || mine !== turn || !next || !now?.table?.total || !stillHere(next, now)) return;
      wait = Math.max(EVERY_MS, Math.min(3000, (performance.now() - began) * 4));
      lastPage = Date.now();
      if (now.panel) sure = lastPage;
      if (now.key === last.key) continue;
      // The one before it isn't needed when this one still has the end of the one before that
      const near = more.at(-1)?.seen === last && Math.abs(now.table.first - before.table!.first) < high(now) * 0.6;
      if (near) more.pop(); else before = last;
      if (more.length >= 8) more.pop();
      more.push({ p: next, seen: now });
      last = now;
    }
  }
  /** How long the last look took without the reading, which doesn't keep the PC from doing other things. */
  let looked = 0;
  async function once(mine: number): Promise<void> {
    if (localStorage.getItem(PUZZLE_NOW)) { lastPage = Date.now(); void o.picture(null); return o.status("Paused while you're in a puzzle."); }
    const began = Date.now(), raw = await invoke<ArrayBuffer>("game_picture");
    if (mine !== turn) return;
    const p = unpack(raw), pointed = await o.picture(p);
    if (mine !== turn) return;
    const seen = p && !pointed ? look(p) : null;
    looked = Date.now() - began;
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
    o.status(HOLD, true);
    const more: { p: Pixels; seen: Seen }[] = [];
    let done = false;
    const going = gather(p, seen, more, mine, () => done).catch(() => undefined);
    try {
      let shown = 0;
      for (let next: { p: Pixels; seen: Seen } | undefined = { p, seen }; next; next = more.shift()) {
        const read = await o.reader.read(next.p, next.seen, o.known());
        if (mine !== turn) return;
        if (!read.panel && stillHere(next.p, next.seen)) read.panel = here;
        // With more waiting it's only shown now and then
        const show = !more.length || Date.now() - shown > 1500;
        if (!(await took(read, next.seen, began, show))) return;
        if (show) shown = Date.now();
        if (mine !== turn) return;
        if (more.length) o.status(HOLD, true);
      }
    } finally { done = true; void going; }
  }
  /** Something was read: puts it with what was read of that table before. False: there's no use in going on. */
  async function took(read: PageRead, seen: Seen, began: number, show: boolean): Promise<boolean> {
    // The game can show the table a moment before what's in it: no orders counts once it stays that way
    if (read.orders && !read.orders.rows.length) {
      if (emptyKey !== seen.key) { emptyKey = seen.key; emptySince = began; }
      if (began - emptySince < EMPTY_MS) return false;
    }
    emptyKey = "";
    lastKey = seen.key;
    lastWas = read.orders ? "orders" : read.staff ? "staff" : read.wages ? "wages" : null; // null: another table that looks like the orders
    if (!read.orders && !read.staff && !read.wages) { o.status("Watching. Open a shoppe's orders, staff or wages in the game."); return false; }
    if (!read.panel) { o.status("Barnacle can't see which shoppe this is. Click Shoppe on the game's wheel, on the right."); return false; }
    let whole: boolean | null = null;
    if (read.orders) {
      const shoppe = `${read.panel.name}|${read.panel.trade}`;
      if (read.orders.view) {
        table = { shoppe, seen: scrolled(table?.shoppe === shoppe ? table.seen : null, read.orders.view) };
        read.orders.rows = allRows(table.seen);
      }
      whole = addsUp(read.orders.rows, read.orders.escrow);
    }
    if (show) await o.page(read, whole);
    return true;
  }
  const loop = async (mine: number) => {
    looked = 0;
    try { await once(mine); } catch (e) { if (mine === turn) o.status(`Couldn't look at the game (${String(e)}).`); }
    if (running && mine === turn) timer = window.setTimeout(() => void loop(mine), Math.max(EVERY_MS, Math.min(3000, looked * 4)));
  };
  return {
    on: () => running,
    start: () => { if (running) return; running = true; lastPage = Date.now(); o.status("Watching. Open a shoppe's orders, staff or wages in the game."); void loop(++turn); },
    stop,
    recheck: () => { lastPanel = 0; },
    place: () => ({ at: sure, panel: here, walked }),
  };
}
