// Barnacle for Business: the ledger. The game writes everything that changes a shoppe's coffers in its Building Records; you
// copy them there and paste them here. This file reads those lines and adds them up. Nothing is saved or drawn here.
import { BID, ticketsIn, type Ticket } from "./biz-tickets";

/** One line of the Building Records, as the game wrote it. `poe` is 0 when no PoE changed hands. */
export interface Line { at: number; poe: number; text: string;
  /** What you changed it to by hand; null: you deleted it. What the game wrote stays, so pasting it again doesn't bring it back. */ by?: { at: number; poe: number; text: string } | null;
  /** You wrote this one yourself. */ hand?: true }
/** A shoppe's records, oldest first, and the times they cover: from the first to the last line of what was pasted. */
export interface Ledger { id: string; lines: Line[]; spans: [number, number][] }

// ---------- Reading ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], MONTH = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
const ROW = new RegExp(`^(${MONTH})\\.? (\\d{1,2}),? (\\d{4}),?(?: at)?\\s+(\\d{1,2}):(\\d\\d)(?::\\d\\d)?\\s*(?:([AP])\\.?M\\.?)?(?:\\s+([-+−]?\\d[\\d,]*)(?=\\s))?\\s+(?![AP]\\.?M\\.?(?:\\s|$)|[-+−]?\\d)(.+?)\\s*$`, "i");
/** Where a record starts: at its date. What's between the records depends on how they were copied. */
const START = new RegExp(`(?=(?<![A-Za-z])${MONTH}\\.? \\d{1,2},? \\d{4},?(?: at)?\\s+\\d{1,2}:\\d\\d)`, "i");
const BREAK = /[\r\n\u0085\u2028\u2029\v\f\0]+/;
const amount = (s: string) => Number(s.replace(/,/g, ""));

/** A record is on one line, or the game put its time, PoE and message on lines of their own. */
function readRow(row: string): Line | null {
  const parts = row.split(BREAK), m = ROW.exec(parts[0].trim()) ?? ROW.exec(parts.join("\t").trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), hour = Number(m[4]);
  if (m[6] ? hour < 1 || hour > 12 : hour > 23) return null;
  const at = new Date(Number(m[3]), month, Number(m[2]), m[6] ? (hour % 12) + (m[6].toUpperCase() === "P" ? 12 : 0) : hour, Number(m[5])).getTime();
  const poe = m[7] ? amount(m[7].replace("−", "-")) : 0;
  return Number.isSafeInteger(poe) ? { at, poe, text: m[8].replace(/\s+/g, " ").slice(0, 300) } : null;
}
/** What was copied from the Building Records, oldest first. Null when it's something else. */
export function parseRecords(text: string): Line[] | null {
  const lines = text.split(START).map(readRow).filter((l): l is Line => !!l);
  if (!lines.length) return null;
  // The game puts the newest first, also within a minute
  if (lines[0].at >= lines[lines.length - 1].at) lines.reverse();
  return lines.map((l, i) => ({ l, i })).sort((a, b) => a.l.at - b.l.at || a.i - b.i).map((x) => x.l);
}

/** Takes out what 2.0.0-beta.2 kept of records whose parts were on lines of their own: only an "AM" or "PM". */
export function withoutScraps(l: Ledger): Ledger {
  const lines = l.lines.filter((x) => !/^[AP]\.?M\.?$/i.test(x.text));
  return lines.length === l.lines.length ? l : { ...l, lines, spans: lines.length ? [[lines[0].at, lines[lines.length - 1].at]] : [] };
}

/** The lines as they count: with your corrections, oldest first. `src` is the line itself. */
export function seen(lines: Line[]): (Line & { src?: Line })[] {
  if (!lines.some((l) => l.by !== undefined)) return lines;
  return lines.flatMap((l, i) => (l.by === null ? [] : [{ i, x: l.by ? { ...l.by, src: l, ...(l.hand ? { hand: l.hand } : {}) } : l }])).sort((a, b) => a.x.at - b.x.at || a.i - b.i).map((y) => y.x);
}

/** The same line, or one that was cut off where the copying stopped. */
const same = (a: Line, b: Line) => a.at === b.at && a.poe === b.poe && (a.text === b.text || a.text.startsWith(b.text) || b.text.startsWith(a.text));
/** Adds what was pasted. A line that's already there isn't counted again, however often it's pasted; two that really happened
 *  in the same minute both count, because they're both in one paste. */
export function addLines(old: Ledger, pasted: Line[]): { ledger: Ledger; added: number } {
  if (!pasted.length) return { ledger: old, added: 0 };
  const from = pasted[0].at, to = pasted[pasted.length - 1].at;
  const left = old.lines.filter((l) => l.at >= from && l.at <= to), before = old.lines.filter((l) => l.at < from), after = old.lines.filter((l) => l.at > to);
  const fresh = new Set<Line>();
  const now = pasted.map((p) => {
    let i = left.findIndex((l) => l.at === p.at && l.poe === p.poe && l.text === p.text);
    if (i < 0) i = left.findIndex((l) => same(l, p));
    if (i < 0) { fresh.add(p); return p; }
    const [had] = left.splice(i, 1);
    return had.text.length > p.text.length || had.by !== undefined || had.hand ? had : p;
  });
  // What this paste didn't have (the game's filter was on, or only a part was selected) stays
  const middle: Line[] = [], minutes = [...new Set([...now, ...left].map((l) => l.at))].sort((a, b) => a - b);
  const [nowAt, leftAt, oldAt] = [group(now), group(left), group(old.lines.slice(before.length, old.lines.length - after.length))];
  for (const t of minutes) {
    const n = nowAt.get(t) ?? [], rest = leftAt.get(t) ?? [];
    // The order within a minute says which came first. A paste that stops in the middle of one has only its beginning or its end
    if (!rest.length) middle.push(...n);
    else if (!n.some((l) => fresh.has(l))) middle.push(...oldAt.get(t)!.map((l) => n.find((x) => same(l, x)) ?? l));
    else middle.push(...(t === from ? [...rest, ...n] : [...n, ...rest]));
  }
  return { ledger: { ...old, lines: [...before, ...middle, ...after], spans: joinSpans([...old.spans, [from, to]]) }, added: fresh.size };
}
const group = (list: Line[]) => { const m = new Map<number, Line[]>(); for (const l of list) { const x = m.get(l.at); if (x) x.push(l); else m.set(l.at, [l]); } return m; };
export function joinSpans(spans: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) { const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}

// ---------- What each line is ----------

/** For a line Barnacle has never seen: what you say it is. "moved" is your own PoE going in or out of the coffers. */
export type Choice = "earned" | "spent" | "moved";
export type Choices = Record<string, Choice>;
/** Lines that say the same thing with other names and numbers in them are one kind. */
export const kindOf = (text: string) => text.replace(/\d[\d,.]*/g, "#").replace(/\b[A-Z][\w'’-]*/g, "*").replace(/(\* )+\*/g, "*").replace(/[.\s]+$/, "");
/** What such a line probably is, until you say. */
export const guessOf = (l: Line): Choice => (/\bcoffers?\b|\bdeposit|\bwithdr[ae]w|\btook\b.*\b(poe|pieces of eight)\b/i.test(l.text) ? "moved" : l.poe > 0 ? "earned" : "spent");

export type Kind = "sold" | "bought" | "own" | "ownback" | "order" | "reserve" | "wages" | "rent" | "away" | "in" | "note" | Choice;
export interface Entry extends Line {
  /** The line it comes from. */ src?: Line;
  kind: Kind;
  item?: string; qty?: number;
  /** Where goods went to or came from: a ship, mostly. */ ship?: string;
  /** For an order of your own: when the PoE came back, and how much. */ back?: { at: number; poe: number };
  /** For PoE that came back: when that order was placed, if that's in the records. */ placedAt?: number;
  /** A made thing: this order is finished. */ made?: boolean;
  /** Barnacle doesn't know this line; the kind is a guess or what you said. */ strange?: string;
}

const count = (s: string | undefined) => (s ? amount(s) : 1);
// With a pirate in front when they moved it by hand between two shoppes
const SOLD = /^(?:\S+ )?Sold ([\d,]+) units? of (.+?) to /i, BOUGHT = /^(?:\S+ )?Bought ([\d,]+) units? of (.+?) from /i, AWAY = /^(\S+) transferred away ([\d,]+) units? of (.+?) to (.+?)\.?$/i, IN = /^(\S+) transferred in ([\d,]+) units? of (.+?) from (.+?)\.?$/i;
const WHAT = "(?:([\\d,]+) units? of )?(.+?)\\.?$";
const SHOPPE_ORDER = new RegExp(`^(\\S+) placed a shoppe order at (.+?) for ${WHAT}`, "i"), PLACED = new RegExp(`^(\\S+) placed an order for ${WHAT}`, "i");
const DONE = new RegExp(`^(Work completed on|Reserve labor used for) (\\S+?)['’]s? order for ${WHAT}`, "i");
const name = (s: string) => s.trim().toLowerCase();
/** The thing itself: one of what's made to order is written "a Skintone elixir", without a number. */
const thing = (qty: string | undefined, item: string) => (qty ? item : item.replace(/^an? (?=\S)/i, ""));

/** Every line with what it is. `shoppe`: its name, with the ones it had before. `people` are the owner and managers: their orders with no beginning in the records count as the shoppe's own. */
export function entries(lines: Line[], shoppe: string | string[], people: string[], choices: Choices = {}): Entry[] {
  const waiting = new Map<string, { own: boolean; placed: Entry | null }[]>(), mine = new Set(people.map(name)), here = new Set([shoppe].flat().map(name));
  const orderKey = (who: string, qty: string | undefined, item: string) => `${name(who)}|${count(qty)}|${name(thing(qty, item))}`;
  const list = (k: string) => { const l = waiting.get(k) ?? []; waiting.set(k, l); return l; };
  const out: Entry[] = [];
  for (const x of seen(lines)) {
    const l = { ...x, src: x.src ?? x };
    let m: RegExpExecArray | null;
    if ((m = SOLD.exec(l.text))) out.push({ ...l, kind: "sold", item: m[2], qty: count(m[1]) });
    else if ((m = BOUGHT.exec(l.text))) out.push({ ...l, kind: "bought", item: m[2], qty: count(m[1]) });
    else if ((m = BID.exec(l.text))) out.push({ ...l, kind: "bought", item: m[3], qty: count(m[2]) });
    else if ((m = SHOPPE_ORDER.exec(l.text))) {
      if (!here.has(name(m[2]))) { out.push({ ...l, kind: "bought", item: thing(m[3], m[4]), qty: count(m[3]) }); continue; } // ordered at another shoppe
      const e: Entry = { ...l, kind: "own", item: thing(m[3], m[4]), qty: count(m[3]) }, k = orderKey(m[1], m[3], m[4]);
      out.push(e);
      // The game writes "placed an order" in the same minute, before or after this line
      const twin = list(k).find((w) => !w.placed && !w.own && placedAt.get(w) === l.at);
      if (twin) { twin.own = true; twin.placed = e; } else { const w = { own: true, placed: e }; list(k).push(w); alone.add(w); }
    } else if ((m = PLACED.exec(l.text))) {
      const k = orderKey(m[1], m[2], m[3]), twin = list(k).find((w) => alone.has(w) && w.placed?.at === l.at);
      if (twin) alone.delete(twin); else { const w = { own: false, placed: null }; placedAt.set(w, l.at); list(k).push(w); }
      out.push({ ...l, kind: "note" });
    } else if ((m = DONE.exec(l.text))) {
      const work = /^Work/i.test(m[1]), all = list(orderKey(m[2], m[3], m[4])), w = all[0] ?? { own: mine.has(name(m[2])), placed: null };
      if (work) all.shift();
      if (w.own) {
        if (w.placed) w.placed.back = { at: l.at, poe: (w.placed.back?.poe ?? 0) + l.poe };
        out.push({ ...l, kind: "ownback", item: thing(m[3], m[4]), qty: count(m[3]), made: work, ...(w.placed ? { placedAt: w.placed.at } : {}) });
      } else out.push({ ...l, kind: work ? "order" : "reserve", item: thing(m[3], m[4]), qty: count(m[3]) });
    } else if (/^Paid for labou?r/i.test(l.text)) out.push({ ...l, kind: "wages" });
    else if (/^Weekly (tax|rent)|^\S+ pre-?paid the weekly (tax|rent)/i.test(l.text)) out.push({ ...l, kind: "rent" });
    else if (l.poe && /^\S+ accessed the coffers/i.test(l.text)) out.push({ ...l, kind: "moved" });
    else if ((m = AWAY.exec(l.text))) out.push({ ...l, kind: "away", item: m[3], qty: count(m[2]), ship: m[4] });
    else if ((m = IN.exec(l.text))) out.push({ ...l, kind: "in", item: m[3], qty: count(m[2]), ship: m[4] });
    else if (!l.poe) out.push({ ...l, kind: "note" });
    else if (l.hand && !Object.hasOwn(choices, kindOf(l.text))) out.push({ ...l, kind: l.poe > 0 ? "earned" : "spent" }); // you wrote it, so there's nothing to ask
    else { const strange = kindOf(l.text); out.push({ ...l, kind: Object.hasOwn(choices, strange) ? choices[strange] : guessOf(l), strange }); }
  }
  return out;
}
const placedAt = new WeakMap<object, number>(), alone = new WeakSet<object>();

/** The shoppe these lines must be from: orders it placed at itself name it. */
export function shoppeIn(lines: Line[]): string | null {
  const placed = new Map<number, RegExpExecArray[]>(), named = new Map<string, number>();
  for (const l of lines) { const p = PLACED.exec(l.text); if (p) placed.set(l.at, [...(placed.get(l.at) ?? []), p]); }
  for (const l of lines) {
    const m = placed.has(l.at) ? SHOPPE_ORDER.exec(l.text) : null;
    if (m && placed.get(l.at)!.some((p) => name(p[1]) === name(m[1]) && name(p[3]) === name(m[4]) && count(p[2]) === count(m[3]))) named.set(m[2], (named.get(m[2]) ?? 0) + 1);
  }
  return [...named].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;
}
/** Two shoppes can have these word for word in the same minute: the rent, wages, bids and your own PoE. They don't say whose a list is. */
const COMMON = /^(?:Weekly (?:tax|rent)|\S+ pre-?paid the weekly|Paid for labou?r|\S+ accessed the coffers|\S+ placed a bid)/i, RENT = /^Weekly (?:tax|rent)/i;
const telling = (l: Line) => l.poe !== 0 && !l.hand && !COMMON.test(l.text), lineKey = (l: Line) => `${l.at}|${l.poe}|${l.text}`;
const keys = new WeakMap<Line[], Set<string>>();
const keysOf = (lines: Line[]) => { let k = keys.get(lines); if (!k) keys.set(lines, (k = new Set(lines.map(lineKey)))); return k; };
/** How many of these lines a ledger already has, of those that say whose they are. */
export function shared(ledger: Ledger, pasted: Line[]): number {
  const had = keysOf(ledger.lines);
  return new Set(pasted.filter(telling).map(lineKey).filter((k) => had.has(k))).size;
}
/** The rent is taken once a week. Twice within some days: two shoppes' records are in here. When that was, the last time. */
export function twoRents(lines: Line[]): [number, number] | null {
  const at = seen(lines).filter((l) => l.poe < 0 && RENT.test(l.text)).map((l) => l.at);
  for (let i = at.length - 1; i > 0; i--) if (at[i] - at[i - 1] < 5 * 86_400_000) return [at[i - 1], at[i]];
  return null;
}
/** Not this shoppe's: its records cover the same days, and none of these lines is among them. */
export function foreign(ledger: Ledger, pasted: Line[]): boolean {
  const spans = joinSpans(ledger.spans), inside = pasted.filter((l) => telling(l) && spans.some(([a, b]) => l.at > a && l.at < b));
  return inside.length >= 3 && !shared(ledger, inside);
}
/** One shoppe's records without those that another one has too. The rent can be both's: it goes when this one has its own in the same week. */
export function without(l: Ledger, other: Ledger): Ledger {
  const theirs = keysOf(other.lines), both = (x: Line) => !x.hand && theirs.has(lineKey(x)), rents = l.lines.filter((x) => RENT.test(x.text) && !both(x));
  const lines = l.lines.filter((x) => !both(x) || (RENT.test(x.text) && !rents.some((r) => Math.abs(r.at - x.at) < 4 * 86_400_000)));
  return { ...l, lines, spans: joinSpans(l.spans).flatMap(([a, b]): [number, number][] => { const x = lines.filter((y) => y.at >= a && y.at <= b); return x.length ? [[x[0].at, x[x.length - 1].at]] : []; }) };
}

/** What was paid for a material, on bid tickets and on the dock. */
export interface Tickets { bid: { qty: number; paid: number; /** The newest one. */ last: number } | null; dock: { qty: number; paid: number; last: number } | null; /** The last ticket by itself, also when nothing had filled yet. */ newest?: Ticket }
const lately = new WeakMap<Ledger, { day: number; got: Map<string, Tickets> }>();
/** For each material, by its name in small letters: what the last eight weeks of records say was paid for it. */
export function boughtLately(l: Ledger, now = Date.now()): Map<string, Tickets> {
  const day = Math.floor(now / 86_400_000), was = lately.get(l);
  if (was?.day === day) return was.got;
  const got = new Map<string, Tickets>();
  const since = now - 56 * 86_400_000, lines = seen(l.lines), put = (item: string, k: "bid" | "dock", qty: number, paid: number, at: number) => {
    const t = got.get(name(item)) ?? { bid: null, dock: null }, had = t[k];
    if (qty) t[k] = { qty: (had?.qty ?? 0) + qty, paid: (had?.paid ?? 0) + paid, last: Math.max(had?.last ?? 0, at) };
    got.set(name(item), t);
    return t;
  };
  for (const x of lines) {
    const dock = x.at >= since && x.poe < 0 ? BOUGHT.exec(x.text) : null, n = count(dock?.[1]);
    if (dock && n) put(dock[2], "dock", n, -x.poe, x.at);
  }
  // Looked for in all of it: a ticket placed long ago can still be there
  for (const t of ticketsIn(lines)) if (t.at >= since) put(t.item, "bid", t.qty, t.paid, t.at).newest = t;
  lately.set(l, { day, got });
  return got;
}

// ---------- Adding up ----------

export interface MakeCost { /** Everything, each. */ each: number; /** Only what goes in, each. */ materials: number }
/** Goods that went from this shoppe to another of yours, or came from one (biz-moves.ts finds them). */
export interface Moves {
  /** Loaded here and unloaded in a shoppe of yours. `at`: when they left. */ sent: { at: number; item: string; qty: number }[];
  /** This shoppe's goods, sold in another one. */ elsewhere: { at: number; item: string; qty: number; got: number; where: string }[];
  /** Another shoppe's goods, sold in this one. */ others: { at: number; item: string; qty: number; got: number }[];
}
/** What Barnacle knows about costs apart from the records. Null: not known. */
export interface Known { /** Not there: every shoppe counts by itself. */ moves?: Moves; make: (item: string) => MakeCost | null; /** Your usual way to get it, with its price. */ usual: (item: string) => { how: string; each: number } | null; /** What the shoppe offers for it. */ offer: (item: string) => number | null }
export interface Cost { each: number; how: string }

/** What one of a thing cost the shoppe: the average of what was made and bought according to the records, and what else is known for the rest. */
export function costOf(item: string, all: Entry[], k: Known): Cost | null {
  let bought = 0, paid = 0, made = 0, sold = 0;
  for (const e of all) if (e.item === item) {
    if (e.kind === "bought") { bought += e.qty!; paid -= e.poe; } else if (e.kind === "ownback" && e.made) made += e.qty!; else if (e.kind === "sold") sold += e.qty!;
  }
  for (const x of k.moves?.elsewhere ?? []) if (x.item === item) sold += x.qty;
  for (const x of k.moves?.others ?? []) if (x.item === item) sold -= x.qty;
  const make = k.make(item), usual = k.usual(item);
  if (made && !make) return null; // an average without the made ones would be wrong
  const known = bought + made, cost = paid + made * (make?.each ?? 0), ways = [...(made ? ["made"] : []), ...(bought ? ["bought"] : [])];
  // More was sold than the records show coming in: the rest was there before, or came in by hand
  const rest = Math.max(0, sold - known), other: Cost | null = usual ?? (known ? { each: cost / known, how: "" } : make ? { each: make.each, how: "made" } : k.offer(item) !== null ? { each: k.offer(item)!, how: "bought" } : null);
  if (!known) return other;
  if (!rest || !other) return { each: cost / known, how: ways.join(" and ") };
  return { each: (cost + rest * other.each) / (known + rest), how: [...new Set([...ways, ...(other.how ? [other.how] : [])])].join(" and ") };
}

export interface Row { label: string; poe: number; /** How many things or orders, in words. */ sub: string }
export interface Product { /** The shoppe of yours that sold it for this one. */ at?: string; item: string; qty: number; got: number; cost: Cost | null }
export interface Sum {
  in: Row[]; out: Row[]; totalIn: number; totalOut: number;
  /** Your own PoE that went into the coffers (plus) or out of them (minus). */ moved: number;
  /** What the coffers grew by: every line, added up. */ grew: number;
  products: Product[];
  /** Other pirates' orders: what they brought, and what's left after the materials. */ orders: { item: string; qty: number; got: number; cost: number | null }[];
  taken: { item: string; qty: number; each: number | null }[];
  /** What came in here for goods another shoppe of yours sent: it isn't in this one's profit. */ forOthers: number;
  /** Taken off the profit. */ rent: number; /** Lines you or Barnacle said are money in or out. */ other: number;
  profit: number; /** Things sold whose cost isn't known: they're not in the profit. */ unknown: string[];
}

const units = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/** Adds up one shoppe's lines from `from` up to `to`. `all` are all its lines: costs and orders look further back. */
export function sum(all: Entry[], from: number, to: number, k: Known): Sum {
  const here = all.filter((e) => e.at >= from && e.at < to), inside = (t: number | undefined) => t !== undefined && t >= from && t < to;
  const ins = new Map<string, { poe: number; n: number }>(), outs = new Map<string, { poe: number; n: number }>();
  const put = (m: typeof ins, label: string, poe: number, n: number) => { const x = m.get(label) ?? { poe: 0, n: 0 }; x.poe += poe; x.n += n; m.set(label, x); };
  const things = (kind: Kind) => { const m = new Map<string, { qty: number; got: number }>(); for (const e of here) if (e.kind === kind && (kind !== "order" || e.poe)) { const x = m.get(e.item!) ?? { qty: 0, got: 0 }; x.qty += e.qty!; x.got += e.poe; m.set(e.item!, x); } return m; };
  let moved = 0, rent = 0, other = 0;
  for (const e of here) {
    if (e.kind === "sold") put(ins, "Sold on the dock", e.poe, 1);
    else if (e.kind === "order") put(ins, "Orders for other pirates", e.poe, 1);
    else if (e.kind === "reserve") put(ins, "Orders for other pirates", e.poe, 0);
    else if (e.kind === "ownback") { if (!inside(e.placedAt)) put(ins, "Back from your own orders", e.poe, e.made ? 1 : 0); }
    else if (e.kind === "own") { const back = inside(e.back?.at) ? e.back!.poe : null; if (back === null) put(outs, "Held for your own orders", -e.poe, 1); else put(outs, "Tax and labor on your own orders", -e.poe - back, 1); }
    else if (e.kind === "bought") put(outs, "Goods and materials", -e.poe, 1);
    else if (e.kind === "wages") put(outs, "Labor the orders didn't cover", -e.poe, 1);
    else if (e.kind === "rent") { put(outs, "Rent", -e.poe, 1); rent -= e.poe; }
    else if (e.kind === "moved") moved += e.poe;
    else if (e.kind === "earned" || e.kind === "spent") { put(e.kind === "earned" ? ins : outs, "Other", e.kind === "earned" ? e.poe : -e.poe, 1); other += e.poe; }
  }
  // What another shoppe sent is that shoppe's sale: the PoE is in these coffers, the profit is counted there
  const sold = things("sold"), away = things("away"), others = (k.moves?.others ?? []).filter((x) => inside(x.at)), elsewhere = new Map<string, { item: string; at: string; qty: number; got: number }>();
  for (const x of others) { const p = sold.get(x.item); if (p) { p.qty -= x.qty; p.got -= x.got; if (p.qty <= 0) sold.delete(x.item); } }
  for (const x of k.moves?.elsewhere ?? []) if (inside(x.at)) { const n = `${x.item}|${x.where}`, p = elsewhere.get(n) ?? { item: x.item, at: x.where, qty: 0, got: 0 }; p.qty += x.qty; p.got += x.got; elsewhere.set(n, p); }
  for (const x of k.moves?.sent ?? []) if (inside(x.at)) { const p = away.get(x.item); if (p) { p.qty -= x.qty; if (p.qty <= 0) away.delete(x.item); } }
  const products = [...[...sold].map(([item, v]) => ({ item, ...v })), ...elsewhere.values()].map((v): Product => ({ ...v, cost: costOf(v.item, all, k) }));
  const orders = [...things("order")].map(([item, v]) => { const m = k.make(item); return { item, ...v, cost: m ? m.materials * v.qty : null }; });
  const taken = [...away].map(([item, v]) => ({ item, qty: v.qty, each: costOf(item, all, k)?.each ?? null }));
  const rows = (m: typeof ins): Row[] => [...m].map(([label, v]) => ({ label, poe: v.poe, sub: label === "Sold on the dock" ? units(v.n, "sale") : /orders?/i.test(label) && !/labor/i.test(label) || label.startsWith("Tax") ? units(v.n, "order") : label === "Rent" ? units(v.n, "week") : label === "Goods and materials" ? units(v.n, "purchase") : units(v.n, "line") })).sort((a, b) => b.poe - a.poe);
  const add = (r: Row[]) => r.reduce((s, x) => s + x.poe, 0), list = { in: rows(ins), out: rows(outs) };
  return {
    ...list, totalIn: add(list.in), totalOut: add(list.out), moved, grew: here.reduce((s, e) => s + e.poe, 0), taken, forOthers: others.reduce((s, x) => s + x.got, 0),
    products: products.sort((a, b) => profitOf(b) - profitOf(a)), orders: orders.sort((a, b) => b.got - a.got), rent, other,
    profit: products.reduce((s, p) => s + (p.cost ? p.got - p.qty * p.cost.each : 0), 0) + orders.reduce((s, o) => s + (o.cost === null ? 0 : o.got - o.cost), 0) - rent + other,
    unknown: [...new Set([...products.filter((p) => !p.cost).map((p) => p.item), ...orders.filter((o) => o.cost === null).map((o) => o.item)])],
  };
}
export const profitOf = (p: Product) => (p.cost ? p.got - p.qty * p.cost.each : -Infinity);

/** Several shoppes' sums as one: where each of them sold something doesn't matter there. */
export function together(list: Sum[]): Sum {
  const rows = (pick: (s: Sum) => Row[]) => { const m = new Map<string, { poe: number; n: number; word: string }>(); for (const r of list.flatMap(pick)) { const x = m.get(r.label) ?? { poe: 0, n: 0, word: "" }; x.poe += r.poe; x.n += amount(r.sub.split(" ")[0]); x.word = r.sub.split(" ")[1].replace(/s$/, ""); m.set(r.label, x); } return [...m].map(([label, v]) => ({ label, poe: v.poe, sub: units(v.n, v.word) })).sort((a, b) => b.poe - a.poe); };
  const total = (f: (s: Sum) => number) => list.reduce((s, x) => s + f(x), 0);
  const products = new Map<string, Product>(), orders = new Map<string, Sum["orders"][number]>(), taken = new Map<string, Sum["taken"][number]>();
  for (const s of list) {
    for (const p of s.products) { const { at, ...plain } = p, n = list.length === 1 && at ? `${p.item}|${at}` : p.item, x = products.get(n); if (!x) products.set(n, list.length === 1 ? { ...p } : plain); else { x.cost = x.cost && p.cost ? { each: (x.cost.each * x.qty + p.cost.each * p.qty) / (x.qty + p.qty), how: [...new Set([...x.cost.how.split(" and "), ...p.cost.how.split(" and ")])].join(" and ") } : null; x.qty += p.qty; x.got += p.got; } }
    for (const o of s.orders) { const x = orders.get(o.item); if (!x) orders.set(o.item, { ...o }); else { x.qty += o.qty; x.got += o.got; x.cost = x.cost === null || o.cost === null ? null : x.cost + o.cost; } }
    for (const t of s.taken) { const x = taken.get(t.item); if (!x) taken.set(t.item, { ...t }); else { x.each = x.each === null || t.each === null ? null : (x.each * x.qty + t.each * t.qty) / (x.qty + t.qty); x.qty += t.qty; } }
  }
  return { in: rows((s) => s.in), out: rows((s) => s.out), totalIn: total((s) => s.totalIn), totalOut: total((s) => s.totalOut), moved: total((s) => s.moved), grew: total((s) => s.grew), profit: total((s) => s.profit), rent: total((s) => s.rent), forOthers: total((s) => s.forOthers), other: total((s) => s.other),
    products: [...products.values()].sort((a, b) => profitOf(b) - profitOf(a)), orders: [...orders.values()].sort((a, b) => b.got - a.got), taken: [...taken.values()], unknown: [...new Set(list.flatMap((s) => s.unknown))] };
}

/** Lines Barnacle doesn't know, by kind. */
export function strangers(all: Entry[]): { kind: string; as: Choice; n: number; poe: number; like: string }[] {
  const m = new Map<string, ReturnType<typeof strangers>[number]>();
  for (const e of all) if (e.strange !== undefined) { const x = m.get(e.strange) ?? { kind: e.strange, as: e.kind as Choice, n: 0, poe: 0, like: e.text }; x.n++; x.poe += e.poe; m.set(e.strange, x); }
  return [...m.values()].sort((a, b) => Math.abs(b.poe) - Math.abs(a.poe));
}

const monday = (t: number, weeks = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weeks * 7); return d.getTime(); };
/** The Mondays of the last `n` weeks, this one last, and the Monday after. */
export const weeksOf = (now: number, n: number) => Array.from({ length: n + 1 }, (_, i) => monday(now, i - n + 1));

/** What's in the coffers after the last record, if nothing is missing since they were last read. */
export function coffersNow(l: Ledger, coffers: number | null, readAt: number | null): number | null {
  const last = l.spans[l.spans.length - 1];
  if (coffers === null || readAt === null || !last || last[0] > readAt || last[1] <= readAt) return null;
  return coffers + seen(l.lines).reduce((s, x) => s + (x.at >= readAt ? x.poe : 0), 0);
}
/** The last time the rent was taken, and how much it was. */
export function lastRent(all: Line[]): { at: number; poe: number } | null {
  const lines = seen(all);
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].poe < 0 && /^Weekly (tax|rent)/i.test(lines[i].text)) return { at: lines[i].at, poe: -lines[i].poe };
  return null;
}
