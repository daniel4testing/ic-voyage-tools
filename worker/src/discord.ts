// Minimal Discord interaction types and helpers. Discord sends slash commands to the
// Worker as HTTP POSTs ("interactions endpoint"), so no always-on bot process is needed.

export const InteractionType = { PING: 1, APPLICATION_COMMAND: 2, MESSAGE_COMPONENT: 3 } as const;
export const ResponseType = { PONG: 1, CHANNEL_MESSAGE: 4, UPDATE_MESSAGE: 7 } as const;
export const EPHEMERAL = 1 << 6;

export interface CommandOption {
  name: string;
  type: number;
  value?: string | number | boolean;
  options?: CommandOption[];
}

export interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null;
}

export interface Interaction {
  type: number;
  guild_id?: string;
  channel_id?: string;
  member?: { user: DiscordUser; nick?: string | null; roles?: string[] };
  user?: DiscordUser;
  /** Slash commands carry name and options; button presses carry custom_id. */
  data?: { name?: string; options?: CommandOption[]; custom_id?: string; component_type?: number; /** What was picked in a list. */ values?: string[] };
}

export interface InteractionResponse {
  type: number;
  data?: { content: string; flags?: number; allowed_mentions: { parse: string[] }; components?: unknown[] };
}

/** A message in the channel. Mentions are shown but never ping anyone. */
export function reply(content: string, opts: { ephemeral?: boolean } = {}): InteractionResponse {
  return {
    type: ResponseType.CHANNEL_MESSAGE,
    data: { content, flags: opts.ephemeral ? EPHEMERAL : undefined, allowed_mentions: { parse: [] } },
  };
}

/** Stops user text (reasons) from breaking formatting or posting masked links. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_~|>\[\]()#-])/g, "\\$1").replace(/@/g, "@\u200b");
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  return bytes;
}

/** How old a signed request from Discord can be, in seconds: a captured one can't be sent again later. */
export const MAX_REQUEST_AGE = 300;

/** Checks Discord's Ed25519 signature, and that it was signed just now. Discord rejects the endpoint if this is missing or wrong. */
export async function verifyDiscordRequest(
  body: string,
  signature: string | null,
  timestamp: string | null,
  publicKeyHex: string,
  now = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signature || !timestamp || !/^[0-9a-f]+$/i.test(signature)) return false;
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > MAX_REQUEST_AGE) return false;
  try {
    const key = await crypto.subtle.importKey("raw", hexToBytes(publicKeyHex), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify(
      "Ed25519",
      key,
      hexToBytes(signature),
      new TextEncoder().encode(timestamp + body),
    );
  } catch {
    return false;
  }
}
