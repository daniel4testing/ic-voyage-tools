// Where Barney's pointers go (2.0): the tabs of the game's pages, and the row of buttons under the shoppe's panel, found in a
// picture of the game by the game's own colours. No reading here.
import { findPanel, is, type Box, type Pixels } from "./biz-see";

const HEAD = 0x2c5f7a, LINE = 0x475a5e, OPEN = 0xc5c7ae, SHUT = 0xb5b79e, BUTTON = 0x5b93bf, STRIPE = 0xb5b686;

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

/** Whether this colour goes on without a break along most of the page. */
const across = (p: Pixels, y: number, c: number, from: number) => { const to = (p.width * 0.68) | 0; for (let x = from; x < to; x += 3) if (!is(p, x, y, c)) return false; return true; };
/** The list of the Building Records: a thin frame straight on the page, and every other line darker. `was`: it was open a
 * moment ago, so the lines may all be selected by now. */
export function findRecords(p: Pixels, was = false): Box | null {
  // Windows puts an unseen border of some pixels around the window, so everything counts from the frame itself
  for (let y = 20; y < Math.min(200, p.height - 200); y++) {
    if (!across(p, y, LINE, 50) || !is(p, 50, y - 2, OPEN) || !is(p, 50, y + 2, OPEN)) continue;
    let x0 = 50, x1 = 50, y1 = y;
    while (x0 > 0 && is(p, x0 - 1, y, LINE)) x0--;
    while (x1 < p.width && is(p, x1, y, LINE)) x1++;
    while (y1 < p.height && is(p, x0, y1, LINE)) y1++;
    if (y1 - y < 150) return null;
    for (let at = y + 10; !was && at < y1; at++) if (across(p, at, STRIPE, x0 + 20)) was = true;
    return was ? { x0, x1, y0: y, y1 } : null;
  }
  return null;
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
  /** "other": a page without a pointer. Null: none is open. */ page: "inventory" | "prices" | "records" | "other" | null;
  inventory: Box | null; prices: Box | null; products: Box | null;
  /** All the tabs together. */ tabs: Box | null;
  buttons: Box[]; /** The button that opens them. */ records: Box | null; /** Their list, when it's open. */ list: Box | null; panel: Box | null; width: number; height: number; }
/** `names`: reads what's written in each box, and remembers it while the box looks the same. `before`: what was seen last. `o.buttons`: whether the buttons matter now. */
export async function spots(p: Pixels, names: (boxes: Box[]) => Promise<string[]>, before: Spots | null = null, o = { buttons: true }): Promise<Spots> {
  const panel = findPanel(p), tabs = findTabs(p), buttons = panel ? findButtons(p, panel) : [];
  const out: Spots = { page: tabs.length || pageOpen(p) ? "other" : null, inventory: null, prices: null, products: null, tabs: null, buttons, records: null, list: null, panel: panel?.box ?? null, width: p.width, height: p.height };
  if (!panel) return out;
  if (tabs.length) {
    // The slanted corner and the edges stay out of the reading
    const read = await names(tabs.map((b) => ({ x0: b.x0 - 3, x1: b.x1 - 3, y0: b.y0 + 4, y1: b.y1 - 1 }))), at = (r: RegExp) => { const i = read.findIndex((t) => r.test(t)); return i < 0 ? null : tabs[i]; };
    out.tabs = { x0: tabs[0].x0, x1: tabs[tabs.length - 1].x1, y0: tabs[0].y0, y1: tabs[0].y1 };
    const inventory = at(/^\W*inventory/i), products = at(/^\W*products/i), prices = at(/^\W*commodities/i);
    if (inventory) { out.page = "inventory"; out.inventory = inventory; } else if (prices) { out.page = "prices"; out.prices = prices; out.products = products; }
  }
  else if (out.page === "other") {
    out.list = findRecords(p, before?.page === "records");
    if (out.list) out.page = "records";
  }
  // On the pages without a pointer nothing more is read, so reading those stays quick
  if (o.buttons && buttons.length && !out.page) {
    const read = await names(buttons.map((b) => ({ x0: b.x0 + 2, x1: b.x1 - 1, y0: b.y0, y1: b.y1 }))), i = read.findIndex((t) => /build|rec.rd/i.test(t));
    if (i >= 0) out.records = buttons[i];
  }
  return out;
}
