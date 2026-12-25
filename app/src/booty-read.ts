// Reading the booty from a pasted screenshot, on this PC. The reader (Tesseract, about 4 MB) is only loaded when a
// picture is pasted, runs in its own worker and ends right after. The picture is never saved or sent.
//
// Read numbers can be wrong, so a count is only taken when the game's own table proves it: the row's mass and volume
// have to be exactly what that many boxes weigh and take up. Anything else stays blank for the player to type.
import type { Booty } from "./run-edits";

/** One word off the picture, in the picture's own pixels. */
export interface Word { text: string; x0: number; x1: number; y0: number; y1: number }

/** What one box weighs (kg) and takes up (l) in the booty table. */
const KINDS = [["sunken", 5, 2], ["ancient", 10, 4], ["antediluvian", 15, 6]] as const;

const number = (s: string): number | null => {
  const m = /(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d{1,3})(?!\d)/.exec(s.replace(/[|\])]+$/, ""));
  return m ? Number(m[1].replace(/[.,]/g, "")) : /^\d{4,7}$/.test(s) ? Number(s) : null;
};

export interface Found extends Booty { /** Where the table is, so a second look can be closer. */ area: { x0: number; y0: number; x1: number; y1: number } | null }

export function findBooty(words: Word[]): Found {
  const out: Found = { sunken: null, ancient: null, antediluvian: null, poe: null, area: null };
  const ns = words.map((w) => ({ ...w, v: number(w.text), y: (w.y0 + w.y1) / 2, h: w.y1 - w.y0 })).filter((w): w is typeof w & { v: number } => w.v !== null);
  const twice = new Set<string>();
  for (const count of ns) for (const mass of ns) {
    if (mass.v < 100 || count.x1 >= mass.x1 || Math.abs(count.y - mass.y) > count.h) continue;
    const kind = KINDS.find(([, kg]) => mass.v === count.v * kg);
    const volume = kind && ns.find((w) => w.x1 > mass.x1 && Math.abs(w.y - mass.y) <= mass.h && w.v === count.v * kind[2]);
    if (!kind || !volume) continue;
    if (out[kind[0]] !== null && out[kind[0]] !== count.v) twice.add(kind[0]);
    out[kind[0]] = count.v;
    const a = out.area;
    out.area = { x0: Math.min(a?.x0 ?? count.x0, count.x0), y0: Math.min(a?.y0 ?? count.y0, count.y0), x1: Math.max(a?.x1 ?? volume.x1, volume.x1), y1: Math.max(a?.y1 ?? volume.y1, volume.y1) };
  }
  for (const k of twice) out[k as "sunken"] = null;
  // The PoE in the booty is the top number right of the table, under "Coffers". Lower down is what the player is holding.
  const a = out.area;
  if (a) {
    const wide = a.x1 - a.x0;
    const right = ns.filter((w) => w.x0 > a.x1 && w.x0 < a.x1 + wide && w.y > a.y0 - wide / 4 && w.y < a.y1 + wide / 4 && /\d{3}/.test(w.text)).sort((p, q) => p.y - q.y);
    out.poe = right[0]?.v ?? null;
  }
  return out;
}

/** Two looks at the same picture. The chest counts prove themselves; the PoE doesn't, so both looks have to agree on it. */
export const agree = (a: Booty, b: Booty): Booty => {
  const one = (k: "sunken" | "ancient" | "antediluvian") => (a[k] !== null && b[k] !== null && a[k] !== b[k] ? null : a[k] ?? b[k]);
  return { sunken: one("sunken"), ancient: one("ancient"), antediluvian: one("antediluvian"), poe: a.poe === b.poe ? a.poe : null };
};

type Box = { x0: number; y0: number; x1: number; y1: number };
/** The part of the picture in grey, made `by` times larger: the game's text is small. */
function enlarge(picture: ImageBitmap, box: Box, by: number): HTMLCanvasElement {
  const c = document.createElement("canvas"), w = box.x1 - box.x0, h = box.y1 - box.y0;
  c.width = Math.round(w * by); c.height = Math.round(h * by);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.filter = "grayscale(1)";
  g.drawImage(picture, box.x0, box.y0, w, h, 0, 0, c.width, c.height);
  return c;
}

const MOST = 24_000_000; // pixels in one look; more only takes longer
export async function readBooty(file: Blob): Promise<Booty> {
  const picture = await createImageBitmap(file);
  const all = { x0: 0, y0: 0, x1: picture.width, y1: picture.height };
  const files = new URL("ocr/", document.baseURI).href;
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, { workerPath: `${files}worker.js`, corePath: `${files}core.js`, langPath: files.slice(0, -1), workerBlobURL: false, cacheMethod: "none", gzip: true });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const look = async (box: Box, by: number) => {
      const w = box.x1 - box.x0, h = box.y1 - box.y0, scale = Math.min(by, Math.sqrt(MOST / (w * h)));
      const { data } = await worker.recognize(enlarge(picture, box, scale), {}, { blocks: true, text: false });
      const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
      return findBooty(words.map((x) => ({ text: x.text, x0: box.x0 + x.bbox.x0 / scale, x1: box.x0 + x.bbox.x1 / scale, y0: box.y0 + x.bbox.y0 / scale, y1: box.y0 + x.bbox.y1 / scale })));
    };
    // The game draws the booty about 1,000 pixels wide, or twice that on a sharper screen.
    const by = picture.width > 2560 ? 1 : Math.max(1, Math.min(3, 2048 / picture.width));
    const first = await look(all, by);
    const a = first.area, wide = a ? a.x1 - a.x0 : 0;
    // Closer, and only around the table when it was found: a whole screen takes several times longer
    const near = a ? { x0: Math.max(0, Math.floor(a.x0 - wide)), y0: Math.max(0, Math.floor(a.y0 - wide / 4)), x1: Math.min(all.x1, Math.ceil(a.x1 + wide / 2)), y1: Math.min(all.y1, Math.ceil(a.y1 + wide / 4)) } : all;
    const second = await look(near, a ? 3072 / (near.x1 - near.x0) : by * 1.5);
    if (second.area && !first.area) return agree(second, await look(near, by * 1.25)); // only the closer look found it
    return agree(first, second);
  } finally { await worker.terminate(); picture.close(); }
}

/** The picture on the clipboard, if there is one. */
export const pastedPicture = (e: ClipboardEvent): Blob | null => [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"))?.getAsFile() ?? null;
export async function copiedPicture(): Promise<Blob | null> {
  for (const item of await navigator.clipboard.read()) { const type = item.types.find((t) => t.startsWith("image/")); if (type) return item.getType(type); }
  return null;
}
