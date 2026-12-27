// Finding the shoppe pages in a picture of the game, by the game's own colours: where its tables, columns, rows and
// scroll bar are. No reading here, so it's quick enough to tell "not a shoppe page" and stop there.

export interface Pixels { data: Uint8ClampedArray | Uint8Array; width: number; height: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

const HEAD = 0x2c5f7a, LINE = 0x475a5e, ROW_LINE = 0x7d9094, THUMB = 0xb1c3c7, WHITE = 0xffffff, NAVY = 0x022158, TITLE = 0xb5b686;
/** Exact in the game; a little room for pictures that were saved as JPEG. */
const near = (p: Pixels, i: number, c: number) => Math.abs(p.data[i] - (c >> 16)) + Math.abs(p.data[i + 1] - ((c >> 8) & 255)) + Math.abs(p.data[i + 2] - (c & 255)) <= 18;
export const is = (p: Pixels, x: number, y: number, c: number) => x >= 0 && y >= 0 && x < p.width && y < p.height && near(p, (y * p.width + x) * 4, c);

export interface Table { columns: Box[]; /** The names of the columns. */ head: Box; rowTop: number; rowHeight: number; bottom: number; /** All rows, with those scrolled out of sight; null without a scroll bar, 0 when there's nothing in it. */ total: number | null; /** Scrolled all the way down. */ end: boolean; /** Which row is at the top, counted from 0. */ first: number }

/** The game's table with the most columns, at least five of them. The orders have six. */
export function findTable(p: Pixels): Table | null {
  let found: { y: number; cols: [number, number][] } | null = null;
  for (let y = 2; y < p.height; y += 6) {
    const cols: [number, number][] = [];
    let start = -1;
    for (let x = 0; x <= p.width; x++) {
      const on = x < p.width && is(p, x, y, HEAD);
      if (on && start < 0) start = x;
      if (on || start < 0) continue;
      // A column's name breaks its blue; only the lines between columns end it
      if (is(p, x, y, LINE) || x === p.width) {
        if (x - start >= 40 && is(p, start - 1, y, WHITE)) { const last = cols.at(-1); if (last && start - last[1] > 4) cols.length = 0; cols.push([start, x]); }
        start = -1;
      }
    }
    if (cols.length >= 5 && cols.length > (found?.cols.length ?? 0)) found = { y, cols };
  }
  if (!found) return null;
  // The line of the header is found where no letters are: go up and down along each column's first pixels
  const x = found.cols[0][0] + 1;
  let top = found.y, under = found.y;
  while (top > 0 && is(p, x, top - 1, HEAD)) top--;
  while (under < p.height && is(p, x, under, HEAD)) under++;
  const rowTop = under + 1;
  // Rows: the thin lines between them, looked for near the right edge of the first column, where names seldom reach
  const probe = found.cols[0][1] - 3, lines: number[] = [];
  let bottom = p.height;
  for (let y = rowTop; y < p.height; y++) {
    if (is(p, probe, y, ROW_LINE)) lines.push(y);
    else if (is(p, probe, y, LINE) || is(p, probe, y, WHITE)) { bottom = y; break; }
  }
  const gaps = lines.slice(1).map((y, i) => y - lines[i]).sort((a, b) => a - b), rowHeight = gaps[gaps.length >> 1] ?? (lines.length ? lines[0] - rowTop + 1 : 0);
  const right = found.cols.at(-1)![1];
  // With nothing in it, the game draws no rows at all: only the names of the columns
  const empty = !lines.length && bottom - rowTop >= 40 && !writing(ink(p, { x0: found.cols[0][0], x1: right, y0: rowTop, y1: bottom }), rowTop).length;
  if (rowHeight < 8 && !empty) return null;
  const t: Table = { columns: found.cols.map(([x0, x1]) => ({ x0, x1, y0: rowTop, y1: bottom })), head: { x0: found.cols[0][0], x1: right, y0: top, y1: under }, rowTop, rowHeight, bottom, total: empty ? 0 : null, end: true, first: 0 };
  if (empty) return t;
  // The scroll bar's first line of pixels: light where the handle is
  const bar = right + 2;
  let from = -1, to = -1;
  for (let y = rowTop; y < bottom; y++) if (is(p, bar, y, THUMB)) { if (from < 0) from = y; to = y; }
  if (from >= 0) {
    // It moves between two arrows of the same height, which start with a white edge
    let start = rowTop;
    while (start < from && is(p, bar, start, WHITE)) start++;
    const end = bottom - 2 - (start - rowTop);
    const track = end - start + 1, handle = to - from + 3, view = bottom - rowTop, all = (view * track) / handle;
    t.total = Math.max(1, Math.round(all / rowHeight));
    t.first = Math.max(0, ((from - 1 - start) / track) * all / rowHeight);
    // The lines say how far a row is cut off at the top, which is more exact than the scroll bar
    const cut = lines.length ? (rowHeight - ((lines[0] - rowTop + 1) % rowHeight)) % rowHeight / rowHeight : 0;
    t.first = Math.max(0, Math.round(t.first - cut) + cut);
    // The bar moves by less than an order for each pixel, so the last one also has to be there whole
    t.end = to >= end - 2 && bottom - (lines.at(-1) ?? 0) <= 6;
  }
  return t;
}


/** The framed name of the shoppe in the panel on the right, and the panel under it. */
export function findPanel(p: Pixels): { box: Box; below: Box } | null {
  for (let y = 0; y < p.height - 40; y++) {
    let run = 0;
    for (let x = p.width >> 1; x <= p.width; x++) {
      if (x < p.width && is(p, x, y, NAVY)) { run++; continue; }
      // Selected lines in a list can look like its frame, so only the whole frame counts
      if (run >= 110 && run <= 600 && is(p, x - (run >> 1), y + 3, TITLE) && is(p, x - run + 2, y + 3, TITLE) && is(p, x - run, y + 12, NAVY)) {
        const x0 = x - run, x1 = x;
        let y1 = y + 4;
        while (y1 < p.height && !is(p, x0 + 2, y1, NAVY)) y1++;
        if (y1 - y < 30 || y1 - y > 250 || y1 >= p.height) { run = 0; continue; }
        return { box: { x0: x0 + 2, x1: x1 - 2, y0: y + 2, y1: y1 - 1 }, below: { x0: Math.max(0, x0 - 4), x1: Math.min(p.width, x1 + 4), y0: y1 + 2, y1: Math.min(p.height, y1 + 360) } };
      }
      run = 0;
    }
  }
  return null;
}

/** The Staff page: a tall narrow list on the left, the open pirate beside it, and a line of totals under it. */
export function findStaff(p: Pixels): { list: Box; detail: Box; bottom: Box } | null {
  for (let x = 2; x < p.width >> 2; x++) {
    let run = 0;
    for (let y = 0; y <= p.height; y++) {
      if (y < p.height && is(p, x, y, LINE)) { run++; continue; }
      if (run > p.height / 3) {
        const y0 = y - run, y1 = y;
        for (let r = x + 60; r < x + 360 && r < p.width; r++) {
          let tall = 0;
          for (let k = y0 + (run >> 1); k < y1 - 4; k += 3) if (is(p, r, k, LINE)) tall++;
          if (tall < (run >> 1) / 3 - 8) continue;
          return { list: { x0: x + 1, x1: r, y0: y0 + 1, y1: y1 - 1 }, detail: { x0: r + 3, x1: Math.min(p.width, r + 460), y0, y1: Math.min(y1, y0 + 160) }, bottom: { x0: Math.max(0, x - 2), x1: Math.min(p.width, x + 620), y0: y1 + 3, y1: Math.min(p.height, y1 + 32) } };
        }
        return null;
      }
      run = 0;
    }
  }
  return null;
}

const BLACK = 0x000000, FIELD = 0x080a0c;
/** The three fields in one of those frames. */
function fieldsIn(p: Pixels, f: Box): Box[] {
  const fields: Box[] = [];
  for (let y = f.y0 + 2; y < f.y1 - 8; y++) {
    let run = 0;
    for (let x = f.x0 + 2; x < f.x1; x++) {
      if (is(p, x, y, FIELD)) { run++; continue; }
      if (run >= 30) {
        const x0 = x - run, x1 = x;
        let y1 = y + 4;
        while (y1 < f.y1 && !(is(p, x0 + 3, y1, FIELD) && is(p, x1 - 4, y1, FIELD))) y1++;
        if (y1 >= f.y1) return [];
        fields.push({ x0: x0 + 3, x1: x1 - 3, y0: y + 3, y1: y1 - 2 });
        y = y1;
        break;
      }
      run = 0;
    }
  }
  return fields.length === 3 ? fields : [];
}
/** The Wages page: two thin black frames side by side, with three fields each. What's paid is in the left one, what
 *  buyers are charged in the right one (`charged`, empty when it can't be made out). */
export function findWages(p: Pixels): { title: Box; fields: Box[]; charged: Box[] } | null {
  const frames: Box[] = [];
  for (let y = 40; y < p.height - 60 && frames.length < 8; y++) {
    for (let x = 0; x < p.width; x += 60) {
      if (!is(p, x, y, BLACK)) continue;
      let x0 = x, x1 = x;
      while (is(p, x0 - 1, y, BLACK)) x0--;
      while (is(p, x1 + 1, y, BLACK)) x1++;
      if (x1 - x0 < 180 || x1 - x0 > 460 || frames.some((f) => x0 < f.x1 && x1 > f.x0 && y <= f.y1)) { x = Math.max(x, x1); continue; }
      let y1 = y;
      while (is(p, x0, y1 + 1, BLACK) && is(p, x1, y1 + 1, BLACK)) y1++;
      if (y1 - y >= 60 && y1 - y <= 240) frames.push({ x0, x1, y0: y, y1 });
      x = Math.max(x, x1);
    }
  }
  // The picture of the island on the right has a black frame too, and in some window sizes it's as big as these
  for (const pay of frames) for (const charge of frames) {
    if (charge.x0 <= pay.x1 || charge.x0 - pay.x1 > 120 || Math.abs(charge.y0 - pay.y0) > 40) continue;
    const fields = fieldsIn(p, pay);
    if (fields.length) return { title: { x0: Math.max(0, pay.x0 - 10), x1: Math.min(p.width, (pay.x1 + charge.x0) >> 1), y0: Math.max(0, pay.y0 - 110), y1: pay.y0 - 34 }, fields, charged: fieldsIn(p, charge) };
  }
  return null;
}

/** A number that changes when anything in the box does: the page is only read again when it's another picture. */
export function print(p: Pixels, b: Box): number {
  let h = 17;
  for (let y = b.y0; y < b.y1; y += 2) for (let x = b.x0; x < b.x1; x += 3) h = (Math.imul(h, 31) + p.data[(y * p.width + x) * 4]) | 0;
  return h;
}

/** The same, of every pixel: for what isn't read again while it looks exactly the same. */
export function exact(p: Pixels, b: Box): number {
  let h = 17;
  for (let y = b.y0; y < b.y1; y++) for (let i = (y * p.width + b.x0) * 4, end = i + (b.x1 - b.x0) * 4; i < end; i += 4) h = (Math.imul(h, 31) + ((p.data[i] << 16) | (p.data[i + 1] << 8) | p.data[i + 2])) | 0;
  return h;
}

/** A number for the writing itself, wherever it stands in its box. "": nothing is written there. */
export function inkPrint(i: { grey: Uint8ClampedArray; width: number; height: number }): string {
  let x0 = i.width, x1 = -1, y0 = -1, y1 = -1;
  for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) if (i.grey[y * i.width + x] < 160) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y0 < 0) y0 = y; y1 = y; }
  if (y1 < 0) return "";
  let a = 17, b = 7;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = i.grey[y * i.width + x]; a = (Math.imul(a, 31) + v) | 0; b = (Math.imul(b, 131) ^ v) | 0; }
  return `${x1 - x0}x${y1 - y0}:${a}:${b}`;
}

/** Where each line of writing is in a part of the picture, from the top down. */
export function writing(i: { grey: Uint8ClampedArray; width: number; height: number }, top: number): { y0: number; y1: number }[] {
  const out: { y0: number; y1: number }[] = [];
  for (let y = 0; y < i.height; y++) {
    // Without the edges, where the ground of a picked line can end early
    if (!i.grey.subarray(y * i.width + 3, (y + 1) * i.width - 4).some((v) => v < 128)) continue;
    const last = out[out.length - 1];
    if (last && top + y - last.y1 < 3) last.y1 = top + y + 1; else out.push({ y0: top + y, y1: top + y + 1 });
  }
  return out.filter((l) => l.y1 - l.y0 >= 6);
}
/** A line of a list that's picked is on the game's dark blue. */
export function picked(p: Pixels, b: Box, line: { y0: number; y1: number }): boolean {
  const y = (line.y0 + line.y1) >> 1;
  let dark = 0, n = 0;
  for (let x = b.x0 + 2; x < b.x1 - 2; x++, n++) { const i = (y * p.width + x) * 4; if (0.3 * p.data[i] + 0.59 * p.data[i + 1] + 0.11 * p.data[i + 2] < 128) dark++; }
  return dark > n / 2;
}

const close = (a: number, b: number) => Math.abs((a >> 16) - (b >> 16)) + Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) + Math.abs((a & 255) - (b & 255)) <= 24;
/** Part of the picture as black writing on white. Table lines, underlines and backgrounds go; `dark` says which rows of
 *  pixels hold full black writing, to tell what the game greyed out. */
export function ink(p: Pixels, b: Box): { grey: Uint8ClampedArray; width: number; height: number; dark: boolean[] } {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, grey = new Uint8ClampedArray(w * h).fill(255), dark = new Array<boolean>(h).fill(false);
  let above = -1; // what was behind the writing one row of pixels up
  for (let y = 0; y < h; y++) {
    const at = (b.y0 + y) * p.width + b.x0, seen = new Map<number, number>();
    for (let x = 0; x < w; x++) { const i = (at + x) * 4, c = (p.data[i] << 16) | (p.data[i + 1] << 8) | p.data[i + 2]; seen.set(c, (seen.get(c) ?? 0) + 1); }
    let back = 0, most = 0;
    for (const [c, n] of seen) if (n > most) { most = n; back = c; }
    if (back === ROW_LINE || back === LINE) { above = -1; continue; } // a line between two rows
    // A name as wide as its box has more black than ground at some heights: the ground is still what it was just above
    if (above >= 0 && !close(back, above)) { let same = 0; for (const [c, n] of seen) if (close(c, above)) same += n; if (same >= w * 0.2) back = above; }
    above = back;
    const lum = (c: number) => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255), ground = lum(back);
    let black = 0;
    for (let x = 0; x < w; x++) {
      const i = (at + x) * 4, v = lum((p.data[i] << 16) | (p.data[i + 1] << 8) | p.data[i + 2]);
      // The same strength for black, grey and yellow writing, whatever is behind it
      grey[y * w + x] = 255 - Math.min(255, (Math.abs(v - ground) / Math.max(60, ground > 128 ? Math.min(ground, 130) : 90)) * 255);
      if (ground > 128 && v < 50) black++;
    }
    dark[y] = black > 0;
  }
  // Underlined names: a black line longer than any letter
  for (let y = 0; y < h; y++) {
    let run = 0;
    for (let x = 0; x <= w; x++) {
      if (x < w && grey[y * w + x] < 60) { run++; continue; }
      if (run >= 16) for (let k = x - run; k < x; k++) if (y === 0 || grey[(y - 1) * w + k] > 150) grey[y * w + k] = 255;
      run = 0;
    }
  }
  return { grey, width: w, height: h, dark };
}
