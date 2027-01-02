// Who's aboard, from the game's own answer to /vwho (1.9). The chat log never names the pirates who were aboard before
// you; the Ahoy panel does, but only as a picture. So after Fill crew list typed /vwho, pictures of the game are read
// here, on this PC, and the list is scrolled until as many names were read as the game says there are. No picture is
// saved or sent, and nothing is read or scrolled while you're in a puzzle (the game's rules).
import type { Worker as Reader } from "tesseract.js";
import { exact, ink, is, writing, type Box, type Pixels } from "./biz-see";

const TITLE = 0xb5b686, BODY = 0xc5c7ae, EDGE = 0x475a5e, HANDLE = 0xb1c3c7, TRACK = 0x7d9094;

/** The Ahoy panel: what scrolls (`list`), and its scroll bar's line of pixels, when it has one. */
export interface Panel { list: Box; bar: number | null }
export function findAhoy(p: Pixels): Panel | null {
  for (let y = 0; y < p.height - 60; y++) {
    let run = 0;
    for (let x = Math.max(p.width >> 1, p.width - 420); x <= p.width; x++) {
      if (x < p.width && is(p, x, y, TITLE)) { run++; continue; }
      const x0 = x - run;
      // A band over the whole panel, with the panel's own ground right under it
      if (run >= 150 && is(p, x0, y + 12, TITLE) && !is(p, x0, y - 1, TITLE)) {
        let under = y + 12;
        while (under < y + 60 && is(p, x0, under, TITLE)) under++;
        if (is(p, x0, under + 2, BODY) && is(p, x0, under + 20, BODY)) {
          let y1 = under + 20;
          while (y1 < p.height && is(p, x0, y1, BODY)) y1++;
          const bar = is(p, x + 1, y + 30, EDGE) && is(p, x + 1, y1 - 30, EDGE) ? x + 2 : null;
          return { list: { x0, x1: x, y0: y, y1 }, bar };
        }
      }
      run = 0;
    }
  }
  return null;
}

/** Where the scroll bar's handle is, and how far it can go. Null: no scroll bar there (any more). */
export function handleOf(p: Pixels, at: Panel): { y0: number; y1: number; top: boolean; end: boolean } | null {
  if (at.bar === null) return null;
  let y0 = -1, y1 = -1, above = 0, below = 0;
  for (let y = at.list.y0 + 4; y < at.list.y1 - 4; y++) {
    if (!is(p, at.bar - 1, y, EDGE)) return null;
    if (is(p, at.bar, y, HANDLE)) { if (y0 < 0) y0 = y; y1 = y + 1; }
    else if (is(p, at.bar, y, TRACK)) { if (y0 < 0) above++; else below++; }
  }
  return y0 < 0 ? null : { y0, y1, top: above <= 2, end: below <= 2 };
}

export interface Line { text: string; /** 0 to 100. */ sure: number; y0: number; y1: number }

const PIRATE = /^[A-Z][a-z]{1,30}(?:-(?:East|West))?$/;
/** The officer in charge stands in brackets. The reader may see one of the two as a letter. */
const IN_CHARGE = /^(?:[([{]\s*(.+?)\s*[)\]}|lJ1]?|[Cc|lI1]\s*([A-Z].*?)\s*[)\]}])[._,'-]*$/;
const inside = (text: string): string => { const m = IN_CHARGE.exec(text.trim()); return (m ? m[1] ?? m[2] : text).trim(); };
/** A pirate's name as the reader saw it, without the brackets of who's in charge. Names have one capital, in front, so an I and an l can be told apart. */
export function nameOf(text: string): string | null {
  const t = inside(text).replace(/^[|l1]/, "I").replace(/^0/, "O").replace(/(?<=.)[|1I]/g, "l").replace(/(?<=.)0/g, "o").replace(/[._,'-]+$/, "");
  return PIRATE.test(t) ? t : null;
}

/** How many letters to change, add or leave out to get from one to the other. With `inside`, `b` may be anywhere in `a`. */
export function apart(a: string, b: string, inside = false): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), best = row[b.length];
  for (let i = 1; i <= a.length; i++) {
    const next = [inside ? 0 : i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
    best = Math.min(best, row[b.length]);
  }
  return inside ? best : row[b.length];
}

/** The black line under the ship's part of the panel: another ship of that name, with its own pirates, can come after it. */
export function endsAt(p: Pixels, list: Box, from: number): number {
  for (let y = Math.max(list.y0 + 30, Math.ceil(from)); y < list.y1; y++) {
    let dark = 0;
    for (let x = list.x0; x < list.x1; x++) { const i = (y * p.width + x) * 4; if (p.data[i] + p.data[i + 1] + p.data[i + 2] < DARK) dark++; }
    if (dark > (list.x1 - list.x0) * 0.9) return y;
  }
  return Infinity;
}
/** The game writes in a dark blue (2, 33, 88), not in black. */
const DARK = 200;

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const COUNT = /on\s*board\s*[([{]?\s*(\d+)\s*[/|l]\s*(\d+)/i;
/** What stands above the names: how many there are, and whether it's this ship. Null: not the answer to /vwho. */
export function headOf(lines: Line[], ship: string): { total: number; ours: boolean; under: number } | null {
  const i = lines.findIndex((l) => COUNT.test(l.text));
  if (i < 0) return null;
  const want = letters(ship), above = letters(lines.slice(0, i).map((l) => l.text).join(""));
  return { total: Number(COUNT.exec(lines[i].text)![1]), ours: apart(above, want, true) <= Math.floor(want.length / 6) + 1, under: lines[i].y1 };
}

/** The names read so far. */
export class Names {
  private all = new Map<string, { sure: number; views: Set<number> }>();
  private view = 0;
  /** `known`: pirates the chat log named, to put right what was read with doubt. */
  constructor(private known: string[] = []) {}
  add(lines: Line[]) {
    this.view++;
    for (const l of lines) {
      let name = nameOf(l.text);
      if (!name || l.sure < 55) continue;
      if (l.sure < 85 && !this.known.includes(name)) name = this.known.find((k) => apart(k, name!) === 1) ?? name;
      const had = this.all.get(name);
      if (had) { had.sure = Math.max(had.sure, l.sure); had.views.add(this.view); } else this.all.set(name, { sure: l.sure, views: new Set([this.view]) });
    }
  }
  /** One name read two ways, before and after a scroll, is one pirate: the surer one stays. Two in one view are two. */
  list(total: number): string[] {
    const rows = [...this.all].map(([name, v]) => ({ name, ...v })).sort((a, b) => a.sure - b.sure);
    for (let i = 0; i < rows.length && rows.length > total;) {
      const r = rows[i], twin = rows.find((o) => o !== r && o.sure >= r.sure && apart(o.name, r.name) <= 1 && ![...r.views].some((v) => o.views.has(v)));
      if (twin && !this.known.includes(r.name)) rows.splice(i, 1); else i++;
    }
    return rows.map((r) => r.name).sort((a, b) => a.localeCompare(b));
  }
}

export interface Reading { names: string[]; total: number }
export type Outcome = { ok: true } & Reading | { ok: false; why: string; total?: number };
export interface Game {
  /** Null: the game isn't the window in front. */
  picture: () => Promise<Pixels | null>;
  scroll: (x: number, y: number, up: boolean, bar: boolean) => Promise<boolean>;
  /** `more`: the list goes on below, so its last line may be cut off. */
  lines: (p: Pixels, box: Box, more: boolean) => Promise<Line[]>;
  /** Why it has to stop now, in words. */
  stop: () => string | null;
  wait: (ms: number) => Promise<void>;
  now: () => number;
  progress: (read: number, total: number, byHand: boolean) => void;
}

const ANSWER_MS = 7000, AWAY_MS = 20_000, BY_HAND_MS = 30_000, AT_MOST_MS = 100_000;

/** Reads the whole list. /vwho was just typed for `ship`; `me` has to be on it, or it's another ship with that name. */
export async function readShipList(g: Game, ship: string, me: string, known: string[]): Promise<Outcome> {
  const began = g.now(), names = new Names([me, ...known]);
  let seen = g.now();
  /** The next picture. A short look at another window only makes it wait. */
  const look = async (): Promise<Pixels | string> => {
    for (;;) {
      const why = g.stop();
      if (why) return why;
      if (g.now() - began > AT_MOST_MS) return "It took too long. Try again.";
      const p = await g.picture();
      if (p) { seen = g.now(); return p; }
      if (g.now() - seen > AWAY_MS) return "The game wasn't the window in front.";
      await g.wait(300);
    }
  };
  // ---- The answer comes up
  let at: Panel | null = null, total = 0, last: Pixels | null = null, other = false;
  const first = g.now();
  while (!at) {
    if (g.now() - first > ANSWER_MS) return { ok: false, why: other ? `The game is showing another ship, not the ${ship}. Try again.` : "The list of pirates didn't come up in the game's Ahoy panel." };
    await g.wait(300);
    const p = await look();
    if (typeof p === "string") return { ok: false, why: p };
    const panel = findAhoy(p);
    if (!panel) continue;
    const lines = await g.lines(p, panel.list, handleOf(p, panel)?.end === false), head = headOf(lines, ship);
    if (!head) continue;
    if (!head.ours) { other = true; continue; }
    at = panel; total = head.total; last = p;
    names.add(lines.filter((l) => l.y0 >= head.under && l.y1 <= endsAt(p, panel.list, head.under)));
  }
  const list = at.list, print = (p: Pixels) => exact(p, list);
  const read = () => names.list(total);
  const full = () => read().length >= total;
  /** Reads what's in view now. */
  const take = async (p: Pixels) => {
    last = p;
    const lines = await g.lines(p, list, handleOf(p, at!)?.end === false), head = lines.find((l) => COUNT.test(l.text));
    const from = head?.y1 ?? list.y0, to = endsAt(p, list, from);
    names.add(lines.filter((l) => l.y0 >= from && l.y1 <= to));
    g.progress(read().length, total, false);
  };
  g.progress(read().length, total, false);

  // ---- Down the list, and up again for what was missed
  /** The wheel, or a click on the bar when the wheel does nothing. */
  let bar = false, stuck = false;
  for (const up of [false, true]) {
    while (!full() && !stuck) {
      const handle = handleOf(last!, at);
      if (!handle || (up ? handle.top : handle.end)) break;
      const before = print(last!);
      let moved: Pixels | null = null;
      for (let tries = 0; tries < 4 && !moved; tries++) {
        const y = bar ? (up ? handle.y0 - 8 : handle.y1 + 8) : (list.y0 + list.y1) >> 1;
        await g.scroll(bar ? at.bar! : (list.x0 + list.x1) >> 1, y, up, bar);
        for (let i = 0; i < 4 && !moved; i++) {
          await g.wait(120);
          const p = await look();
          if (typeof p === "string") return { ok: false, why: p, total };
          if (print(p) !== before && handleOf(p, at)) moved = p;
        }
        if (!moved && tries % 2) bar = !bar;
      }
      if (moved) await take(moved); else stuck = true;
    }
  }
  // ---- It wouldn't scroll: the player does, and Barnacle goes on reading
  if (!full() && stuck) {
    let since = g.now();
    g.progress(read().length, total, true);
    while (!full() && g.now() - since < BY_HAND_MS) {
      await g.wait(200);
      const p = await look();
      if (typeof p === "string") return { ok: false, why: p, total };
      if (print(p) === print(last!) || !handleOf(p, at)) continue;
      await take(p);
      g.progress(read().length, total, true);
      since = g.now();
    }
  }
  const all = read();
  if (!all.includes(me)) return { ok: false, why: full() ? `That's another ship called ${ship}: you're not on its list.` : "Barnacle couldn't read the list well enough. Try again.", total };
  return { ok: true, names: all, total };
}

// ---- Letters that look alike: g and q over an underline, l and i, v and y. Each way a name could have been meant is drawn
// in the game's own kind of letters, and the one most like the picture wins.
const ALIKE = ["gqa", "ijl", "vy", "ceo", "nmh"], ABC = "abcdefghijklmnopqrstuvwxyz";
/** One letter more, less or another, whatever it looks like: for a name that fits its picture badly. */
function any(name: string): string[] {
  const out = new Set<string>();
  for (let i = 1; i <= name.length; i++) {
    if (i < name.length) out.add(name.slice(0, i) + name.slice(i + 1));
    for (const c of ABC) { out.add(name.slice(0, i) + c + name.slice(i)); if (i < name.length) out.add(name.slice(0, i) + c + name.slice(i + 1)); }
  }
  out.delete(name);
  return [...out];
}
function others(name: string): string[] {
  const out = new Set<string>();
  for (let i = 1; i < name.length; i++) {
    const like = ALIKE.find((a) => a.includes(name[i]));
    if (!like) continue;
    for (const c of like) if (c !== name[i]) out.add(name.slice(0, i) + c + name.slice(i + 1));
    if (like !== "gqa" && like !== "ijl") continue;
    if (like.includes(name[i - 1])) out.add(name.slice(0, i) + name.slice(i + 1)); // read as one too many
    for (const c of like) out.add(name.slice(0, i) + c + name.slice(i)); // or one too few
  }
  return [...out];
}
interface Ink { grey: Uint8ClampedArray; width: number; height: number }
class Drawn {
  private g = Object.assign(document.createElement("canvas"), { width: 32, height: 32 }).getContext("2d", { willReadFrequently: true })!;
  private kept = new Map<string, { width: number; grey: Uint8ClampedArray }>();
  /** One letter at this size, with room around it: its left edge at 4, the line it stands on at 20. */
  letter(c: string, size: number) {
    const key = `${c}${size}`, had = this.kept.get(key);
    if (had) return had;
    const g = this.g;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 32, 32);
    g.fillStyle = "#000"; g.font = `${size}px Arial, Liberation Sans, sans-serif`;
    g.fillText(c, 4, 20);
    const d = g.getImageData(0, 0, 32, 32).data, one = { width: g.measureText(c).width, grey: new Uint8ClampedArray(1024).map((_, i) => d[i * 4]) };
    this.kept.set(key, one);
    return one;
  }
  wide(name: string, size: number) { let w = 0; for (const c of name) w += this.letter(c, size).width; return w; }
  /**
   * How much a name, drawn, differs from the picture, for each pixel of its width: 0 is the same. `base`: the row it stands
   * on; the underline isn't compared. The game gives each letter whole pixels (an l gets less than its own width, an e
   * more), so a letter may stand a pixel further from the one before it than it does here, and that adds up.
   */
  fit(at: Ink, size: number, left: number, wide: number, base: number): (name: string) => number {
    const done = new Map<string, number>();
    const one = (c: string, x: number) => {
      const key = `${c}${x}`, had = done.get(key);
      if (had !== undefined) return had;
      const l = this.letter(c, size), w = Math.ceil(l.width);
      let d = 0;
      for (let r = -13; r <= 4; r++) for (let k = 0; k < w; k++) {
        const py = base + r, px = x + k;
        if (r === 2 || py < 0 || py >= at.height) continue;
        d += Math.abs((px < 0 || px >= at.width ? 255 : at.grey[py * at.width + px]) - l.grey[(20 + r - 1) * 32 + 4 + k]);
      }
      done.set(key, d);
      return d;
    };
    /** The writing in one column of pixels: what a gap between two letters, or after the last one, would leave out. */
    const column = (x: number) => {
      let d = 0;
      if (x >= 0 && x < at.width) for (let r = -13; r <= 4; r++) if (r !== 2 && base + r >= 0 && base + r < at.height) d += 255 - at.grey[(base + r) * at.width + x];
      return d;
    };
    const end = Math.round(left + wide);
    return (name) => {
      // What it costs to get to each shift (-SHIFT to SHIFT pixels) with the letters so far
      let x = left, cost = new Array<number>(SHIFT * 2 + 1).fill(Infinity);
      cost[SHIFT] = 0;
      for (const c of name) {
        const from = Math.round(x) - SHIFT;
        cost = cost.map((_, i) => Math.min(cost[i], (cost[i - 1] ?? Infinity) + STEP + column(from + i - 1), (cost[i + 1] ?? Infinity) + STEP) + one(c, from + i));
        x += this.letter(c, size).width;
      }
      return Math.min(...cost.map((c, i) => {
        const stop = Math.round(x) + i - SHIFT;
        let over = Math.abs(stop - end) * 400;
        for (let k = stop; k < end; k++) over += column(k);
        return c + over;
      })) / wide;
    };
  }
}
const SHIFT = 6, STEP = 150;

const BY = 3; // the game's writing is small: the reader does better with it larger
/** The reader itself (the one the booty screenshots use), for one list. */
export class ListReader {
  private reader: Promise<Reader> | null = null;
  private drawn = new Drawn();
  private start(): Promise<Reader> {
    return (this.reader ??= (async () => {
      const files = new URL("ocr/", document.baseURI).href;
      const { createWorker } = await import("tesseract.js");
      return createWorker("eng", 1, { workerPath: `${files}worker.js`, corePath: `${files}core.js`, langPath: files.slice(0, -1), workerBlobURL: false, cacheMethod: "none", gzip: true });
    })());
  }
  end() { const r = this.reader; this.reader = null; void r?.then((x) => x.terminate()).catch(() => undefined); }

  private async read(p: Pixels, box: Box, single: boolean, by = BY): Promise<Line[]> {
    const { PSM } = await import("tesseract.js"), i = ink(p, box), edge = 8;
    const small = document.createElement("canvas");
    small.width = i.width + edge * 2; small.height = i.height + edge * 2;
    const g = small.getContext("2d")!, d = g.createImageData(small.width, small.height);
    d.data.fill(255);
    for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) { const at = ((y + edge) * small.width + x + edge) * 4; d.data[at] = d.data[at + 1] = d.data[at + 2] = i.grey[y * i.width + x]; }
    g.putImageData(d, 0, 0);
    const big = document.createElement("canvas");
    big.width = small.width * by; big.height = small.height * by;
    const b = big.getContext("2d")!;
    b.imageSmoothingQuality = "high";
    b.drawImage(small, 0, 0, big.width, big.height);
    const reader = await this.start();
    await reader.setParameters({ tessedit_pageseg_mode: single ? PSM.SINGLE_LINE : PSM.SINGLE_BLOCK });
    const { data } = await reader.recognize(big, {}, { blocks: true, text: false });
    return (data.blocks ?? []).flatMap((k) => k.paragraphs.flatMap((q) => q.lines)).map((l) => ({ text: l.text.trim(), sure: l.confidence, y0: box.y0 + l.bbox.y0 / by - edge, y1: box.y0 + l.bbox.y1 / by - edge })).filter((l) => l.text);
  }

  /** The names again, letter by letter. The size of the game's letters is the one that fits most of them. */
  private closer(p: Pixels, box: Box, lines: Line[]) {
    const rows = lines.map((l) => {
      const name = nameOf(l.text);
      if (!name) return null;
      const part = { ...box, y0: Math.max(box.y0, l.y0 - 4), y1: Math.min(box.y1, l.y1 + 6) }, raw = ink(p, part);
      // The underline is as long as the name, and two rows under its letters
      let line = { n: 0, x: 0, y: -1 };
      for (let y = 8; y < raw.height; y++) {
        let run = 0;
        for (let x = 0; x <= raw.width; x++) {
          const i = ((part.y0 + y) * p.width + part.x0 + x) * 4;
          if (x < raw.width && p.data[i] + p.data[i + 1] + p.data[i + 2] < DARK) { run++; continue; }
          if (run > line.n) line = { n: run, x: x - run, y };
          run = 0;
        }
      }
      return line.n >= 12 ? { l, name, at: raw, left: line.x, wide: line.n, base: line.y - 2 } : null;
    }).filter((r) => r !== null);
    if (!rows.length) return;
    const shown = (r: { l: Line }, n: string) => (r.l.text !== n && inside(r.l.text) !== r.l.text.trim() ? `(${n})` : n);
    const sizes = rows.map((r) => (16 * r.wide) / this.drawn.wide(shown(r, r.name), 16)).sort((a, b) => a - b), size = Math.round(sizes[sizes.length >> 1] * 4) / 4;
    const vs = (n: string) => n.split("v").length;
    const fits = rows.map((r) => {
      const fit = this.drawn.fit(r.at, size, r.left, r.wide, r.base), cost = (n: string) => fit(shown(r, n));
      /** The best one that can be reached a letter at a time. An i and an l differ by little (130 to 600), but always
       *  the right way. A y and a v, with the underline through the tail, can go either way by 100: the reader knows best. */
      const better = (name: string, ways: (n: string) => string[], rounds: number) => {
        let least = cost(name);
        for (let round = 0; round < rounds; round++) {
          let next = name, low = least - 50 / r.wide;
          for (const o of ways(name)) { const c = cost(o) + (vs(o) === vs(name) ? 0 : 300 / r.wide); if (c < low) { low = c; next = o; } }
          if (next === name) break;
          name = next; least = cost(name);
        }
        return { name, least };
      };
      return { r, better, ...better(r.name, others, 4) };
    });
    // What the right names differ by depends on the PC's letters, so a bad one is told by the others in the list
    const usual = fits.map((f) => f.least).sort((a, b) => a - b)[(fits.length - 1) >> 1];
    for (const f of fits) {
      let { name, least } = f;
      if (least > usual * 1.3) ({ name, least } = f.better(name, any, 8));
      f.r.l.text = name;
      if (least > usual * 1.45) f.r.l.sure = 0; // not like its picture: better missing than somebody who isn't there
    }
  }

  /** Every line in full view, from the top. One that was left out, or read with doubt, is read again by itself. */
  async lines(p: Pixels, box: Box, more: boolean): Promise<Line[]> {
    // Cut off at the edge it could look like another name: it's read once it's scrolled into view
    const rows = writing(ink(p, box), box.y0).filter((w) => w.y0 > box.y0 + 2 && w.y1 < box.y1 - (more ? 7 : 0));
    const read = await this.read(p, box, false), out: Line[] = [];
    for (const w of rows) {
      let best = read.find((l) => (l.y0 + l.y1) / 2 > w.y0 - 2 && (l.y0 + l.y1) / 2 < w.y1 + 2);
      // Two g's over an underline are hard to read: a few sizes are tried, and the same answer twice is as good as a sure one
      const said = new Map<string, number>(), as = (t: string) => nameOf(t) ?? t;
      if (best) said.set(as(best.text), best.sure);
      for (const by of [3, 5, 4, 6]) {
        if (best && best.sure >= 85) break;
        const again = (await this.read(p, { ...box, y0: Math.max(box.y0, w.y0 - 4), y1: Math.min(box.y1, w.y1 + 4) }, true, by))[0];
        if (!again) continue;
        if (said.has(as(again.text))) again.sure = Math.max(85, again.sure, said.get(as(again.text))!);
        said.set(as(again.text), again.sure);
        if (again.sure > (best?.sure ?? 0)) best = again;
      }
      if (best) out.push({ ...best, y0: w.y0, y1: w.y1 });
    }
    this.closer(p, box, out);
    return out;
  }
}
