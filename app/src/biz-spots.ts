// Where Barney's pointers go (2.0): the tabs of the game's pages, and the row of buttons under the shoppe's panel, found in a
// picture of the game by the game's own colours. No reading here.
import { findPanel, is, type Box, type Pixels } from "./biz-see";

const HEAD = 0x2c5f7a, LINE = 0x475a5e, OPEN = 0xc5c7ae, SHUT = 0xb5b79e, BUTTON = 0x5b93bf;

/** The tabs of the page that's open, from left to right. They hang from the page's blue bar, near its top left corner. */
export function findTabs(p: Pixels): Box[] {
  const right = (p.width * 0.7) | 0;
  for (let y = 12; y < Math.min(220, p.height - 60); y++) {
    let any = false;
    for (let x = 6; x < 70; x += 8) if (is(p, x, y, LINE) && is(p, x, y - 1, HEAD)) { any = true; break; }
    if (!any) continue;
    const out: Box[] = [];
    let from = -1;
    for (let x = 4; x < right; x++) {
      const edge = is(p, x, y, LINE);
      if (edge && from < 0) from = x;
      if (edge || from < 0) continue;
      const mid = (from + x) >> 1;
      if (x - from >= 30 && is(p, mid, y - 1, HEAD) && (is(p, mid, y + 3, OPEN) || is(p, mid, y + 3, SHUT))) out.push({ x0: from, x1: x, y0: y, y1: y + 24 });
      else if (out.length) break;
      from = -1;
    }
    if (out.length) return out;
  }
  return [];
}

/** Whether one of the game's pages is open: its blue bar goes all along the top. */
export function pageOpen(p: Pixels): boolean {
  const to = (p.width * 0.28) | 0;
  for (let y = 2; y < 70 && y < p.height; y += 3) {
    let all = true;
    for (let x = 16; all && x < to; x += 6) all = is(p, x, y, HEAD);
    if (all) return true;
  }
  return false;
}

/** The buttons under the panel, from the top. They all have the same size and stand under each other. */
export function findButtons(p: Pixels, panel: NonNullable<ReturnType<typeof findPanel>>): Box[] {
  const { x0, x1, y1 } = panel.box, out: Box[] = [];
  for (let y = y1; y < p.height - 26; y++) {
    // The writing starts further in, so just inside the left edge there's only the button's blue
    let from = -1, to = -1;
    for (let x = x0; x < (x0 + x1) >> 1; x++) if (is(p, x, y, BUTTON) && is(p, x + 1, y, BUTTON) && is(p, x + 2, y, BUTTON)) { from = x; break; }
    if (from < 0) continue;
    let end = y;
    while (end < p.height && is(p, from + 1, end, BUTTON)) end++;
    if (end - y < 12 || end - y > 30) { y = end; continue; }
    for (let x = x1; x > from; x--) if (is(p, x, (y + end) >> 1, BUTTON)) { to = x; break; }
    if (to - from >= 80) out.push({ x0: from, x1: to, y0: y, y1: end });
    y = end;
  }
  return out;
}

/** What of it matters for a pointer: which page is open, its tabs, and the buttons on the right. */
export interface Spots {
  /** "other": a page without a pointer. Null: none is open. */ page: "inventory" | "prices" | "other" | null;
  inventory: Box | null; prices: Box | null; products: Box | null;
  /** All the tabs together. */ tabs: Box | null;
  buttons: Box[]; records: Box | null; panel: Box | null; width: number; height: number; }
/** `names`: reads what's written in each box, and remembers it while the box looks the same. */
export async function spots(p: Pixels, names: (boxes: Box[]) => Promise<string[]>): Promise<Spots> {
  const panel = findPanel(p), tabs = findTabs(p), buttons = panel ? findButtons(p, panel) : [];
  const out: Spots = { page: tabs.length || pageOpen(p) ? "other" : null, inventory: null, prices: null, products: null, tabs: null, buttons, records: null, panel: panel?.box ?? null, width: p.width, height: p.height };
  if (!panel) return out;
  if (tabs.length) {
    // The slanted corner and the edges stay out of the reading
    const read = await names(tabs.map((b) => ({ x0: b.x0 - 3, x1: b.x1 - 3, y0: b.y0 + 4, y1: b.y1 - 1 }))), at = (r: RegExp) => { const i = read.findIndex((t) => r.test(t)); return i < 0 ? null : tabs[i]; };
    out.tabs = { x0: tabs[0].x0, x1: tabs[tabs.length - 1].x1, y0: tabs[0].y0, y1: tabs[0].y1 };
    const inventory = at(/^\W*inventory/i), products = at(/^\W*products/i), prices = at(/^\W*commodities/i);
    if (inventory) { out.page = "inventory"; out.inventory = inventory; } else if (prices) { out.page = "prices"; out.prices = prices; out.products = products; }
  }
  // On the pages without a pointer nothing more is read, so reading those stays quick
  if (buttons.length && out.page !== "other") {
    const read = await names(buttons.map((b) => ({ x0: b.x0 + 2, x1: b.x1 - 1, y0: b.y0, y1: b.y1 }))), i = read.findIndex((t) => /build|rec.rd/i.test(t));
    if (i >= 0) out.records = buttons[i];
  }
  return out;
}
