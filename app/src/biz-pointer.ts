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
export const tipsOn = () => localStorage.getItem(BUSINESS_TIPS) !== "off";
export interface Pointer { /** The newest picture of the game. */ picture: (p: Pixels | null) => Promise<void>; /** Something of this shoppe came in. */ copied: (s: Shoppe, what: TipStep) => void; turn: (on: boolean) => void }
export function pointer(o: { reader: ShoppeReader; /** The shoppe you're in, if it's on your list. */ here: () => Shoppe | null }): Pointer {
  let now: Spots | null = null, shown = false, turn = 0, finished = 0, timer = 0, /** How much he was still asking for. */ asking = 0;
  const hide = () => { if (!shown) return; shown = false; void invoke("game_tip", { place: null }).catch(() => undefined); };
  function draw() {
    const s = o.here(), left = s ? due(s) : [], thanks = Date.now() - finished < THANKS_MS;
    if (now) asking = left.length;
    const tip = now && s && tipsOn() ? nextTip(left, now, { finished: thanks, older: !s.recordsAt || Date.now() - s.recordsAt > 7 * 86_400_000 }) : null, at = tip && placeTip(tip, now!, devicePixelRatio || 1);
    if (!at) return hide();
    const { x, y, w, h, ...says } = at, text = JSON.stringify(says);
    if (localStorage.getItem(BUSINESS_TIP) !== text) localStorage.setItem(BUSINESS_TIP, text);
    shown = true;
    // Said again at every look: the app takes the pop-up away by itself when it doesn't hear anything
    void invoke("game_tip", { place: { x, y, w, h } }).catch(() => { shown = false; });
  }
  return {
    picture: async (p) => {
      const mine = ++turn;
      if (!p || !tipsOn()) { now = null; return hide(); }
      const s = o.here();
      // Nothing to ask for: nothing more has to be read
      if (!s || (!due(s).length && Date.now() - finished > THANKS_MS)) { now = null; asking = 0; return hide(); }
      const next = await spots(p, (boxes) => o.reader.labels(p, boxes), now);
      if (mine === turn) { now = next; draw(); }
    },
    copied: (s, what) => {
      wasCopied(s.id, what);
      if (asking && !due(s).length) { finished = Date.now(); clearTimeout(timer); timer = window.setTimeout(draw, THANKS_MS + 100); }
      draw();
    },
    turn: (on) => { if (on) localStorage.removeItem(BUSINESS_TIPS); else { localStorage.setItem(BUSINESS_TIPS, "off"); hide(); } },
  };
}
