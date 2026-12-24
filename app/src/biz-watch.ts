// Watching the game (2.0). While it's switched on, Barnacle looks at the game's window every two seconds, tells by the
// colours whether a shoppe's orders, staff or wages are open, and reads only those. Anything else is dropped unread, and while
// you're in a puzzle it takes no picture at all. It's off every time the window opens, and stops by itself.
import { invoke } from "@tauri-apps/api/core";
import { addsUp, joinOrders, look, type Known, type PageRead, type ShoppeReader } from "./biz-read";
import type { Pixels } from "./biz-see";
import type { Order } from "./biz-types";
import { PUZZLE_NOW } from "./biz-db";

const EVERY_MS = 2000, STOP_AFTER_MS = 15 * 60_000;

/** The picture as it comes from the app: width, height, pixels. Null: the game isn't being used right now. */
export function unpack(b: ArrayBuffer): Pixels | null {
  if (b.byteLength < 8) return null;
  const v = new DataView(b), width = v.getUint32(0, true), height = v.getUint32(4, true);
  return width * height * 4 === b.byteLength - 8 ? { data: new Uint8Array(b, 8), width, height } : null;
}

export interface Watcher { on: () => boolean; start: () => void; stop: (why?: string) => void }
export function watcher(o: { reader: ShoppeReader; known: () => Known; page: (read: PageRead, whole: boolean | null) => Promise<void>; status: (text: string, reading?: boolean) => void }): Watcher {
  let timer = 0, running = false, turn = 0, lastKey = "", lastPage = 0;
  let table: { shoppe: string; rows: (Order | null)[] } | null = null;

  const stop = (why = "") => {
    running = false; turn++;
    clearTimeout(timer);
    lastKey = ""; table = null;
    void o.reader.end();
    o.status(why);
  };
  async function once(mine: number): Promise<void> {
    if (localStorage.getItem(PUZZLE_NOW)) { lastPage = Date.now(); return o.status("Paused while you're in a puzzle."); }
    const raw = await invoke<ArrayBuffer>("game_picture");
    if (mine !== turn) return;
    const p = unpack(raw), seen = p && look(p);
    if (!p || !seen) {
      if (Date.now() - lastPage > STOP_AFTER_MS) return stop("Stopped watching: no shoppe page for 15 minutes.");
      return o.status(p ? "Watching. Open a shoppe's orders, staff or wages in the game." : "Watching. Click on the game to go on.");
    }
    lastPage = Date.now();
    if (seen.key === lastKey) return;
    o.status("Reading…", true);
    const read = await o.reader.read(p, seen, o.known());
    if (mine !== turn) return;
    lastKey = seen.key;
    if (!read.orders && !read.staff && !read.wages) return o.status("Watching. Open a shoppe's orders, staff or wages in the game.");
    if (!read.panel) return o.status("Barnacle can't see which shoppe this is. Click Shoppe on the game's wheel, on the right.");
    let whole: boolean | null = null;
    if (read.orders) {
      const shoppe = `${read.panel.name}|${read.panel.trade}`;
      read.orders.rows = joinOrders(table?.shoppe === shoppe ? table.rows : null, read.orders.rows);
      table = { shoppe, rows: read.orders.rows };
      whole = addsUp(read.orders.rows, read.orders.escrow);
    }
    await o.page(read, whole);
  }
  const loop = async (mine: number) => {
    try { await once(mine); } catch (e) { if (mine === turn) o.status(`Couldn't look at the game (${String(e)}).`); }
    if (running && mine === turn) timer = window.setTimeout(() => void loop(mine), EVERY_MS);
  };
  return {
    on: () => running,
    start: () => { if (running) return; running = true; lastPage = Date.now(); o.status("Watching. Open a shoppe's orders, staff or wages in the game."); void loop(++turn); },
    stop,
  };
}
