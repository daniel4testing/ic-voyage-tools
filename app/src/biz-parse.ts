// Turning the game's own words into numbers: what it copies (Inventory, Manage Prices) and what's read off a picture.
import { TRADES, dayStart, type Order, type Product, type StockLine, type Trade } from "./biz-types";

// ---------- What the game copies ----------

/** One line of a CSV, with "quoted ""cells""". */
export function csvCells(line: string): string[] {
  const out: string[] = [];
  let cell = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c !== '"') cell += c; else if (line[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ",") { out.push(cell); cell = ""; }
    else cell += c;
  }
  out.push(cell);
  return out;
}

export type Pasted =
  | { kind: "prices"; lines: StockLine[] }
  | { kind: "products"; products: Product[] }
  | { kind: "inventory"; have: Map<string, number>; coffers: number | null };

const count = (v: unknown): number | null => { const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN; return Number.isSafeInteger(n) && n >= 0 ? n : null; };

/** Manage Prices (a table, one for its Commodities and one for its Products) or Inventory (JSON), as the game copies them when their tab is double-clicked. Null: neither. */
export function parsePaste(text: string): Pasted | null {
  const t = text.trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t) as { contents?: unknown; coffers?: unknown };
      if (!Array.isArray(j.contents)) return null;
      const have = new Map<string, number>();
      for (const one of j.contents) for (const [item, n] of Object.entries(one ?? {})) { const c = count(n); if (c !== null && item.length <= 60) have.set(item, c); }
      return { kind: "inventory", have, coffers: count(j.coffers) };
    } catch { return null; }
  }
  const rows = t.split(/\r?\n/);
  const head = csvCells(rows[0]);
  if (head[0] === "key" && head[1] === "Product" && /^enabled$/i.test(head[2]?.trim() ?? "") && /adjust/i.test(head[3] ?? "")) {
    const products = rows.slice(1).map(csvCells).filter((c) => c.length === 4 && c[0] && c[0].length <= 100 && c[1] && c[1].length <= 80 && /^(true|false|1|0)$/i.test(c[2].trim()) && /^-?\d{1,9}$/.test(c[3].trim()))
      .map((c): Product => ({ key: c[0], name: c[1].trim(), on: /^(true|1)$/i.test(c[2].trim()), adjust: Number(c[3]) }));
    return products.length ? { kind: "products", products } : null;
  }
  if (head[0] !== "key" || head[1] !== "Commodity" || head.length < 11) return null;
  const lines: StockLine[] = [];
  for (const row of rows.slice(1)) {
    const c = csvCells(row), n = c.slice(2, 11).map(count);
    if (c.length < 11 || !c[1] || c[1].length > 60 || n.some((x) => x === null)) continue;
    const [have, buyOn, buy, sellOn, sell, useOn, use, min, max] = n as number[];
    lines.push({ item: c[1], have, buy: buyOn ? buy : null, sell: sellOn ? sell : null, use: useOn ? use : null, min, max });
  }
  return lines.length ? { kind: "prices", lines } : null;
}

/** Puts pasted numbers into the shoppe's stock. Prices stay when only the inventory was pasted. */
export function withPaste(stock: StockLine[], p: Pasted): StockLine[] {
  if (p.kind === "products") return stock;
  if (p.kind === "prices") {
    const listed = new Set(p.lines.map((l) => l.item));
    return [...p.lines, ...stock.filter((l) => !listed.has(l.item) && l.have)]; // in the hold, but not something this shoppe trades
  }
  const left = new Map(p.have);
  const out = stock.map((l) => { const have = left.get(l.item) ?? 0; left.delete(l.item); return { ...l, have }; });
  for (const [item, have] of left) out.push({ item, have, buy: null, sell: null, use: null, min: 0, max: 0 });
  return out;
}

// ---------- What's read off a picture ----------

/** How many letters have to change to get from one word to the other; stops counting past `most`. */
export function distance(a: string, b: string, most = 3): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > most) return most + 1;
    row = next;
  }
  return row[b.length];
}
const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
/** The known name this was meant to be, if exactly one is close enough. */
export function closest(read: string, known: Iterable<string>): string | null {
  const want = plain(read);
  if (want.length < 3) return null;
  const allowed = want.length >= 10 ? 2 : want.length >= 5 ? 1 : 0;
  let best: string | null = null, at = allowed + 1, twice = false;
  for (const k of new Set(known)) {
    const d = distance(want, plain(k), allowed);
    if (d < at) { best = k; at = d; twice = false; } else if (d === at && d <= allowed) twice = true;
  }
  return twice ? null : best;
}

/** The same for a column too narrow for its text, which the game ends with "...": the one known name that starts this way. */
function closestCut(read: string, known: Iterable<string>): string | null {
  const want = plain(read), cut = /\.\s?\.\s*$|…\s*$/.test(read);
  const near = cut ? null : closest(read, known);
  if (near || want.length < 5) return near;
  const all = [...new Set(known)], starts = all.filter((k) => plain(k).startsWith(want));
  return starts.length === 1 ? starts[0] : starts.length ? null : closest(read, all);
}
const MONTH = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ?(\d{1,2}?)(?: ?(\d{1,2})[:.](\d\d)| (\d{1,2})(\d\d)) ?([AP]M)$/i;
/** "Dec 25 5:11 AM", also when the reader lost a space or the colon: "Dec 255.11 AM". */
function lastWorked(s: string): string {
  const m = MONTH.exec(s);
  if (!m) return s;
  let day = m[2], hour = m[3] ?? m[5];
  if (m[3] && !/^\S+ ?\d{1,2} \d/.test(s)) {
    // Two numbers that ran together: only when there's one way to take them apart
    const both = day + hour, ways = [1, 2].map((n) => [both.slice(0, n), both.slice(n)]).filter(([d, h]) => /^[1-9]\d?$/.test(d) && /^[1-9]\d?$/.test(h) && +d <= 31 && +h <= 12);
    if (ways.length !== 1) return s;
    [day, hour] = ways[0];
  }
  return `${m[1]} ${day} ${hour}:${m[4] ?? m[6]} ${m[7].toUpperCase()}`;
}

/** "1,000" → 1000, also when the reader missed the comma. Letters the reader takes for numbers are put right; anything else isn't a number. */
export function readCount(s: string): number | null {
  const t = s.replace(/\s/g, "").replace(/[Oo]/g, "0").replace(/[lI|]/g, "1").replace(/\./g, ",");
  return /^\d{1,3}(,\d{3})+$|^[1-9]\d{0,6}$|^0$/.test(t) ? Number(t.replace(/,/g, "")) : null;
}

const READY = /^(ready|abandoned|a long time|\d+ (?:minutes?|hours?|days?|weeks?)|less than an hour|an hour|a day|soon)\.?$/i;
/** How long until it's done, in hours. Null when the game doesn't say, or it won't be. */
export function hoursLeft(ready: string): number | null {
  if (/^ready/i.test(ready)) return 0;
  const m = /^(\d+|an?|less than an) (minute|hour|day|week)/i.exec(ready);
  if (!m) return null;
  const n = /^\d/.test(m[1]) ? Number(m[1]) : 1;
  return n * { minute: 1 / 60, hour: 1, day: 24, week: 168 }[m[2].toLowerCase() as "hour"]!;
}

/** One line of the orders table, or null if there's nothing usable in it. Lines that don't add up are marked unsure. */
export function readOrder(c: { buyer: string; item: string; qty: string; last: string; ready: string; escrow: string }, items: Iterable<string>, names: Iterable<string>): Order | null {
  const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[|_\s]+|[|_\s]+$/g, "");
  const qty = readCount(c.qty), escrow = readCount(c.escrow), ready = tidy(c.ready).replace(/\.$/, "").replace(/^a ?long ?time$/i, "A long time"), read = tidy(c.item);
  if (!read || qty === null) return null;
  const known = closestCut(read, items), buyer = tidy(c.buyer);
  // A pirate's name is one word, with one capital: X and x look the same to the reader
  const pirate = /^[A-Za-z]+$/.test(buyer) ? buyer[0].toUpperCase() + buyer.slice(1).toLowerCase() : buyer;
  const order: Order = { buyer: closestCut(buyer, names) ?? pirate, item: known ?? read, qty, last: lastWorked(tidy(c.last)), ready, escrow };
  if (escrow === null || !READY.test(ready) || !buyer) order.unsure = true;
  return order;
}

export interface PanelRead { name: string; trade: Trade; owner: string | null; managers: string[]; rent: number | null; rentDue: number | null }
const PIRATE = /^[A-Z][a-z]+(?:-(?:East|West))?$/;
/** The panel on the right of the game, while you're in a shoppe: `box` is its framed top, `below` what's under it. */
export function readPanel(box: string[], below: string[], now: number, names: Iterable<string> = []): PanelRead | null {
  // In a small game window the panel is narrow, and a long name goes on two lines
  const kinds = box.map((l) => closest(l, TRADES) as Trade | null), i = kinds.findIndex((t, n) => t && n > 0), at = i < 0 ? kinds.findIndex(Boolean) : i, trade = kinds[at];
  const name = box.slice(0, Math.max(1, at)).map((l) => l.trim()).join(" ");
  if (!trade || !name || closest(name, TRADES) === trade && box.length < 2) return null;
  const pirate = (s: string) => { const n = s.trim().replace(/[^A-Za-z-]/g, ""); return closest(n, names) ?? (PIRATE.test(n) ? n : null); };
  const out: PanelRead = { name, trade, owner: null, managers: [], rent: null, rentDue: null };
  let managers = false;
  for (const line of below) {
    const owner = /^Owner\s*[:;.]?\s*(\S+)/i.exec(line);
    if (owner) { out.owner = pirate(owner[1]); continue; }
    if (/^Managers?\s*[:;.]?/i.test(line)) { managers = true; continue; }
    if (/weekly\s*(tax|rent)/i.test(line)) { managers = false; continue; }
    const due = /due\s*(?:in\s*)?(\d+|today|tomorrow)/i.exec(line);
    if (due) { out.rentDue = dayStart(now, /today/i.test(due[1]) ? 0 : /tomorrow/i.test(due[1]) ? 1 : Number(due[1])); continue; }
    if (managers) { const p = pirate(line); if (p) out.managers.push(p); continue; }
    const rent = /^(\d{1,3}(?:[,.]\d{3})+|\d{3,})\b/.exec(line.trim());
    if (rent && out.rent === null) out.rent = Number(rent[1].replace(/\D/g, ""));
  }
  return out;
}

/** One line of the Staff page's list: what was read, how sure the reader is of it (0 to 100), and whether it's the pirate whose page is open. */
export interface NameLine { text: string; sure: number; open: boolean }
export interface StaffRead {
  names: string[];
  /** Whose page is open, and what each labor pays; `can` is false for the greyed ones. */ open: { pirate: string; labor: Partial<Record<"basic" | "skilled" | "expert", { wage: number; can: boolean }>> } | null;
  throughput: number | null;
  /** How many work there, as the page says. */ count: number | null;
  /** Lines that are in view but couldn't be read. */ unread: number;
  /** Where the first of those is: the name above it, or null at the top of what's in view. */ under?: string | null;
}
/** A pirate's name has one capital, at the start (and after a hyphen), so a capital I further on is an l. */
const asName = (s: string) => s.trim().replace(/^[|[\]]+(?=\S)|\s+[|[\]]+$/g, "").replace(/[|!1]/g, "l").replace(/0/g, "o").replace(/[^A-Za-z-]/g, "").replace(/^-+|-+$/g, "").split("-").map((p) => p.charAt(0).replace("l", "I").toUpperCase() + p.slice(1).replace(/I/g, "l").toLowerCase()).join("-");
/** The same for names that look the same to the reader: i, j, l and t, or rn and m. */
const shape = (s: string) => s.toLowerCase().replace(/rn/g, "m").replace(/vv/g, "w").replace(/cl/g, "d").replace(/[ijlt]/g, "l");
/** Whose names are on the list. Pirates often have names that are nearly alike, so a name that was read well stays as it
 *  was read, and no name is used for two lines. Null: a line that couldn't be read. */
export function readNames(lines: NameLine[], title: string, known: Iterable<string>): (string | null)[] {
  const all = [...new Set(known)].filter((k) => /^[A-Za-z-]+$/.test(k)), used = new Set<string>(), out = new Array<string | null>(lines.length).fill(null);
  const take = (i: number, name: string | null | undefined) => { if (out[i] === null && name && name.length > 1 && !used.has(name)) { out[i] = name; used.add(name); } };
  const alike = (read: string) => { const free = all.filter((k) => !used.has(k) && shape(k) === shape(read)); return free.length === 1 ? free[0] : null; };
  const read = lines.map((l) => asName(l.text)), big = asName(title);
  // The open pirate's name is on the page twice, the second time much larger
  lines.forEach((l, i) => { if (l.open && big.length > 1) take(i, all.find((k) => k === big) ?? alike(big) ?? big); });
  read.forEach((n, i) => take(i, all.find((k) => k === n)));
  read.forEach((n, i) => { if (out[i] === null) take(i, alike(n) ?? (lines[i].sure >= SURE || n.startsWith("Ill") ? n : null)); });
  read.forEach((n, i) => { if (out[i] === null) take(i, closest(n, all.filter((k) => !used.has(k)))); });
  return out;
}
const SURE = 70;
/** The Staff page: the list, the open pirate's details (each line with how dark it's written) and the line at the bottom. */
export function readStaff(list: NameLine[], detail: { text: string; dark: boolean }[], bottom: string, known: Iterable<string> = []): StaffRead | null {
  const at = /(?:Employees|mployees)\s*[:;.]?\s*(\d+)/i.exec(bottom), through = /throughput\s*[:;.]?\s*(\d+)/i.exec(bottom);
  if (!at && !through) return null;
  const title = detail[0]?.text ?? "", read = readNames(list, title, known), names = read.filter((n): n is string => n !== null);
  const labor: NonNullable<StaffRead["open"]>["labor"] = {};
  for (const l of detail) {
    const m = /(basic|skilled|expert)\s*labou?r\s*[:;.]?\s*(\d+)\s*per/i.exec(l.text);
    if (m) labor[m[1].toLowerCase() as "basic"] = { wage: Number(m[2]), can: l.dark };
  }
  // Without the line in view (it's scrolled away), only a name that's known for sure
  const lost = read.indexOf(null), line = list.findIndex((l) => l.open), open = line >= 0 ? read[line] : [...names, ...known].find((n) => n === asName(title)) ?? null;
  return { names, open: open && Object.keys(labor).length ? { pirate: open, labor } : null, throughput: through ? Number(through[1]) : null, count: at ? Number(at[1]) : null, unread: read.length - names.length, ...(lost >= 0 ? { under: read[lost - 1] ?? null } : {}) };
}
