// 1.8: the Bugle's ocean edition: a paper about a whole ocean, made by the admin on the admin page, to share. It has the
// weekend's blockades, made-up news, and what players chose to show on their own pirate pages: a captain's numbers and
// shoppes that are hiring. Never anybody else named on those pages. It's a draft until the admin publishes it.
import type { BlockadeNews } from "./bugle-blockades";
import { blockadeNotes, crewNotes, inAwards, type Blockades, type Note } from "./bugle-leagues";
import { EDITION as E } from "./bugle-edition-jokes";
import { JOKES as P } from "./bugle-jokes";
import { awards, climber, DIVISIONS, type Week } from "./crew-league";
import { LEAGUE } from "./crew-league-jokes";
import { marketReport, type MarketBlock, type MarketDay, type Told } from "./bugle-market";
import { MARKET } from "./bugle-market-jokes";
import { blockadeReport, desk, longDate, mark, n0, scraps, seeded, shuffled, type Issue } from "./bugle-press";
import type { Content, Look } from "./page-view";

/** The top of last week's Crew League. */
export interface LeagueBlock extends Week { intro: string; awards: [string, string][]; address: string }
/** A pirate page that's on. */
export interface OpenPage { pirate: string; address: string; look: Look; content: Content }
/** What the admin can leave out, as the admin page names it. The headline, the picture and the way to Barnacle always stay. */
export const SECTIONS = { story: "The front page story", league: "The Crew League", blockades: "Blockades", captains: "Captains in the news", market: "At the market", world: "News from everywhere", jobs: "Help wanted", ads: "Barnacle's own ads", notices: "Notices from the galley" } as const;
export type SectionId = keyof typeof SECTIONS;
export interface Edition {
  /** Sections the admin left out. They're printed and kept, only not shown, so they can come back as they were. */
  skip?: SectionId[];
  /** The section the headline is about, so it doesn't stay without it. */
  about?: SectionId;
  /** A one-off paper about a chat (bugle-special.ts), not about an ocean: `ocean` is then the edition's own name. */
  special?: boolean;
  /** Its draft can only be opened with this. Gone once it's published. */
  draft?: string;
  /** Out, but only for whoever has the link: not in the archive, the feeds, Discord, DMs, notifications or search engines. */
  unlisted?: boolean;
  /** A draft that has been out before: when. */
  out?: number;
  /** The headline is the admin's own: it stays when the draft is printed again. */
  ownHead?: boolean;
  note: string;
  /** The heading over `how`. */
  cta: string;
  world: [string, string][]; ads: [string, string][]; how: string;
  captainIntro: string; captains: { name: string; text: string; address: string }[];
  market?: MarketBlock;
  league?: LeagueBlock;
  /** Single pieces about the two leagues, under their own sections. */
  crewNotes?: Note[]; flagNotes?: Note[];
  /** Where the Blockade League is, when there are pieces from it. */
  flagAddress?: string;
  /** What this paper told, as "section:…". Once it's out, the next papers of its ocean leave those out. */
  told?: string[];
  /** How much of it is real news. Nothing: only jokes that day. */
  fresh?: number;
  /** A paper about a new version of Barnacle (bugle-releases.ts): that version. */
  release?: string;
  jobIntro: string; jobs: { shoppe: string; where: string; name: string; text: string; address: string }[];
}
/** Turn this on when 1.8 is what /download gives: the paper then also advertises the Bugle, Kraken Hunt and pirate pages. */
export const BUGLE_IS_OUT: boolean = false;
const RECENT = 14 * 86_400_000, MOST_CAPTAINS = 4, MOST_JOBS = 6;

/** What the paper may say about a captain: only from the parts of the page that are showing. */
function about(p: OpenPage, now: number, told: ReadonlySet<string>): [string[], Record<string, string | number>][] {
  const on = (s: Look["on"][number]) => p.look.on.includes(s), c = p.content, out: [string[], Record<string, string | number>][] = [];
  const last = on("latest") ? c.latest?.filter((l) => l.won > 1 && l.battles >= l.won && l.poe > 0 && now - l.at < RECENT).sort((a, b) => b.poe - a.poe)[0] : undefined;
  if (last) out.push([E.latest, { won: last.won, battles: last.battles, poe: n0(last.poe) }]);
  if (on("proud") && c.proud?.haul) out.push([E.haul, { poe: n0(c.proud.haul.value) }]);
  if (on("monsters") && (c.monsters?.kraken?.eggs ?? 0) > 1) out.push([E.kraken, { eggs: n0(c.monsters!.kraken!.eggs) }]);
  if (on("monsters") && (c.monsters?.atlantis?.citadels ?? 0) > 1) out.push([E.citadels, { citadels: n0(c.monsters!.atlantis!.citadels) }]);
  if (on("month") && (c.month?.won ?? 0) > 1) out.push([E.month, { won: n0(c.month!.won) }]);
  return out.filter(([, f]) => !told.has(saidOf(p, f)));
}
/** A captain's number, told once. The same number next week is no news. */
const saidOf = (p: OpenPage, f: Record<string, string | number>) => `captains:${p.address}:${Object.entries(f).map((x) => x.join("=")).join(",")}`;

export function pressEdition(x: { ocean: string; day: string; now: number; note: string; head: string; news: BlockadeNews; pages: OpenPage[]; market?: MarketDay[]; told?: Told[]; league?: Week | null; fights?: Blockades | null; before?: ReadonlySet<string>; skip?: SectionId[] }, seed: number, recent: Iterable<string> = []): { issue: Issue; keys: string[] } {
  const before = x.before ?? new Set<string>(), told: string[] = [], keys: string[] = [], used = new Set(recent), d = desk(seeded(seed), { ocean: x.ocean }, used, keys);
  // Never two with the same title in one paper
  const some = (a: [string, string][], n: number) => { const had = new Set<string>(); return Array.from({ length: n }, () => { const p = d.pair(a.filter(([title]) => !had.has(title))); had.add(p[0]); return p; }); };
  const captains = shuffled(d, x.pages).flatMap((p) => { const can = about(p, x.now, before); if (!can.length) return []; const [list, f] = can[Math.floor(d.R() * can.length)]; return [{ name: mark(p.pirate), text: d.pick(list, f), address: p.address, said: saidOf(p, f) }]; }).slice(0, MOST_CAPTAINS).map(({ said, ...c }) => { told.push(said); return c; });
  // One shoppe of each pirate first, so one owner doesn't fill the column
  const hiring = shuffled(d, x.pages.filter((p) => p.look.on.includes("shoppes"))).map((p) => shuffled(d, (p.content.shoppes ?? []).filter((s) => s.hiring)).map((s) => ({ p, s })));
  const jobs = Array.from({ length: MOST_JOBS }, (_, i) => hiring.flatMap((h) => (h[i] ? [h[i]] : []))).flat().slice(0, MOST_JOBS)
    .map(({ p, s }) => ({ shoppe: s.name, where: [s.trade, s.island].filter(Boolean).join(", "), name: mark(p.pirate), text: d.pick(E.job), address: p.address }));
  const fresh = x.news.results.filter((r) => !before.has(`blockades:${r.id}`));
  // A table and a weekend are news once. After that, other things about them
  const report = blockadeReport(d, { ...x.news, results: fresh }, 6), skip = x.skip ?? [], lead = skip.includes("blockades") ? undefined : report?.lead, f = lead ? { island: lead.island, winner: lead.winner, loser: lead.loser } : {};
  const market = marketReport(d, x.market ?? [], x.told), move = skip.includes("market") ? null : market?.lead, star = skip.includes("captains") ? undefined : captains[0];
  // The crew that climbed the most, or one that's been first for weeks
  const newTable = x.league && !before.has(`league:${x.league.week}`) ? x.league : null, table = skip.includes("league") ? null : newTable, climb = table && climber(table), reign = table?.crews.filter((c) => (c.top ?? 0) > 2).sort((a, b) => b.top! - a.top!)[0], crew = !x.head && (climb || reign) && (!lead || d.R() < 0.5);
  // A Monday often has both: the blockades get the front page as often as the league
  const z = d.R(), fought = lead && (z < 0.75 || climb || reign), scene = crew ? "battle" : fought && lead ? (lead.king ? "king" : "battle") : ["merchant", "wreck", "yeti", "kraken", "buried", "forage"][Math.floor(d.R() * 6)];
  const head = x.head || (crew ? (climb ? d.pick(LEAGUE.climb, { crew: climb.name, places: climb.move! }) : d.pick(LEAGUE.reign, { crew: reign!.name, weeks: reign!.top! })) : fought && lead ? d.pick(lead.king === "lost" ? E.headKing : lead.held ? E.headHeld : E.headBlockade, f) : move && z < 0.6 ? d.pick(move.up ? MARKET.headUp : MARKET.headDown, { thing: move.item, item: move.item.toLowerCase(), pct: move.pct }) : star && z < 0.9 ? d.pick(E.headCaptain, { pirate: star.name }) : d.pick(E.head));
  const topic: SectionId | undefined = x.head ? undefined : crew ? "league" : fought && lead ? "blockades" : move && z < 0.6 ? "market" : star && z < 0.9 ? "captains" : undefined;
  const nums: Issue["nums"] = [], league: LeagueBlock | undefined = newTable ? { week: newTable.week, crews: DIVISIONS.flatMap((v) => newTable.crews.filter((c) => c.division === v.name).slice(0, 3)), intro: d.pick(LEAGUE.intro), awards: awards(newTable).map((a): [string, string] => [a.crew.name, a.text]), address: x.ocean === "Emerald" ? "/league" : `/league/${x.ocean.toLowerCase()}` } : undefined;
  if (table) nums.push([n0(table.crews.reduce((n, c) => n + c.battles, 0)), "battles in the league"]);
  if (report) {
    const all = fresh, taken = all.filter((r) => !r.held).length;
    nums.push([String(all.length), all.length === 1 ? "blockade fought" : "blockades fought"], [String(taken), taken === 1 ? "island changed hands" : "islands changed hands"]);
  }
  if (newTable) told.push(`league:${newTable.week}`, ...inAwards(newTable));
  told.push(...(report ? fresh.map((r) => `blockades:${r.id}`) : []));
  const crewPieces = x.league && !newTable ? crewNotes(d, x.league, before, 2) : [], flagPieces = x.fights ? blockadeNotes(d, x.fights, before, 2) : [];
  told.push(...[...crewPieces, ...flagPieces].map((n) => n.key));
  const real = told.length + (market?.block.list.length ?? 0);
  nums.push([String(2 + Math.floor(d.R() * 40)), "crabs interviewed"], ["0", "crabs who would talk"]);
  const issue: Issue = {
    title: "The Barnacle Bugle", scene, tag: d.pick(E.tag), price: d.pick(P.price), date: longDate(x.day), ocean: x.ocean, captain: "",
    head, sub: d.pick(E.sub), caption: d.pick(E.caption), storyhead: d.pick(E.storyhead), quote: d.pick(P.quote), closing: "",
    nums, story: [d.pick(E.open), d.pick(E.middle), d.pick(E.middle), d.pick(E.end)], ex: [], stops: [], haul: [], wanted: [], notices: shuffled(d, [...some(E.small, 2), ...scraps(d, 2)]), stop: null, legend: null,
    ...(report ? { blockades: report.block } : {}),
    edition: { skip, ...(topic ? { about: topic } : {}), cta: BUGLE_IS_OUT ? "Get yer own ship in the news" : "Come aboard with Barney", note: x.note, world: some(E.world, 3), ads: some(BUGLE_IS_OUT ? [...E.ads, ...E.ads18] : E.ads, 3), how: d.pick(BUGLE_IS_OUT ? E.how18 : E.how), captainIntro: d.pick(E.captainIntro), captains, ...(market ? { market: market.block } : {}), ...(league ? { league } : {}), ...(crewPieces.length ? { crewNotes: crewPieces } : {}), ...(flagPieces.length ? { flagNotes: flagPieces, flagAddress: x.ocean === "Emerald" ? "/league/blockades" : `/league/blockades/${x.ocean.toLowerCase()}` } : {}), told, fresh: real, jobIntro: d.pick(E.jobIntro), jobs },
  };
  return { issue, keys };
}

/** The same paper with other sections left out. A headline about something that's gone makes way for another, unless the admin wrote it. */
export function withSections(o: Issue, skip: SectionId[], seed: number): Issue {
  const ed = o.edition!, about = ed.about ?? (o.head.includes("[[") ? "captains" : undefined), again = !ed.ownHead && about && skip.includes(about);
  const { about: _, ...rest } = ed;
  return { ...o, head: again ? desk(seeded(seed), { ocean: o.ocean }, new Set(), []).pick(E.head) : o.head, edition: { ...(again ? rest : ed), skip } };
}
