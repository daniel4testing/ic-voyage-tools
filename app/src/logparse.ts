// Turns chat log lines into the events the app cares about.
// Lines look like: "[15:17:04] Sickbilge has come aboard."
import type { Boxes } from "./run-details";

export type ChestKind = "atlantean" | "kraken" | "cursed" | "haunted" | "lavish";

/** Expeditions the chat log tells about. */
export type Expedition = "king" | "viking" | "yeti" | "wreck" | "buried" | "black" | "vampire";

export type LogEvent =
  | { kind: "applied"; pirate: string; time: string }
  | { kind: "boarded"; pirate: string; time: string }
  | { kind: "left"; pirate: string; time: string }
  | { kind: "planked"; pirate: string; by: string; time: string }
  | { kind: "pillageStart"; time: string }
  | { kind: "battleStart"; enemy: string; shipType: string; time: string; attacked?: boolean }
  | { kind: "melee"; enemy: string; grappler: string; time: string }
  | { kind: "greedy"; pirate: string; target: string; time: string }
  | { kind: "plundered"; amount: number; time: string }
  | { kind: "initialCut"; time: string; amount?: number }
  | { kind: "reclaimed"; time: string }
  | { kind: "disengaged"; time: string }
  | { kind: "sunk"; time: string }
  | { kind: "bootyDividing"; pirate: string; time: string }
  | { kind: "bootyDivided"; time: string }
  | { kind: "voyageChange"; voyage: string; time: string }
  | { kind: "paid"; pirate: string; amount: number; time: string }
  | { kind: "received"; pirate: string; amount: number; time: string } // somebody paid you (sink runs, 1.9)
  | { kind: "payFailed"; reason: string; time: string }
  | { kind: "unknownCommand"; text: string; time: string } // a typed command the game didn't understand (e.g. two typed into one line)
  | { kind: "goingAboard"; vessel: string; time: string }
  | { kind: "ferry"; time: string }
  | { kind: "jobAccepted"; crew: string; time: string }
  | { kind: "jobTaken"; pirate: string; crew: string; time: string }
  | { kind: "huntStart"; time: string; place?: string }
  | { kind: "treasure"; amount: number; time: string }
  | { kind: "peteStart"; time: string }
  | { kind: "peteEnd"; time: string }
  | { kind: "segmentEnd"; time: string; took?: Partial<Boxes> } // the Atlantis boxes the mercenaries took
  // Only for the saved run details (run-details.ts)
  | { kind: "divisionCut"; amount: number; time: string }
  | { kind: "chestsOpened"; opened: number; items: number; poe: number; aside: number; time: string }
  | { kind: "chestPoe"; from: ChestKind; amount: number; time: string }
  | { kind: "boxesAboard"; boxes: Partial<Boxes> | null; time: string } // null: another hunt's boxes
  // Only for the Barnacle Bugle (bugle.ts)
  | { kind: "expedition"; what: Expedition; king?: string; time: string }
  | { kind: "rumOut"; time: string }
  | { kind: "stationLeft"; pirate: string; station: string; time: string }
  | { kind: "tell"; pirate: string; text: string; time: string }
  | { kind: "chat"; channel: ChatChannel; pirate: string; text: string; time: string }
  | { kind: "session"; time: string };

/** The events that can raise a blocklist warning. */
export type WarningEvent = Extract<LogEvent, { kind: "applied" | "boarded" }>;

// One word, optionally -East/-West. Brigands, swabbies and mercenaries have spaces in their names.
const NAME = "([A-Z][a-z]+(?:-(?:East|West))?)";

/** Chat channels, as they're written in the chat log: "Name says, …", "Name flag officer chats, …" */
export const CHAT_CHANNELS = {
  say: "says",
  shout: "shouts",
  global: "global chats",
  trade: "trade chats",
  crew: "crew chats", // not seen in a real log yet
  officer: "officer chats",
  flag: "flag chats", // not seen in a real log yet
  flagofficer: "flag officer chats",
  flagbroadcast: "flag broadcasts",
  battle: "battle chats",
} as const;
export type ChatChannel = keyof typeof CHAT_CHANNELS;
/** Other wordings of a channel seen in real logs (9.18): "Name says from the shore, …" is local chat too. */
const CHANNEL_ALIASES: Record<string, ChatChannel> = { "says from the shore": "say" };
const CHANNEL_BY_TEXT: Record<string, ChatChannel> = {
  ...Object.fromEntries(Object.entries(CHAT_CHANNELS).map(([k, v]) => [v, k as ChatChannel])), ...CHANNEL_ALIASES };
const CHANNEL_RE = Object.keys(CHANNEL_BY_TEXT).sort((a, b) => b.length - a.length).join("|");
const LINE = /^\[(\d{2}:\d{2}:\d{2})\] (.*)$/;

const number = (s: string) => Number(s.replace(/,/g, ""));
/** "2 Sunken box", "3 sunken boxes and 1 ancient locker": how many of each Atlantis box, or null if there are none. */
function atlantisBoxes(text: string): Partial<Boxes> | null {
  const out: Partial<Boxes> = {};
  for (const [, n, kind] of text.matchAll(/\b([\d,]+) (sunken|ancient|antediluvian) (?:box|locker|chest)/gi)) {
    const k = kind.toLowerCase() as keyof Boxes;
    out[k] = (out[k] ?? 0) + number(n);
  }
  return Object.keys(out).length ? out : null;
}

type Rule = [RegExp, (m: RegExpExecArray, time: string) => LogEvent];

const rules: Rule[] = [
  [new RegExp(`^${NAME} has come aboard\\.$`), (m, time) => ({ kind: "boarded", pirate: m[1], time })],
  [new RegExp(`^${NAME} has left the vessel\\.$`), (m, time) => ({ kind: "left", pirate: m[1], time })],
  [new RegExp(`^${NAME} has applied for the posted job\\.$`), (m, time) => ({ kind: "applied", pirate: m[1], time })],
  [new RegExp(`^${NAME} has taken a job with '(.+)'\\.$`), (m, time) => ({ kind: "jobTaken", pirate: m[1], crew: m[2], time })],
  [new RegExp(`^${NAME} forced ${NAME} to walk the plank\\.$`), (m, time) => ({ kind: "planked", by: m[1], pirate: m[2], time })],

  // The four greedy strikes.
  [new RegExp(`^${NAME} swings a devious blow against (.+), jarring some treasure loose!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} executes a masterful strike against (.+), who drops some treasure in surprise!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} delivers an overwhelming barrage against (.+), causing some treasure to fall from their grip!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],
  [new RegExp(`^${NAME} performs a powerful attack against (.+), and steals some loot in the process!$`), (m, time) => ({ kind: "greedy", pirate: m[1], target: m[2], time })],

  [/^This vessel is now Pillaging\b/, (_m, time) => ({ kind: "pillageStart", time })],
  // Sea monster hunts are "Exploring the …" voyages.
  [/^This vessel is now Exploring\b(?: (.+)\.$)?/, (m, time) => ({ kind: "huntStart", time, ...(m[1] ? { place: m[1] } : {}) })],
  // Any other voyage ("This vessel is now Evading."): a hunt in progress is over.
  [/^This vessel is now ([A-Z][A-Za-z ,'-]{1,60})\.$/, (m, time) => ({ kind: "voyageChange", voyage: m[1], time })],
  [/^Ye received ([\d,]+) pieces of eight from treasure recently hauled aboard!$/, (m, time) => ({ kind: "treasure", amount: Number(m[1].replace(/,/g, "")), time })],
  // Purser Pete (the game's check) pauses the break for ~16 s.
  [/^The purser is checking a manifest\. Stand by\.$/, (_m, time) => ({ kind: "peteStart", time })],
  [/^Manifest checked\.$/, (_m, time) => ({ kind: "peteEnd", time })],
  // Also written at a segment end, when the ship has mercenaries (and a segment with no treasure has
  // no "Ye received" line).
  [/^The mercenaries have taken (.+) as their share last round\.$/, (m, time) => { const took = atlantisBoxes(m[1]); return { kind: "segmentEnd", time, ...(took ? { took } : {}) }; }],
  [/^Yer mercenaries contributed [\d,]+ PoE towards restocking\.$/, (_m, time) => ({ kind: "segmentEnd", time })],
  // "Gravykeel abandoned a Gunning station." Logged for everyone aboard, including pirates who were
  // aboard before you (who never get a "has come aboard" line).
  [new RegExp(`^${NAME} abandoned a ([A-Za-z ]+) station\\.$`), (m, time) => ({ kind: "stationLeft", pirate: m[1], station: m[2], time })],
  [new RegExp(`^${NAME} tells ye, "(.*)"$`), (m, time) => ({ kind: "tell", pirate: m[1], text: m[2], time })],
  // Public chat channels (only read for forwarding to Discord, if the officer turns that on)
  [new RegExp(`^${NAME} (${CHANNEL_RE}), "(.*)"$`), (m, time) => ({ kind: "chat", channel: CHANNEL_BY_TEXT[m[2]], pirate: m[1], text: m[3], time })],
  [/^You (have been intercepted by|intercepted) the (.+?) '(.+)'!$/, (m, time) => ({ kind: "battleStart", shipType: m[2], enemy: m[3], time, attacked: m[1] !== "intercepted" })],
  [/^(.+) has grappled (.+)\. A melee breaks out between the crews!$/, (m, time) => ({ kind: "melee", grappler: m[1], enemy: m[2], time })],
  [/^The victors plundered ([\d,]+) pieces of eight.* from the defeated vessel\.$/, (m, time) => ({ kind: "plundered", amount: Number(m[1].replace(/,/g, "")), time })],
  [/^Ye received ([\d,]+) pieces of eight as your initial cut of the booty!$/, (m, time) => ({ kind: "initialCut", time, amount: number(m[1]) })],
  [/^(?:You|Ye) received ([\d,]+) pieces of eight as your cut of the booty!$/, (m, time) => ({ kind: "divisionCut", amount: number(m[1]), time })],
  [/^The crew opens ([\d,]+) chests? and finds ([\d,]+) items? and ([\d,]+) pieces of eight\.\s+(No|[\d,]+) chests? (?:is|are) set aside for the vessel owner\.$/, (m, time) =>
    ({ kind: "chestsOpened", opened: number(m[1]), items: number(m[2]), poe: number(m[3]), aside: m[4] === "No" ? 0 : number(m[4]), time })],
  [/^Ye received ([\d,]+) pieces of eight from (Atlantean|kraken|cursed|haunted|lavish) (?:chests|lockers)!$/i, (m, time) => ({ kind: "chestPoe", amount: number(m[1]), from: m[2].toLowerCase() as ChestKind, time })],
  // Won from a citadel (Atlantis); the other hunts have the same line with their own boxes
  [/^Ye have taken aboard (.+)!$/, (m, time) => ({ kind: "boxesAboard", boxes: atlantisBoxes(m[1]), time })],
  [/^The victors reclaim .+ that had been stolen during the fight\.$/, (_m, time) => ({ kind: "reclaimed", time })],
  [/^.+ disengaged from the battle\.$/, (_m, time) => ({ kind: "disengaged", time })],
  // Expeditions, by the lines seen in real logs. A shipwreck or a treasure has a line when it starts and one when it's empty
  [/^Sacre bleu! .*royalty! (.+) approaches!$/, (m, time) => ({ kind: "expedition", what: "king", king: m[1], time })],
  [/^Ye've helped defend against the vicious vikings\.$/, (_m, time) => ({ kind: "expedition", what: "viking", time })],
  [/^The yeti places a gift in yer booty\b/, (_m, time) => ({ kind: "expedition", what: "yeti", time })],
  [/^(?:The split belly of a long lost ship spills its treasure|Amongst the shattered timbers and corroded cannons,|A solemn salute to the lost vessel ye've plundered,|There's nothin' left to this wreck but wreckage\.)/, (_m, time) => ({ kind: "expedition", what: "wreck", time })],
  [/^(?:Last one to the treasure be a balmy bilge rat!|Thar be nothin' left here but sand!)/, (_m, time) => ({ kind: "expedition", what: "buried", time })],
  [/^Dark clouds gather as ye bear down upon yer hapless victims,/, (_m, time) => ({ kind: "expedition", what: "black", time })],
  [/^Avast! Yer blood runs cold beneath a gathering gloom/, (_m, time) => ({ kind: "expedition", what: "vampire", time })],
  [/^(?:There be no rum left on this vessel!|Oh no! The ship is out of rum!)/, (_m, time) => ({ kind: "rumOut", time })],
  [/^The ship has been sunk!$/, (_m, time) => ({ kind: "sunk", time })],
  [new RegExp(`^${NAME} is dividing the booty\\b`), (m, time) => ({ kind: "bootyDividing", pirate: m[1], time })],
  [/^The booty has been divided!$/, (_m, time) => ({ kind: "bootyDivided", time })],

  [new RegExp(`^Success: ([\\d,]+) pieces of eight sent to ${NAME}\\.$`), (m, time) => ({ kind: "paid", amount: Number(m[1].replace(/,/g, "")), pirate: m[2], time })],
  [new RegExp(`^Ye have received ([\\d,]+) pieces of eight from ${NAME}\\.$`), (m, time) => ({ kind: "received", amount: number(m[1]), pirate: m[2], time })],
  [/^Unable to pay: (.+)$/, (m, time) => ({ kind: "payFailed", reason: m[1], time })],
  [/^Unknown command '(.{1,200})'\.$/, (m, time) => ({ kind: "unknownCommand", text: m[1], time })],
  [/^Going aboard the (.+)\.\.\.$/, (m, time) => ({ kind: "goingAboard", vessel: m[1], time })],
  [/^Ye hop on the ferry and are whisked away to /, (_m, time) => ({ kind: "ferry", time })],
  [/^Ye accepted the offer to job with '(.+)'\.$/, (m, time) => ({ kind: "jobAccepted", crew: m[1], time })],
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

export interface Aboard {
  vessel: string | null; // the ship's name, once known
  crew: string | null; // set when jobbing ("Ye accepted the offer to job with 'Crew'"), before the name is known
}

export const NOT_ABOARD: Aboard = { vessel: null, crew: null };

/**
 * Updates where you are from one log event. "Going aboard the X..." puts you aboard X. Taking a job
 * puts you aboard a ship whose name isn't logged; it's learned at the first grapple, where the
 * ship that isn't the enemy is ours. A new log-in or a ferry means you're not aboard (the game
 * doesn't log you leaving a ship).
 */
export function nextAboard(state: Aboard, e: LogEvent, enemy: string | null): Aboard {
  switch (e.kind) {
    case "goingAboard":
      return { vessel: e.vessel, crew: null };
    case "jobAccepted":
      return { vessel: null, crew: e.crew };
    case "session":
    case "ferry":
      return NOT_ABOARD;
    case "melee": {
      if (state.vessel || !enemy) return state;
      const ours = e.enemy.toLowerCase() === enemy.toLowerCase() ? e.grappler
        : e.grappler.toLowerCase() === enemy.toLowerCase() ? e.enemy : null;
      return ours ? { ...state, vessel: ours } : state;
    }
    default:
      return state;
  }
}

/** Where you are, judging from a stretch of log lines (used on start-up and when switching pirates). */
export function aboardFromLines(lines: string[], start: Aboard = NOT_ABOARD): Aboard {
  let state = start;
  let enemy: string | null = null;
  for (const line of lines) {
    const e = parseLine(line);
    if (!e) continue;
    if (e.kind === "battleStart") enemy = e.enemy;
    state = nextAboard(state, e, enemy);
  }
  return state;
}

/** Which vessel you're aboard (name only); see aboardFromLines. */
export function vesselFromLines(lines: string[], start: string | null = null): string | null {
  return aboardFromLines(lines, { vessel: start, crew: null }).vessel;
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
