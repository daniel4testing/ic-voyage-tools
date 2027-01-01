// Printing an ocean edition of the Bugle from what's in the database, and putting a draft out. The admin page
// (bugle-desk.ts) and the daily draft (bugle-daily.ts) use it.
import { blockadeNews } from "./bugle-blockades";
import { pressEdition, type OpenPage, type SectionId } from "./bugle-edition";
import { blockadesOf, inAwards } from "./bugle-leagues";
import { dayOf, marketDays, type Told } from "./bugle-market";
import { named, type Issue } from "./bugle-press";
import { read, type Row } from "./bugle-shared";
import { lastWeek } from "./crew-league";
import type { Db } from "./db";
import type { Content, Look } from "./page-view";

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // without the ones that look alike
export function newCode(): string { return [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b % LETTERS.length]).join(""); }
export const newDraft = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);
/** The day in the game: its clock is California's. */
export const gameDay = (now: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(now * 1000));
/** The headline as the app types it in the game's chat: plain letters, short, and nothing that looks like a web address or a command. */
export const chatHeadline = (o: Issue, hidden: ReadonlySet<string>) => named(o.head, hidden).normalize("NFKD").replace(/[‘’]/g, "'").replace(/[“”]/g, "'").replace(/[^A-Za-z0-9 ,:!?'%&.-]/g, "").replace(/\.(?=\S)/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
/** The line to paste in the game's /global chat. */
export const globalLine = (code: string, o: Issue, hidden: ReadonlySet<string>) => `/global Extra, extra! ${chatHeadline(o, hidden).replace(/[.!?]+$/, "")}. The Barnacle Bugle is out: https://barnacle.here/bugle/${code}`;

/** The pirate pages of an ocean that are on. Without pirates who don't want to be named, and without banned accounts. */
async function openPages(db: Db, ocean: string): Promise<OpenPage[]> {
  const rows = (await db.prepare("SELECT pirate, address, look, content FROM pirate_pages WHERE ocean = ? AND is_on = 1 AND paused = 0 AND taken_down = 0 AND key NOT IN (SELECT key FROM pirate_page_unnamed) AND owner NOT IN (SELECT user_id FROM banned_users) ORDER BY updated_at DESC LIMIT 60")
    .bind(ocean).all<{ pirate: string; address: string; look: string | null; content: string | null }>()).results;
  return rows.flatMap((r) => { const look = read<Look>(r.look), content = read<Content>(r.content); return look && content ? [{ pirate: r.pirate, address: r.address, look, content }] : []; });
}

/** What this ocean's papers that are out have told already. Drafts and private papers don't count, and neither do sections left out: nobody has read them. */
async function toldBefore(db: Db, ocean: string): Promise<{ market: Told[]; told: Set<string>; until: number }> {
  const rows = (await db.prepare("SELECT issue, created_at FROM bugles WHERE run LIKE 'edition:%' AND json_extract(issue, '$.ocean') = ? AND json_extract(issue, '$.edition.draft') IS NULL ORDER BY created_at DESC LIMIT 60").bind(ocean).all<{ issue: string; created_at: number }>()).results;
  const market: Told[] = [], told = new Set<string>();
  let until = 0;
  for (const r of rows) {
    const ed = read<Issue>(r.issue)?.edition, o = ed && read<Issue>(r.issue)!;
    if (!o || ed.special || ed.unlisted) continue;
    const shown = (s: SectionId) => !ed.skip?.includes(s);
    if (ed.market && shown("market")) market.push({ day: ed.market.day ?? dayOf(r.created_at), list: ed.market.list });
    if (ed.told) { for (const k of ed.told) if (shown(k.slice(0, k.indexOf(":")) as SectionId)) told.add(k); continue; }
    // A paper from before this was written down in it
    if (ed.league && shown("league")) for (const k of [`league:${ed.league.week}`, ...inAwards(ed.league)]) told.add(k);
    if (o.blockades && shown("blockades")) until = Math.max(until, r.created_at);
  }
  return { market, told, until };
}

export async function printEdition(db: Db, ocean: string, head: string, note: string, skip: SectionId[], now: number): Promise<{ issue: Issue; keys: string[] }> {
  const recent = (await db.prepare("SELECT keys FROM bugles WHERE run LIKE 'edition:%' ORDER BY created_at DESC LIMIT 12").all<{ keys: string }>()).results.flatMap((r) => read<string[]>(r.keys) ?? []);
  const { market, told, until } = await toldBefore(db, ocean), news = await blockadeNews(db, ocean, now);
  for (const r of news.results) if (r.end < until) told.add(`blockades:${r.id}`);
  const made = pressEdition({ ocean, day: gameDay(now), now: now * 1000, head, note, news, pages: await openPages(db, ocean), market: await marketDays(db, ocean, now), told: market, league: await lastWeek(db, ocean, now), fights: await blockadesOf(db, ocean, now), before: told, skip }, crypto.getRandomValues(new Int32Array(1))[0], recent);
  made.issue.edition!.draft = newDraft();
  return made;
}

/** A draft goes out. One that was out before keeps its first day, so nobody gets it twice. Null: it isn't a draft (any more). */
export async function putOut(db: Db, row: Row, now: number, unlisted = false): Promise<Row | null> {
  const o = read<Issue>(row.issue);
  if (!o?.edition?.draft) return null;
  const was = o.edition.draft, at = o.edition.out ?? now;
  delete o.edition.draft; delete o.edition.out; delete o.edition.unlisted;
  if (unlisted) o.edition.unlisted = true;
  const issue = JSON.stringify(o), done = await db.prepare("UPDATE bugles SET issue = ?, created_at = ? WHERE code = ? AND json_extract(issue, '$.edition.draft') = ?").bind(issue, at, row.code, was).run();
  return done.meta.changes ? { ...row, issue, created_at: at } : null;
}
/** And back: a draft again, with a link only the admin has. */
export async function takeBack(db: Db, row: Row, now: number): Promise<void> {
  const o = read<Issue>(row.issue)!;
  o.edition!.draft = newDraft(); o.edition!.out = row.created_at;
  await db.prepare("UPDATE bugles SET issue = ?, created_at = ? WHERE code = ?").bind(JSON.stringify(o), now, row.code).run(); // from now, or an old one would be cleaned up as a draft
}
