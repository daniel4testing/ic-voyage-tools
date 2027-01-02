// The game client's own log (yohoho_<number>.log). It has no damage in it, but it does log each
// battle turn, which puzzle you're in, when you leave a ship, and which ship you boarded. Only the plain-text messages are
// used: the internal class names in it change from one game version to the next.

import { shipFromGameCode } from "./ships";

export type ClientEvent =
  | { kind: "skirmishStart"; time: string }
  | { kind: "turnStart"; time: string }
  | { kind: "turnEnd"; time: string }
  | { kind: "skirmishEnd"; time: string }
  | { kind: "puzzleStart"; game: string; players: string[]; time: string }
  | { kind: "puzzleEnd"; time: string }
  | { kind: "vesselChange"; from: number; to: number; time: string }
  // Once per boarding: "Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]"
  | { kind: "vesselObject"; name: string; id: number; crew: string; code: string; time: string };

/** The ship you're aboard, from the game log. `ship` is the Damage counter's type id. */
export interface LogVessel { id: number; name: string; ship: string }

// "2026/12/09 18:42:44:789 INFO hn.doLog: Skirmish did start."  (older lines have no "xx.doLog:")
const LINE = /^\d{4}\/\d{2}\/\d{2} (\d{2}:\d{2}:\d{2}):\d{3} [A-Z]+ (?:[A-Za-z]+\.doLog: )?(.*?)\r?$/;
const PIRATE = /^[A-Z][a-z]+(?:-(?:East|West))?$/;
const GAME = /^Entering game (?:[a-z]+\.)*([A-Za-z]+)Object:\d+\((.*)\):\d+\.$/;

export function parseClientLine(line: string): ClientEvent | null {
  const m = LINE.exec(line);
  if (!m) return null;
  const [, time, text] = m;
  if (text === "Skirmish did start.") return { kind: "skirmishStart", time };
  if (text === "Executing skirmish hands...") return { kind: "turnStart", time };
  if (text === "Hand execution finished.") return { kind: "turnEnd", time };
  if (text === "Skirmish did finish." || text === "Skirmish did shutdown.") return { kind: "skirmishEnd", time };
  let r = /^Vessel change \[ovid=(-?\d+), nvid=(-?\d+)\]$/.exec(text);
  if (r) return { kind: "vesselChange", from: Number(r[1]), to: Number(r[2]), time };
  // The crew name can hold commas ("- Virtute et Armis -" doesn't, but play safe): the id is first, the code last.
  r = /^Got vessel object \[vobj=(.+) \((\d+), (.*), ([A-Za-z0-9_]+)\)\]$/.exec(text);
  if (r) return { kind: "vesselObject", name: r[1], id: Number(r[2]), crew: r[3], code: r[4], time };
  r = GAME.exec(text);
  if (r) return { kind: "puzzleStart", game: r[1].toLowerCase(), players: r[2].split(", ").map((p) => p.trim()), time };
  // A puzzle's panel is swapped back for the ship or island view when the puzzle ends.
  if (/^Popped top of stack into view \[.*replaced=class com\.threerings\.(?:piracy\.puzzle|yohoho\.roister)\./.test(text)) {
    return { kind: "puzzleEnd", time };
  }
  return null;
}

/** The boats you go out in at a kraken lair: rowboat, harpoonboat, powderboat. */
const BOAT = /^[a-z]+boat(?:_|$)/;

export interface ClientState {
  inBattle: boolean;
  turn: number; // turns resolved in the current battle
  turnRunning: boolean;
  puzzle: string | null; // e.g. "navi", "gunnery", "sword" while you're in it
  aboardVessel: boolean | null; // null until the log says
  vesselId: number | null; // the vessel you're on (a kraken boat counts), from "Vessel change"
  boat?: boolean; // out in a kraken boat
  vessel: LogVessel | null; // the last real ship you boarded (kraken boats are skipped), until you leave it
}

export const emptyClientState = (): ClientState => ({ inBattle: false, turn: 0, turnRunning: false, puzzle: null, aboardVessel: null, vesselId: null, vessel: null });

export function nextClientState(s: ClientState, e: ClientEvent): ClientState {
  switch (e.kind) {
    case "skirmishStart": return { ...s, inBattle: true, turn: 0, turnRunning: false };
    case "turnStart": return { ...s, inBattle: true, turnRunning: true };
    case "turnEnd": return { ...s, turn: s.turn + 1, turnRunning: false };
    case "skirmishEnd": return { ...s, inBattle: false, turnRunning: false };
    case "puzzleStart": return { ...s, puzzle: e.game };
    case "puzzleEnd": return { ...s, puzzle: null };
    case "vesselChange":
      return { ...s, aboardVessel: e.to >= 0, vesselId: e.to >= 0 ? e.to : null, boat: undefined,
        ...(e.to < 0 ? { inBattle: false, turnRunning: false, vessel: null } : {}) };
    case "vesselObject": {
      // A kraken boat (or anything the Damage counter doesn't know) keeps the ship you came from.
      const ship = shipFromGameCode(e.code);
      return ship ? { ...s, vessel: { id: e.id, name: e.name, ship: ship.id } } : e.id === s.vesselId && BOAT.test(e.code) ? { ...s, boat: true } : s;
    }
  }
}

export function clientStateFromLines(lines: string[]): ClientState {
  let s = emptyClientState();
  for (const l of lines) {
    const e = parseClientLine(l);
    if (e) s = nextClientState(s, e);
  }
  return s;
}

/**
 * Whose client log is this? Duty puzzles (gunnery, sailing, navigation…) list only the pirate
 * playing them, so a one-name puzzle line names the log's owner. So does the boat you're put in at a
 * kraken lair, which carries your name. Returns the latest one found.
 */
export function ownerFromLines(lines: string[]): string | null {
  let owner: string | null = null;
  let vessel = -1;
  for (const l of lines) {
    const e = parseClientLine(l);
    if (e?.kind === "vesselChange") vessel = e.to;
    if (e?.kind === "vesselObject" && e.id === vessel && BOAT.test(e.code) && PIRATE.test(e.name)) owner = e.name;
    if (e?.kind === "puzzleStart" && e.players.length === 1 && PIRATE.test(e.players[0])) owner = e.players[0];
  }
  return owner;
}

/** "yohoho-o.log" is the session before this one: the game renames the old log when it starts, and never writes to it again. */
export const isPreviousLog = (path: string) => /(^|[\\/])yohoho-o\.log$/i.test(path);
