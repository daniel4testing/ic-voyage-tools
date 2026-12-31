// Finished pillages and hunts, kept on this PC for the History view.

export type HistoryEntry =
  | { kind: "pillage"; endedAt: number; minutes: number | null; battles: number; won: number; lost: number; plunder: number; greedies: number; top: string | null; topGreedies: number; paid: number;
      /** Which battles the greedies were counted from (the pay rules at the time). Missing: recorded before 1.4.6, from all battles. */
      counted?: "won" | "all" }
  | { kind: "hunt"; endedAt: number; minutes: number | null; segments: number; treasure: number; gunnerPay: number };

const DAY = 86_400_000;

export function weekStats(entries: HistoryEntry[], now: number) {
  const week = entries.filter((e) => now - e.endedAt < 7 * DAY);
  const pillages = week.filter((e) => e.kind === "pillage") as Extract<HistoryEntry, { kind: "pillage" }>[];
  const hunts = week.filter((e) => e.kind === "hunt") as Extract<HistoryEntry, { kind: "hunt" }>[];
  const lengths = week.map((e) => e.minutes).filter((m): m is number => m !== null);
  return {
    pillages: pillages.length,
    hunts: hunts.length,
    battles: pillages.reduce((s, e) => s + e.battles, 0),
    won: pillages.reduce((s, e) => s + e.won, 0),
    plunder: pillages.reduce((s, e) => s + e.plunder, 0) + hunts.reduce((s, e) => s + e.treasure, 0),
    avgMinutes: lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : null,
    best: pillages.reduce<typeof pillages[number] | null>((b, e) => (!b || e.plunder > b.plunder ? e : b), null),
  };
}

/** "top greedy Mollybilge (12)", saying "all battles" when lost battles were counted too. */
export function topText(e: Extract<HistoryEntry, { kind: "pillage" }>): string {
  if (!e.top) return "";
  const all = (e.counted ?? "all") === "all" && e.lost > 0;
  return `top greedy ${e.top} (${e.topGreedies}${all ? ", all battles" : ""})`;
}

/** Tab-separated, for pasting into a spreadsheet. */
export function historyTable(entries: HistoryEntry[]): string {
  const rows = [["Type", "Ended", "Minutes", "Battles", "Won", "Plunder / treasure", "Greedies", "Top greedier", "Segments", "Greedy / gunner pay"].join("\t")];
  for (const e of entries) {
    const when = new Date(e.endedAt).toISOString().slice(0, 16).replace("T", " ");
    rows.push(e.kind === "pillage"
      ? ["Pillage", when, e.minutes ?? "", e.battles, e.won, e.plunder, e.greedies, e.top ?? "", "", e.paid].join("\t")
      : ["Hunt", when, e.minutes ?? "", "", "", e.treasure, "", "", e.segments, e.gunnerPay].join("\t"));
  }
  return rows.join("\n");
}
