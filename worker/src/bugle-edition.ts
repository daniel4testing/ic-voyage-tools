// 1.8: the Bugle's ocean edition: a paper about a whole ocean, made by the admin on the admin page, to share. It has the
// weekend's blockades, made-up news, and what players chose to show on their own pirate pages: a captain's numbers and
// shoppes that are hiring. Never anybody else named on those pages. It's a draft until the admin publishes it.
import type { BlockadeNews } from "./bugle-blockades";
import { EDITION as E } from "./bugle-edition-jokes";
import { JOKES as P } from "./bugle-jokes";
import { marketReport, type MarketBlock, type MarketDay, type Told } from "./bugle-market";
import { MARKET } from "./bugle-market-jokes";
import { blockadeReport, desk, longDate, mark, n0, scraps, seeded, shuffled, type Issue } from "./bugle-press";
import type { Content, Look } from "./page-view";

/** A pirate page that's on. */
export interface OpenPage { pirate: string; address: string; look: Look; content: Content }
/** What the admin can leave out, as the admin page names it. The headline, the picture and the way to Barnacle always stay. */
export const SECTIONS = { story: "The front page story", blockades: "Blockades", captains: "Captains in the news", market: "At the market", world: "News from everywhere", jobs: "Help wanted", ads: "Barnacle's own ads", notices: "Notices from the galley" } as const;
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
  /** The headline is the admin's own: it stays when the draft is printed again. */
  ownHead?: boolean;
  note: string;
  /** The heading over `how`. */
  cta: string;
  world: [string, string][]; ads: [string, string][]; how: string;
  captainIntro: string; captains: { name: string; text: string; address: string }[];
  market?: MarketBlock;
  jobIntro: string; jobs: { shoppe: string; where: string; name: string; text: string; address: string }[];
}
/** Turn this on when 1.8 is what /download gives: the paper then also advertises the Bugle, Kraken Hunt and pirate pages. */
export const BUGLE_IS_OUT: boolean = true;
const RECENT = 14 * 86_400_000, MOST_CAPTAINS = 4, MOST_JOBS = 6;

/** What the paper may say about a captain: only from the parts of the page that are showing. */
function about(p: OpenPage, now: number): [string[], Record<string, string | number>][] {
  const on = (s: Look["on"][number]) => p.look.on.includes(s), c = p.content, out: [string[], Record<string, string | number>][] = [];
  const last = on("latest") ? c.latest?.filter((l) => l.won > 1 && l.battles >= l.won && l.poe > 0 && now - l.at < RECENT).sort((a, b) => b.poe - a.poe)[0] : undefined;
  if (last) out.push([E.latest, { won: last.won, battles: last.battles, poe: n0(last.poe) }]);
  if (on("proud") && c.proud?.haul) out.push([E.haul, { poe: n0(c.proud.haul.value) }]);
  if (on("monsters") && (c.monsters?.kraken?.eggs ?? 0) > 1) out.push([E.kraken, { eggs: n0(c.monsters!.kraken!.eggs) }]);
  if (on("monsters") && (c.monsters?.atlantis?.citadels ?? 0) > 1) out.push([E.citadels, { citadels: n0(c.monsters!.atlantis!.citadels) }]);
  if (on("month") && (c.month?.won ?? 0) > 1) out.push([E.month, { won: n0(c.month!.won) }]);
  return out;
}

export function pressEdition(x: { ocean: string; day: string; now: number; note: string; head: string; news: BlockadeNews; pages: OpenPage[]; market?: MarketDay[]; told?: Told[]; skip?: SectionId[] }, seed: number, recent: Iterable<string> = []): { issue: Issue; keys: string[] } {
  const keys: string[] = [], used = new Set(recent), d = desk(seeded(seed), { ocean: x.ocean }, used, keys);
  const some = (a: [string, string][], n: number) => Array.from({ length: n }, () => d.pair(a));
  const captains = shuffled(d, x.pages).flatMap((p) => { const can = about(p, x.now); if (!can.length) return []; const [list, f] = can[Math.floor(d.R() * can.length)]; return [{ name: mark(p.pirate), text: d.pick(list, f), address: p.address }]; }).slice(0, MOST_CAPTAINS);
  // One shoppe of each pirate first, so one owner doesn't fill the column
  const hiring = shuffled(d, x.pages.filter((p) => p.look.on.includes("shoppes"))).map((p) => shuffled(d, (p.content.shoppes ?? []).filter((s) => s.hiring)).map((s) => ({ p, s })));
  const jobs = Array.from({ length: MOST_JOBS }, (_, i) => hiring.flatMap((h) => (h[i] ? [h[i]] : []))).flat().slice(0, MOST_JOBS)
    .map(({ p, s }) => ({ shoppe: s.name, where: [s.trade, s.island].filter(Boolean).join(", "), name: mark(p.pirate), text: d.pick(E.job), address: p.address }));
  const report = blockadeReport(d, x.news, 6), skip = x.skip ?? [], lead = skip.includes("blockades") ? undefined : report?.lead, f = lead ? { island: lead.island, winner: lead.winner, loser: lead.loser } : {};
  const market = marketReport(d, x.market ?? [], x.told), move = skip.includes("market") ? null : market?.lead, star = skip.includes("captains") ? undefined : captains[0];
  const z = d.R(), scene = lead && z < 0.75 ? (lead.king ? "king" : "battle") : ["merchant", "wreck", "yeti", "kraken", "buried", "forage"][Math.floor(d.R() * 6)];
  const head = x.head || (lead && z < 0.75 ? d.pick(lead.king === "lost" ? E.headKing : lead.held ? E.headHeld : E.headBlockade, f) : move && z < 0.6 ? d.pick(move.up ? MARKET.headUp : MARKET.headDown, { thing: move.item, item: move.item.toLowerCase(), pct: move.pct }) : star && z < 0.9 ? d.pick(E.headCaptain, { pirate: star.name }) : d.pick(E.head));
  const topic: SectionId | undefined = x.head ? undefined : lead && z < 0.75 ? "blockades" : move && z < 0.6 ? "market" : star && z < 0.9 ? "captains" : undefined;
  const nums: Issue["nums"] = [];
  if (report) {
    const all = x.news.results, taken = all.filter((r) => !r.held).length;
    nums.push([String(all.length), all.length === 1 ? "blockade fought" : "blockades fought"], [String(taken), taken === 1 ? "island changed hands" : "islands changed hands"]);
  }
  nums.push([String(2 + Math.floor(d.R() * 40)), "crabs interviewed"], ["0", "crabs who would talk"]);
  const issue: Issue = {
    title: "The Barnacle Bugle", scene, tag: d.pick(E.tag), price: d.pick(P.price), date: longDate(x.day), ocean: x.ocean, captain: "",
    head, sub: d.pick(E.sub), caption: d.pick(E.caption), storyhead: d.pick(E.storyhead), quote: d.pick(P.quote), closing: "",
    nums, story: [d.pick(E.open), d.pick(E.middle), d.pick(E.middle), d.pick(E.end)], ex: [], stops: [], haul: [], wanted: [], notices: scraps(d, 4), stop: null, legend: null,
    ...(report ? { blockades: report.block } : {}),
    edition: { skip, ...(topic ? { about: topic } : {}), cta: BUGLE_IS_OUT ? "Get yer own ship in the news" : "Come aboard with Barney", note: x.note, world: some(E.world, 3), ads: some(BUGLE_IS_OUT ? [...E.ads, ...E.ads18] : E.ads, 3), how: d.pick(BUGLE_IS_OUT ? E.how18 : E.how), captainIntro: d.pick(E.captainIntro), captains, ...(market ? { market: market.block } : {}), jobIntro: d.pick(E.jobIntro), jobs },
  };
  return { issue, keys };
}

/** The same paper with other sections left out. A headline about something that's gone makes way for another, unless the admin wrote it. */
export function withSections(o: Issue, skip: SectionId[], seed: number): Issue {
  const ed = o.edition!, about = ed.about ?? (o.head.includes("[[") ? "captains" : undefined), again = !ed.ownHead && about && skip.includes(about);
  const { about: _, ...rest } = ed;
  return { ...o, head: again ? desk(seeded(seed), { ocean: o.ocean }, new Set(), []).pick(E.head) : o.head, edition: { ...(again ? rest : ed), skip } };
}
