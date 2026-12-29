// 1.8: The Barnacle Bugle: a funny web page about one pillage or hunt (worker/src/bugle.ts writes it). This file collects the
// facts it's written from, and makes the line with its link. Only names, ships and numbers go: never chat, never what a
// greedy was paid, and nobody who was planked is named.
// The app's native side (GameCommand::Bugle in src-tauri/src/lib.rs) builds the typed line by itself from the message and the
// issue's code, so the link is always there and always Barnacle's. test/bugle.test.ts checks that the two agree.
import type { Facts } from "../../worker/src/bugle-press";
import { headsSunk, tallyEntry, tallyRun, type KrakenRun } from "./kraken";
import type { Pillage } from "./pillage";
import { pastTime, type RunNotes, type RunRecord } from "./run-details";
import type { Booty } from "./run-edits";

export type BugleSend = "crew" | "vessel" | "copy" | "off";
export type BugleChannel = "crew" | "vessel";
export const BUGLE_PAGE = "https://barnacle.here/bugle/";
export const BUGLE_TEXT = "Extra, extra! {headline}. Thanks for jobbing, mates! Read all about it:";
/** With the commands in front and the link behind it, still inside the longest line seen in the game's chat (239). */
export const BUGLE_MAX = 175;

/** What the game's chat takes as typed: plain letters, and nothing that works as a web address. The native code checks the same. */
export const plainText = (s: string) => s.normalize("NFKD").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/https?:/gi, "").replace(/[^A-Za-z0-9 ,:;!?'"%&.()+*-]/g, "").replace(/\.(?=[A-Za-z0-9])/g, "").replace(/\s+/g, " ").trim();

/** The captain's message with the headline in it. Too long for one line: cut after a whole word. */
export function bugleText(template: string, headline: string): string {
  // {headline} goes first: what a player writes round it can't end up inside it
  const [before, ...after] = (template.trim() || BUGLE_TEXT).split("{headline}"), head = plainText(headline);
  const rest = after.join(""), s = plainText(after.length ? before + head + (/[.!?]$/.test(head) ? rest.replace(/^\./, "") : rest) : before);
  if (s.length <= BUGLE_MAX) return s;
  return `${s.slice(0, BUGLE_MAX - 3).replace(/\s+\S*$/, "")}...`;
}
/** The whole line, as typed or copied. */
export const bugleLine = (channel: BugleChannel, text: string, code: string) => `/${channel} /shout ${text}${text ? " " : ""}${BUGLE_PAGE}${code}`;

export interface BugleFrom {
  me: string;
  ocean: string;
  vessel: string | null;
  /** Aboard right now. */
  aboard: string[];
  notes: RunNotes;
  now: number;
  /** Earlier runs on this PC, for who's new and whose 25th trip it is. */
  runs: RunRecord[];
}
const TRIPS = [10, 25, 50, 100];
/** Fewer runs than this say nothing about who's new. */
const KNOWN_RUNS = 5;

function common(o: BugleFrom, run: string, others: string[], startedAt: number | null) {
  const at = new Date(o.now), two = (n: number) => String(n).padStart(2, "0"), same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
  const crew = [o.me, ...others].filter((n, i, all) => all.findIndex(same(n)) === i), stayed = crew.filter((n) => n === o.me || o.aboard.some(same(n)));
  const before = o.runs.filter((r) => r.id !== run), trips = new Map<string, number>();
  for (const r of before) for (const p of new Set(r.aboard.map((n) => n.toLowerCase()))) trips.set(p, (trips.get(p) ?? 0) + 1);
  const mates = crew.slice(1), regular = mates.map((name) => ({ name, trips: (trips.get(name.toLowerCase()) ?? 0) + 1 })).filter((m) => TRIPS.includes(m.trips)).sort((a, b) => b.trips - a.trips)[0] ?? null;
  return {
    ocean: o.ocean, captain: o.me, ship: o.vessel, day: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, hour: at.getHours(),
    minutes: startedAt === null ? null : Math.max(0, Math.round((o.now - startedAt) / 60_000)), crew, stayed, regular,
    fresh: before.length >= KNOWN_RUNS ? mates.filter((n) => !trips.has(n.toLowerCase())) : [], sunk: !!o.notes.news?.sunk,
  };
}

/** The pillage about to be divided. Null: no battle was won or lost. */
export function pillageFacts(o: BugleFrom, p: Pillage): { run: string; facts: Facts } | null {
  const planked = new Set(Object.entries(p.crew).filter(([, s]) => s === "planked").map(([n]) => n));
  // Battles that were broken off count for neither side
  const kept = p.battles.filter((b) => b.result === "won" || b.result === "lost" || b.result === "sunk");
  if (!kept.length || p.ended) return null;
  const greedies = (g: Record<string, number>) => Object.fromEntries(Object.entries(g).filter(([n]) => !planked.has(n)));
  const hits = kept.flatMap((b) => Object.keys(b.greedies)), run = o.notes.pillageId;
  const after = (n: number) => { const seen = p.battles.slice(0, n); return kept.filter((b) => seen.includes(b)).length; };
  return { run, facts: {
    ...common(o, run, [...o.aboard, ...Object.keys(p.crew), ...hits].filter((n) => !planked.has(n)), pastTime(p.startedAt ?? p.battles[0].startedAt, o.now)), kind: "pillage",
    battles: kept.map((b) => ({ name: b.enemy, type: o.notes.battles[b.id]?.ship ?? null, win: b.result === "won", poe: b.result === "won" ? o.notes.battles[b.id]?.cut ?? null : null, greedies: greedies(b.greedies) })),
    ex: (o.notes.news?.ex ?? []).map((e) => ({ kind: e.what, king: e.king ?? null, won: p.battles[e.after - 1]?.result === "won", after: after(e.after) })),
    rumOut: !!o.notes.news?.rumOut,
  } };
}

export function krakenFacts(o: BugleFrom, run: KrakenRun, own: string[]): { run: string; facts: Facts } | null {
  if (!run.entries.length) return null;
  const id = `kraken:${run.entries[0].startedAt}`, all = tallyRun(run, own, o.now), sum = (c: { eggs: number; pods: number; ink: number; other: number }) => c.eggs + c.pods + c.ink + c.other;
  const by = Object.fromEntries(all.rows.map((r) => [r.pirate, sum(r.counts)] as const).filter(([, n]) => n > 0));
  const lost = Object.values(all.own).some((b) => sum(b.lostSunk) + sum(b.lostTime) > 0);
  return { run: id, facts: { ...common(o, id, [...o.aboard, ...Object.keys(by)], run.entries[0].startedAt), kind: "kraken", by, lost,
    entries: run.entries.map((e) => ({ ...tallyEntry(e, own, o.now).total, bombs: headsSunk(e, own).n })) } };
}

/** `booty`: typed in or read from a screenshot; the chat log never says how many chests there are. */
export function atlantisFacts(o: BugleFrom, booty: Booty | null): { run: string; facts: Facts } | null {
  const n = o.notes, run = `${n.id}:atlantis`, b = booty && (booty.sunken || booty.ancient || booty.antediluvian) ? booty : null;
  if (!n.segments && !b) return null;
  return { run, facts: { ...common(o, run, o.aboard, n.startedAt), kind: "atlantis", place: n.place, segments: n.segments, citadels: n.citadels ?? 0, boxes: b && { sunken: b.sunken ?? 0, ancient: b.ancient ?? 0, ante: b.antediluvian ?? 0 } } };
}
