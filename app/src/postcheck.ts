// 1.7: "Posted" is only said once the game's chat log shows the line. Typing can get lost without Windows saying so
// (a game running as administrator, an antivirus), and the app used to say "Posted" anyway.

/** How long to wait for a typed line to show in the chat log. */
export const POST_CHECK_MS = 10_000;

const LINE = /^\[\d{2}:\d{2}:\d{2}\] ([A-Z][a-z]+(?:-(?:East|West))?) [a-z ]+, "(.*)"\r?$/;
/** Letters and digits only: capitals and spacing in the log don't matter. */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Is this chat log line `pirate` saying `text`? Any channel counts: the log writes several of them as "says". */
export function chatShows(line: string, pirate: string, text: string): boolean {
  const m = LINE.exec(line);
  return !!m && m[1].toLowerCase() === pirate.toLowerCase() && plain(m[2]) === plain(text);
}
