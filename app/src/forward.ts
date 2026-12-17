// Forwarding chat to Discord DMs (opt-in): which lines go, and how they look. Nothing here is
// stored; lines go to the officer's own DMs via the Worker, which doesn't keep them.
import type { ChatChannel, LogEvent } from "./logparse";

export interface ForwardSettings {
  consent: number | null; // when the officer agreed to the privacy note (nothing is sent without it)
  consentVersion?: string | null; // the app version they agreed in: a new version asks again on the next new choice
  what: "off" | "tells" | "alerts"; // tells; or tells plus alerts (job applications, attacks, blocklist)
  channels: ChatChannel[]; // chat channels sent in full
  logoffWarning: boolean; // a DM shortly before the game's idle logoff
  words: string[]; // chat in any channel mentioning these is sent too
  whenIdle: boolean; // after 3 minutes without keyboard or mouse
  whenPuzzle: boolean; // while in a puzzle (needs the game's own log)
}

export const DEFAULT_FORWARD: ForwardSettings = { consent: null, what: "off", channels: [], words: [], whenIdle: true, whenPuzzle: false, logoffWarning: false };

/** The chip labels, in display order, and which are confirmed from real chat logs.
 *  No Crew or Flag chip (9.19): the game writes crew and flag chat to the log as "Name says, …", the same as
 *  local chat (checked in game, Dec 17), so they arrive with Local (says). */
export const CHANNEL_LABELS: { key: ChatChannel; label: string; busy?: boolean; unconfirmed?: boolean }[] = [
  { key: "officer", label: "Officer" },
  { key: "flagofficer", label: "Flag officer" },
  { key: "flagbroadcast", label: "Flag broadcasts" },
  { key: "battle", label: "Battle" },
  { key: "trade", label: "Trade" },
  { key: "shout", label: "Shouts" },
  { key: "global", label: "Global", busy: true },
  { key: "say", label: "Local (says)", busy: true },
];

/** Settings saved by 1.3: separate trade and global ticks become channels. */
export function migrateForward(s: ForwardSettings & { trade?: boolean; global?: boolean }): ForwardSettings {
  const { trade, global, ...rest } = s;
  const channels = new Set(rest.channels ?? []);
  if (trade) channels.add("trade");
  if (global) channels.add("global");
  return { ...DEFAULT_FORWARD, ...rest, channels: [...channels] };
}
export const IDLE_SECONDS = 180;
/** Puzzle Pirates logs you off after 15 minutes without using the game: warn at 12. */
export const LOGOFF_WARN_SECONDS = 12 * 60;

/** Does this change pick something new (a box ticked, a channel, a word, a kind of chat)? */
export function picksSomethingNew(before: ForwardSettings, after: ForwardSettings): boolean {
  return (after.what !== before.what && after.what !== "off")
    || after.channels.some((c) => !before.channels.includes(c))
    || after.words.some((w) => !before.words.includes(w))
    || (after.whenIdle && !before.whenIdle)
    || (after.whenPuzzle && !before.whenPuzzle)
    || (after.logoffWarning && !before.logoffWarning);
}

/** Is anything turned on? */
export const forwardingOn = (s: ForwardSettings) => s.what !== "off" || s.channels.length > 0 || s.words.length > 0 || s.logoffWarning;

/** "smh, jobbing , Pengybr" → ["smh", "jobbing", "pengybr"] (at most 20 words, 2+ characters each) */
export function parseWords(text: string): string[] {
  return [...new Set(text.split(/[,;\n]/).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2))].slice(0, 20);
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word, case-insensitive match ("smh" matches "SMH tonight?" but not "smhs"). */
export function mentions(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}($|[^\\p{L}\\p{N}])`, "iu").test(text));
}

const CHANNEL_ICON: Record<ChatChannel, string> = {
  say: "🗨️", shout: "📣", global: "🌐", trade: "🛒", crew: "👥", officer: "⚓", flag: "🏴", flagofficer: "🏴", flagbroadcast: "📢", battle: "⚔️",
};
const CHANNEL_NAME: Record<ChatChannel, string> = {
  say: "says", shout: "shout", global: "global", trade: "trade", crew: "crew", officer: "officer", flag: "flag", flagofficer: "flag officer", flagbroadcast: "flag broadcast", battle: "battle",
};

/**
 * The Discord line for a chat log event, or null if it isn't forwarded. Your own lines never are.
 * (Blocklist warnings are added separately, from the app's warnings.)
 */
/**
 * What another player typed, made safe for a Discord message: no bold, links or code from them, so a tell
 * can't pose as a link from our bot (security audit L2). The Worker also breaks up masked links.
 */
export const discordSafe = (text: string) => text.replace(/([\\`*_~|>\[\]])/g, "\\$1").replace(/@/g, "@\u200b");

export function forwardLine(e: LogEvent, s: ForwardSettings, self: string | null): string | null {
  const me = (p: string) => !!self && p.toLowerCase() === self.toLowerCase();
  switch (e.kind) {
    case "tell":
      return s.what !== "off" ? `💬 **${e.pirate}** tells ye: ${discordSafe(e.text)}` : null;
    case "applied":
      return s.what === "alerts" ? `📝 **${e.pirate}** applied for the posted job` : null;
    case "battleStart":
      return s.what === "alerts" && e.attacked ? `⚔️ Your ship was attacked by the ${e.shipType} *${e.enemy}*` : null;
    case "chat": {
      if (me(e.pirate)) return null;
      if (!s.channels.includes(e.channel) && !mentions(e.text, s.words)) return null;
      return `${CHANNEL_ICON[e.channel]} [${CHANNEL_NAME[e.channel]}] **${e.pirate}**: ${discordSafe(e.text)}`;
    }
    default:
      return null;
  }
}

/** One DM's worth of lines: up to `max`; a flood is cut short with "…and N more". */
export function takeBatch(queue: string[], max = 20): string[] {
  if (queue.length <= max) return queue.splice(0);
  const batch = queue.splice(0, max - 1);
  const more = queue.length;
  queue.length = 0;
  return [...batch, `…and ${more} more ${more === 1 ? "line" : "lines"} (too many to send at once)`];
}
