// Barney's pop-up over the game (2.0): a small see-through window with him, what he says, and a ring around what he points at.
// It takes no clicks (they go to the game) and does nothing but show what biz-pointer.ts wrote down for it.
import { barneyMayMove } from "./barney-react";
import { face } from "./biz-art";
import { BUSINESS_TIP } from "./biz-db";
import { DONE, type Placed } from "./biz-tips";
import { $, el } from "./util";

let had = "";
function draw() {
  document.body.classList.toggle("barney-still", !barneyMayMove());
  const text = localStorage.getItem(BUSINESS_TIP) ?? "";
  if (!text || text === had) return;
  had = text;
  const t = JSON.parse(text) as Omit<Placed, "x" | "y" | "w" | "h">, px = (n: number) => `${n / (devicePixelRatio || 1)}px`;
  const ring = $("ring"), box = $("barney");
  ring.hidden = !t.mark;
  if (t.mark) { const [x, y, w, h] = t.mark; Object.assign(ring.style, { left: px(x), top: px(y), width: px(w), height: px(h) }); }
  const news = box.textContent !== t.text;
  if (news) { box.className = ""; void box.offsetWidth; } // the hop starts again
  box.className = `tip-${t.side} new`;
  Object.assign(box.style, { left: px(t.from), width: px(t.wide) });
  box.replaceChildren(face(t.text === DONE ? "cheer" : "calm"), el("p", { className: "tip-says", textContent: t.text }));
}
draw();
window.addEventListener("storage", draw);
