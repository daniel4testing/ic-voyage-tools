// Shows Barney's pop-up over the game and takes it away (2.0). What it says is in biz-tips.ts; the app itself puts the window
// over the game and hides it whenever the game isn't in front (game_tip in lib.rs).
import { invoke } from "@tauri-apps/api/core";
import { BUSINESS_TIP, BUSINESS_TIPS } from "./biz-db";
import type { ShoppeReader } from "./biz-read";
import type { Pixels } from "./biz-see";
import { spots, type Spots } from "./biz-spots";
import { due, nextTip, placeTip, wasCopied, type TipStep } from "./biz-tips";
import type { Shoppe } from "./biz-types";

/** How long he stays to say thank you. */
const THANKS_MS = 7000;
/** Opened again this long after they were copied, he explains the records once more. */
const AGAIN_MS = 10 * 60_000;
export const tipsOn = () => localStorage.getItem(BUSINESS_TIPS) !== "off";
export interface Pointer { /** The newest picture of the game. True: it shows a page he points at, which has nothing for Barnacle to read. */ picture: (p: Pixels | null) => Promise<boolean>; /** Something of this shoppe came in. */ copied: (s: Shoppe, what: TipStep) => void; turn: (on: boolean) => void }
export function pointer(o: { reader: ShoppeReader; /** The shoppe you're in, if it's on your list. */ here: () => Shoppe | null }): Pointer {
  let now: Spots | null = null, shown = false, turn = 0, finished = 0, timer = 0, /** How much he was still asking for. */ asking = 0, /** When something last came in, and when that was the records. */ got = 0, records = 0;
  const hide = () => { if (!shown) return; shown = false; void invoke("game_tip", { place: null }).catch(() => undefined); };
  function draw() {
    const s = o.here(), left = s ? due(s) : [], at = Date.now();
    if (now) asking = left.length;
    const tip = now && s && tipsOn() ? nextTip(left, now, { finished: at - finished < THANKS_MS, older: !s.recordsAt || at - s.recordsAt > 7 * 86_400_000, again: at - records > AGAIN_MS, got: at - got < THANKS_MS }) : null;
    const place = tip && placeTip(tip, now!, devicePixelRatio || 1);
    if (!place) return hide();
    const { x, y, w, h, ...says } = place, text = JSON.stringify(says);
    if (localStorage.getItem(BUSINESS_TIP) !== text) localStorage.setItem(BUSINESS_TIP, text);
    shown = true;
    // Said again at every look: the app takes the pop-up away by itself when it doesn't hear anything
    void invoke("game_tip", { place: { x, y, w, h } }).catch(() => { shown = false; });
  }
  return {
    picture: async (p) => {
      const mine = ++turn, s = o.here();
      if (!p || !s || !tipsOn()) { now = null; if (s) asking = 0; hide(); return false; }
      const next = await spots(p, (boxes) => o.reader.labels(p, boxes), now, { buttons: due(s).includes("records") });
      if (mine !== turn) return false;
      now = next;
      draw();
      return next.page === "inventory" || next.page === "prices" || next.page === "records";
    },
    copied: (s, what) => {
      wasCopied(s.id, what);
      got = Date.now();
      if (what === "records") records = got;
      if (asking && !due(s).length) finished = got;
      clearTimeout(timer);
      timer = window.setTimeout(draw, THANKS_MS + 100);
      draw();
    },
    turn: (on) => { if (on) localStorage.removeItem(BUSINESS_TIPS); else { localStorage.setItem(BUSINESS_TIPS, "off"); hide(); } },
  };
}
