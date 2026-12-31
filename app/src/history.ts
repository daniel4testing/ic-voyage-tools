// Finished pillages and hunts, kept on this PC for the History view.

export type HistoryEntry =
  | { kind: "pillage"; endedAt: number; minutes: number | null; battles: number; won: number; lost: number; plunder: number; greedies: number; top: string | null; topGreedies: number; paid: number;
      /** Which battles the greedies were counted from (the pay rules at the time). Missing: recorded before 1.4.6, from all battles. */
      counted?: "won" | "all";
      /** Its details in the full history (2.0). */
      run?: string }
  | { kind: "hunt"; endedAt: number; minutes: number | null; segments: number; treasure: number; gunnerPay: number }
  /** A kraken run (1.8): minutes are the time spent in lairs. */
  | { kind: "kraken"; endedAt: number; minutes: number | null; entries: number; eggs: number; pods: number; ink: number; other: number; bombs: number; topEggs: string | null }
  /** A sink run (1.9): ships sunk on purpose. `kept` is what the host has left after giving money back. */
  | { kind: "sink"; endedAt: number; minutes: number | null; ships: string[]; pirates: number; price: number; kept: number; startedAt: number };

const DAY = 86_400_000;

const LISTED = 200;
/** The list as it's kept, newest first. The oldest pillages and kraken runs go: the full history has every one of them. Sink runs
 *  and hunts stay, because this list is the only place that has a sink run, or a hunt that wasn't Atlantis. */
export function trimmed(entries: HistoryEntry[]): HistoryEntry[] {
  let n = 0;
  return entries.filter((e) => e.kind === "sink" || e.kind === "hunt" || ++n <= LISTED);
}

export function weekStats(entries: HistoryEntry[], now: number) {
  const week = entries.filter((e) => now - e.endedAt < 7 * DAY);
  const pillages = week.filter((e) => e.kind === "pillage") as Extract<HistoryEntry, { kind: "pillage" }>[];
  const hunts = week.filter((e) => e.kind === "hunt") as Extract<HistoryEntry, { kind: "hunt" }>[];
  const lengths = [...pillages, ...hunts].map((e) => e.minutes).filter((m): m is number => m !== null);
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
  const rows = [["Type", "Ended", "Minutes", "Battles", "Won", "Plunder / treasure", "Greedies", "Top greedier", "Segments", "Greedy / gunner pay", "Kraken entries", "Eggs", "Pods", "Ink", "Other", "Ships sunk"].join("\t")];
  for (const e of entries) {
    const when = new Date(e.endedAt).toISOString().slice(0, 16).replace("T", " ");
    rows.push(e.kind === "pillage"
      ? ["Pillage", when, e.minutes ?? "", e.battles, e.won, e.plunder, e.greedies, e.top ?? "", "", e.paid].join("\t")
      : e.kind === "hunt" ? ["Hunt", when, e.minutes ?? "", "", "", e.treasure, "", "", e.segments, e.gunnerPay].join("\t")
      : e.kind === "sink" ? ["Sink run", when, e.minutes ?? "", "", "", e.kept, "", "", "", "", "", "", "", "", "", e.ships.length].join("\t")
      : ["Kraken", when, e.minutes ?? "", "", "", "", "", "", "", "", e.entries, e.eggs, e.pods, e.ink, e.other].join("\t"));
  }
  return rows.join("\n");
}
