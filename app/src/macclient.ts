// Which pirate is being played, on a Mac. Windows gives the game's window title ("Puzzle Pirates - Pengybr on the
// Emerald ocean"); a Mac keeps titles to itself unless an app may record the screen. The chat log tells as much: its
// name starts with the pirate and ocean, and the game writes to it as you play.

export interface MacLog { path: string; modified_ms: number }
export interface MacGame { open: boolean; in_front: boolean; started_ms: number | null; logs: MacLog[] }
export interface MacPirate { pirate: string; ocean: string; writtenAt: number }

/** "/Users/me/Documents/Pengybr_emerald_chat" → Pengybr, Emerald. */
export function pirateFromLog(path: string): { pirate: string; ocean: string } | null {
  const m = /^([a-z]+)(-east|-west)?_(cerulean|emerald|meridian|obsidian)_/i.exec(path.split("/").pop() ?? "");
  if (!m) return null;
  const name = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return { pirate: name(m[1]) + (m[2] ? `-${name(m[2].slice(1))}` : ""), ocean: name(m[3]) };
}

/** The pirates played since the game was opened, the one whose chat log was written last first. */
export function piratesPlaying(game: MacGame): MacPirate[] {
  if (!game.open) return [];
  const found: MacPirate[] = [];
  for (const log of [...game.logs].sort((a, b) => b.modified_ms - a.modified_ms)) {
    // Without the game log's start time, only the newest chat log can be trusted to be this session's
    if (game.started_ms !== null ? log.modified_ms < game.started_ms : found.length > 0) break;
    const who = pirateFromLog(log.path);
    if (who && !found.some((f) => f.pirate === who.pirate && f.ocean === who.ocean)) found.push({ ...who, writtenAt: log.modified_ms });
  }
  return found;
}

/** How much longer than another's a pirate's chat log must have been quiet to count as no longer played. */
const QUIET_MS = 60_000;

/** The one being played: the last one written about, but not flipping between two open games that are both busy. */
export function piratePlayed(playing: MacPirate[], followed: { pirate: string; ocean: string } | null): MacPirate | null {
  const newest = playing[0] ?? null;
  const now = followed && playing.find((p) => p.pirate === followed.pirate && p.ocean === followed.ocean);
  return now && newest.writtenAt - now.writtenAt < QUIET_MS ? now : newest;
}
