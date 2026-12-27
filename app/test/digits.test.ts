// The game's own numbers in the orders and wages, told apart by their pixels.
import { describe, expect, it } from "vitest";
import { digitsIn, SHAPES } from "../src/biz-digits";

const COMMA = "##|.#|.#|#.";
/** A cell of the orders table with a number in it, the way the game draws it. */
function cell(number: string, back = [224, 225, 211], front = [0, 0, 0], change?: (x: number, y: number) => boolean) {
  const width = 132, height = 21, data = new Uint8ClampedArray(width * height * 4);
  const set = (x: number, y: number, c: number[]) => data.set([...c, 255], (y * width + x) * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) set(x, y, back);
  let x = width - 7;
  for (const c of [...number].reverse()) {
    const rows = (c === "," ? COMMA : SHAPES[c]).split("|"), top = c === "," ? 15 : 4;
    x -= rows[0].length + 1;
    rows.forEach((r, j) => [...r].forEach((on, i) => { if (on === "#") set(x + i, top + j, front); }));
  }
  if (change) for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) if (change(i, j)) set(i, j, front);
  return { p: { data, width, height }, box: { x0: 0, x1: width, y0: 0, y1: height } };
}
const read = (...a: Parameters<typeof cell>) => { const { p, box } = cell(...a); return digitsIn(p, box); };

describe("numbers by their shape", () => {
  it("every digit, alone and in long numbers", () => {
    for (const n of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "500", "1,000", "29,027", "1,616,000", "384", "1111"]) expect(read(n), n).toBe(n);
  });
  it("on the line that's picked, white on gold", () => expect(read("1", [214, 180, 88], [255, 255, 255])).toBe("1"));
  it("nothing there is nothing, and what doesn't look like the game's is left to the reader", () => {
    expect(read("")).toBe("");
    expect(read("1", undefined, undefined, (x, y) => x > 116 && x < 130 && y > 3 && y < 12)).toBeNull(); // something drawn over it
    expect(read("", undefined, undefined, (x, y) => x > 60 && x < 69 && y > 3 && y < 16)).toBeNull(); // a block
  });
});
