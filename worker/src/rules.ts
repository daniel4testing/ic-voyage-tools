// The "I agree to the rules" button in the Barnacle Discord server's #rules channel.
//
// The bot posts one message with a button (from the admin page). Pressing it sends the Worker an
// interaction over HTTP, like the /block command, so no always-on bot is needed: the Worker checks
// the signature, gives the presser the Barnacle User role and answers only them (an "ephemeral"
// message) with a pointer to #get-started. Nothing is stored.

import { EPHEMERAL, ResponseType, type Interaction, type InteractionResponse } from "./discord";

export interface RulesEnv {
  DISCORD_BOT_TOKEN: string;
  /** The Barnacle Discord server (also used for "Join the Barnacle server" at sign-in). */
  BARNACLE_GUILD_ID?: string;
  /** The role that unlocks the server's channels ("Barnacle User"). */
  BARNACLE_MEMBER_ROLE_ID?: string;
  /** Where the button message is posted (#rules). */
  BARNACLE_RULES_CHANNEL_ID?: string;
  /** Linked in the welcome answer (#get-started). Optional. */
  BARNACLE_GET_STARTED_CHANNEL_ID?: string;
}

/** The button's id. Discord sends it back when someone presses the button. */
export const AGREE_BUTTON_ID = "barnacle-rules-agree";
export const AGREE_BUTTON_LABEL = "I agree to the rules";

export const DEFAULT_RULES_TEXT =
  "**Welcome to the Barnacle server!**\nPlease read the rules above. When you're ready, press the button below to agree and see the rest of the server.";

/** Discord expects an answer within 3 seconds; giving the role must fit inside that. */
const DISCORD_TIMEOUT_MS = 2500;

const ephemeral = (content: string): InteractionResponse => ({
  type: ResponseType.CHANNEL_MESSAGE,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] } },
});

const isId = (s: string | undefined): s is string => !!s && /^\d{15,22}$/.test(s);

const ADMIN_HINT = "Please tell a moderator, so they can fix it and give you access.";

const startWith = (env: RulesEnv) =>
  isId(env.BARNACLE_GET_STARTED_CHANNEL_ID) ? ` Start with <#${env.BARNACLE_GET_STARTED_CHANNEL_ID}>.` : "";

/** What the presser sees after giving the role worked. */
export const welcomeText = (env: RulesEnv) =>
  `Welcome aboard! Thanks for agreeing to the rules. You can now see the whole server.${startWith(env)}`;

/**
 * Someone pressed "I agree to the rules": give them the Barnacle User role and answer only them.
 * The signature was already checked by the caller.
 */
export async function handleAgreeButton(interaction: Interaction, env: RulesEnv): Promise<InteractionResponse> {
  const roleId = env.BARNACLE_MEMBER_ROLE_ID;
  const guildId = env.BARNACLE_GUILD_ID;
  if (!isId(roleId) || !isId(guildId)) {
    console.warn("Rules button pressed, but BARNACLE_MEMBER_ROLE_ID or BARNACLE_GUILD_ID isn't set on the Worker.");
    return ephemeral(`This button isn't set up yet, so I couldn't give you access. ${ADMIN_HINT}`);
  }
  // Only in the Barnacle server: a copy of the message elsewhere does nothing
  if (interaction.guild_id !== guildId || !interaction.member?.user) {
    return ephemeral("This button only works in the Barnacle Discord server.");
  }
  if ((interaction.member.roles ?? []).includes(roleId)) {
    return ephemeral(`You've already agreed to the rules, so you can see the whole server.${startWith(env)}`);
  }

  const userId = interaction.member.user.id;
  let res: Response;
  try {
    res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${userId}/roles/${roleId}`, {
      method: "PUT",
      headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "X-Audit-Log-Reason": "Agreed to the rules in #rules" },
      signal: AbortSignal.timeout(DISCORD_TIMEOUT_MS),
    });
  } catch {
    return ephemeral("Discord didn't answer in time, so you didn't get access yet. Please press the button again in a moment.");
  }
  if (res.ok) return ephemeral(welcomeText(env));

  const err = (await res.json().catch(() => ({}))) as { code?: number };
  // Only the status and Discord's code are logged, never who pressed
  console.warn(`Rules button: giving the role failed (Discord ${res.status}${err.code ? `, code ${err.code}` : ""})`);
  if (res.status === 403 || err.code === 50013) {
    return ephemeral(
      "I couldn't give you access: the Barnacle bot needs the **Manage Roles** permission, and its role must be above **Barnacle User** in the server's role list. " + ADMIN_HINT,
    );
  }
  if (err.code === 10011) return ephemeral(`I couldn't give you access: the Barnacle User role wasn't found. ${ADMIN_HINT}`);
  return ephemeral("Something went wrong, so you didn't get access yet. Please press the button again in a moment.");
}

/** The message with the button, as Discord expects it. */
export function rulesMessage(text: string) {
  return {
    content: text,
    allowed_mentions: { parse: [] }, // the text never pings anyone, even with @everyone in it
    components: [
      {
        type: 1, // a row
        components: [{ type: 2, style: 3, label: AGREE_BUTTON_LABEL, custom_id: AGREE_BUTTON_ID }], // a green button
      },
    ],
  };
}

export type PostResult = { ok: true } | { ok: false; message: string };

/** Posts the message with the button in #rules, as the bot (from the admin page). */
export async function postRulesMessage(env: RulesEnv, text: string): Promise<PostResult> {
  const channel = env.BARNACLE_RULES_CHANNEL_ID;
  if (!isId(channel)) return { ok: false, message: "Set BARNACLE_RULES_CHANNEL_ID on the Worker first (the #rules channel's ID)." };
  if (!isId(env.BARNACLE_MEMBER_ROLE_ID)) return { ok: false, message: "Set BARNACLE_MEMBER_ROLE_ID on the Worker first (the Barnacle User role's ID), or the button won't work." };
  const content = text.trim().slice(0, 1900) || DEFAULT_RULES_TEXT;
  const res = await fetch(`https://discord.com/api/v10/channels/${channel}/messages`, {
    method: "POST",
    headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(rulesMessage(content)),
  }).catch(() => null);
  if (!res) return { ok: false, message: "Discord couldn't be reached. Try again." };
  if (res.ok) return { ok: true };
  const err = (await res.json().catch(() => ({}))) as { code?: number };
  console.warn(`Posting the rules message failed (Discord ${res.status}${err.code ? `, code ${err.code}` : ""})`);
  if (res.status === 403) return { ok: false, message: "Discord said no: the bot needs to see #rules and send messages there (View Channel, Send Messages)." };
  if (res.status === 404) return { ok: false, message: "Discord didn't find that channel. Check BARNACLE_RULES_CHANNEL_ID." };
  return { ok: false, message: `Discord answered ${res.status}. Try again.` };
}
