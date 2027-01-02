// What a pirate page shows, counted from the history (2.0). Runs in the history worker. Only your own runs: never ones you
// jobbed on, deleted, or hid from the page.
import type { Content, Best, Group, Section } from "../../worker/src/page-view";
import { lootOf } from "./history-calc";
import { shortIsland } from "./islands";
import { shipName, type Shown, type ShownAtlantis, type ShownKraken, type ShownPillage } from "./run-edits";

const MONTH = 30 * 86_400_000;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const sum = <T>(l: T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0);
const perHour = (l: ShownPillage[]) => { const timed = l.filter((r) => r.minutes); return timed.length ? sum(timed, (r) => r.own) / (sum(timed, (r) => r.minutes!) / 60) : null; };
const wins = (p: ShownPillage) => p.battles.filter((b) => b.won).length;
const blood = (p: ShownPillage) => p.battles.filter((b) => b.kb).length;
/** Its own name, or the two islands. */
const routeOf = (p: ShownPillage) => p.route ?? (p.from && p.to ? `${shortIsland(p.from)} to ${shortIsland(p.to)}` : null);

export function pageContent(all: Shown[], on: Section[], now: number): Omit<Content, "pc" | "shoppes"> {
  const mine = all.filter((r) => r.owner === "me" && r.deletedAt === null && !r.hidden);
  const pillages = mine.filter((r): r is ShownPillage => r.kind === "pillage"), month = pillages.filter((p) => now - p.endedAt < MONTH);
  const top = (f: (p: ShownPillage) => number): Best | null => {
    const p = pillages.reduce<ShownPillage | null>((a, b) => (!a || f(b) > f(a) ? b : a), null);
    return p && f(p) > 0 ? { value: Math.round(f(p)), at: p.endedAt, ship: shipName(p.ship) } : null;
  };
  const by = (key: (p: ShownPillage) => string | null) => {
    const m = new Map<string, ShownPillage[]>();
    for (const p of pillages) { const k = key(p); if (k) m.set(k, [...(m.get(k) ?? []), p]); }
    return [...m].sort((a, b) => b[1].length - a[1].length);
  };
  const group = ([name, l]: [string, ShownPillage[]]): Group => ({ name, perHour: perHour(l), won: sum(l, wins), battles: sum(l, (p) => p.battles.length), pillages: l.length });
  const out: Omit<Content, "pc" | "shoppes"> = { runs: mine.length };
  if (on.includes("month")) out.month = { perHour: perHour(month), won: sum(month, wins), battles: sum(month, (p) => p.battles.length), kb: sum(month, blood), pillages: month.length };
  // An hour's rate from a pillage of a few minutes says nothing
  if (on.includes("proud")) out.proud = { haul: top((p) => p.own), kb: top(blood), hour: top((p) => (p.minutes && p.minutes >= 30 ? p.own / (p.minutes / 60) : 0)) };
  if (on.includes("fav")) {
    const ship = by((p) => shipName(p.ship))[0], route = by(routeOf)[0];
    out.fav = { ship: ship ? { name: ship[0], n: ship[1].length, of: pillages.length } : null, route: route ? { name: route[0], n: route[1].length } : null };
  }
  if (on.includes("latest")) out.latest = pillages.slice(0, 10).map((p) => ({ at: dayOf(p.endedAt), route: p.route, from: p.from && shortIsland(p.from), to: p.to && shortIsland(p.to), ship: shipName(p.ship), won: wins(p), battles: p.battles.length, poe: p.own, kb: p.battles.some((b) => b.kb !== null) ? blood(p) : null, edited: p.label }));
  if (out.proud) for (const b of [out.proud.haul, out.proud.kb, out.proud.hour]) if (b) b.at = dayOf(b.at);
  if (on.includes("groups")) out.groups = { ship: by((p) => shipName(p.ship)).slice(0, 12).map(group), day: by((p) => DAYS[new Date(p.endedAt).getDay()]).sort((a, b) => (DAYS.indexOf(a[0]) + 6) % 7 - (DAYS.indexOf(b[0]) + 6) % 7).map(group) };
  if (on.includes("mates")) {
    const n = new Map<string, number>();
    for (const p of pillages) for (const x of p.aboard) n.set(x, (n.get(x) ?? 0) + 1);
    out.mates = [...n].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([pirate, n]) => ({ pirate, n }));
  }
  if (on.includes("monsters")) {
    const a = mine.filter((r): r is ShownAtlantis => r.kind === "atlantis"), k = mine.filter((r): r is ShownKraken => r.kind === "kraken"), loot = k.map(lootOf);
    const own = k.flatMap((r) => Object.entries(r.loot).filter(([p]) => p.toLowerCase() === r.who.split("@")[0].toLowerCase()).map(([, c]) => c));
    const most = loot.reduce((b, l, i) => (l.ink > (loot[b]?.ink ?? 0) ? i : b), 0);
    out.monsters = { atlantis: a.length ? { runs: a.length, citadels: sum(a, (r) => r.citadels ?? 0), chests: sum(a, (r) => r.chests?.opened ?? 0) } : null,
      kraken: k.length ? { runs: k.length, entries: sum(k, (r) => r.entryCount), eggs: sum(loot, (l) => l.eggs), pods: sum(loot, (l) => l.pods), ink: sum(loot, (l) => l.ink),
        mine: { eggs: sum(own, (c) => c.eggs), pods: sum(own, (c) => c.pods), ink: sum(own, (c) => c.ink) }, ...(loot[most].ink ? { most: { ink: loot[most].ink, at: dayOf(k[most].endedAt) } } : {}) } : null };
  }
  return out;
}
/** The player's own day, as noon UTC of it, plus the minute it ended (so two on one day stay apart): the page never says the hour. */
function dayOf(t: number): number { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) + (d.getHours() * 60 + d.getMinutes()) * 1000; }
