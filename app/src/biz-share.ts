// Barnacle for Business: a shoppe that several people run together. What leaves this PC for it, how it's locked, and how two
// people's changes become one. Nothing is sent, saved or drawn here (biz-share-sync.ts and biz-share-page.ts do that).
import { addLines, joinSpans, type Choices, type Ledger, type Line } from "./biz-ledger";
import type { Everything, Usual } from "./biz-db";
import { optionsOf } from "./biz-colors";
import { renamed } from "./biz-names";
import { RECIPES } from "./biz-tree";
import { SIZES, TRADES, isStall, newShoppe, type Goal, type Helper, type Job, type Look, type Product, type Shoppe, type StepKey } from "./biz-types";

// ---------- Locking ----------

// The code has 100 random bits. The server only gets a fingerprint of it, and the shoppe's key locked with it.
const CHARS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", enc = new TextEncoder();
const to64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const from64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));

export const newKey = () => to64(crypto.getRandomValues(new Uint8Array(32)));
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((x) => CHARS[x % 32]).join("").match(/.{4}/g)!.join("-");
/** The code in whatever was pasted: the code itself, or the whole link or message it came in. Null: there's none. */
export function codeIn(text: string): string | null {
  const after = text.includes("#") ? text.slice(text.lastIndexOf("#") + 1) : text;
  const m = /(?:^|[^A-Z0-9])((?:[2-9A-HJ-NP-Z]{4}[-\s]?){5})(?![A-Z0-9])/.exec(after.toUpperCase());
  return m ? m[1].replace(/[-\s]/g, "").match(/.{4}/g)!.join("-") : null;
}
/** What an invite says about its shoppe, for whoever opens it: the name, the type and the island. */
export interface Invite { code: string; name?: string; what?: string; island?: string }
/** Safe in a link, also where a chat ends the link at a bracket or a quote. */
const inLink = (t: string) => encodeURIComponent(t.trim().replace(/_/g, " ").replace(/\s+/g, "_")).replace(/[!'()*~.]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const outOf = (t = "") => { try { return decodeURIComponent(t).replace(/_/g, " ").trim().slice(0, 80) || undefined; } catch { return undefined; } };
/** The most a Discord message can hold is 2,000 letters, and somebody may write a few words with it. */
const LONGEST = 1900;
/** One link for all of them. All of it is after the #, which a browser never sends, so the server can't read the names either.
 *  Where it would get too long for a message, the islands go first, and then the names. */
export function inviteLink(list: Invite[]): string {
  const make = (parts: (i: Invite) => (string | undefined)[]) => `https://barnacle.here/join#${list.map((i) => [i.code, ...parts(i).map((p) => inLink(p ?? ""))].join("~").replace(/~+$/, "")).join(",")}`;
  const ways = [make((i) => [i.name, i.what, i.island]), make((i) => [i.name, i.what]), make(() => [])];
  return ways.find((w) => w.length <= LONGEST) ?? ways[2];
}
/** Every invite in whatever was pasted: a code, a link, or a message with several of them. */
export function invitesIn(text: string): Invite[] {
  const out: Invite[] = [];
  for (const m of text.matchAll(/#(\S+)/g)) for (const part of m[1].split(",")) {
    const [c, name, what, island] = part.split("~"), code = codeIn(c);
    if (code && !out.some((x) => x.code === code)) out.push({ code, name: outOf(name), what: outOf(what), island: outOf(island) });
  }
  const alone = out.length ? null : codeIn(text);
  return alone ? [{ code: alone }] : out;
}
/** What it is, in a word or two. */
export const whatIs = (s: Pick<Shoppe, "trade" | "size">) => (isStall(s) ? `${s.trade} stall` : s.trade);
/** What the server finds an invite by. */
export const codePrint = async (code: string) => [...(await digest(`barnacle invite ${code}`)).subarray(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const codeKey = async (code: string) => to64(await digest(`barnacle key ${code}`));

const through = async (b: Uint8Array, s: CompressionStream | DecompressionStream, most = Infinity): Promise<Uint8Array> => {
  const out: Uint8Array[] = [], r = new Blob([b as BlobPart]).stream().pipeThrough(s as unknown as ReadableWritablePair<Uint8Array, Uint8Array>).getReader();
  let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { void r.cancel(); throw new Error("too big"); } out.push(value); }
  const all = new Uint8Array(n);
  let at = 0;
  for (const x of out) { all.set(x, at); at += x.length; }
  return all;
};
const aes = (key: string, use: KeyUsage) => crypto.subtle.importKey("raw", from64(key), "AES-GCM", false, [use]);
/** Packed small, then locked (AES-GCM). `what` ties it to its place: a part can't be passed off as another. */
export async function lock(key: string, what: string, value: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12)), text = await through(enc.encode(JSON.stringify(value)), new CompressionStream("gzip"));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(what) }, await aes(key, "encrypt"), text as BufferSource)), all = new Uint8Array(12 + locked.length);
  all.set(iv); all.set(locked, 12);
  return to64(all);
}
export async function unlock<T>(key: string, what: string, text: string): Promise<T> {
  const all = from64(text), open = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12), additionalData: enc.encode(what) }, await aes(key, "decrypt"), all.subarray(12));
  return JSON.parse(new TextDecoder().decode(await through(new Uint8Array(open), new DecompressionStream("gzip"), 30_000_000))) as T;
}

// ---------- What's shared ----------

type Rec<T = unknown> = Record<string, T>;
/** Somebody on the staff, without the other places they work. */
export type Mate = Pick<Helper, "pirate" | "badge" | "deluxe" | "notes" | "crafts" | "levelsAt"> & { pay?: Job["pay"] };
/** "Latest changes": who, what and when. */
export interface Told { at: number; who: string; what: string }
/** A goal for this shoppe alone: which ocean and shoppe it is goes without saying. */
export type Aim = Omit<Goal, "ocean" | "shoppes" | "changedAt">;
/** 2 added the goals (2.0.0-beta.3); there are none in 1. */
export interface Doc { v: 1 | 2; goals?: Rec<Aim>; /** The game's Products table (2.0.0-beta.4.1); an older Barnacle doesn't send it. */ products?: { products: Product[]; at: number }; /** Who brought each page up to date last, and when. An older Barnacle doesn't keep it. */ seen?: Rec<Required<Look>>; at: number; about: Rec; /** Things read from the game together, each with when. */ stock: Pick<Shoppe, "stock" | "stockAt">; coffers: Pick<Shoppe, "coffers" | "coffersAt">; orders: Pick<Shoppe, "orders" | "ordersAt" | "ordersTotal">;
  reminders: Rec; needs: Rec; staff: Rec<Mate>; usual: Rec<Usual>; choices: Choices; told: Told[] }
export interface Records { lines: Line[]; spans: [number, number][] }
export interface Person { id: string; name: string; owner: boolean; you: boolean; joinedAt: number }
/** What this PC knows about a shoppe it shares: kept beside the shoppe, under the same id. */
export interface Link { id: string; shared: string; key: string; /** Which Discord account, without saying which. */ account: string; owner: boolean; people: Person[]; versions: Rec<number>; base: Doc | null; records: Records | null;
  checkedAt: number; /** Why it isn't up to date. */ trouble: "" | "account" | "signin" | "offline" | "big" | "newer" | "key"; /** It isn't shared any more; the shoppe is only yours again. */ ended?: true }

const ABOUT = ["ocean", "name", "was", "trade", "size", "island", "owner", "managers", "notes", "wages", "charged", "throughput", "rent", "rentDue", "recordsAt", "ignored", "uncompared", "atLoss", "supplies"] as const;
const low = (s: string) => s.trim().toLowerCase();
/** The same words for the same thing, whatever order it was put together in. */
export function words(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(words).join()}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).filter((k) => (v as Rec)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${words((v as Rec)[k])}`).join()}}`;
  return JSON.stringify(v) ?? "null";
}
const eq = (a: unknown, b: unknown) => a === b || words(a) === words(b);

/** Everything that can be in what a trade makes, and in what that's made of. */
const inTrade = new Map<string, Set<string>>();
export function materials(trade: string): Set<string> {
  let out = inTrade.get(trade);
  if (out) return out;
  inTrade.set(trade, (out = new Set()));
  const todo = [...RECIPES.values()].filter((r) => r.trade === trade).map((r) => r.item);
  while (todo.length) { const item = todo.pop()!; if (out.has(item)) continue; out.add(item); for (const [m] of RECIPES.get(item)?.materials ?? []) todo.push(...(optionsOf(m) ?? [m])); }
  return out;
}

type Around = Pick<Everything, "staff"> & { goals?: Goal[] };
/** Goals with other shoppes in them stay on this PC: the others couldn't see all of it. */
const only = (all: Around, id: string) => (all.goals ?? []).filter((g) => g.shoppes.length === 1 && g.shoppes[0] === id);
const strip = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
export function docOf(s: Shoppe, all: Around, choices: Choices, told: Told[], /** Your name there: what has no name on it was you. */ me = ""): Doc {
  const mine = materials(s.trade), staff: Rec<Mate> = {};
  for (const h of all.staff) {
    const job = h.jobs.find((j) => j.shoppe === s.id);
    if (job && h.ocean === s.ocean) staff[low(h.pirate)] = strip({ pirate: h.pirate, badge: h.badge, deluxe: h.deluxe, notes: h.notes, crafts: h.crafts ?? {}, levelsAt: h.levelsAt, pay: job.pay });
  }
  return { v: 2, ...(s.seen ? { seen: Object.fromEntries(Object.entries(s.seen).map(([k, l]) => [k, { at: l.at, who: l.who ?? me }])) } : {}), goals: Object.fromEntries(only(all, s.id).map((g) => [g.id, { id: g.id, name: g.name, by: g.by, items: g.items, poe: g.poe }])), at: s.changedAt, about: Object.fromEntries(ABOUT.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])), ...(s.products ? { products: { products: s.products, at: s.productsAt ?? 0 } } : {}),
    stock: { stock: s.stock, stockAt: s.stockAt }, coffers: { coffers: s.coffers, coffersAt: s.coffersAt }, orders: { orders: s.orders, ordersAt: s.ordersAt, ordersTotal: s.ordersTotal },
    reminders: Object.fromEntries(s.reminders.map((r) => [r.id, r])), needs: Object.fromEntries(s.needs.map((n) => [n.id, n])), staff,
    // Which of your shoppes makes it is only known here
    usual: Object.fromEntries(Object.entries(s.own).filter(([item]) => mine.has(item)).map(([item, u]) => [item, strip({ ...u, item, shoppe: undefined })])), choices, told };
}

// ---------- Two people's changes ----------

const empty = (v: unknown): boolean => v === undefined || v === null || v === "" || (typeof v === "object" && Object.values(v as object).every(empty));
/** What both had before decides who changed something. When both did, `newer` says whose stays. */
function one<T>(base: T | undefined, mine: T | undefined, theirs: T | undefined, newer: "mine" | "theirs"): T | undefined {
  if (eq(mine, theirs)) return mine;
  if (base !== undefined) { if (eq(mine, base)) return theirs; if (eq(theirs, base)) return mine; }
  else { if (empty(mine)) return theirs; if (empty(theirs)) return mine; }
  return newer === "mine" ? mine : theirs;
}
/** Each thing by itself: one that's gone from one side was deleted there, if it was in both before. */
function each<T>(base: Rec<T> | undefined, mine: Rec<T>, theirs: Rec<T>, newer: "mine" | "theirs", within = false): Rec<T> {
  const out: Rec<T> = {};
  for (const k of [...new Set([...Object.keys(theirs), ...Object.keys(mine)])].sort()) {
    const m = mine[k], t = theirs[k], b = base?.[k];
    const v = within && m && t ? (each(b as Rec | undefined, m as Rec, t as Rec, newer) as T) : one(b, m, t, newer);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
/** What was read from the game: the newest reading, unless only one of the two changed it. */
const read = <T extends object>(base: T | undefined, mine: T, theirs: T, at: keyof T): T => one(base, mine, theirs, Number(mine[at] ?? 0) > Number(theirs[at] ?? 0) ? "mine" : "theirs")!;

/** `base`: what both had the last time. Null: the first time, when two copies become one and what was shared goes first. */
export function mergeDocs(base: Doc | null, mine: Doc, theirs: Doc): Doc {
  const newer = base && mine.at > theirs.at ? "mine" : "theirs", b = base ?? undefined, about = each(b?.about, mine.about, theirs.about, newer);
  about.recordsAt = Math.max(Number(mine.about.recordsAt ?? 0), Number(theirs.about.recordsAt ?? 0)) || null;
  // An older Barnacle leaves these out: that isn't deleting them
  const products = mine.products && theirs.products ? read(b?.products, mine.products, theirs.products, "at") : theirs.products ?? mine.products;
  for (const k of ["was", "charged", "ignored", "uncompared", "atLoss"]) if (!about[k] && mine.about[k]) about[k] = mine.about[k];
  if (about.supplies === undefined && mine.about.supplies !== undefined) about.supplies = mine.about.supplies;
  const told = [...theirs.told, ...mine.told.filter((m) => !theirs.told.some((t) => eq(m, t)))].sort((x, y) => y.at - x.at).slice(0, TOLD);
  const seen = newestSeen(theirs.seen, mine.seen);
  return { v: 2, ...(Object.keys(seen).length ? { seen } : {}), goals: theirs.goals ? each(b?.goals, mine.goals ?? {}, theirs.goals, newer) : mine.goals ?? {}, ...(products ? { products } : {}), at: Math.max(mine.at, theirs.at), about, stock: read(b?.stock, mine.stock, theirs.stock, "stockAt"), coffers: read(b?.coffers, mine.coffers, theirs.coffers, "coffersAt"), orders: read(b?.orders, mine.orders, theirs.orders, "ordersAt"),
    reminders: each(b?.reminders, mine.reminders, theirs.reminders, newer), needs: each(b?.needs, mine.needs, theirs.needs, newer), staff: each(b?.staff, mine.staff, theirs.staff, newer, true),
    usual: each(b?.usual, mine.usual, theirs.usual, newer), choices: { ...theirs.choices, ...each(b?.choices, mine.choices, theirs.choices, newer) } as Choices, told };
}
/** Whether two are the same to everybody else: when it was saved, the list of changes and who looked when (`moreSeen`) don't count. */
export const sameDoc = (a: Doc, b: Doc) => eq({ ...a, at: 0, told: 0, seen: 0 }, { ...b, at: 0, told: 0, seen: 0 });
/** Each page's newest look, whoever's it was. */
const newestSeen = (a: Doc["seen"], b: Doc["seen"]) => { const out = { ...a }; for (const [k, l] of Object.entries(b ?? {})) if (!out[k] || l.at > out[k].at) out[k] = l; return out; };
/** Whether `mine` has a look the others don't know of. Without any in `theirs`, an older Barnacle left them out: only what's newer than
 *  `since` is sent then, or the two would go on correcting each other. */
export const moreSeen = (mine: Doc, theirs: Doc, since: number) => Object.entries(mine.seen ?? {}).some(([k, l]) => l.at > (theirs.seen ? theirs.seen[k]?.at ?? 0 : since));
export const sameSeen = (a: Doc, b: Doc) => eq(a.seen ?? {}, b.seen ?? {});

const written = (l: Line) => `${l.at}|${l.poe}|${l.text}`, lineKey = (l: Line) => written(l) + (l.by === undefined ? "" : words(l.by));
/** `from` without what's in `these`, each as often as it's there. */
function without(from: Line[], these: Line[]): Line[] {
  const n = new Map<string, number>();
  for (const l of these) n.set(lineKey(l), (n.get(lineKey(l)) ?? 0) + 1);
  return from.filter((l) => { const k = lineKey(l), left = n.get(k) ?? 0; if (left) n.set(k, left - 1); return !left; });
}
export function mergeRecords(base: Records | null, mine: Records, theirs: Records): Records {
  const b = base ?? { lines: [], spans: [] };
  if (eq(mine, theirs) || eq(mine, b)) return theirs;
  if (eq(theirs, b)) return mine;
  const kept = without(theirs.lines, without(b.lines, mine.lines)), added = without(mine.lines, without(b.lines, theirs.lines));
  // A line both of you corrected: theirs is there already
  const fixed = added.filter((l) => l.by !== undefined && !kept.some((k) => k.by !== undefined && written(k) === written(l)));
  const lines = [...addLines({ id: "", lines: kept, spans: [] }, added.filter((l) => l.by === undefined)).ledger.lines, ...fixed].map((l, i) => ({ l, i })).sort((x, y) => x.l.at - y.l.at || x.i - y.i).map((x) => x.l);
  return { lines, spans: kept.length || added.length ? joinSpans([...mine.spans, ...theirs.spans]) : [] };
}

// ---------- Back into the app ----------

export interface Put { shoppe: Shoppe; staff: Helper[]; goals: Goal[]; noGoals: string[] }
/** What changes on this PC for a shoppe to say what `d` says. `old` is what it said before, so what's gone from it goes here too. */
export function putDoc(d: Doc, old: Doc, s: Shoppe, all: Around, me = ""): Put {
  const shoppe = newShoppe({ ...s, ...(d.about as Partial<Shoppe>), ...d.stock, ...d.coffers, ...d.orders, ...(d.products ? { products: d.products.products, productsAt: d.products.at } : {}), reminders: Object.values(d.reminders) as Shoppe["reminders"], needs: Object.values(d.needs) as Shoppe["needs"], changedAt: d.at } as Shoppe);
  // Renamed by somebody whose Barnacle doesn't keep the old names yet
  if (!d.about.was && shoppe.name !== s.name) shoppe.was = renamed(s, shoppe.name).was;
  if (d.seen) shoppe.seen = Object.fromEntries(Object.entries(d.seen).map(([k, l]) => [k, l.who === me ? { at: l.at } : l])) as Shoppe["seen"];
  shoppe.reminders.sort((a, b) => a.at - b.at); shoppe.needs.sort((a, b) => a.at - b.at);
  const staff: Helper[] = [];
  for (const [key, m] of Object.entries(d.staff)) {
    if (eq(m, old.staff[key])) continue;
    const { pay, ...rest } = m, had = all.staff.find((h) => h.ocean === shoppe.ocean && low(h.pirate) === key) ?? { id: crypto.randomUUID(), ocean: shoppe.ocean, jobs: [] as Job[], changedAt: d.at };
    const job: Job = { shoppe: s.id, ...(pay ? { pay } : {}) }, here = had.jobs.some((j) => j.shoppe === s.id);
    staff.push(strip({ ...had, deluxe: undefined, notes: undefined, levelsAt: undefined, ...rest, jobs: here ? had.jobs.map((j) => (j.shoppe === s.id ? job : j)) : [...had.jobs, job] }) as Helper);
  }
  for (const h of all.staff) if (h.jobs.some((j) => j.shoppe === s.id) && old.staff[low(h.pirate)] && !d.staff[low(h.pirate)]) staff.push({ ...h, jobs: h.jobs.filter((j) => j.shoppe !== s.id) });
  // What this trade doesn't use never went along, and which of your shoppes makes something is only known here
  shoppe.own = { ...Object.fromEntries(Object.entries(s.own).filter(([item]) => !old.usual[item])), ...Object.fromEntries(Object.values(d.usual).map(({ item, ...u }) => { const mine = s.own[item]; return [item, mine?.shoppe && mine.way === u.way ? { ...u, shoppe: mine.shoppe } : u]; })) };
  const aims = d.goals ?? {}, goals = Object.values(aims).filter((g) => !eq(g, old.goals?.[g.id])).map((g): Goal => ({ ...g, ocean: shoppe.ocean, shoppes: [s.id], changedAt: d.at }));
  return { shoppe, staff, goals, noGoals: Object.keys(old.goals ?? {}).filter((k) => !aims[k]) };
}

/** A pirate's name in small letters. Some end in -East or -West. */
const STAFF_KEY = /^[a-z][a-z-]{0,58}[a-z]$/;
/** Whoever has the code runs their own app, so what comes in is looked at before it's believed. Null: it isn't a shoppe, and `say` hears which part of it is wrong. */
export function checkDoc(v: unknown, say: (part: string) => void = () => {}): Doc | "newer" | null {
  const d = v as Doc, rec = (x: unknown): x is Rec => !!x && typeof x === "object" && !Array.isArray(x), num = (x: unknown) => x === null || (typeof x === "number" && Number.isFinite(x));
  const no = (part: string) => { say(part); return null; };
  if (!rec(d)) return no("contents");
  if (Number(d.v) > 2) return "newer";
  const a = d.about as Rec & Partial<Shoppe>, str = (...k: string[]) => k.every((x) => typeof (a as Rec)[x] === "string" && String((a as Rec)[x]).length <= 2000);
  if (!rec(a) || !str("ocean", "name", "trade", "size", "island", "owner", "notes") || !a.name || !(TRADES as readonly string[]).includes(a.trade!) || !(a.size! in SIZES)) return no("name, type or island");
  if (!Array.isArray(a.managers) || !a.managers.every((m) => typeof m === "string") || !rec(a.wages) || !Object.values(a.wages).every(num) || ![a.throughput, a.rent, a.rentDue, a.recordsAt].every(num)) return no("managers, wages or rent");
  if (a.charged !== undefined && (!rec(a.charged) || !Object.values(a.charged).every(num))) return no("labor prices");
  if ([a.ignored, a.uncompared, a.atLoss].some((l) => l !== undefined && (!Array.isArray(l) || l.length > 5000 || !l.every((i) => typeof i === "string" && i.length <= 80)))) return no("settings");
  if (a.supplies !== undefined && typeof a.supplies !== "boolean") return no("settings");
  if (a.was !== undefined && (!Array.isArray(a.was) || a.was.length > 20 || !a.was.every((n) => typeof n === "string" && n.length <= 80))) return no("old names");
  if (d.products !== undefined && (!rec(d.products) || typeof d.products.at !== "number" || !Array.isArray(d.products.products) || d.products.products.length > 5000 || !d.products.products.every((p) => rec(p) && typeof p.key === "string" && typeof p.name === "string" && p.name.length <= 80 && typeof p.on === "boolean" && typeof p.adjust === "number"))) return no("products");
  if (!rec(d.stock) || !rec(d.coffers) || !rec(d.orders) || !num(d.stock.stockAt) || !num(d.coffers.coffers) || !num(d.coffers.coffersAt) || !num(d.orders.ordersAt) || typeof d.orders.ordersTotal !== "number") return no("stock, coffers or orders");
  if (!Array.isArray(d.stock.stock) || !d.stock.stock.every((l) => rec(l) && typeof l.item === "string" && [l.have, l.min, l.max].every((n) => typeof n === "number") && [l.buy, l.sell, l.use].every(num))) return no("stock");
  if (!Array.isArray(d.orders.orders) || !d.orders.orders.every((o) => rec(o) && [o.buyer, o.item, o.last, o.ready].every((t) => typeof t === "string") && typeof o.qty === "number" && num(o.escrow))) return no("orders");
  for (const list of [d.reminders, d.needs]) if (!rec(list) || !Object.values(list).every((r) => rec(r) && [r.id, r.item, r.why].every((t) => typeof t === "string") && typeof r.qty === "number" && typeof r.at === "number")) return no("reminders");
  if (!rec(d.staff) || !Object.entries(d.staff).every(([k, m]) => rec(m) && typeof m.pirate === "string" && low(m.pirate) === k && STAFF_KEY.test(k) && rec(m.crafts) && Object.values(m.crafts).every((c) => rec(c) && num(c.renewBy ?? null))
    && (m.badge === null || m.badge === "yes" || (rec(m.badge) && typeof (m.badge as { dusts: unknown }).dusts === "number")) && (m.notes === undefined || typeof m.notes === "string") && (m.pay === undefined || (rec(m.pay) && Object.values(m.pay).every(num))))) return no("staff");
  if (!rec(d.usual) || !Object.entries(d.usual).every(([k, u]) => rec(u) && u.item === k && typeof u.way === "string" && num(u.price) && num(u.qty)) || !rec(d.choices) || !Object.values(d.choices).every((c) => ["earned", "spent", "moved"].includes(c))) return no("material prices");
  if (d.goals !== undefined && (!rec(d.goals) || !Object.entries(d.goals).every(([k, g]) => rec(g) && g.id === k && typeof g.name === "string" && g.name.length <= 200 && num(g.by) && num(g.poe) && Array.isArray(g.items) && g.items.every((i) => rec(i) && typeof i.item === "string" && typeof i.qty === "number")))) return no("goals");
  if (d.seen !== undefined && (!rec(d.seen) || Object.keys(d.seen).length > 20 || !Object.values(d.seen).every((l) => rec(l) && typeof l.at === "number" && Number.isFinite(l.at) && typeof l.who === "string" && l.who.length <= 60))) return no("latest looks");
  if (typeof d.at !== "number" || !Array.isArray(d.told) || !d.told.every((t) => rec(t) && typeof t.at === "number" && typeof t.who === "string" && typeof t.what === "string")) return no("latest changes");
  return d;
}
export function checkRecords(v: unknown): Records | null {
  const r = v as Records;
  return r && Array.isArray(r.lines) && r.lines.every((l) => l && typeof l.at === "number" && typeof l.poe === "number" && typeof l.text === "string" && (l.by === undefined || l.by === null || (typeof l.by.at === "number" && typeof l.by.poe === "number" && typeof l.by.text === "string"))) && Array.isArray(r.spans) && r.spans.every((s) => Array.isArray(s) && s.length === 2 && s.every((n) => typeof n === "number")) ? r : null;
}
export const recordsOf = (l: Ledger | undefined): Records => ({ lines: l?.lines ?? [], spans: l?.spans ?? [] });

// ---------- Latest changes ----------

const TOLD = 30;
/** What's different, in words, for the others. What Barnacle keeps up to date by itself isn't news. */
export function news(before: Doc, after: Doc): string[] {
  const out: string[] = [], is = (k: string) => !eq(before.about[k], after.about[k]), names = (l: string[]) => (l.length > 3 ? `${l.length} pirates` : l.join(", "));
  const added = Object.keys(after.staff).filter((k) => !before.staff[k]).map((k) => after.staff[k].pirate), gone = Object.keys(before.staff).filter((k) => !after.staff[k]).map((k) => before.staff[k].pirate);
  const said = (m: Mate) => ({ ...m, levelsAt: 0, crafts: Object.fromEntries(Object.entries(m.crafts).filter(([, c]) => c.level || c.renewBy)) });
  const changed = Object.keys(after.staff).filter((k) => before.staff[k] && !eq(said(before.staff[k]), said(after.staff[k]))).map((k) => after.staff[k].pirate);
  if (!eq(before.orders.orders, after.orders.orders)) out.push("read the orders");
  if (!eq(before.stock.stock, after.stock.stock)) out.push("updated the stock and prices");
  if (is("recordsAt")) out.push("added Building Records");
  if (added.length) out.push(`added ${names(added)} to the staff`);
  if (gone.length) out.push(`took ${names(gone)} off the staff`);
  if (changed.length) out.push(`changed ${names(changed)} on the staff`);
  if (!eq(before.products?.products, after.products?.products)) out.push("updated the products");
  if (is("charged")) out.push("changed what labor is charged at");
  if (is("wages")) out.push("changed the wages");
  if (is("ignored")) out.push("changed what isn't kept in stock");
  if (is("uncompared")) out.push("changed which prices are compared");
  if (is("atLoss")) out.push("changed which losses are ignored");
  if (is("supplies")) out.push("changed whether its profit counts for Barnacle Health");
  if (is("rent") || is("rentDue")) out.push("updated the rent");
  if (is("notes")) out.push("changed the notes");
  if (["name", "trade", "size", "island", "owner", "managers", "throughput"].some(is)) out.push("changed what the shoppe is");
  if (!eq(before.goals ?? {}, after.goals ?? {})) out.push("changed the goals");
  if (!eq(before.usual, after.usual)) out.push("changed what materials cost");
  if (!eq(before.reminders, after.reminders) || !eq(before.needs, after.needs)) out.push("changed what's left to do");
  return out;
}
/** The list with the news on top. The same thing by the same person within the hour is one line. */
export function tell(told: Told[], who: string, what: string[], at: number): Told[] {
  const left = told.filter((t) => !(t.who === who && what.includes(t.what) && at - t.at < 3_600_000));
  return [...what.map((w) => ({ at, who, what: w })), ...left].slice(0, TOLD);
}

/** Who brought a page of this shoppe up to date last. No `who`: it isn't known. */
export interface LastLook { at: number; who: string | null; you: boolean }
const TOLD_AS: Partial<Record<StepKey, string>> = { orders: "read the orders", records: "added Building Records", products: "updated the products" };
/** For a shoppe that's shared. `at`: when that page was last read, as the shoppe itself knows it; a look that's older wasn't the last. */
export function lastLook(s: Shoppe, page: StepKey, at: number | null, l: Link): LastLook | null {
  const seen = s.seen?.[page], me = l.people.find((p) => p.you)?.name, told = l.base?.told.find((t) => t.what === TOLD_AS[page]);
  const found = [...(seen ? [{ at: seen.at, who: seen.who ?? null, you: seen.who === undefined || seen.who === me }] : []), ...(told ? [{ at: told.at, who: told.who || null, you: told.who === me }] : [])].sort((a, b) => b.at - a.at)[0];
  // The newest line in the Building Records says nothing about when they were copied
  if (page !== "records" && at !== null && at > (found?.at ?? 0) + 60_000) return { at, who: null, you: false };
  return found ?? null;
}
