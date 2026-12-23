// The game's mute list (1.8): which pirates to add to a blocklist, and typing /mute for each one on a new PC.
// The panel is in mutepanel.ts; reading the list and its file is done by the native side (src-tauri/src/mutelist.rs).
import { has, type ListEntry } from "./lists";

/** One ocean's mute list. `account` only when two game accounts on this PC have one for the same ocean. */
export interface MuteList { ocean: string; pirates: string[]; account?: string }

/** The pirates that aren't on a blocklist yet. Those already there keep their own reason and end date. */
export const notListed = (pirates: string[], ocean: string, entries: ListEntry[]) => pirates.filter((p) => !has(entries, p, ocean));

/** "about 5 minutes" for muting this many. */
export function muteTime(n: number): string {
  const min = Math.ceil((n * (MUTE_EVERY_MS + 500)) / 60_000);
  return min <= 1 ? "about a minute" : `about ${min} minutes`;
}

/** The wait after each /mute: long enough to see the game's answer, and to notice the player typing or clicking. */
export const MUTE_EVERY_MS = 2_500;
/** Nobody at the keyboard or mouse for this long: it waits for them (the game's rules: no unattended use). */
export const MUTE_AWAY_MS = 5 * 60_000;
const QUIET_SECONDS = 2;
/** Windows counts Barnacle's own typing as someone using the keyboard, in whole seconds: input this close to it is its own. */
const OWN_INPUT_MS = 1_200;

export interface MuteHost {
  /** Types /mute into the game. Rejects with "not_in_front" when another program is in front. */
  type(pirate: string): Promise<unknown>;
  idleSeconds(): Promise<number>;
  inPuzzle(): boolean;
  /** Why it can't go on at all (another pirate or ocean is being played), or null. */
  blocked(): string | null;
  stopped(): boolean;
  /** Whether the game has said it couldn't read a /mute since the last time this was asked. */
  garbled(): boolean;
  done(pirate: string): void;
  /** Why it's waiting, or null while it's typing. */
  waiting(why: string | null): void;
  sleep(ms: number): Promise<void>;
  now(): number;
}

/**
 * Types /mute for each pirate, one at a time. It waits while another program is in front, during a puzzle, while the
 * player is typing or clicking, and when nobody has touched the PC for 5 minutes. Returns why it ended early, or null.
 */
export async function muteAll(pirates: string[], host: MuteHost): Promise<string | null> {
  let person = host.now(); // the last sign of the player (they've just clicked)
  let typedAt = -Infinity;
  const look = async () => {
    const idle = await host.idleSeconds();
    const input = host.now() - idle * 1000;
    if (input > typedAt + OWN_INPUT_MS) person = Math.max(person, input);
    return idle;
  };
  const stop = () => (host.stopped() ? "Stopped." : host.blocked());

  for (const pirate of pirates) {
    for (let tries = 1; ; ) {
      const why = stop();
      if (why) return why;
      const idle = await look();
      if (host.inPuzzle()) { host.waiting("Waiting for your puzzle to finish."); await host.sleep(500); continue; }
      if (host.now() - person > MUTE_AWAY_MS) { host.waiting("Paused: are you there? Move the mouse to carry on."); await host.sleep(500); continue; }
      if (idle < QUIET_SECONDS) { host.waiting("Waiting for you to stop typing or clicking."); await host.sleep(500); continue; }
      host.garbled(); // forget any earlier one
      try {
        await host.type(pirate);
      } catch (e) {
        if (!/not_in_front/.test(String(e))) return `Couldn't type: ${e instanceof Error ? e.message : String(e)}`;
        host.waiting("Paused: bring the game back to the front to carry on.");
        await host.sleep(500);
        continue;
      }
      host.waiting(null);
      typedAt = host.now();
      while (host.now() - typedAt < MUTE_EVERY_MS) { await host.sleep(500); await look(); }
      if (!host.garbled()) break;
      if (++tries > 2) return "Stopped: the game couldn't read the command twice (something else was being typed).";
    }
    host.done(pirate);
  }
  return null;
}
