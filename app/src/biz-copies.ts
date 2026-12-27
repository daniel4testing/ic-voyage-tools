// What you copy in the game goes into Barnacle by itself (2.0), while it watches: double-click the tab of a table, or select
// Building Records and press Ctrl+C. The app only opens what the game itself copied (game_copy in lib.rs), and only the
// game's tables and records are used. It waits for the next picture of the game, so it goes to the shoppe you're in now.
import { invoke } from "@tauri-apps/api/core";
import type { PanelRead } from "./biz-parse";

const EVERY_MS = 300, WAIT_MS = 8000, /** A picture from just before the copy says where you are too: nobody changes shoppes that quickly. */ FRESH_MS = 3000, /** Without a newer one, the last shoppe you were in counts for this long. */ LAST_MS = 10 * 60_000;

/** The last time a picture showed which shoppe you're in, and when that picture was asked for. */
export interface Place { at: number; panel: PanelRead | null; /** When you may have gone somewhere else: the game was in view without a page and without the panel. */ walked: number }
export interface Copies { start: () => void; stop: () => void; /** You pasted this yourself: it isn't added again. */ pasted: (text: string) => void }
export function copies(o: { /** Whether it's something Barnacle can use. */ known: (text: string) => boolean; place: () => Place; take: (text: string, panel: PanelRead) => void; /** It was copied, but no picture says where. */ lost: () => void }): Copies {
  let timer = 0, turn = 0, mark: number | null = null, waiting: { text: string; at: number } | null = null, by = { text: "", at: 0 };
  async function look(mine: number) {
    const got = await invoke<{ mark: number; text: string | null }>("game_copy", { after: mark });
    if (mine !== turn) return;
    mark = got.mark;
    if (got.text && o.known(got.text) && !(got.text === by.text && Date.now() - by.at < 120_000)) waiting = { text: got.text, at: Date.now() };
    if (!waiting) return;
    const { at, panel, walked } = o.place(), { text } = waiting;
    if (panel && at >= waiting.at - (Date.now() - waiting.at > WAIT_MS && walked <= at ? LAST_MS : FRESH_MS)) { waiting = null; o.take(text, panel); }
    else if (Date.now() - waiting.at > WAIT_MS) { waiting = null; o.lost(); }
  }
  const loop = async (mine: number) => {
    await look(mine).catch(() => undefined); // another program has the clipboard open: the next look gets it
    if (mine === turn) timer = window.setTimeout(() => void loop(mine), EVERY_MS);
  };
  const stop = () => { turn++; clearTimeout(timer); mark = null; waiting = null; };
  return { start: () => { stop(); void loop(turn); }, stop, pasted: (text) => { by = { text, at: Date.now() }; if (waiting?.text === text) waiting = null; } };
}
