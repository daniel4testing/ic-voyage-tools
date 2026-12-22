// 1.7: tabs in your own order (issue #41). Drag one along the row, or press Ctrl+Shift+Left / Right on it.
// The order covers every tab, the hidden ones too, so they come back where they were. Tabs are opened by
// name everywhere else (showTab in main.ts), so moving them changes nothing but where they sit.
import { load, save } from "./util";

const KEY = "ivt_tab_order";
const DRAG_FROM_PX = 6; // less than this is a click

/**
 * The saved order made safe to use: names Barnacle doesn't have and repeats are dropped, and a tab that's
 * missing (added in a later version) goes right after the one before it in the usual order.
 */
export function tabOrder(saved: unknown, usual: readonly string[]): string[] {
  const order = [...new Set(Array.isArray(saved) ? saved : [])].filter((name): name is string => usual.includes(name));
  usual.forEach((name, i) => {
    if (!order.includes(name)) order.splice(i ? order.indexOf(usual[i - 1]) + 1 : 0, 0, name);
  });
  return order;
}

/** Makes the tabs row movable, in the saved order. `moved` runs when the player moves a tab. */
export function setupTabOrder(row: HTMLElement, moved: () => void): { reset: () => void } {
  const tabs = () => [...row.querySelectorAll<HTMLButtonElement>("[data-tab]")];
  const names = () => tabs().map((t) => t.dataset.tab!);
  const usual = names(); // as written in index.html

  const place = (order: string[]) => {
    const byName = new Map(tabs().map((t) => [t.dataset.tab!, t]));
    row.append(...order.map((name) => byName.get(name)!));
  };
  /** Moves a tab past the next one that's showing, on that side. False: it's at the end already. */
  const step = (tab: HTMLButtonElement, side: -1 | 1): boolean => {
    const next = neighbour(tab, side);
    if (!next) return false;
    const focused = document.activeElement === tab;
    if (side < 0) next.before(tab); else next.after(tab);
    if (focused) tab.focus({ preventScroll: true }); // moving it in the page drops the focus
    return true;
  };
  const neighbour = (tab: HTMLButtonElement, side: -1 | 1): HTMLButtonElement | undefined => {
    const showing = tabs().filter((t) => !t.hidden);
    return showing[showing.indexOf(tab) + side];
  };
  const keep = () => { save(KEY, names()); moved(); };

  place(tabOrder(load<unknown>(KEY, null), usual));

  // ---- Dragging: the tab follows the mouse, and the others make room as its middle passes theirs ----
  let drag: { tab: HTMLButtonElement; pointer: number; fromX: number; left: number; before: string[]; moving: boolean } | null = null;

  const finish = (keepIt: boolean) => {
    if (!drag) return;
    const { tab, pointer, before, moving } = drag;
    drag = null;
    if (!moving) return;
    tab.classList.remove("dragging");
    tab.style.transform = "";
    if (row.hasPointerCapture(pointer)) row.releasePointerCapture(pointer);
    if (!keepIt) place(before);
    else if (names().join() !== before.join()) keep();
  };

  row.addEventListener("pointerdown", (e) => {
    const tab = (e.target as Element).closest<HTMLButtonElement>("[data-tab]");
    if (!tab || e.button !== 0 || !e.isPrimary) return;
    drag = { tab, pointer: e.pointerId, fromX: e.clientX, left: tab.offsetLeft, before: names(), moving: false };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    if (!(e.buttons & 1)) return finish(true); // let go outside the window
    const { tab } = drag;
    if (!drag.moving) {
      if (Math.abs(e.clientX - drag.fromX) < DRAG_FROM_PX) return;
      drag.moving = true;
      tab.classList.add("dragging");
      row.setPointerCapture(e.pointerId); // also keeps the drop from counting as a click on the tab
    }
    const middle = (t: HTMLElement) => t.offsetLeft + t.offsetWidth / 2;
    const at = drag.left + e.clientX - drag.fromX;
    for (const side of [-1, 1] as const) {
      for (let next = neighbour(tab, side); next && (at + tab.offsetWidth / 2 - middle(next)) * side > 0; next = neighbour(tab, side)) step(tab, side);
    }
    const first = tabs().find((t) => !t.hidden)!, last = tabs().filter((t) => !t.hidden).pop()!;
    const end = last.offsetLeft + last.offsetWidth - tab.offsetWidth;
    tab.style.transform = `translateX(${Math.min(Math.max(at, first.offsetLeft), end) - tab.offsetLeft}px)`;
  });
  window.addEventListener("pointerup", (e) => { if (e.pointerId === drag?.pointer) finish(true); });
  window.addEventListener("pointercancel", (e) => { if (e.pointerId === drag?.pointer) finish(false); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && drag?.moving) finish(false); });

  row.addEventListener("keydown", (e) => {
    if (!e.ctrlKey || !e.shiftKey || e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || drag?.moving) return;
    const tab = (e.target as Element).closest<HTMLButtonElement>("[data-tab]");
    if (!tab) return;
    e.preventDefault();
    if (step(tab, e.key === "ArrowLeft" ? -1 : 1)) keep();
  });

  return { reset: () => { localStorage.removeItem(KEY); place(usual); } };
}
