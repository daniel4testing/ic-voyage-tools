// Turns chat log lines into the events the app cares about.
// Lines look like: "[15:17:04] Sicksf has come aboard."

export type LogEvent =
  | { kind: "applied"; pirate: string; time: string }
  | { kind: "boarded"; pirate: string; time: string }
  | { kind: "planked"; pirate: string; by: string; time: string };

/** The events that can raise a warning. */
export type WarningEvent = Extract<LogEvent, { kind: "applied" | "boarded" }>;

// One word, optionally -East/-West. Brigands, swabbies and mercenaries have spaces in their names.
const NAME = "([A-Z][a-z]+(?:-(?:East|West))?)";
const LINE = /^\[(\d{2}:\d{2}:\d{2})\] (.*)$/;
const APPLIED = new RegExp(`^${NAME} has applied for the posted job\\.$`);
const BOARDED = new RegExp(`^${NAME} has come aboard\\.$`);
const PLANKED = new RegExp(`^${NAME} forced ${NAME} to walk the plank\\.$`);

export function parseLine(line: string): LogEvent | null {
  const m = LINE.exec(line.replace(/\r$/, ""));
  if (!m) return null;
  const [, time, text] = m;
  let e = APPLIED.exec(text);
  if (e) return { kind: "applied", pirate: e[1], time };
  e = BOARDED.exec(text);
  if (e) return { kind: "boarded", pirate: e[1], time };
  e = PLANKED.exec(text);
  if (e) return { kind: "planked", by: e[1], pirate: e[2], time };
  return null;
}

/** "Puzzle Pirates - Pengybr on the Emerald ocean" → { pirate, ocean } */
export function parseClientTitle(title: string): { pirate: string; ocean: string } | null {
  const m = /^Puzzle Pirates - ([A-Z][a-z]+(?:-(?:East|West))?) on the ([A-Z][a-z]+) ocean$/.exec(title.trim());
  return m ? { pirate: m[1], ocean: m[2] } : null;
}
