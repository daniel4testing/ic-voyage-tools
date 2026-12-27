// The game's own numbers, told apart by their shape. The reader for writing (Tesseract) takes a "1" that stands alone under
// longer numbers for a 3 or a 4, and says it's sure. The game always draws its numbers with the same pixels, so comparing
// those is exact, and quicker. Numbers that don't look like the game's (another font, a picture made smaller) go to the reader.
import { ink, type Box, type Pixels } from "./biz-see";

/** What each one looks like in the game's lists, 12 pixels high. */
export const SHAPES: Record<string, string> = {
  0: "..###..|.#...#.|##...##|##...##|#.....#|#.....#|#.....#|#.....#|##...##|##...##|.#...#.|.####..",
  1: "...#|..##|.###|##.#|...#|...#|...#|...#|...#|...#|...#|...#",
  2: "..#####.|.##..###|.##...##|.......#|......##|......##|.....##.|....##..|..###...|.###....|.##.....|########",
  3: ".####...|##...#..|##...##.|.....##.|....##..|...###..|.....##.|......#.|......##|##....#.|##...##.|.#####..",
  4: ".....##..|.....##..|....###..|...####..|...#.##..|..##.##..|.##..##..|.#...##..|#########|.....##..|.....##..|.....##..",
  5: ".######.|.#......|.#......|##......|######..|##...##.|......#.|......##|......#.|##....#.|##...##.|.#####..",
  6: "...####..|..#...##.|.##...##.|.#.......|.#.####..|###...##.|##.....#.|##.....##|.#.....#.|.##....#.|.##...##.|...####..",
  7: "########|.....##.|....##..|....##..|...##...|...##...|...#....|..##....|..##....|..##....|..#.....|.##.....",
  8: ".#####.|##...##|##...##|##...##|##...##|..###..|##...##|##...##|#.....#|##....#|##...##|.#####.",
  9: ".####...|##...##.|##...##.|#.....#.|#.....##|##...###|##...###|.####.#.|......#.|.....##.|##...#..|.####...",
};
const HIGH = 12, DARK = 150;
const known = Object.entries(SHAPES).map(([digit, s]) => { const rows = s.split("|"); return { digit, wide: rows[0].length, on: (x: number, y: number) => rows[y]?.[x] === "#" }; });

/** How many pixels are different, at the best of a few places next to each other. */
function apart(wide: number, on: (x: number, y: number) => boolean, k: (typeof known)[number]): number {
  let best = Infinity;
  for (const by of [-1, 0, 1]) {
    let n = 0;
    for (let y = 0; y < HIGH; y++) for (let x = Math.min(0, by); x < Math.max(wide, k.wide + by); x++) if ((x >= 0 && x < wide && on(x, y)) !== k.on(x - by, y)) n++;
    best = Math.min(best, n);
  }
  return best;
}

/** The number in one box of the picture. "": nothing is written there. Null: not sure, so it has to be read another way. */
export function digitsIn(p: Pixels, box: Box): string | null {
  const i = ink(p, box), dark = (x: number, y: number) => i.grey[y * i.width + x] < DARK;
  const parts: { x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let x = 0, open = false; x < i.width; x++) {
    let y0 = -1, y1 = -1;
    for (let y = 0; y < i.height; y++) if (dark(x, y)) { if (y0 < 0) y0 = y; y1 = y + 1; }
    if (y0 < 0) { open = false; continue; }
    const last = parts.at(-1);
    if (open && last) { last.x1 = x + 1; last.y0 = Math.min(last.y0, y0); last.y1 = Math.max(last.y1, y1); } else parts.push({ x0: x, x1: x + 1, y0, y1 });
    open = true;
  }
  let out = "", foot = -1;
  for (const d of parts) {
    // A comma is small and starts where the digit before it ends
    if (out && d.y1 - d.y0 <= 5 && d.x1 - d.x0 <= 3 && d.y0 >= foot - 2 && d.y1 > foot) { out += ","; continue; }
    if (d.y1 - d.y0 !== HIGH || (foot >= 0 && d.y1 !== foot)) return null;
    const wide = d.x1 - d.x0, likes = known.map((k) => ({ digit: k.digit, n: apart(wide, (x, y) => dark(d.x0 + x, d.y0 + y), k) })).sort((a, b) => a.n - b.n);
    if (likes[0].n > 8 || likes[1].n - likes[0].n < 5) return null;
    out += likes[0].digit;
    foot = d.y1;
  }
  return out;
}
