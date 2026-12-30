// 2.0: a pirate page: what can be on it, and how it's drawn. The server uses it for the page people see, and the app for the
// preview in "My page", so both are always the same. Nothing here is trusted: every field is checked, and all text escaped.

import { BADGES, FIRST, badge, badgeLine, badgeName, inOrder, levelOf, medalFile, type Earned } from "./badges";

export const SECTIONS = { badges: "Badges", month: "Last 30 days", proud: "Proudest moments", fav: "Favourites", latest: "Latest pillages", groups: "By ship and by day", mates: "Pirates who sailed with you", monsters: "Sea monsters", duty: "On duty", shoppes: "Shoppes" } as const;
export type Section = keyof typeof SECTIONS;
/** Sections that an older Barnacle has no name for: "duty" from after 2.0.0-beta.5, "badges" from 1.9. */
const NEWER: Section[] = ["duty", "badges"];
/** The stations of a duty report, in the game's own order, and the chests from foraging. */
export const STATIONS = { navigation: "Navigation", sail: "Sails", rigging: "Rigging", gunnery: "Gunnery", carpentry: "Carpentry", patching: "Patching", bilge: "Bilge", haul: "Treasure haul", forage: "Foraged chests" } as const;
export type Station = keyof typeof STATIONS;
const STATION_IDS = Object.keys(STATIONS) as Station[];
/** A duty report's ratings: the game's file has 0 to 5. */
const RATINGS = ["Booched", "Poor", "Fine", "Good", "Excellent", "Incredible"];
export const PICTURES = {
  Barney: { calm: "Calm", cheer: "Cheering", coin: "Paid", cannon: "Cannon", sleepy: "Sleepy", sad: "Sad", grumpy: "Grumpy", hungry: "Hungry" },
  Ships: { sloop: "Sloop", cutter: "Cutter", dhow: "Dhow", "war-brig": "War brig", "war-frigate": "War frigate", "grand-frigate": "Grand frigate" },
  Icons: { skull: "Skull", pirate: "Pirate", anchorlight: "Anchor", compass: "Compass", chest: "Chest", coins: "Coin", kraken: "Kraken", keg: "Keg", flag: "Flag", bottle: "Bottle" },
} as const;
const PICTURE_IDS = Object.values(PICTURES).flatMap((g) => Object.keys(g));
export const pictureFile = (id: string) => `${id}.${id in PICTURES.Ships ? "png" : "svg"}`;
export const COLOURS = { sea: "Sea", red: "Red", green: "Green", purple: "Purple", gold: "Gold" } as const;
export const MOTTO_MAX = 80;

export interface Look {
  /** Every section, in the order they show; `on` are the ones that do. */
  order: Section[];
  on: Section[];
  picture: string;
  colour: keyof typeof COLOURS;
  motto: string;
  /** Stations left out of "On duty". */
  hide?: Station[];
  /** Badges left out of "Badges". */
  hideBadges?: string[];
}
export const DEFAULT_LOOK: Look = { order: Object.keys(SECTIONS) as Section[], on: ["badges", "month", "proud", "fav", "latest"], picture: "cheer", colour: "sea", motto: "" };

export interface Best { value: number; at: number; ship: string | null }
export interface Latest { at: number; route: string | null; from: string | null; to: string | null; ship: string | null; won: number; battles: number; poe: number; kb: number | null; edited: "all" | "some" | null }
export interface Group { name: string; perHour: number | null; won: number; battles: number; pillages: number }
export interface ShoppeCard { name: string; trade: string; island: string | null; role: "owner" | "manager"; about: string; hiring?: true; /** Goods picked by the player; a price is null when they keep it to themselves. */ sells?: { item: string; price: number | null }[]; /** When the prices were read in the game. */ pricedAt?: number }
export const SELLS_MAX = 5;
/** What the game's own duty reports add up to. Three numbers: small, medium and large chests. */
export interface Duty {
  /** Which PC has the reports, and how many: they can be on another one than the history. */
  pc: string;
  reports: number;
  since: number;
  /** `usual` and `best`: ratings. `strong`: how many were Excellent or better. `tokens`: chain shot, in-place turn, double forward, flotsam. */
  stations: { id: Station; n: number; usual: number; best: number; bestN: number; strong: number; tokens?: number[] }[];
  cannons?: number;
  weeks?: { at: number; n: number }[];
  /** Hauled in Atlantis, taken from Woodhallow Isle, and chests from anywhere else. */
  haul?: number[];
  isle?: number[];
  other?: number;
}
export interface Content {
  /** Which PC sent it, and how many runs it knew: another PC with fewer adds to the page instead of replacing it. */
  pc: string;
  runs: number;
  month?: { perHour: number | null; won: number; battles: number; kb: number; pillages: number };
  proud?: { haul: Best | null; kb: Best | null; hour: Best | null };
  fav?: { ship: { name: string; n: number; of: number } | null; route: { name: string; n: number } | null };
  latest?: Latest[];
  groups?: { ship: Group[]; day: Group[] };
  mates?: { pirate: string; n: number }[];
  monsters?: { atlantis: { runs: number; citadels: number; chests: number } | null; kraken: { runs: number; entries: number; eggs: number; pods: number; ink: number; /** What the player brought aboard themselves, of the crew's totals. */ mine?: { eggs: number; pods: number; ink: number }; /** The run with the most ink. */ most?: { ink: number; at: number } } | null };
  duty?: Duty;
  badges?: Earned[];
  shoppes?: ShoppeCard[];
}

// ---------- Checking ----------

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown, most: number): Raw[] => (Array.isArray(v) ? v.slice(0, most).map(obj) : []);
const count = (v: unknown, most = 1e10) => (typeof v === "number" && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.round(v))) : 0);
const orNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? count(v) : null);
/** A name: one line, no control or invisible characters. */
const name = (v: unknown, most = 60) => String(v ?? "").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);
const nameOrNull = (v: unknown) => (typeof v === "string" ? name(v) || null : null);
const LINK = /:\/\/|www\.|\b[\w-]+\.(?:com|net|org|gg|io|me|tv|co|xyz|info|link|here|app|dev|ly|to|ru|br|uk|de)\b/i;
/** What a player writes themselves. Null when it has a link in it, which pages don't allow. */
export function ownWords(v: unknown): string | null { const t = name(v, MOTTO_MAX); return LINK.test(t) ? null : t; }

export function cleanLook(raw: unknown): Look | null {
  const r = obj(raw), all = Object.keys(SECTIONS) as Section[], motto = ownWords(r.motto);
  if (motto === null) return null;
  const known = (v: unknown) => [...new Set(Array.isArray(v) ? v : [])].filter((x): x is Section => all.includes(x as Section));
  const order = known(r.order), on = known(r.on), hide = STATION_IDS.filter((x) => Array.isArray(r.hide) && r.hide.includes(x)), hideBadges = BADGES.map((b) => b.id).filter((x) => Array.isArray(r.hideBadges) && r.hideBadges.includes(x));
  return {
    order: [...order, ...all.filter((x) => !order.includes(x) && (on.includes(x) || !NEWER.includes(x)))], on, motto, ...(hide.length ? { hide } : {}), ...(hideBadges.length ? { hideBadges } : {}),
    picture: PICTURE_IDS.includes(String(r.picture)) ? String(r.picture) : DEFAULT_LOOK.picture,
    colour: Object.hasOwn(COLOURS, String(r.colour)) ? (r.colour as Look["colour"]) : "sea",
  };
}

const best = (v: unknown): Best | null => { const r = obj(v); return typeof r.value === "number" && r.value > 0 ? { value: count(r.value), at: count(r.at, 1e14), ship: nameOrNull(r.ship) } : null; };
const group = (r: Raw): Group => ({ name: name(r.name), perHour: orNull(r.perHour), won: count(r.won), battles: count(r.battles), pillages: count(r.pillages) });
const counts = (v: unknown, n: number) => Array.from({ length: n }, (_, i) => count(Array.isArray(v) ? v[i] : 0));
function duty(v: unknown): Duty {
  const r = obj(v), rating = (x: unknown) => count(x, RATINGS.length - 1), some = (k: "haul" | "isle") => { const l = counts(r[k], 3); return l.some(Boolean) ? { [k]: l } : {}; };
  const seen = new Set<string>();
  return {
    pc: name(r.pc, 40), reports: count(r.reports), since: count(r.since, 1e14),
    stations: list(r.stations, STATION_IDS.length).flatMap((s) => {
      const id = STATION_IDS.find((x) => x === s.id);
      if (!id || seen.has(id) || !count(s.n)) return [];
      seen.add(id);
      return [{ id, n: count(s.n), usual: rating(s.usual), best: rating(s.best), bestN: count(s.bestN), strong: count(s.strong), ...(Array.isArray(s.tokens) ? { tokens: counts(s.tokens, 4) } : {}) }];
    }),
    ...(count(r.cannons) ? { cannons: count(r.cannons), weeks: list(r.weeks, 8).map((w) => ({ at: count(w.at, 1e14), n: count(w.n) })) } : {}),
    ...some("haul"), ...some("isle"), ...(count(r.other) ? { other: count(r.other) } : {}),
  };
}
/** Without the stations the player leaves out. */
export function dutyWithout(d: Duty, hide: Station[] = []): Duty {
  const out = { ...d, stations: d.stations.filter((s) => !hide.includes(s.id)) };
  if (hide.includes("gunnery")) { delete out.cannons; delete out.weeks; }
  if (hide.includes("haul")) delete out.haul;
  if (hide.includes("forage")) delete out.isle;
  if (hide.includes("haul") || hide.includes("forage")) delete out.other; // some are from each
  return out;
}

/** Known badges that are really earned, once each. Never the server's own one. */
function earned(v: unknown): Earned[] {
  const out = new Map<string, Earned>();
  for (const r of list(v, BADGES.length)) { const b = badge(r.id), n = count(r.n); if (b && b.id !== FIRST && levelOf(b, n)) out.set(b.id, { id: b.id, n }); }
  return [...out.values()];
}
/** The badges that show: without the ones the player leaves out, and with the server's own (`first`). */
export function badgesShown(look: Look, content: Content | null, first: boolean): Earned[] {
  if (!look.on.includes("badges")) return [];
  return [...(first ? [{ id: FIRST, n: 1 }] : []), ...(content?.badges ?? []).filter((b) => b.id !== FIRST)].filter((b) => !look.hideBadges?.includes(b.id));
}

/** What's sent, with only the sections that show. Null: something in it can't be on a page. */
export function cleanContent(raw: unknown, on: Section[]): Content | null {
  const r = obj(raw), out: Content = { pc: name(r.pc, 40), runs: count(r.runs) }, has = (s: Section) => on.includes(s) && r[s] !== undefined;
  if (has("month")) { const m = obj(r.month); out.month = { perHour: orNull(m.perHour), won: count(m.won), battles: count(m.battles), kb: count(m.kb), pillages: count(m.pillages) }; }
  if (has("proud")) { const p = obj(r.proud); out.proud = { haul: best(p.haul), kb: best(p.kb), hour: best(p.hour) }; }
  if (has("fav")) {
    const f = obj(r.fav), s = obj(f.ship), t = obj(f.route);
    out.fav = { ship: name(s.name) ? { name: name(s.name), n: count(s.n), of: count(s.of) } : null, route: name(t.name) ? { name: name(t.name, 90), n: count(t.n) } : null };
  }
  if (has("latest")) out.latest = list(r.latest, 10).map((l): Latest => ({ at: count(l.at, 1e14), route: nameOrNull(l.route), from: nameOrNull(l.from), to: nameOrNull(l.to), ship: nameOrNull(l.ship), won: count(l.won), battles: count(l.battles), poe: count(l.poe), kb: orNull(l.kb), edited: l.edited === "all" || l.edited === "some" ? l.edited : null }));
  if (has("groups")) { const g = obj(r.groups); out.groups = { ship: list(g.ship, 12).map(group), day: list(g.day, 7).map(group) }; }
  if (has("mates")) out.mates = list(r.mates, 20).map((m) => ({ pirate: name(m.pirate, 40), n: count(m.n) })).filter((m) => /^[A-Za-z]+(-(East|West))?$/.test(m.pirate));
  if (has("monsters")) {
    const m = obj(r.monsters), a = obj(m.atlantis), k = obj(m.kraken);
    out.monsters = { atlantis: count(a.runs) ? { runs: count(a.runs), citadels: count(a.citadels), chests: count(a.chests) } : null,
      kraken: count(k.runs) ? { runs: count(k.runs), entries: count(k.entries), eggs: count(k.eggs), pods: count(k.pods), ink: count(k.ink), ...(k.mine ? { mine: { eggs: count(obj(k.mine).eggs), pods: count(obj(k.mine).pods), ink: count(obj(k.mine).ink) } } : {}), ...(count(obj(k.most).ink) ? { most: { ink: count(obj(k.most).ink), at: count(obj(k.most).at, 1e14) } } : {}) } : null };
  }
  if (has("duty")) out.duty = duty(r.duty);
  if (has("badges")) out.badges = earned(r.badges);
  if (has("shoppes")) {
    out.shoppes = [];
    for (const s of list(r.shoppes, 12)) {
      const about = ownWords(s.about), called = ownWords(s.name);
      if (about === null || called === null) return null;
      const sells = list(s.sells, SELLS_MAX).map((x) => ({ item: ownWords(x.item), price: orNull(x.price) })).filter((x) => x.item !== "");
      if (sells.some((x) => x.item === null)) return null;
      if (called) out.shoppes.push({ name: called, trade: name(s.trade, 30), island: nameOrNull(s.island), role: s.role === "owner" ? "owner" : "manager", about,
        ...(s.hiring === true ? { hiring: true } : {}), ...(sells.length ? { sells: sells as NonNullable<ShoppeCard["sells"]> } : {}), ...(sells.some((x) => x.price !== null) && count(s.pricedAt) ? { pricedAt: count(s.pricedAt, 1e14) } : {}) });
    }
  }
  return out;
}

/** Another PC, with less history than the page was made from, adds to it: an almost empty history never replaces a full page. */
export function joinContent(old: Content | null, now: Content): Content {
  // The duty reports have a PC of their own: the one with the most of them
  if (now.duty && old?.duty && old.duty.pc !== now.duty.pc && old.duty.reports > now.duty.reports) now = { ...now, duty: old.duty };
  // A badge earned on another PC stays; one of this PC's own is always counted again
  if (old?.badges && !now.badges) now = { ...now, badges: old.badges }; // sent by a Barnacle from before 1.9
  else if (old?.badges && now.badges && old.pc !== now.pc) {
    const all = new Map(old.badges.map((b) => [b.id, b]));
    for (const b of now.badges) if (b.n > (all.get(b.id)?.n ?? 0)) all.set(b.id, b);
    now = { ...now, badges: [...all.values()] };
  }
  if (!old || old.pc === now.pc || now.runs >= old.runs) return now;
  const more = (a: Best | null | undefined, b: Best | null | undefined) => (!a ? b ?? null : !b ? a : b.value > a.value ? b : a);
  const out: Content = { ...now, pc: old.pc, runs: old.runs };
  if (now.month && old.month) {
    // The old PC's month counts until its last pillage is over 30 days old
    const last = Math.max(0, ...(old.latest ?? []).map((l) => l.at)), newest = Math.max(0, ...(now.latest ?? []).map((l) => l.at));
    if (old.month.pillages > now.month.pillages && newest - last < 30 * 86_400_000) out.month = old.month;
  }
  if (now.proud && old.proud) out.proud = { haul: more(old.proud.haul, now.proud.haul), kb: more(old.proud.kb, now.proud.kb), hour: more(old.proud.hour, now.proud.hour) };
  if (now.fav && old.fav) out.fav = old.fav;
  if (now.groups && old.groups) out.groups = old.groups;
  if (now.mates && old.mates) out.mates = old.mates;
  if (now.monsters && old.monsters) out.monsters = { atlantis: (old.monsters.atlantis?.runs ?? 0) >= (now.monsters.atlantis?.runs ?? 0) ? old.monsters.atlantis : now.monsters.atlantis, kraken: (old.monsters.kraken?.runs ?? 0) >= (now.monsters.kraken?.runs ?? 0) ? old.monsters.kraken : now.monsters.kraken };
  if (now.latest && old.latest) {
    const seen = new Set(now.latest.map((l) => l.at));
    out.latest = [...now.latest, ...old.latest.filter((l) => !seen.has(l.at))].sort((a, b) => b.at - a.at).slice(0, 10);
  }
  return out;
}

// ---------- Drawing ----------

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: number | null) => (v === null ? "–" : Math.round(v).toLocaleString("en-US"));
const short = (v: number | null) => (v === null ? "–" : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 10_000 ? `${Math.round(v / 1000)}k` : num(v));
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (at: number) => { const d = new Date(at); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const tile = (b: string, s: string) => `<div class="t"><b>${esc(b)}</b><span>${esc(s)}</span></div>`;
const record = (what: string, b: string, s: string) => `<div class="t"><em>${esc(what)}</em><b>${esc(b)}</b><span>${esc(s)}</span></div>`;
const ship = (s: string | null) => (s ? `, on a ${s.toLowerCase()}` : "");
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "–");
const tableOf = (names: string[], rows: string[][]) => `<div class="t scroll"><table><thead><tr>${names.map((n) => `<th${n[0] === "#" ? ' class="n"' : ""}>${esc(n.replace("#", ""))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${names[i][0] === "#" ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
const places = (l: { from: string | null; to: string | null }) => [l.from, l.to].filter(Boolean).join(" to ");

const chests = (d: Duty) => [...(d.haul ?? []), ...(d.isle ?? []), d.other ?? 0].reduce((a, b) => a + b, 0);
const moves = (d: Duty) => d.stations.reduce((l, s) => l.map((x, i) => x + (s.tokens?.[i] ?? 0)), [0, 0, 0, 0]);
/** The numbers people care about most, up to four. They're also on the page's first tab. */
function dutyTop(d: Duty): string {
  const tokens = moves(d).reduce((a, b) => a + b, 0), all = chests(d), most = d.stations.filter((s) => s.n >= 10 && s.strong).sort((a, b) => b.strong / b.n - a.strong / a.n || b.n - a.n)[0];
  const l = [d.cannons && tile(num(d.cannons), d.cannons === 1 ? "cannon loaded" : "cannons loaded"), tokens && tile(num(tokens), "maneuver tokens"), all && tile(num(all), "chests hauled and foraged"), most && tile(STATIONS[most.id], "best station")].filter(Boolean);
  return l.length ? `<div class="k">${l.join("")}</div>` : "";
}

type Hunts = NonNullable<NonNullable<Content["monsters"]>["kraken"]>;
/** The crew's kraken loot, for the page's first tab. */
const krakenTop = (k: Hunts) => (k.eggs + k.pods + k.ink ? `<div class="k">${tile(num(k.ink), "ink")}${tile(num(k.eggs), k.eggs === 1 ? "egg" : "eggs")}${tile(num(k.pods), k.pods === 1 ? "pod" : "pods")}${k.most ? tile(num(k.most.ink), `most ink in a run, ${day(k.most.at)}`) : tile(num(k.runs), k.runs === 1 ? "run" : "runs")}</div>` : "");

const badgeTiles = (l: Earned[], pic: View["pic"], lit: string | null) => `<div class="bd">${inOrder(l).map((e) => `<div class="t${e.badge.id === lit ? " lit" : ""}"><img src="${esc(pic(medalFile(e.badge, e.level)))}" alt="${esc(badgeName(e.badge, e.level))}"><b>${esc(e.badge.name)}</b><span>${esc(badgeLine(e.badge, e.n))}</span></div>`).join("")}</div>`;

const DRAW: Record<Exclude<Section, "badges">, (c: Content) => string> = {
  month: ({ month: m }) => (m ? `<div class="k">${tile(short(m.perHour), "PoE an hour, own cut")}${tile(pct(m.won, m.battles), "battles won")}${tile(num(m.kb), "Kraken's blood")}${tile(num(m.pillages), m.pillages === 1 ? "pillage" : "pillages")}</div>` : ""),
  proud: ({ proud: p }) => {
    const l = p ? [p.haul && record("Biggest cut from a pillage", `${num(p.haul.value)} PoE`, day(p.haul.at) + ship(p.haul.ship)), p.kb && record("Most Kraken's blood in a pillage", num(p.kb.value), day(p.kb.at) + ship(p.kb.ship)), p.hour && record("Best PoE an hour", `${short(p.hour.value)} PoE`, day(p.hour.at) + ship(p.hour.ship))].filter(Boolean) : [];
    return l.length ? `<div class="k k3">${l.join("")}</div>` : "";
  },
  fav: ({ fav: f }) => {
    const times = (n: number) => (n === 1 ? "sailed once" : n === 2 ? "sailed twice" : `sailed ${num(n)} times`);
    const l = f ? [f.ship && record("Ship", f.ship.name, `${num(f.ship.n)} of ${num(f.ship.of)} pillages`), f.route && record("Route", f.route.name, times(f.route.n))].filter(Boolean) : [];
    return l.length ? `<div class="k k2">${l.join("")}</div>` : "";
  },
  latest: ({ latest: l }) => (l?.length ? tableOf(["Date", "Route", "Ship", "#Won", "#Own PoE", "#KB"], l.map((p) => [day(p.at), esc(p.route ?? places(p)) || "–", esc(p.ship ?? "–"), `${num(p.won)} of ${num(p.battles)}`, num(p.poe) + (p.edited ? `<small>${p.edited === "all" ? "Manually edited" : "Some numbers edited"}</small>` : ""), p.kb ? `<b class="kb">${num(p.kb)}</b>` : "–"])) : ""),
  groups: ({ groups: g }) => {
    const one = (what: string, l: Group[]) => (l.length ? tableOf([what, "#Pillages", "#Won", "#PoE an hour"], l.map((x) => [esc(x.name), num(x.pillages), pct(x.won, x.battles), short(x.perHour)])) : "");
    return g && (g.ship.length || g.day.length) ? `<div class="k k2">${one("Ship", g.ship)}${one("Day", g.day)}</div>` : "";
  },
  mates: ({ mates: m }) => (m?.length ? `<div class="t names">${m.map((x) => `<span><b>${esc(x.pirate)}</b> ${num(x.n)}</span>`).join("")}</div>` : ""),
  monsters: ({ monsters: m }) => {
    const a = m?.atlantis, k = m?.kraken;
    return (a ? `<h2>Atlantis</h2><div class="k k3">${tile(num(a.runs), a.runs === 1 ? "run" : "runs")}${tile(num(a.citadels), "citadels won")}${tile(num(a.chests), "chests opened")}</div>` : "")
      + (k ? `<h2>Kraken, whole crew</h2><div class="k">${tile(num(k.runs), k.runs === 1 ? "run" : "runs")}${tile(num(k.eggs), "eggs")}${tile(num(k.pods), "pods")}${tile(num(k.ink), "ink")}</div>${k.mine || k.most ? `<h2>Kraken highlights</h2><div class="k">${k.mine ? `${tile(num(k.mine.eggs), k.mine.eggs === 1 ? "egg I brought" : "eggs I brought")}${tile(num(k.mine.pods), k.mine.pods === 1 ? "pod I brought" : "pods I brought")}${tile(num(k.mine.ink), "ink I brought")}` : ""}${k.most ? tile(num(k.most.ink), `most ink in a run, ${day(k.most.at)}`) : ""}</div>` : ""}` : "");
  },
  duty: ({ duty: d }) => {
    if (!d) return "";
    const top = dutyTop(d), t = moves(d), part = (title: string, html: string) => (html ? `<h2>${title}</h2>${html}` : ""), tiles = (l: [number, string][], cls: string) => `<div class="k ${cls}">${l.map(([n, s]) => tile(num(n), s)).join("")}</div>`;
    const per = d.stations.map((s) => { const n = s.id === "gunnery" && d.cannons ? `${num(d.cannons)} cannons` : s.id === "haul" && d.haul ? `${num(d.haul.reduce((a, b) => a + b, 0))} chests in Atlantis` : s.tokens?.some(Boolean) ? `${num(s.tokens.reduce((a, b) => a + b, 0))} tokens` : "";
      return `<div class="t"><em>${STATIONS[s.id]}</em><b>${RATINGS[s.usual]}</b><span>usually, over ${num(s.n)} ${s.n === 1 ? "report" : "reports"}</span><p>${num(s.bestN)} ${RATINGS[s.best]}${n ? ` · ${n}` : ""}</p></div>`; });
    const most = Math.max(1, ...(d.weeks ?? []).map((w) => w.n));
    const body = top + part("At each station", per.length ? `<div class="k k3 sta">${per.join("")}</div>` : "")
      + part("Maneuver tokens", t.some(Boolean) ? tiles([[t[0], "chain shot"], [t[1], "in-place turn"], [t[2], "double forward"], [t[3], "flotsam"]], "") : "")
      + part("Treasure hauled in Atlantis", d.haul ? tiles([[d.haul[0], "sunken boxes"], [d.haul[1], "ancient lockers"], [d.haul[2], "antediluvian chests"]], "k3") : "")
      + part("Chests from Woodhallow Isle", d.isle ? tiles([[d.isle[0], "wolf boxes"], [d.isle[1], "lunar lockers"], [d.isle[2], "dire chests"]], "k3") : "")
      // Drawn, not styled: the page's own policy doesn't allow a style of an element's own
      + part("Cannons, week by week", d.weeks?.length ? `<div class="t wk">${d.weeks.map((w) => `<div><span>${num(w.n)}</span><svg viewBox="0 0 10 20" preserveAspectRatio="none" aria-hidden="true"><rect y="${(20 - (20 * w.n) / most).toFixed(2)}" width="10" height="${((20 * w.n) / most).toFixed(2)}"/></svg><small>${day(w.at)}</small></div>`).join("")}</div>` : "");
    return body ? `${body}<p class="none">From the game's own duty reports since ${day(d.since)}, jobbing included.</p>` : "";
  },
  shoppes: ({ shoppes: s }) => (s?.length ? `<div class="k k2">${s.map((x) => `<div class="t shop"><b>${esc(x.name)}</b><i>${x.role === "owner" ? "Owner" : "Manager"}</i><span>${esc([x.trade, x.island].filter(Boolean).join(" · "))}</span>${x.hiring ? `<em class="hiring">Now hiring</em>` : ""}${x.about ? `<p>${esc(x.about)}</p>` : ""}${x.sells?.length ? `<ul>${x.sells.map((g) => `<li>${esc(g.item)}${g.price === null ? "" : `<b>${num(g.price)} PoE</b>`}</li>`).join("")}</ul>` : ""}${x.pricedAt ? `<small>Prices from ${day(x.pricedAt)}. The game has the newest ones.</small>` : ""}</div>`).join("")}</div>` : ""),
};

export type Tab = "pillages" | "monsters" | "duty" | "shoppes";
const TABS: Record<Tab, string> = { pillages: "Pillages", monsters: "Sea monsters", duty: "On duty", shoppes: "Shoppes" };
export interface View { /** After barnacle.here/. */ address: string; ocean: string; pirate: string; look: Look; content: Content; tab: Tab | null; /** The page was made before 2.0. */ first?: boolean; /** The badge a link was about. */ badge?: string | null; /** Where a picture is. */ pic: (file: string) => string; /** Address of a tab; the app's preview has none, and listens for data-tab instead. */ link: (t: Tab) => string | null }

/** The page's body. */
export function pageBody(v: View): string {
  const { look, content } = v, badges = badgesShown(look, content, !!v.first), sea = badges.filter((b) => badge(b.id)?.sea);
  const body: Record<Tab, string> = { pillages: "", monsters: "", duty: "", shoppes: "" };
  let first = false; // something of the first tab's own
  for (const s of look.order) {
    if (!look.on.includes(s)) continue;
    if (s === "badges") {
      if (!badges.length) continue;
      first = true;
      body.pillages += `<section><h2>${SECTIONS.badges}</h2>${badgeTiles(badges, v.pic, v.badge ?? null)}<p class="none">Pillaging already? Barnacle can find badges in your old chat log. <a href="/badges">Get yours</a></p></section>`;
      continue;
    }
    const html = DRAW[s](content);
    if (!html) continue;
    if (s === "duty" && content.duty) { const top = dutyTop(content.duty); if (top) body.pillages += `<section><h2>${SECTIONS.duty}</h2>${top}</section>`; }
    if (s === "monsters" && content.monsters?.kraken) { const top = krakenTop(content.monsters.kraken); if (top) body.pillages += `<section><h2>Kraken Hunt, whole crew</h2>${top}</section>`; }
    if (s === "monsters" || s === "duty" || s === "shoppes") { body[s] = `<section>${s === "monsters" && sea.length ? `<h2>${SECTIONS.badges}</h2>${badgeTiles(sea, v.pic, v.badge ?? null)}` : ""}${html}</section>`; continue; }
    first = true;
    body.pillages += `<section><h2>${s === "mates" ? "Sailed with" : SECTIONS[s]}</h2>${html}</section>`;
  }
  if (!first) body.pillages = "";
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => body[t]), now = v.tab && tabs.includes(v.tab) ? v.tab : tabs[0];
  const nav = tabs.length > 1 ? `<nav class="tabs">${tabs.map((t) => { const to = v.link(t); return `<a${to ? ` href="${esc(to)}"` : ' role="button" tabindex="0"'} data-tab="${t}"${t === now ? ' class="on" aria-current="page"' : ""}>${TABS[t]}</a>`; }).join("")}</nav>` : "";
  return `<div class="pf c-${look.colour}"><div class="ban"><a class="brand" href="https://barnacle.here/"><img src="${esc(v.pic("calm.svg"))}" alt="">Barnacle</a>
<svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true"><path class="w1" d="M0 40Q62 10 125 40T250 40T375 40T500 40T625 40T750 40T875 40T1000 40V80H0z"/><path class="w2" d="M0 56Q50 34 100 56T200 56T300 56T400 56T500 56T600 56T700 56T800 56T900 56T1000 56V80H0z"/></svg></div>
<div class="in"><div class="top"><div class="por${look.picture in PICTURES.Icons ? " icon" : ""}"><img src="${esc(v.pic(pictureFile(look.picture)))}" alt=""></div><div class="who"><h1>${esc(v.pirate)}</h1>${look.motto ? `<p class="mot">"${esc(look.motto)}"</p>` : ""}<p>${esc(v.ocean)} ocean. <a href="https://${esc(v.ocean.toLowerCase())}.puzzlepirates.com/yoweb/pirate.wm?target=${encodeURIComponent(v.pirate)}" rel="noopener nofollow">See on Yoweb</a></p></div></div>
${nav}${now ? body[now] : `<section><p class="none">Nothing here yet. Come back after the next pillage.</p></section>`}
<footer><img src="${esc(v.pic("calm.svg"))}" alt=""><div><b>Made with Barnacle</b>The free helper for Puzzle Pirates: pillages, sea monsters and shoppes. Numbers come from the player's own PC and aren't checked. <a href="/contact?page=${esc(v.address)}">Report this page</a> <a href="https://buymeacoffee.com/barnacledev" rel="noopener nofollow">Buy Barney a coffee</a></div><a class="button" href="/download">Download Barnacle</a></footer></div></div>`;
}

export const PAGE_CSS = `.pf{--harbor:#142f3d;--deck:#1b3d4f;--deck-2:#0f2633;--parchment:#e6ecee;--salt:#9fb3bb;--brass:#d1b82a;--rule:#2b5670;--sun:#f0d64a;--yellow:#fff262;--navy:#022158;--frame:#7f7442;--edge:#3a2f0c;--head:"Bree Serif",Georgia,serif;--a:#1d5068;--b:#123243;--w:#2b6d8a;background:var(--harbor);color:var(--parchment);font:15px/1.5 Tahoma,Verdana,"Segoe UI",sans-serif;min-height:100vh}
.pf.c-red{--a:#6b2f2a;--b:#33211f;--w:#8a4038}.pf.c-green{--a:#2f5a3a;--b:#1a3327;--w:#3f7a50}.pf.c-purple{--a:#4a3568;--b:#25243f;--w:#64488c}.pf.c-gold{--a:#7a6420;--b:#37331d;--w:#96792c}
.pf *{box-sizing:border-box}.pf a{color:inherit}.pf img{display:block}
.pf .ban{position:relative;height:150px;background:linear-gradient(var(--a),var(--b));overflow:hidden;border-bottom:3px solid var(--brass)}.pf .ban svg{position:absolute;bottom:0;left:0;width:100%;height:80px}.pf .w1{fill:var(--w);opacity:.55}.pf .w2{fill:var(--harbor)}
.pf .brand{position:absolute;top:14px;right:22px;display:flex;align-items:center;gap:8px;font:400 1.05rem var(--head);text-decoration:none;z-index:1}.pf .brand img{width:34px}
.pf .in{max-width:1000px;margin:0 auto;padding:0 26px 30px}.pf .top{display:flex;gap:22px;align-items:flex-end;margin-top:-58px;position:relative}
.pf .por{width:160px;height:160px;flex:none;background:#24333b;border:4px solid var(--brass);outline:1px solid var(--edge);border-radius:8px;display:grid;place-items:center;overflow:hidden}.pf .por img{width:138px;height:138px;object-fit:contain}.pf .por.icon img{width:104px;height:104px;image-rendering:pixelated}
.pf .who{flex:1;min-width:0;padding-bottom:4px}.pf h1{margin:0;font:400 2.3rem/1.1 var(--head);overflow-wrap:anywhere}.pf .who p{margin:6px 0 0;color:var(--salt)}.pf .who .mot{color:var(--parchment);font:400 1.1rem var(--head);overflow-wrap:anywhere}
.pf .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:24px;border-bottom:3px solid var(--brass)}.pf .tabs a{font:400 1.05rem var(--head);background:var(--deck);color:var(--salt);padding:8px 18px;border-radius:10px 10px 0 0;text-decoration:none;cursor:pointer}.pf .tabs a.on{background:var(--brass);color:var(--navy)}
.pf section{margin-top:24px}.pf h2{margin:0 0 10px;font:400 1.25rem var(--head)}.pf section h2:not(:first-child){margin-top:24px}
.pf .k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:start}.pf .k3{grid-template-columns:repeat(3,minmax(0,1fr))}.pf .k2{grid-template-columns:repeat(2,minmax(0,1fr))}
.pf .t{background:var(--deck);border:2px solid var(--frame);box-shadow:0 0 0 1px var(--edge);border-radius:10px;padding:12px 14px;overflow-wrap:anywhere}.pf .t>b{display:block;font:400 1.6rem var(--head);color:var(--yellow)}.pf .t>span,.pf .none{color:var(--salt);font-size:.9rem}.pf .t em{display:block;font-style:normal;font-weight:700;font-size:.88rem;margin-bottom:4px}.pf .k3 .t>b,.pf .k2 .t>b{font-size:1.3rem}
.pf .scroll{overflow-x:auto}.pf table{width:100%;border-collapse:collapse}.pf th{font:400 .95rem var(--head);color:var(--sun);text-align:left;border-bottom:2px solid var(--brass);padding:5px 8px}.pf td{padding:8px;border-bottom:1px solid var(--rule);white-space:nowrap}.pf tr:last-child td{border-bottom:0}.pf .n{text-align:right}.pf td small{display:block;color:var(--salt)}.pf .kb{color:var(--yellow)}
.pf .names{display:flex;flex-wrap:wrap;gap:6px 18px}.pf .names>span{color:var(--salt)}.pf .names b{color:var(--parchment);font:700 .92rem Tahoma,sans-serif}
.pf .shop{position:relative}.pf .shop>b{color:var(--parchment);padding-right:86px}.pf .shop i{position:absolute;right:14px;top:14px;font-style:normal;font-size:.8rem;background:var(--deck-2);border:1px solid #4a6878;border-radius:12px;padding:2px 10px}.pf .shop p{margin:8px 0 0}.pf .shop .hiring{width:fit-content;margin:8px 0 0;background:var(--brass);color:var(--navy);border-radius:12px;padding:2px 12px}.pf .shop ul{list-style:none;margin:10px 0 0;padding:0}.pf .shop li{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-top:1px solid var(--rule)}.pf .shop li b{color:var(--yellow);white-space:nowrap}.pf .shop small{display:block;color:var(--salt);margin-top:6px}
.pf footer{margin-top:32px;border-top:1px solid var(--rule);padding-top:18px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}.pf footer img{width:56px}.pf footer div{flex:1 1 280px;font-size:.86rem;color:var(--salt)}.pf footer div b{display:block;color:var(--parchment);font-size:1rem}.pf .button{background:var(--brass);color:var(--navy);font-weight:700;border-radius:14px;padding:9px 18px;text-decoration:none}
.pf .sta p{margin:6px 0 0;font-size:.9rem}.pf .wk{display:flex;gap:10px;align-items:flex-end}.pf .wk>div{flex:1;min-width:0;text-align:center}.pf .wk span{font-size:.85rem}.pf .wk svg{display:block;width:100%;max-width:64px;height:110px;margin:4px auto 6px}.pf .wk rect{fill:var(--brass)}.pf .wk small{color:var(--salt);font-size:.78rem}.pf .t~.none,.pf .k~.none{margin:14px 0 0}
.pf .bd{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px}.pf .bd .t{text-align:center;padding:16px 8px 14px}.pf .bd img{width:92px;margin:0 auto 8px}.pf .bd .t>b{font-size:1.05rem;color:var(--parchment)}.pf .bd .t>span{display:block;font-size:.85rem}.pf .bd .lit{border-color:var(--sun);background:#24506a}.pf .bd~.none{margin:12px 0 0}
@media (max-width:640px){.pf .bd{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.pf .bd .t{padding:12px 4px 10px}.pf .bd img{width:64px}.pf .bd .t>b{font-size:.9rem}.pf .bd .t>span{font-size:.75rem}.pf .in{padding:0 14px 24px}.pf .por{width:112px;height:112px}.pf .por img{width:92px;height:92px}.pf .por.icon img{width:72px;height:72px}.pf .top{gap:14px;margin-top:-40px;align-items:flex-start}.pf .who{padding-top:48px}.pf h1{font-size:1.6rem}.pf .k,.pf .k3{grid-template-columns:repeat(2,minmax(0,1fr))}.pf .k2{grid-template-columns:minmax(0,1fr)}.pf .wk{gap:3px;padding:12px 6px}.pf .wk span,.pf .wk small{font-size:.62rem;white-space:nowrap}}`;
