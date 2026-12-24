// Shared blocklists. Each player keeps their own list in the app; one they choose to share is kept
// here so the people they invite can join it. Lists can only be joined with the invitation link:
// there's no way to browse or search them. Owners can delete a list (and everything in it) at any
// time; members can leave.

import type { Db } from "./db";
import { isOcean, normalizePirateName, pirateKey } from "./names";

export interface ListUser {
  id: string; // Discord user ID
  name: string;
}
export type Role = "owner" | "editor" | "member";

export const LIMITS = { name: 40, reason: 200, entries: 2000, owned: 3, joined: 30, members: 500, days: 365 } as const;
const DAY_MS = 86_400_000;

export class ListError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

interface ListRow {
  id: string; owner: string; owner_name: string; owner_pirate: string | null; name: string; invite: string;
  show_reasons: number; version: number; created_at: number; last_used: number | null;
}
interface EntryRow { pirate: string; ocean: string; reason: string; added_at: number; expires_at: number | null; added_by_pirate: string | null }

const randomId = (bytes: number) => {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function cleanName(raw: unknown): string {
  const name = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (!name || name.length > LIMITS.name) throw new ListError(400, `A list name is 1 to ${LIMITS.name} characters.`);
  return name;
}

function cleanEntry(raw: { pirate?: unknown; ocean?: unknown; reason?: unknown }) {
  const pirate = normalizePirateName(String(raw.pirate ?? ""));
  if (!pirate) throw new ListError(400, `"${String(raw.pirate ?? "").slice(0, 30)}" isn't a pirate name.`);
  const ocean = String(raw.ocean ?? "");
  if (!isOcean(ocean)) throw new ListError(400, "Pick an ocean.");
  const reason = String(raw.reason ?? "").trim().replace(/\s+/g, " ");
  if (!reason || reason.length > LIMITS.reason) throw new ListError(400, `A reason is required (up to ${LIMITS.reason} characters).`);
  return { pirate, ocean, reason };
}

/** Who added it, as a pirate name (never a Discord name), or null if the app didn't say. */
const byPirate = (raw: { by?: unknown }) => (raw.by ? normalizePirateName(String(raw.by)) : null);

/** A temporary entry's end (ms), from "days" (1 to 365), or null for "until removed". */
function expiryFromDays(days: unknown, now: number): number | null {
  if (days === null || days === undefined || days === "") return null;
  const n = Number(days);
  if (!Number.isInteger(n) || n < 1 || n > LIMITS.days) throw new ListError(400, `Days must be a whole number from 1 to ${LIMITS.days}.`);
  return now + n * DAY_MS;
}

/** An end time sent with a whole list (sharing your list): kept if it's in the future and within a year. */
const expiryFromTime = (t: unknown, now: number): number | null =>
  typeof t === "number" && Number.isFinite(t) && t > now && t <= now + (LIMITS.days + 1) * DAY_MS ? Math.floor(t) : null;

/** Temporary entries that have ended are deleted the next time the list changes. */
const purgeExpired = (db: Db, id: string, now: number) =>
  db.prepare("DELETE FROM shared_list_entries WHERE list_id = ? AND expires_at IS NOT NULL AND expires_at <= ?").bind(id, now).run();

/** Notes that the list is in use, at most once a day (lists unused for over 2 years are deleted: retention.ts). */
async function touch(db: Db, list: ListRow, now: number) {
  if ((list.last_used ?? 0) > now - DAY_MS) return;
  await db.prepare("UPDATE shared_lists SET last_used = ? WHERE id = ?").bind(now, list.id).run();
}

/** The list and this person's role in it, or an error if they're not in it. */
async function access(db: Db, user: ListUser, id: string): Promise<{ list: ListRow; role: Role }> {
  const list = await db.prepare("SELECT * FROM shared_lists WHERE id = ?").bind(id).first<ListRow>();
  if (!list) throw new ListError(404, "That list doesn't exist (it may have been deleted).");
  await touch(db, list, Date.now());
  if (list.owner === user.id) return { list, role: "owner" };
  const m = await db.prepare("SELECT role FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(id, user.id).first<{ role: string }>();
  if (!m) throw new ListError(403, "You're not in that list.");
  return { list, role: m.role === "editor" ? "editor" : "member" };
}

const inviteLink = (origin: string, invite: string) => `${origin}/l/${invite}`;

async function bump(db: Db, id: string, now: number) {
  await db.prepare("UPDATE shared_lists SET version = MAX(version + 1, ?) WHERE id = ?").bind(now, id).run();
}

/** The lists this person owns or has joined. */
export async function myLists(db: Db, user: ListUser, origin: string) {
  const owned = (await db.prepare("SELECT * FROM shared_lists WHERE owner = ? ORDER BY created_at").bind(user.id).all<ListRow>()).results;
  const joined = (await db.prepare(
    `SELECT l.*, m.role AS my_role FROM shared_list_members m JOIN shared_lists l ON l.id = m.list_id
     WHERE m.user_id = ? ORDER BY l.name`).bind(user.id).all<ListRow & { my_role: string }>()).results;
  const counts = async (id: string) => ({
    entries: (await db.prepare("SELECT COUNT(*) AS n FROM shared_list_entries WHERE list_id = ?").bind(id).first<{ n: number }>())?.n ?? 0,
    members: (await db.prepare("SELECT COUNT(*) AS n FROM shared_list_members WHERE list_id = ?").bind(id).first<{ n: number }>())?.n ?? 0,
  });
  const out = [];
  for (const l of owned) out.push({ id: l.id, name: l.name, role: "owner", owner: l.owner_pirate ?? null, showReasons: !!l.show_reasons, version: l.version, invite: inviteLink(origin, l.invite), ...(await counts(l.id)) });
  for (const l of joined) out.push({ id: l.id, name: l.name, role: l.my_role === "editor" ? "editor" : "member", owner: l.owner_pirate ?? null, showReasons: !!l.show_reasons, version: l.version, ...(await counts(l.id)) });
  return out;
}

/**
 * Who you are in the game, as the app says: fills in your pirate name on the lists you own and the
 * lists you've joined that don't have one yet (lists made before 1.5.1). The first name given stays.
 */
export async function setMyPirate(db: Db, user: ListUser, body: { pirate?: unknown }) {
  const pirate = normalizePirateName(String(body.pirate ?? ""));
  if (!pirate) throw new ListError(400, "Which pirate?");
  await db.prepare("UPDATE shared_lists SET owner_pirate = ? WHERE owner = ? AND owner_pirate IS NULL").bind(pirate, user.id).run();
  await db.prepare("UPDATE shared_list_members SET pirate = ? WHERE user_id = ? AND pirate IS NULL").bind(pirate, user.id).run();
  return { ok: true, pirate };
}

/** Shares a list: creates it online with the entries given (usually the player's own list). */
export async function createList(db: Db, user: ListUser, body: { name?: unknown; showReasons?: unknown; entries?: unknown; ownerPirate?: unknown }, origin: string, now: number) {
  const name = cleanName(body.name);
  const owned = await db.prepare("SELECT COUNT(*) AS n FROM shared_lists WHERE owner = ?").bind(user.id).first<{ n: number }>();
  if ((owned?.n ?? 0) >= LIMITS.owned) throw new ListError(409, `You can share up to ${LIMITS.owned} lists.`);
  const raw = Array.isArray(body.entries) ? body.entries : [];
  if (raw.length > LIMITS.entries) throw new ListError(400, `A list can have up to ${LIMITS.entries} pirates.`);
  const entries = new Map<string, ReturnType<typeof cleanEntry> & { by: string | null; expiresAt: number | null }>();
  for (const r of raw) {
    const row = r as { by?: unknown; expiresAt?: unknown };
    const e = { ...cleanEntry(r as never), by: byPirate(row), expiresAt: row.expiresAt === undefined || row.expiresAt === null ? null : expiryFromTime(row.expiresAt, now) };
    if (row.expiresAt !== undefined && row.expiresAt !== null && e.expiresAt === null) continue; // already ended
    entries.set(`${pirateKey(e.pirate)}|${e.ocean}`, e);
  }
  const id = randomId(12), invite = randomId(18);
  const ownerPirate = body.ownerPirate ? normalizePirateName(String(body.ownerPirate)) : null;
  // In one go: a big list one pirate at a time could hit Cloudflare's queries-per-request limit and stop halfway
  const addEntry = db.prepare("INSERT INTO shared_list_entries (list_id, pirate, pirate_key, ocean, reason, added_by_name, added_at, expires_at, added_by_pirate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
  await db.batch([
    db.prepare("INSERT INTO shared_lists (id, owner, owner_name, owner_pirate, name, invite, show_reasons, version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, user.id, user.name, ownerPirate, name, invite, body.showReasons === false ? 0 : 1, now, now),
    ...[...entries.values()].map((e) => addEntry.bind(id, e.pirate, pirateKey(e.pirate), e.ocean, e.reason, user.name, now, e.expiresAt, e.by)),
  ]);
  return { id, invite: inviteLink(origin, invite) };
}

/** A list's entries. Reasons are only shown to members if the owner allows it. */
/** The list's ETag ("version-role"), from its own row and your membership only: two rows read, not the whole list. */
export async function listTag(db: Db, user: ListUser, id: string): Promise<string> {
  const { list, role } = await access(db, user, id);
  return `"${list.version}-${role}"`;
}

/**
 * 1.6.1: one check for all your lists. Send { lists: { <id>: <etag or null> } }; each comes back "same", "changed"
 * (fetch it), or "gone" (deleted, or you were removed). Two rows read per list.
 */
export async function checkLists(db: Db, user: ListUser, body: { lists?: unknown }) {
  const want = body.lists && typeof body.lists === "object" ? Object.entries(body.lists as Record<string, unknown>) : [];
  if (want.length > LIMITS.owned + LIMITS.joined) throw new ListError(400, "Too many lists in one check.");
  const out: Record<string, "same" | "changed" | "gone"> = {};
  for (const [id, etag] of want) {
    try { out[id] = (await listTag(db, user, id)) === etag ? "same" : "changed"; }
    catch (e) { if (e instanceof ListError && (e.status === 404 || e.status === 403)) out[id] = "gone"; else throw e; }
  }
  return { lists: out };
}

export async function getList(db: Db, user: ListUser, id: string, now = Date.now()) {
  const { list, role } = await access(db, user, id);
  const reasons = role !== "member" || !!list.show_reasons;
  const rows = (await db.prepare(
    `SELECT pirate, ocean, reason, added_at, expires_at, added_by_pirate FROM shared_list_entries
     WHERE list_id = ? AND (expires_at IS NULL OR expires_at > ?) ORDER BY pirate_key`).bind(id, now).all<EntryRow>()).results;
  return {
    id, name: list.name, role, owner: list.owner_pirate ?? null, showReasons: !!list.show_reasons, version: list.version,
    // "by" is a pirate name; Discord names are never sent with the entries
    entries: rows.map((r) => ({
      pirate: r.pirate, ocean: r.ocean, addedAt: r.added_at, expiresAt: r.expires_at ?? null,
      ...(reasons ? { reason: r.reason, ...(r.added_by_pirate ? { by: r.added_by_pirate } : {}) } : {}),
    })),
  };
}

/** Adds, edits or removes one pirate (owner and editors). */
export async function changeEntry(db: Db, user: ListUser, id: string, body: { action?: unknown; pirate?: unknown; ocean?: unknown; reason?: unknown; by?: unknown; days?: unknown }, now: number) {
  const { role } = await access(db, user, id);
  if (role === "member") throw new ListError(403, "Only the list's owner and editors can change it.");
  await purgeExpired(db, id, now);
  if (body.action === "remove") {
    const pirate = normalizePirateName(String(body.pirate ?? ""));
    const ocean = String(body.ocean ?? "");
    if (!pirate || !isOcean(ocean)) throw new ListError(400, "Which pirate?");
    const r = await db.prepare("DELETE FROM shared_list_entries WHERE list_id = ? AND pirate_key = ? AND ocean = ?").bind(id, pirateKey(pirate), ocean).run();
    if (!r.meta.changes) throw new ListError(404, `${pirate} isn't on that list.`);
  } else if (body.action === "add" || body.action === "edit") {
    const e = cleanEntry(body);
    // "days" sets how long it lasts (null: until removed). Left out, an existing entry keeps its end
    // (older app versions, and editing a reason, don't send it).
    const setsExpiry = "days" in body;
    const expiresAt = setsExpiry ? expiryFromDays(body.days, now) : null;
    const count = await db.prepare("SELECT COUNT(*) AS n FROM shared_list_entries WHERE list_id = ?").bind(id).first<{ n: number }>();
    const exists = await db.prepare("SELECT 1 AS x FROM shared_list_entries WHERE list_id = ? AND pirate_key = ? AND ocean = ?").bind(id, pirateKey(e.pirate), e.ocean).first();
    if (!exists && (count?.n ?? 0) >= LIMITS.entries) throw new ListError(409, `A list can have up to ${LIMITS.entries} pirates.`);
    await db.prepare(
      `INSERT INTO shared_list_entries (list_id, pirate, pirate_key, ocean, reason, added_by_name, added_at, expires_at, added_by_pirate) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (list_id, pirate_key, ocean) DO UPDATE SET reason = excluded.reason, pirate = excluded.pirate,
         expires_at = CASE WHEN ? THEN excluded.expires_at ELSE shared_list_entries.expires_at END,
         added_by_pirate = COALESCE(shared_list_entries.added_by_pirate, excluded.added_by_pirate)`)
      .bind(id, e.pirate, pirateKey(e.pirate), e.ocean, e.reason, user.name, now, expiresAt, byPirate(body), setsExpiry ? 1 : 0).run();
  } else {
    throw new ListError(400, "Add, edit or remove?");
  }
  await bump(db, id, now);
  return { ok: true };
}

/** Owner: rename, show or hide reasons, or make a new invitation link (the old one stops working). */
export async function updateSettings(db: Db, user: ListUser, id: string, body: { name?: unknown; showReasons?: unknown; newInvite?: unknown }, origin: string, now: number) {
  const { list, role } = await access(db, user, id);
  if (role !== "owner") throw new ListError(403, "Only the list's owner can change its settings.");
  const name = body.name === undefined ? list.name : cleanName(body.name);
  const show = body.showReasons === undefined ? list.show_reasons : body.showReasons ? 1 : 0;
  const invite = body.newInvite ? randomId(18) : list.invite;
  await db.prepare("UPDATE shared_lists SET name = ?, show_reasons = ?, invite = ? WHERE id = ?").bind(name, show, invite, id).run();
  await bump(db, id, now);
  return { ok: true, invite: inviteLink(origin, invite) };
}

export async function members(db: Db, user: ListUser, id: string) {
  const { role } = await access(db, user, id);
  if (role !== "owner") throw new ListError(403, "Only the list's owner can see who's in it.");
  // By pirate name (null until their app says which pirate they play); never their Discord name
  const inList = (await db.prepare("SELECT user_id AS id, pirate AS name, role, joined_at AS joinedAt FROM shared_list_members WHERE list_id = ? ORDER BY pirate IS NULL, pirate").bind(id).all()).results;
  // People the owner removed: they can't rejoin with the invite link until the owner lets them back in
  const removed = (await db.prepare("SELECT user_id AS id, pirate AS name, 'removed' AS role, removed_at AS joinedAt FROM shared_list_removed WHERE list_id = ? ORDER BY removed_at DESC").bind(id).all()).results;
  return [...inList, ...removed];
}

/** Owner: make someone an editor, a plain member again, or remove them. */
export async function setMember(db: Db, user: ListUser, id: string, body: { userId?: unknown; role?: unknown }, now: number) {
  const { role } = await access(db, user, id);
  if (role !== "owner") throw new ListError(403, "Only the list's owner can change who's in it.");
  const who = String(body.userId ?? "");
  if (body.role === "remove") {
    const m = await db.prepare("SELECT pirate FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(id, who).first<{ pirate: string | null }>();
    if (!m) throw new ListError(404, "They're not in this list.");
    await db.prepare("DELETE FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(id, who).run();
    // Remember them, so the same invite link doesn't let them straight back in
    await db.prepare("INSERT OR REPLACE INTO shared_list_removed (list_id, user_id, pirate, removed_at) VALUES (?, ?, ?, ?)").bind(id, who, m.pirate, now).run();
  } else if (body.role === "allow") {
    // Let a removed person join again (with the invite link, like anyone else)
    await db.prepare("DELETE FROM shared_list_removed WHERE list_id = ? AND user_id = ?").bind(id, who).run();
  } else if (body.role === "editor" || body.role === "member") {
    const r = await db.prepare("UPDATE shared_list_members SET role = ? WHERE list_id = ? AND user_id = ?").bind(body.role, id, who).run();
    if (!r.meta.changes) throw new ListError(404, "They're not in this list.");
  } else throw new ListError(400, "Editor, member, remove or allow?");
  await bump(db, id, now);
  return { ok: true };
}

/** Joins a list with its invitation link (or just the code at the end of it). */
export async function joinList(db: Db, user: ListUser, inviteOrLink: unknown, now: number, pirateRaw?: unknown) {
  const pirate = pirateRaw ? normalizePirateName(String(pirateRaw)) : null;
  const invite = String(inviteOrLink ?? "").trim().split("/l/").pop()!.replace(/[^A-Za-z0-9_-]/g, "");
  const list = invite ? await db.prepare("SELECT * FROM shared_lists WHERE invite = ?").bind(invite).first<ListRow>() : null;
  if (!list) throw new ListError(404, "That invitation link doesn't work. It may have been replaced by a new one, or the list deleted.");
  if (list.owner === user.id) throw new ListError(409, "That's your own list.");
  await touch(db, list, now);
  const removed = await db.prepare("SELECT 1 AS x FROM shared_list_removed WHERE list_id = ? AND user_id = ?").bind(list.id, user.id).first();
  if (removed) throw new ListError(403, "The list's owner removed you from this list. Ask them if you think it's a mistake.");
  const already = await db.prepare("SELECT 1 AS x FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(list.id, user.id).first();
  if (!already) {
    const mine = await db.prepare("SELECT COUNT(*) AS n FROM shared_list_members WHERE user_id = ?").bind(user.id).first<{ n: number }>();
    if ((mine?.n ?? 0) >= LIMITS.joined) throw new ListError(409, `You can be in up to ${LIMITS.joined} lists.`);
    const size = await db.prepare("SELECT COUNT(*) AS n FROM shared_list_members WHERE list_id = ?").bind(list.id).first<{ n: number }>();
    if ((size?.n ?? 0) >= LIMITS.members) throw new ListError(409, "That list is full.");
    await db.prepare("INSERT INTO shared_list_members (list_id, user_id, name, role, joined_at, pirate) VALUES (?, ?, ?, 'member', ?, ?)").bind(list.id, user.id, user.name, now, pirate).run();
  }
  return { id: list.id, name: list.name };
}

export async function leaveList(db: Db, user: ListUser, id: string) {
  const { role } = await access(db, user, id);
  if (role === "owner") throw new ListError(409, "You own this list: delete it instead.");
  await db.prepare("DELETE FROM shared_list_members WHERE list_id = ? AND user_id = ?").bind(id, user.id).run();
  return { ok: true };
}

/** Owner: deletes the list and everything in it, for everyone. */
export async function deleteList(db: Db, user: ListUser, id: string) {
  const { role } = await access(db, user, id);
  if (role !== "owner") throw new ListError(403, "Only the list's owner can delete it.");
  await db.prepare("DELETE FROM shared_list_entries WHERE list_id = ?").bind(id).run();
  await db.prepare("DELETE FROM shared_list_members WHERE list_id = ?").bind(id).run();
  await db.prepare("DELETE FROM shared_list_removed WHERE list_id = ?").bind(id).run();
  await db.prepare("DELETE FROM shared_lists WHERE id = ?").bind(id).run();
  return { ok: true };
}

/** For the invitation page: the list's name and owner, never its entries. */
export async function inviteInfo(db: Db, invite: string) {
  const list = await db.prepare("SELECT * FROM shared_lists WHERE invite = ?").bind(invite).first<ListRow>();
  if (!list) return null;
  const n = await db.prepare("SELECT COUNT(*) AS n FROM shared_list_entries WHERE list_id = ?").bind(list.id).first<{ n: number }>();
  return { name: list.name, owner: list.owner_pirate ?? null, entries: n?.n ?? 0 };
}
