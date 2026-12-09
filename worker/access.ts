// "Can this person see the blocklist channel?" — worked out from the server's roles and the
// channel's permission overwrites, the same way Discord does it.

const VIEW_CHANNEL = 1n << 10n;
const ADMINISTRATOR = 1n << 3n;

export interface Overwrite {
  id: string;
  type: number; // 0 = role, 1 = member
  allow: string;
  deny: string;
}

export interface AccessInput {
  guildId: string;
  ownerId: string;
  userId: string;
  memberRoleIds: string[];
  rolePermissions: Record<string, string>; // role id → permission bits
  overwrites: Overwrite[];
}

export function canViewChannel(a: AccessInput): boolean {
  if (a.userId === a.ownerId) return true;

  let perms = BigInt(a.rolePermissions[a.guildId] ?? "0"); // @everyone role has the guild's id
  for (const id of a.memberRoleIds) perms |= BigInt(a.rolePermissions[id] ?? "0");
  if (perms & ADMINISTRATOR) return true;

  const everyone = a.overwrites.find((o) => o.id === a.guildId);
  if (everyone) perms = (perms & ~BigInt(everyone.deny)) | BigInt(everyone.allow);

  let allow = 0n;
  let deny = 0n;
  for (const o of a.overwrites) {
    if (o.type === 0 && o.id !== a.guildId && a.memberRoleIds.includes(o.id)) {
      allow |= BigInt(o.allow);
      deny |= BigInt(o.deny);
    }
  }
  perms = (perms & ~deny) | allow;

  const member = a.overwrites.find((o) => o.type === 1 && o.id === a.userId);
  if (member) perms = (perms & ~BigInt(member.deny)) | BigInt(member.allow);

  return (perms & VIEW_CHANNEL) !== 0n;
}

const API = "https://discord.com/api/v10";

async function botGet<T>(path: string, botToken: string): Promise<T | null> {
  const res = await fetch(API + path, { headers: { Authorization: `Bot ${botToken}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Discord ${path} returned ${res.status}`);
  return (await res.json()) as T;
}

/** Asks Discord (as the bot) whether this user can currently see the channel. */
export async function userCanViewChannel(
  userId: string,
  guildId: string,
  channelId: string,
  botToken: string,
): Promise<boolean> {
  const member = await botGet<{ roles: string[] }>(`/guilds/${guildId}/members/${userId}`, botToken);
  if (!member) return false; // not in the server
  const [guild, channel] = await Promise.all([
    botGet<{ owner_id: string; roles: { id: string; permissions: string }[] }>(`/guilds/${guildId}`, botToken),
    botGet<{ permission_overwrites?: Overwrite[] }>(`/channels/${channelId}`, botToken),
  ]);
  if (!guild || !channel) throw new Error("The bot can't see the server or the blocklist channel.");
  return canViewChannel({
    guildId,
    ownerId: guild.owner_id,
    userId,
    memberRoleIds: member.roles,
    rolePermissions: Object.fromEntries(guild.roles.map((r) => [r.id, r.permissions])),
    overwrites: channel.permission_overwrites ?? [],
  });
}
