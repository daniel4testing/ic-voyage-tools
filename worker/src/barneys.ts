// 1.7: which Barney shows on players' Discord profiles, chosen on the admin page.
//
// The app never asks us for anything. It gives Discord a picture address like
//   https://barnacle.here/barney/all/usual/2026-12-25-14.gif
// and Discord loads it to show the profile. The address says only: beta or not, whether a blockade is on or (from 2.0,
// if the player shows what they're doing) a Kraken Hunt or shoppes, and the date and hour on the player's PC.
// Discord keeps a copy of each address, so a new hour is what makes it look again.
import type { Db } from "./db";

export type Slot = "usual" | "blockade" | "kraken" | "shoppe";
export type Channel = "all" | "beta";
export const SLOTS: Record<Slot, string> = { usual: "Usual", blockade: "During a blockade", kraken: "On a Kraken Hunt", shoppe: "Minding shoppes" };

/** The Barneys that come with the site (docs/site/img, drawn by docs/barney/discord-gifs.mjs). */
export const BUILT_IN: Record<string, string> = { calm: "Calm", santa: "Santa hat", cannon: "Cannon", coins: "Counting coins", tentacles: "Dodging tentacles", newyear: "New Year 2027" };
const DEFAULTS: Record<Slot, string> = { usual: "calm", blockade: "cannon", kraken: "tentacles", shoppe: "coins" };

export const MAX_GIF_BYTES = 1_000_000; // a D1 value holds 2 MB, and base64 adds a third
const MAX_UPLOADS = 40;
const BETA_SECONDS = 24 * 3600;

export interface ScheduleRow { id: number; barney: string; slot: Slot; from_day: string; to_day: string; yearly: number }
interface NowRow { channel: Channel; barney: string; until: number | null }

const SANTA: ScheduleRow = { id: 0, barney: "santa", slot: "usual", from_day: "12-15", to_day: "01-06", yearly: 1 };

/** Whether a day ("2026-12-25") is inside a schedule row. A yearly row can run over New Year. */
export function covers(row: Pick<ScheduleRow, "from_day" | "to_day" | "yearly">, day: string): boolean {
  if (!row.yearly) return day >= row.from_day && day <= row.to_day;
  const d = day.slice(5);
  return row.from_day <= row.to_day ? d >= row.from_day && d <= row.to_day : d >= row.from_day || d <= row.to_day;
}

/** The Barney to show: one shown right now comes first, then the schedule (the newest row wins), then the default. */
export function choose(slot: Slot, channel: Channel, day: string, now: number, forced: NowRow[], schedule: ScheduleRow[]): string {
  const live = (c: Channel) => forced.find((f) => f.channel === c && (f.until === null || f.until > now))?.barney;
  return (channel === "beta" ? live("beta") : undefined) ?? live("all")
    ?? schedule.filter((r) => r.slot === slot && covers(r, day)).sort((a, b) => b.id - a.id)[0]?.barney
    ?? DEFAULTS[slot];
}

async function load(db: Db): Promise<{ forced: NowRow[]; schedule: ScheduleRow[] }> {
  try {
    return {
      forced: (await db.prepare("SELECT channel, barney, until FROM barney_now").all<NowRow>()).results,
      schedule: (await db.prepare("SELECT id, barney, slot, from_day, to_day, yearly FROM barney_schedule ORDER BY id").all<ScheduleRow>()).results,
    };
  } catch {
    return { forced: [], schedule: [SANTA] }; // the tables aren't there yet: what the app did by itself
  }
}

/** The day in a picture's address, if it's a real one near today; otherwise today (UTC). */
function dayOf(stamp: string, now: number): string {
  const day = stamp.slice(0, 10);
  const t = Date.parse(`${day}T12:00:00Z`);
  return Number.isFinite(t) && Math.abs(t / 1000 - now) < 3 * 86400 ? day : new Date(now * 1000).toISOString().slice(0, 10);
}

async function gifOf(db: Db, assets: Fetcher | undefined, origin: string, id: string): Promise<BodyInit | null> {
  if (Object.hasOwn(BUILT_IN, id)) {
    const res = await assets?.fetch(new Request(`${origin}/img/discord-barney-${id}.gif`));
    return res?.ok ? await res.arrayBuffer() : null;
  }
  const row = await db.prepare("SELECT gif FROM barney_art WHERE id = ?").bind(id).first<{ gif: string }>().catch(() => null);
  return row ? Uint8Array.from(atob(row.gif), (c) => c.charCodeAt(0)) : null;
}

const gifResponse = (body: BodyInit, cache: string) => new Response(body, {
  headers: { "content-type": "image/gif", "Cache-Control": cache, "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
});

/** GET /barney/<all|beta>/<usual|blockade|kraken|shoppe>/<date-hour>.gif on barnacle.here. Null: not one of these addresses. */
export async function handleBarney(request: Request, db: Db, assets: Fetcher | undefined): Promise<Response | null> {
  const url = new URL(request.url);
  const m = url.pathname.match(/^\/barney\/(all|beta)\/(usual|blockade|kraken|shoppe)\/(\d{4}-\d{2}-\d{2}-\d{2,4})\.gif$/);
  if (!m || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const [, channel, slot, stamp] = m as unknown as [string, Channel, Slot, string];
  const now = Math.floor(Date.now() / 1000);
  const { forced, schedule } = await load(db);
  const id = choose(slot, channel, dayOf(stamp, now), now, forced, schedule);
  const gif = await gifOf(db, assets, url.origin, id) ?? await gifOf(db, assets, url.origin, DEFAULTS[slot]);
  if (!gif) return new Response("Not found", { status: 404 });
  return gifResponse(gif, "public, max-age=300");
}

/** The admin page's previews: /admin/barney/<id>.gif */
export async function barneyPreview(db: Db, assets: Fetcher | undefined, origin: string, id: string): Promise<Response> {
  const gif = await gifOf(db, assets, origin, id);
  return gif ? gifResponse(gif, "private, max-age=60") : new Response("Not found", { status: 404 });
}

// ---------- The admin page's section ----------

async function uploads(db: Db): Promise<Record<string, string>> {
  const rows = (await db.prepare("SELECT id, name FROM barney_art ORDER BY added_at").all<{ id: string; name: string }>()).results;
  return Object.fromEntries(rows.map((r) => [r.id, r.name]));
}

const realDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const isRealDay = (d: string) => { try { return realDay(d); } catch { return false; } };

/** What's wrong with an uploaded file, or null if it's a GIF Discord can show. */
export function gifProblem(bytes: Uint8Array): string | null {
  if (bytes.length > MAX_GIF_BYTES) return "That GIF is over 1 MB. Make it smaller first.";
  const head = String.fromCharCode(...bytes.slice(0, 6));
  if (bytes.length < 20 || (head !== "GIF87a" && head !== "GIF89a")) return "That isn't a GIF.";
  const w = bytes[6] | (bytes[7] << 8), h = bytes[8] | (bytes[9] << 8);
  if (w !== h) return `Discord shows a square, and that GIF is ${w} × ${h}.`;
  if (w < 128 || w > 1024) return `That GIF is ${w} × ${h}. Use 512 × 512 (128 to 1024 works).`;
  return null;
}

/** Handles the section's buttons. `error` is shown on a page of its own; `done` on the admin page. */
export async function barneyAction(db: Db, action: string, form: FormData, now: number): Promise<{ done?: string; error?: string }> {
  const names = { ...BUILT_IN, ...(await uploads(db)) };
  const id = String(form.get("id") ?? "");
  const known = Object.hasOwn(names, id);
  if (action === "barney-beta" || action === "barney-all") {
    if (!known) return { error: "That Barney isn't here any more." };
    const beta = action === "barney-beta";
    await db.prepare("INSERT OR REPLACE INTO barney_now (channel, barney, until) VALUES (?, ?, ?)").bind(beta ? "beta" : "all", id, beta ? now + BETA_SECONDS : null).run();
    return { done: beta ? `${names[id]} is showing in beta versions for 24 hours. It can take about 5 minutes.` : `${names[id]} is showing to everyone until you stop it. It can take about an hour.` };
  }
  if (action === "barney-stop") {
    await db.prepare("DELETE FROM barney_now WHERE channel = ?").bind(id).run();
    return { done: "Stopped. The schedule decides again." };
  }
  if (action === "barney-schedule") {
    const slot = String(form.get("slot") ?? ""), from = String(form.get("from") ?? ""), to = String(form.get("to") ?? "");
    const yearly = form.get("yearly") === "1";
    if (!known) return { error: "That Barney isn't here any more." };
    if (!Object.hasOwn(SLOTS, slot)) return { error: "Choose when it shows." };
    if (!isRealDay(from) || !isRealDay(to)) return { error: "Choose both dates." };
    if (to < from) return { error: "The last day is before the first day." };
    if (yearly && Date.parse(to) - Date.parse(from) >= 365 * 86_400_000) return { error: "For every year, choose dates less than a year apart." };
    await db.prepare("INSERT INTO barney_schedule (barney, slot, from_day, to_day, yearly) VALUES (?, ?, ?, ?, ?)")
      .bind(id, slot, yearly ? from.slice(5) : from, yearly ? to.slice(5) : to, yearly ? 1 : 0).run();
    return { done: `${names[id]} added to the schedule.` };
  }
  if (action === "barney-unschedule") {
    await db.prepare("DELETE FROM barney_schedule WHERE id = ?").bind(Number(id)).run();
    return { done: "Removed from the schedule." };
  }
  if (action === "barney-upload") {
    const name = String(form.get("name") ?? "").trim().slice(0, 40);
    const file = form.get("gif") as unknown;
    if (!name) return { error: "Give the Barney a name." };
    if (!file || typeof file === "string") return { error: "Choose a GIF first." };
    if (Object.values(names).some((n) => n.toLowerCase() === name.toLowerCase())) return { error: "There's already a Barney with that name." };
    if (Object.keys(names).length >= MAX_UPLOADS) return { error: "There are a lot of Barneys already. Delete one first." };
    const bytes = new Uint8Array(await (file as Blob).arrayBuffer());
    const problem = gifProblem(bytes);
    if (problem) return { error: problem };
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    const newId = `u${[...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    await db.prepare("INSERT INTO barney_art (id, name, gif, added_at) VALUES (?, ?, ?, ?)").bind(newId, name, btoa(text), now).run();
    return { done: `${name} uploaded. Nobody sees it until you show or schedule it.` };
  }
  if (action === "barney-delete") {
    if (Object.hasOwn(BUILT_IN, id)) return { error: "The built-in Barneys can't be deleted." };
    await db.prepare("DELETE FROM barney_schedule WHERE barney = ?").bind(id).run();
    await db.prepare("DELETE FROM barney_now WHERE barney = ?").bind(id).run();
    await db.prepare("DELETE FROM barney_art WHERE id = ?").bind(id).run();
    return { done: "Barney deleted." };
  }
  return { error: "Unknown action." };
}

export const BARNEY_CSS = `
.pics{display:flex;flex-wrap:wrap;gap:18px;margin:8px 0}.pic{display:flex;flex-direction:column;gap:6px;width:200px;align-items:flex-start}
.flash{margin:8px 0}.pic img{width:110px;height:110px;border-radius:8px}h3{margin:20px 0 4px;font-size:15px;color:#d1b82a}label{margin-right:10px;white-space:nowrap}
select{font:inherit;padding:4px 8px;border-radius:6px;border:1px solid #2b4a5a;background:#16384a;color:#e6ecee}input,select{color-scheme:dark}
`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "12-15" → "Dec 15"; "2026-12-15" → "Dec 15, 2026" */
const nice = (day: string) => {
  const p = day.split("-");
  const [m, d] = p.slice(-2);
  return `${MONTHS[Number(m) - 1]} ${Number(d)}${p.length === 3 ? `, ${p[0]}` : ""}`;
};

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;

export async function barneySection(db: Db, token: string, btn: Button, esc: (s: unknown) => string, now: number): Promise<string> {
  let names: Record<string, string>;
  try { names = { ...BUILT_IN, ...(await uploads(db)) }; }
  catch { return `<h2>Barneys on Discord</h2><p>Not set up yet: the database needs <code>migrations/0011_barneys.sql</code>.</p>`; }
  const { forced, schedule } = await load(db);
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const nameOf = (id: string) => esc(names[id] ?? "Deleted");
  const img = (id: string) => `<img src="/admin/barney/${esc(id)}.gif" alt="${nameOf(id)}" width="110" height="110">`;
  const running = (c: Channel) => forced.find((f) => f.channel === c && (f.until === null || f.until > now));
  const showing = (slot: Slot) => {
    const id = choose(slot, "all", today, now, forced, schedule);
    return `<div class="pic">${img(id)}<b>${SLOTS[slot]}</b><span class="quiet small">${nameOf(id)}</span></div>`;
  };
  const all = running("all"), beta = running("beta");
  const options = Object.keys(names).map((id) => `<option value="${esc(id)}">${nameOf(id)}</option>`).join("");
  const form = (action: string, body: string, extra = "") => `<form method="post" action="/admin/do"${extra}><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="${action}">${body}</form>`;
  return `<h2 id="barneys">Barneys on Discord</h2>
<p>Which Barney players' Discord profiles show, from version 1.7. The ones for a Kraken Hunt and shoppes start with 2.0. A change reaches everyone within about an hour, and beta versions within about 5 minutes.</p>
<h3>Showing now</h3>
<div class="pics">${(Object.keys(SLOTS) as Slot[]).map(showing).join("")}</div>
${all ? `<div class="flash">${nameOf(all.barney)} is showing to <b>everyone</b>, instead of the schedule. ${btn("Stop", { action: "barney-stop", id: "all" })}</div>` : ""}
${beta ? `<div class="flash">${nameOf(beta.barney)} is showing in <b>beta versions</b> until ${new Date(beta.until! * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC. ${btn("Stop", { action: "barney-stop", id: "beta" })}</div>` : ""}
<h3>Schedule</h3>
${schedule.length ? `<table><tr><th>Barney</th><th>Shows</th><th>First day</th><th>Last day</th><th>Every year</th><th></th></tr>${schedule.map((r) => `<tr><td>${nameOf(r.barney)}</td><td>${esc(SLOTS[r.slot] ?? r.slot)}</td><td>${nice(r.from_day)}</td><td>${nice(r.to_day)}</td><td>${r.yearly ? "Yes" : "No"}</td><td>${btn("Remove", { action: "barney-unschedule", id: String(r.id) }, "danger")}</td></tr>`).join("")}</table>` : `<p class="quiet">Nothing scheduled.</p>`}
<p class="quiet small">Outside these dates: ${(Object.keys(SLOTS) as Slot[]).map((s) => `${SLOTS[s]}, ${BUILT_IN[DEFAULTS[s]]}`).join("; ")}. If two overlap, the one added last shows. Dates follow each player's own PC.</p>
${form("barney-schedule", `<p><label>Add <select name="id">${options}</select></label><label>for <select name="slot">${Object.entries(SLOTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label><label>from <input type="date" name="from" required></label><label>to <input type="date" name="to" required></label></p>
<p><label><input type="checkbox" name="yearly" value="1"> Every year</label><button>Add to the schedule</button></p>`)}
<h3>All Barneys</h3>
<p class="quiet small"><b>Try in the beta</b> shows it only in beta versions, for 24 hours. <b>Show to everyone now</b> shows it on every profile, whatever the schedule says, until you stop it.</p>
<div class="pics">${Object.keys(names).map((id) => `<div class="pic">${img(id)}<b>${nameOf(id)}</b>${btn("Try in the beta", { action: "barney-beta", id })}${btn("Show to everyone now", { action: "barney-all", id, name: names[id] })}${Object.hasOwn(BUILT_IN, id) ? "" : btn("Delete", { action: "barney-delete", id, name: names[id] }, "danger")}</div>`).join("")}</div>
${form("barney-upload", `<p><label>New Barney <input type="file" name="gif" accept="image/gif" required></label><label>Name <input name="name" maxlength="40" required></label><button>Upload</button></p>
<p class="quiet small">A square GIF, ideally 512 × 512, up to 1 MB.</p>`, ` enctype="multipart/form-data"`)}`;
}
