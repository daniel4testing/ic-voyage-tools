// Turns chat log lines into the events the app cares about.
// Lines look like: "[15:17:04] Sicksf has come aboard."

export type LogEvent =
  | { kind: "applied"; pirate: string; time: string }
  | { kind: "boarded"; pirate: string; time: string }
  | { kind: "left"; pirate: string; time: string }
  | { kind: "planked"; pirate: string; by: string; time: string }
  | { kind: "pillageStart"; time: string }
  | { kind: "battleStart"; enemy: string; shipType: string; time: string }
  | { kind: "melee"; enemy: string; time: string }
  | { kind: "greedy"; pirate: string; target: string; time: string }
  | { kind: "plundered"; amount: number; time: string }
  | { kind: "initialCut"; time: string }
  | { kind: "reclaimed"; time: string }
  | { kind: "disengaged"; time: string }
  | { kind: "sunk"; time: string }
  | { kind: "bootyDivided"; time: string }
  | { kind: "paid"; pirate: string; amount: number; time: string }
  | { kind: "payFailed"; reason: string; time: string }
  | { kind: "goingAboard"; vessel: string; time: string }
  | { kind: "ferry"; time: string }
  | { kind: "session"; time: string };

/** The events that can raise a blocklist warning. */
export type WarningEvent = Extract<LogEvent, { kind: "applied" | "boarded" }>;

// One word, optionally -East/-West. Brigands, swabbies and mercenaries have spaces in their names.
const NAME = "([A-Z][a-z]+(?:-(?:East|West))?)";
const LINE = /^\[(\d{2}:\d{2}:\d{2})\] (.*)$/;

type Rule = [RegExp, (m: RegExpExecArray, time: string) => LogEvent];

const rules: Rule[] = [
  [new RegExp(`^${NAME} has come aboard\\.$`), (m, time) => ({ kind: "boarded", pirate: m[1], time })],
  [new RegExp(`^${NAME} has left the vessel\\.$`), (m, time) => ({ kind: "left", pirate: m[1], time })],
  [new RegExp(`^${NAME} has applied for the posted job\\.$`), (m, time) => ({ kind: "applied", pirate: m[1], time })],
  [new RegExp(`^${NAME} forced ${NAME} to walk the plank\\.$`), (m, time) => ({ kind: "planked", by: m[1], pirate: m[2], time })],

  // The four greedy strikes.
  [new RegExp(`^${NAME} swings a devious blow against (.+), jarring some treasure loose!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} executes a masterful strike against (.+), who drops some treasure in surprise!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} delivers an overwhelming barrage against (.+), causing some treasure to fall from their grip!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} performs a powerful attack against (.+), and steals some loot in the process!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],

  [/^This vessel is now Pillaging\b/, (_m, time) => ({ kind: "pillageStart", time })],
  [/^You (?:have been intercepted by|intercepted) the (.+?) '(.+)'!$/, (m, time) => ({ kind: "battleStart", shipType: m[1], enemy: m[2], time })],
  [/^.+ has grappled (.+)\. A melee breaks out between the crews!$/, (m, time) => ({ kind: "melee", enemy: m[1], time })],
  [/^The victors plundered ([\d,]+) pieces of eight.* from the defeated vessel\.$/, (m, time) => ({ kind: "plundered", amount: Number(m[1].replace(/,/g, "")), time })],
  [/^Ye received [\d,]+ pieces of eight as your initial cut of the booty!$/, (_m, time) => ({ kind: "initialCut", time })],
  [/^The victors reclaim .+ that had been stolen during the fight\.$/, (_m, time) => ({ kind: "reclaimed", time })],
  [/^.+ disengaged from the battle\.$/, (_m, time) => ({ kind: "disengaged", time })],
  [/^The ship has been sunk!$/, (_m, time) => ({ kind: "sunk", time })],
  [/^The booty has been divided!$/, (_m, time) => ({ kind: "bootyDivided", time })],

  [new RegExp(`^Success: ([\\d,]+) pieces of eight sent to ${NAME}\\.$`), (m, time) => ({ kind: "paid", amount: Number(m[1].replace(/,/g, "")), pirate: m[2], time })],
  [/^Unable to pay: (.+)$/, (m, time) => ({ kind: "payFailed", reason: m[1], time })],
  [/^Going aboard the (.+)\.\.\.$/, (m, time) => ({ kind: "goingAboard", vessel: m[1], time })],
  [/^Ye hop on the ferry and are whisked away to /, (_m, time) => ({ kind: "ferry", time })],
];

export function parseLine(line: string): LogEvent | null {
  const clean = line.replace(/\r$/, "");
  // Each time you log in, the log starts a new section: "====== 2026/12/09 ======".
  if (/^={4,} \d{4}\/\d{1,2}\/\d{1,2} ={4,}$/.test(clean)) return { kind: "session", time: "" };
  const m = LINE.exec(clean);
  if (!m) return null;
  const [, time, text] = m;
  for (const [re, build] of rules) {
    const r = re.exec(text);
    if (r) return build(r, time);
  }
  return null;
}

/** "Puzzle Pirates - Pengybr on the Emerald ocean" → { pirate, ocean } */
export function parseClientTitle(title: string): { pirate: string; ocean: string } | null {
  const m = /^Puzzle Pirates - ([A-Z][a-z]+(?:-(?:East|West))?) on the ([A-Z][a-z]+) ocean$/.exec(title.trim());
  return m ? { pirate: m[1], ocean: m[2] } : null;
}

/**
 * Which vessel you're aboard, judging from the log: "Going aboard the X..." puts you aboard X;
 * a new log-in section or a ferry means you're not aboard (the game doesn't log you leaving a ship).
 */
export function vesselFromLines(lines: string[], start: string | null = null): string | null {
  let vessel = start;
  for (const line of lines) {
    const e = parseLine(line);
    if (!e) continue;
    if (e.kind === "goingAboard") vessel = e.vessel;
    else if (e.kind === "session" || e.kind === "ferry") vessel = null;
  }
  return vessel;
}

/**
 * The enemy of a battle that's still going, judging from the log: the last battle start counts
 * unless the booty was divided, you logged in again or took a ferry after it.
 */
export function enemyFromLines(lines: string[]): string | null {
  let enemy: string | null = null;
  for (const line of lines) {
    const e = parseLine(line);
    if (!e) continue;
    if (e.kind === "battleStart") enemy = e.enemy;
    else if (e.kind === "bootyDivided" || e.kind === "session" || e.kind === "ferry") enemy = null;
  }
  return enemy;
}
