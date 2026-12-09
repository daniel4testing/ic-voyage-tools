import {
  addEntry, history, isActive, listActive, removeEntry, restoreEntry, updateReason,
  type Actor, type Db, type Entry,
} from "./blocklist";
import { escapeMarkdown, reply, type CommandOption, type Interaction, type InteractionResponse } from "./discord";
import { isOcean, normalizePirateName, type Ocean } from "./names";

export interface CommandConfig {
  guildId: string;
  blocklistChannelId: string;
}

const MAX_REASON = 200;
const MAX_DAYS = 365;
const LIST_LIMIT = 25;

const ts = (unix: number, style = "d") => `<t:${unix}:${style}>`;

function actorFrom(i: Interaction): Actor | null {
  const user = i.member?.user ?? i.user;
  if (!user) return null;
  return { id: user.id, name: i.member?.nick || user.global_name || user.username };
}

function optionsOf(sub: CommandOption): Record<string, string | number | boolean | undefined> {
  return Object.fromEntries((sub.options ?? []).map((o) => [o.name, o.value]));
}

function describe(e: Entry, now: number): string {
  const lines = [`**${e.pirate}** (${e.ocean}): ${escapeMarkdown(e.reason)}`];
  lines.push(`Added by <@${e.added_by_id}> ${ts(e.created_at)}`);
  if (e.expires_at !== null) {
    lines.push(e.expires_at > now ? `Expires ${ts(e.expires_at, "R")}` : `Expired ${ts(e.expires_at)}`);
  }
  if (e.removed_at !== null) {
    lines.push(
      e.removed_by_id === "system"
        ? `Closed after expiry ${ts(e.removed_at)}`
        : `Removed by <@${e.removed_by_id}> ${ts(e.removed_at)}`,
    );
  }
  return lines.join("\n");
}

function readReason(opts: Record<string, unknown>): string | { error: string } {
  const reason = String(opts.reason ?? "").trim();
  if (!reason) return { error: "Add a short reason so other officers know why." };
  if (reason.length > MAX_REASON) return { error: `Keep the reason under ${MAX_REASON} characters.` };
  return reason;
}

function readPirateAndOcean(opts: Record<string, unknown>): { pirate: string; ocean: Ocean } | string {
  const pirate = normalizePirateName(String(opts.pirate ?? ""));
  if (!pirate) return "That doesn't look like a pirate name. Use one word, optionally with -East or -West.";
  const ocean = String(opts.ocean ?? "");
  if (!isOcean(ocean)) return "Pick an ocean from the list.";
  return { pirate, ocean };
}

export async function handleBlockCommand(
  interaction: Interaction,
  db: Db,
  config: CommandConfig,
  now: number,
): Promise<InteractionResponse> {
  if (interaction.guild_id !== config.guildId) {
    return reply("This command only works in the IC server.", { ephemeral: true });
  }
  if (interaction.channel_id !== config.blocklistChannelId) {
    return reply(`Use blocklist commands in <#${config.blocklistChannelId}>.`, { ephemeral: true });
  }
  const actor = actorFrom(interaction);
  const sub = interaction.data?.options?.[0];
  if (!actor || !sub) return reply("Something went wrong reading that command.", { ephemeral: true });
  const opts = optionsOf(sub);

  switch (sub.name) {
    case "add": {
      const target = readPirateAndOcean(opts);
      if (typeof target === "string") return reply(target, { ephemeral: true });
      const reason = readReason(opts);
      if (typeof reason !== "string") return reply(reason.error, { ephemeral: true });
      const days = opts.days === undefined ? null : Number(opts.days);
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_DAYS)) {
        return reply(`Days must be a whole number from 1 to ${MAX_DAYS}.`, { ephemeral: true });
      }
      const result = await addEntry(
        db,
        { ...target, reason, expiresAt: days === null ? null : now + days * 86400 },
        actor,
        now,
      );
      if (!result.ok) {
        return reply(`${result.entry.pirate} is already on the list.\n${describe(result.entry, now)}`, { ephemeral: true });
      }
      return reply(`🚫 <@${actor.id}> added a pirate to the blocklist.\n${describe(result.entry, now)}`);
    }

    case "remove": {
      const target = readPirateAndOcean(opts);
      if (typeof target === "string") return reply(target, { ephemeral: true });
      const result = await removeEntry(db, target.pirate, target.ocean, actor, now);
      if (!result.ok) return reply(`${target.pirate} (${target.ocean}) isn't on the list.`, { ephemeral: true });
      return reply(
        `↩️ <@${actor.id}> removed **${result.entry.pirate}** (${result.entry.ocean}) from the blocklist. ` +
          `Undo with \`/block restore\`.\nReason was: ${escapeMarkdown(result.entry.reason)}`,
      );
    }

    case "restore": {
      const target = readPirateAndOcean(opts);
      if (typeof target === "string") return reply(target, { ephemeral: true });
      const result = await restoreEntry(db, target.pirate, target.ocean, actor, now);
      if (result.ok) return reply(`🔁 <@${actor.id}> restored a blocklist entry.\n${describe(result.entry, now)}`);
      switch (result.error) {
        case "already_listed":
          return reply(`${result.entry.pirate} is already on the list.`, { ephemeral: true });
        case "expired":
          return reply(`That entry has expired. Use \`/block add\` to list ${result.entry.pirate} again.`, { ephemeral: true });
        default:
          return reply(`There's no removed entry for ${target.pirate} (${target.ocean}) to restore.`, { ephemeral: true });
      }
    }

    case "reason": {
      const target = readPirateAndOcean(opts);
      if (typeof target === "string") return reply(target, { ephemeral: true });
      const reason = readReason(opts);
      if (typeof reason !== "string") return reply(reason.error, { ephemeral: true });
      const result = await updateReason(db, target.pirate, target.ocean, reason, actor, now);
      if (!result.ok) return reply(`${target.pirate} (${target.ocean}) isn't on the list.`, { ephemeral: true });
      return reply(
        `✏️ <@${actor.id}> changed the reason for **${result.entry.pirate}** (${result.entry.ocean}).\n` +
          `Was: ${escapeMarkdown(result.previous)}\nNow: ${escapeMarkdown(result.entry.reason)}`,
      );
    }

    case "info": {
      const pirate = normalizePirateName(String(opts.pirate ?? ""));
      if (!pirate) return reply("That doesn't look like a pirate name.", { ephemeral: true });
      const ocean = opts.ocean === undefined ? null : String(opts.ocean);
      if (ocean !== null && !isOcean(ocean)) return reply("Pick an ocean from the list.", { ephemeral: true });
      const entries = await history(db, pirate, ocean);
      if (entries.length === 0) return reply(`${pirate} has never been on the blocklist.`, { ephemeral: true });
      const active = entries.filter((e) => isActive(e, now));
      const header = active.length ? `${pirate} is **on the list**.` : `${pirate} is **not** on the list right now.`;
      const body = entries.slice(0, 3).map((e) => describe(e, now)).join("\n\n");
      return reply(`${header}\n\n${body}`, { ephemeral: true });
    }

    case "list": {
      const ocean = opts.ocean === undefined ? null : String(opts.ocean);
      if (ocean !== null && !isOcean(ocean)) return reply("Pick an ocean from the list.", { ephemeral: true });
      const entries = await listActive(db, ocean, now);
      if (entries.length === 0) return reply("The blocklist is empty.", { ephemeral: true });
      // Discord caps messages at 2000 characters, so stop adding lines before that.
      const shown: string[] = [];
      let length = 0;
      for (const e of entries.slice(0, LIST_LIMIT)) {
        const reason = e.reason.length > 80 ? `${e.reason.slice(0, 77)}...` : e.reason;
        const line = `• **${e.pirate}** (${e.ocean}): ${escapeMarkdown(reason)}` +
          (e.expires_at !== null ? ` · expires ${ts(e.expires_at, "R")}` : "");
        if (length + line.length > 1750) break;
        shown.push(line);
        length += line.length + 1;
      }
      const hidden = entries.length - shown.length;
      const more = hidden > 0 ? `\n…and ${hidden} more. Use \`/block info\` or filter by ocean.` : "";
      return reply(`**Blocklist** (${entries.length})\n${shown.join("\n")}${more}`, { ephemeral: true });
    }

    default:
      return reply("Unknown blocklist command.", { ephemeral: true });
  }
}
