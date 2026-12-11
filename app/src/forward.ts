// Forwarding chat to Discord DMs (opt-in): which lines go, and how they look. Nothing here is
// stored; lines go to the officer's own DMs via the Worker, which doesn't keep them.
import type { LogEvent } from "./logparse";

export interface ForwardSettings {
  consent: number | null; // when the officer agreed to the privacy note (nothing is sent without it)
  what: "off" | "tells" | "alerts"; // tells; or tells plus alerts (job applications, attacks, blocklist)
  trade: boolean;
  global: boolean;
  words: string[]; // chat in any channel mentioning these is sent too
  whenIdle: boolean; // after 3 minutes without keyboard or mouse
  whenPuzzle: boolean; // while in a puzzle (needs the game's own log)
}

export const DEFAULT_FORWARD: ForwardSettings = { consent: null, what: "off", trade: false, global: false, words: [], whenIdle: true, whenPuzzle: false };
export const IDLE_SECONDS = 180;

/** Is anything turned on? */
export const forwardingOn = (s: ForwardSettings) => s.what !== "off" || s.trade || s.global || s.words.length > 0;

/** "smh, jobbing , Pengybr" → ["smh", "jobbing", "pengybr"] (at most 20 words, 2+ characters each) */
export function parseWords(text: string): string[] {
  return [...new Set(text.split(/[,;\n]/).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2))].slice(0, 20);
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word, case-insensitive match ("smh" matches "SMH tonight?" but not "smhs"). */
export function mentions(text: string, words: string[]): boolean {
  return words.some((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}($|[^\\p{L}\\p{N}])`, "iu").test(text));
}

const CHANNEL_ICON = { global: "🌐", trade: "🛒", officer: "⚓", battle: "⚔️" } as const;

/**
 * The Discord line for a chat log event, or null if it isn't forwarded. Your own lines never are.
 * (Blocklist warnings are added separately, from the app's warnings.)
 */
export function forwardLine(e: LogEvent, s: ForwardSettings, self: string | null): string | null {
  const me = (p: string) => !!self && p.toLowerCase() === self.toLowerCase();
  switch (e.kind) {
    case "tell":
      return s.what !== "off" ? `💬 **${e.pirate}** tells ye: ${e.text}` : null;
    case "applied":
      return s.what === "alerts" ? `📝 **${e.pirate}** applied for the posted job` : null;
    case "battleStart":
      return s.what === "alerts" && e.attacked ? `⚔️ Your ship was attacked by the ${e.shipType} *${e.enemy}*` : null;
    case "chat": {
      if (me(e.pirate)) return null;
      const ticked = (e.channel === "trade" && s.trade) || (e.channel === "global" && s.global);
      if (!ticked && !mentions(e.text, s.words)) return null;
      return `${CHANNEL_ICON[e.channel]} [${e.channel}] **${e.pirate}**: ${e.text}`;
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
