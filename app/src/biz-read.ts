// Reading a shoppe page off a picture of the game, on this PC, with the reader the booty screenshots use (Tesseract).
// The picture is never saved or sent. Only the orders table, the Staff page and the shoppe's own panel are looked at.
import { BUSINESS_LABELS } from "./biz-db";
import type { Worker as Reader } from "tesseract.js";
import { readCount, readOrder, readPanel, readStaff, type NameLine, type PanelRead, type StaffRead } from "./biz-parse";
import { digitsIn } from "./biz-digits";
import { exact, findPanel, findStaff, findTable, findWages, ink, inkPrint, picked, print, writing, type Box, type Pixels, type Table } from "./biz-see";
import type { View } from "./biz-scroll";
import { LABORS, type Order, type PerLabor } from "./biz-types";

export interface OrdersRead { /** One place for each row of the whole table; null where it was scrolled out of sight. */ rows: (Order | null)[]; escrow: number | null; /** Only what's in view, to put a long table together while it's scrolled. */ view?: View }
export interface PageRead { panel: PanelRead | null; orders: OrdersRead | null; staff: StaffRead | null; /** What the shoppe pays for an hour of each labor; null where a number couldn't be read. */ wages?: PerLabor<number | null> | null; /** What it charges buyers for them. */ charged?: PerLabor<number | null> | null }
/** Names that are already known, so a letter read wrong can be put right. */
export interface Known { items: string[]; names: string[] }

export interface Seen { panel: ReturnType<typeof findPanel>; table: Table | null; staff: ReturnType<typeof findStaff>; wages: ReturnType<typeof findWages>; key: string }
/** What's on the picture, without reading it. Null: not a shoppe's orders, staff or wages. */
export function look(p: Pixels): Seen | null {
  const table = findTable(p), staff = table ? null : findStaff(p), wages = table || staff ? null : findWages(p);
  if (!table && !staff && !wages) return null;
  const panel = findPanel(p);
  const parts: Box[] = [...(panel ? [panel.box, panel.below] : []), ...(table ? [{ x0: table.head.x0, x1: Math.min(p.width, table.head.x1 + 14), y0: table.head.y0, y1: table.bottom }] : []), ...(staff ? [staff.list, staff.detail, staff.bottom] : []), ...(wages ? [wages.title, ...wages.fields, ...wages.charged] : [])];
  return { panel, table, staff, wages, key: parts.map((b) => print(p, b)).join() };
}

/** `doubt`: a number that was read in two ways. */
type Cell = { text: string; doubt: boolean };
type Line = { text: string; y0: number; y1: number; /** 0 to 100. */ sure: number };
const BY = 3; // the game's writing is small: the reader does better with it larger

export interface ListRow { y0: number; y1: number; open: boolean; print: number }
/** The same list, not scrolled: only the pirate who was picked and the one who is now look different. */
export function sameList(before: ListRow[], now: ListRow[]): boolean {
  if (!now.length || before.length !== now.length) return false;
  const same = now.map((r, i) => r.print === before[i].print && r.y0 === before[i].y0);
  return now.every((r, i) => same[i] || ((r.open || before[i].open) && Math.abs(r.y0 + r.y1 - before[i].y0 - before[i].y1) <= 4)) && (now.length <= 2 || same.some(Boolean));
}

const labelsKnown = (): Record<string, string> => { try { const m = JSON.parse(localStorage.getItem(BUSINESS_LABELS) ?? "{}"); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch { return {}; } };

export class ShoppeReader {
  private reader: Promise<Reader> | null = null;
  /** What was read of a part that still looks exactly the same: a click on a pirate changes little of the page. */
  private kept = new Map<string, Line[]>();
  /** What was read in each cell of the orders, by what it looks like: the same order further up, or the same buyer again, isn't read again. */
  private cells = new Map<string, Cell>();
  /** The Staff page's list as it was last read. */
  private list: { page: string; rows: ListRow[]; names: NameLine[] } | null = null;
  private start(): Promise<Reader> {
    return (this.reader ??= (async () => {
      const files = new URL("ocr/", document.baseURI).href;
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, { workerPath: `${files}worker.js`, corePath: `${files}core.js`, langPath: files.slice(0, -1), workerBlobURL: false, cacheMethod: "none", gzip: true });
    })());
  }
  /** How many readings are going on, and whether it was asked to end meanwhile. */
  private runs = 0;
  private ending = false;
  /** One reading. Taking the reader away in the middle would leave it waiting for ever, so it ends after the last one. */
  private async run<T>(f: () => Promise<T>): Promise<T> {
    this.runs++;
    try { return await f(); } finally { if (!--this.runs && this.ending) this.close(); }
  }
  private close() { this.ending = false; this.kept.clear(); this.list = null; const r = this.reader; this.reader = null; void r?.then((x) => x.terminate()).catch(() => undefined); }
  /** Ends the reader and frees its memory, once it's done with what it's reading. It starts again by itself when it's needed. */
  end() { if (this.runs) this.ending = true; else this.close(); }

  /** The lines of writing in one part of the picture, with where they are. */
  private async lines(p: Pixels, box: Box, only = "", single = false): Promise<Line[]> {
    if (box.x1 - box.x0 < 8 || box.y1 - box.y0 < 8) return [];
    const key = [box.x0, box.x1, box.y0, box.y1, only, single, exact(p, box)].join(), had = this.kept.get(key);
    if (had) return had;
    const out = await this.recognize(ink(p, box), only, single, box.y0);
    if (this.kept.size >= 90) this.kept.delete(this.kept.keys().next().value!);
    this.kept.set(key, out);
    return out;
  }
  /** The reader itself. `top`: where the first row of pixels is in the picture. */
  private async recognize(i: { grey: Uint8ClampedArray; width: number; height: number }, only: string, single: boolean, top: number): Promise<Line[]> {
    const { PSM } = await import("tesseract.js"), edge = 8;
    const small = document.createElement("canvas");
    small.width = i.width + edge * 2; small.height = i.height + edge * 2;
    const g = small.getContext("2d")!, d = g.createImageData(small.width, small.height);
    d.data.fill(255);
    for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) { const at = ((y + edge) * small.width + x + edge) * 4; d.data[at] = d.data[at + 1] = d.data[at + 2] = i.grey[y * i.width + x]; }
    g.putImageData(d, 0, 0);
    const big = document.createElement("canvas");
    big.width = small.width * BY; big.height = small.height * BY;
    const b = big.getContext("2d")!;
    b.imageSmoothingQuality = "high";
    b.drawImage(small, 0, 0, big.width, big.height);
    const reader = await this.start();
    await reader.setParameters({ tessedit_pageseg_mode: single ? PSM.SINGLE_LINE : PSM.SINGLE_BLOCK, tessedit_char_whitelist: only });
    const { data } = await reader.recognize(big, {}, { blocks: true, text: false });
    return (data.blocks ?? []).flatMap((k) => k.paragraphs.flatMap((q) => q.lines)).map((l) => ({ text: l.text.trim(), sure: l.confidence, y0: top + l.bbox.y0 / BY - edge, y1: top + l.bbox.y1 / BY - edge })).filter((l) => l.text);
  }
  /** What's written in each of these cells, all as high as the others. Only those that look like nothing read before go to the
   *  reader, under each other in one picture: that's where nearly all the time goes. */
  private async texts(p: Pixels, boxes: Box[], only = ""): Promise<Cell[]> {
    const all = boxes.map((b) => { const i = ink(p, b); const look = inkPrint(i); return { i, look: look && only + look }; }), left = [...new Map(all.filter((c) => c.look && !this.cells.has(c.look)).map((c) => [c.look, c.i])).entries()];
    if (left.length) {
      const wide = Math.max(...left.map(([, i]) => i.width)), high = Math.max(...left.map(([, i]) => i.height)) + 1, grey = new Uint8ClampedArray(wide * high * left.length).fill(255);
      left.forEach(([, i], n) => { for (let y = 0; y < i.height; y++) grey.set(i.grey.subarray(y * i.width, (y + 1) * i.width), (n * high + y) * wide); });
      const read = await this.recognize({ grey, width: wide, height: high * left.length }, only, false, 0);
      for (const [n, [look, i]] of left.entries()) {
        const mine = read.filter((l) => l.y1 - l.y0 >= high * 0.3 && Math.floor((l.y0 + l.y1) / 2 / high) === n);
        let text = mine.map((l) => l.text).join(" "), sure = Math.min(100, ...mine.map((l) => l.sure));
        let doubt = false;
        // Left out, not sure, or a number of one digit, which is easily misread among longer ones: also by itself
        if (!text || (only ? text.length < 2 : sure < 60)) {
          const alone = (await this.recognize(i, only, true, 0))[0];
          if (alone && alone.text !== text) { doubt = !!only && !!text; if (!text || alone.sure >= (only ? 60 : sure)) text = alone.text; }
        }
        if (this.cells.size >= 3000) this.cells.delete(this.cells.keys().next().value!);
        this.cells.set(look, { text, doubt });
      }
    }
    return all.map((c) => this.cells.get(c.look) ?? { text: "", doubt: false });
  }

  /** The names on the Staff page, one for each line that's there: what the reader leaves out or isn't sure of is read again by itself. */
  private async names(p: Pixels, list: Box, page: string): Promise<NameLine[]> {
    // Cut off at the top or the bottom of the list: it's read when it's in full view
    const rows: ListRow[] = writing(ink(p, list), list.y0).filter((w) => w.y0 > list.y0 + 1 && w.y1 < list.y1 - 1).map((w) => ({ ...w, open: picked(p, list, w), print: exact(p, { ...list, y0: w.y0, y1: w.y1 }) }));
    const had = this.list;
    if (had && had.page === page && sameList(had.rows, rows)) {
      this.list = { page, rows, names: had.names.map((n, i) => ({ ...n, open: rows[i].open })) };
      return this.list.names;
    }
    const read = await this.lines(p, list), out: NameLine[] = [];
    for (const w of rows) {
      let best = read.find((l) => (l.y0 + l.y1) / 2 > w.y0 - 2 && (l.y0 + l.y1) / 2 < w.y1 + 2);
      if (!best || best.sure < 85) {
        const again = (await this.lines(p, { ...list, x1: list.x1 - 4, y0: Math.max(list.y0, w.y0 - 3), y1: Math.min(list.y1, w.y1 + 3) }, "", true))[0];
        if (again && again.sure > (best?.sure ?? 0)) best = again;
      }
      out.push({ text: best?.text ?? "", sure: best?.sure ?? 0, open: w.open });
    }
    this.list = { page, rows, names: out };
    return out;
  }
  /** What's written on tabs and buttons, one line in each box. They always look the same, so each is read only once, ever. */
  async labels(p: Pixels, boxes: Box[]): Promise<string[]> {
    const looks = boxes.map((b) => `${b.x1 - b.x0}x${b.y1 - b.y0}:${exact(p, b)}`);
    const known = labelsKnown(), out = looks.map((l) => known[l] ?? ""), left = boxes.map((_, i) => i).filter((i) => !Object.hasOwn(known, looks[i]));
    if (!left.length) return out;
    return this.run(async () => {
      for (const i of left) {
        const l = (await this.lines(p, boxes[i], "", true))[0];
        out[i] = l?.text ?? "";
        if (l && l.sure >= 70) known[looks[i]] = l.text;
      }
      localStorage.setItem(BUSINESS_LABELS, JSON.stringify(Object.fromEntries(Object.entries(known).slice(-120))));
      return out;
    });
  }
  /** Only which shoppe this is, by the panel on the right. */
  where(p: Pixels, panel: NonNullable<Seen["panel"]>, known: Known, now = Date.now()): Promise<PanelRead | null> {
    return this.run(async () => {
      const texts = async (b: Box) => (await this.lines(p, b)).map((l) => l.text);
      return readPanel(await texts(panel.box), await texts(panel.below), now, known.names);
    });
  }

  read(p: Pixels, seen: Seen, known: Known, now = Date.now()): Promise<PageRead> {
    return this.run(async () => {
      const out: PageRead = { panel: null, orders: null, staff: null };
      const texts = async (b: Box) => (await this.lines(p, b)).map((l) => l.text);
      if (seen.panel) out.panel = await this.where(p, seen.panel, known, now);
      const names = [...known.names, ...(out.panel ? [out.panel.name, ...out.panel.managers] : [])];
      if (seen.table) out.orders = await this.orders(p, seen.table, { items: known.items, names });
      if (seen.wages && /wages/i.test((await texts(seen.wages.title)).join(" "))) {
        const numbers = async (fields: Box[]) => {
          const got: (number | null)[] = [];
          for (const f of fields) got.push(readCount(digitsIn(p, f) || (await this.lines(p, f, "0123456789,")).map((l) => l.text).join("")));
          return got.some((x) => x !== null) ? (Object.fromEntries(LABORS.map((l, i) => [l, got[i]])) as PerLabor<number | null>) : null;
        };
        out.wages = await numbers(seen.wages.fields);
        if (out.wages) out.charged = await numbers(seen.wages.charged);
      }
      if (seen.staff) {
        const { list, detail, bottom } = seen.staff;
        const page = await this.lines(p, detail), dark = ink(p, detail).dark;
        const lines = await this.names(p, list, [seen.panel ? exact(p, seen.panel.box) : 0, exact(p, bottom), list.x0, list.x1, list.y0, list.y1].join());
        out.staff = readStaff(lines, page.map((l) => ({ text: l.text, dark: dark.slice(Math.max(0, Math.floor(l.y0 - detail.y0)), Math.ceil(l.y1 - detail.y0)).some(Boolean) })), (await texts(bottom)).join(" "), names);
        // Their name was written large: that's the one to go by from now on
        const open = lines.find((l) => l.open);
        if (open && out.staff?.open) { open.text = out.staff.open.pirate; open.sure = 100; }
      }
      return out;
    });
  }

  private async orders(p: Pixels, t: Table, known: Known): Promise<OrdersRead | null> {
    // Other tables look the same, so the names of the columns decide
    const WORDS = { buyer: /buy/i, item: /descr/i, qty: /quan/i, last: /last|work/i, ready: /avail/i, escrow: /escr/i } as const;
    type Col = keyof typeof WORDS;
    const at = new Map<Col, Box>();
    for (const c of t.columns) {
      const name = (await this.lines(p, { x0: c.x0, x1: c.x1, y0: t.head.y0, y1: t.head.y1 })).map((l) => l.text).join(" ");
      const col = (Object.keys(WORDS) as Col[]).find((k) => !at.has(k) && WORDS[k].test(name));
      if (col) at.set(col, c);
      else if (!at.size) return null; // the first column isn't the buyer: some other table
    }
    if (at.size < 6) return null;
    if (t.total === 0) return { rows: [], escrow: null, view: { at: 0, rows: [], total: 0, top: true, end: true } };
    const first = Math.floor(t.first + 1e-6), cells = new Map<number, Partial<Record<Col, string>>>();
    const put = (row: number, col: Col, text: string) => { const c = cells.get(row) ?? {}; c[col] = c[col] ? `${c[col]} ${text}` : text; cells.set(row, c); };
    /** The rows in full view, with where they are. */
    const inView = Array.from({ length: Math.ceil((t.bottom - t.rowTop) / t.rowHeight) + 1 }, (_, i) => first + i)
      .map((row) => ({ row, y: Math.round(t.rowTop + (row - t.first) * t.rowHeight) })).filter(({ y }) => y >= t.rowTop - 2 && y + t.rowHeight <= t.bottom + 2);
    /** Rows with a number that had to be read as writing, and it could be wrong. */
    const doubt = new Set<number>();
    const cellOf = (box: Box, y: number): Box => ({ x0: box.x0, x1: box.x1, y0: Math.max(t.rowTop, y), y1: Math.min(t.bottom, y + t.rowHeight - 1) });
    const words = [...at].filter(([col]) => col !== "qty" && col !== "escrow").flatMap(([col, box]) => inView.map(({ row, y }) => ({ row, col, box: cellOf(box, y) })));
    (await this.texts(p, words.map((w) => w.box))).forEach(({ text }, i) => { if (text) put(words[i].row, words[i].col, text); });
    for (const [col, box] of at) {
      if (col === "qty" || col === "escrow") {
        const cell = (y: number) => cellOf(box, y);
        const got = inView.map(({ row, y }) => ({ row, y, text: digitsIn(p, cell(y)) }));
        for (const g of got) if (g.text) put(g.row, col, g.text);
        const left = got.filter((g) => g.text === null);
        if (!left.length) continue;
        // Not the game's usual numbers
        (await this.texts(p, left.map((g) => cell(g.y)), "0123456789,")).forEach(({ text, doubt: unsure }, i) => { if (text) put(left[i].row, col, text); if (unsure) doubt.add(left[i].row); });
      }
    }
    const last = Math.max(-1, ...cells.keys()), total = t.total ?? last + 1;
    const rows = new Array<Order | null>(Math.max(total, last + 1)).fill(null);
    for (const [row, c] of cells) {
      // Rows cut off by the edge of the table are read when they're in full view
      const y = t.rowTop + (row - t.first) * t.rowHeight;
      if (row < first || y < t.rowTop - 2 || y + t.rowHeight > t.bottom + 2) continue;
      rows[row] = readOrder({ buyer: c.buyer ?? "", item: c.item ?? "", qty: c.qty ?? "", last: c.last ?? "", ready: c.ready ?? "", escrow: c.escrow ?? "" }, known.items, known.names);
      if (rows[row] && doubt.has(row)) rows[row]!.unsure = true;
    }
    const under = await this.lines(p, { x0: t.head.x0 + (t.head.x1 - t.head.x0 >> 1), x1: Math.min(p.width, t.head.x1 + 2), y0: t.bottom + 2, y1: Math.min(p.height, t.bottom + 34) });
    const sum = /escrow\s*[:;.]?\s*([\d.,]+)/i.exec(under.map((l) => l.text).join(" "));
    // Without a scroll bar the empty lines under the orders are in view too
    const from = inView[0]?.row ?? first, to = Math.min((inView.at(-1)?.row ?? first) + 1, t.total === null ? last + 1 : Infinity);
    const view: View = { at: from, rows: Array.from({ length: Math.max(0, to - from) }, (_, i) => rows[from + i] ?? null), total, top: t.first < 0.01, end: t.end };
    return { rows, view, escrow: sum ? readCount(sum[1].replace(/[.,]$/, "")) : null };
  }
}

/** The orders' escrow adds up to the game's own total, so none is missing or read wrong. Null: can't tell. */
export function addsUp(rows: (Order | null)[], total: number | null): boolean | null {
  if (total === null || rows.some((o) => !o || o.escrow === null)) return null;
  return rows.reduce((s, o) => s + o!.escrow!, 0) === total;
}

/** A picture's pixels. */
export async function pixelsOf(file: Blob): Promise<Pixels> {
  const picture = await createImageBitmap(file);
  const c = document.createElement("canvas");
  c.width = picture.width; c.height = picture.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(picture, 0, 0);
  picture.close();
  return g.getImageData(0, 0, c.width, c.height);
}
