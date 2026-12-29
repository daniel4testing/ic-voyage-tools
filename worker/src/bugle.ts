// 1.8: The Barnacle Bugle: a funny newspaper page about one pillage, kraken hunt or Atlantis run, barnacle.here/bugle/<code>.
// The captain's app sends the run's facts when the booty is being divided, and posts the link in the crew's chat (or the
// captain copies it). Only pirates' names, ships and numbers are taken: never chat, never what a greedy was paid, never who
// was planked. The facts themselves aren't kept, only the finished issue, and that's deleted after 30 days.
import { haulOf, isNamed, named, press, type AtlantisFacts, type ExpeditionKind, type Facts, type Issue } from "./bugle-press";
import { JOKES } from "./bugle-jokes";
import { issuePage, namesForm, notePage } from "./bugle-view";
import type { Db, DbStatement } from "./db";
import { esc, isBanned, json, requestSession, type ModEnv } from "./moderation";
import { isOcean, normalizePirateName } from "./names";

export const BUGLE_DAYS = 30;
const MOST_A_DAY = 40; // for each account
const MOST_BYTES = 60_000;
const MEMORY = 20; // issues of the same captain whose jokes wait their turn
const nowSeconds = () => Math.floor(Date.now() / 1000);
const read = <T>(text: string | null | undefined): T | null => { try { return text ? (JSON.parse(text) as T) : null; } catch { return null; } };
interface Row { code: string; owner: string; run: string; issue: string; keys: string; hidden: string; created_at: number }

// ---------- What the app sends ----------

const KINGS = ["Azarbad the Great", "Barnabas the Pale", "Vargas the Mad", "Admiral Finius", "Brynhild Skullsplitter", "Gretchen Goldfang", "Madam Yu Jian", "The Widow Queen"];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown, most: number): unknown[] => (Array.isArray(v) ? v.slice(0, most) : []);
const num = (v: unknown, most: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(most, Math.round(v))) : 0);
const maybeNum = (v: unknown, most: number): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? num(v, most) : null);
/** A ship's or a place's name: words, so nothing that works as a web address. */
export function words(v: unknown, most = 40): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length <= most && /^[\p{L}][\p{L} '&-]*$/u.test(s) ? s : null;
}

/** Only what the Bugle prints, in the sizes a real run can have. Null: not a run. `unnamed`: "ocean/pirate" of who never wants to be named. */
export function cleanFacts(sent: unknown, unnamed: ReadonlySet<string>, now: number): Facts | null {
  const x = obj(sent), ocean = String(x.ocean ?? ""), captain = normalizePirateName(String(x.captain ?? "")), day = String(x.day ?? "");
  if (!isOcean(ocean) || !captain || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  const at = Date.parse(`${day}T12:00:00Z`);
  if (!Number.isFinite(at) || Math.abs(at / 1000 - now) > 3 * 86_400) return null;
  const pirate = (v: unknown): string | null => { const n = normalizePirateName(String(v ?? "")); return n && (unnamed.has(`${ocean}/${n}`.toLowerCase()) ? "" : n); };
  const pirates = (v: unknown) => { const all = list(v, 200).map(pirate).filter((n): n is string => n !== null); return [...new Set(all.filter(Boolean)), ...all.filter((n) => !n)]; };
  const seen = (v: unknown) => pirates(v).filter(Boolean);
  const counts = (v: unknown, most: number) => { const out: Record<string, number> = {}; for (const [k, n] of Object.entries(obj(v)).slice(0, 200)) { const p = pirate(k), c = num(n, most); if (p !== null && c) out[p] = (out[p] ?? 0) + c; } return out; };
  const crew = pirates(x.crew); if (!crew.includes(captain) && !unnamed.has(`${ocean}/${captain}`.toLowerCase())) crew.unshift(captain);
  const reg = obj(x.regular), regular = pirate(reg.name);
  const base = {
    ocean, captain, ship: words(x.ship), day, hour: num(x.hour, 23), minutes: maybeNum(x.minutes, 5_000), crew, stayed: seen(x.stayed).filter((n) => crew.includes(n)), fresh: seen(x.fresh).filter((n) => n !== captain && crew.includes(n)),
    regular: regular && crew.includes(regular) && num(reg.trips, 1000) >= 10 ? { name: regular, trips: num(reg.trips, 1000) } : null, sunk: x.sunk === true,
  };
  if (x.kind === "pillage") {
    const battles = list(x.battles, 100).map(obj).map((b) => ({ name: words(b.name) ?? "Mystery Ship", type: words(b.type, 24)?.toLowerCase() ?? null, win: b.win === true, poe: maybeNum(b.poe, 1_000_000), greedies: counts(b.greedies, 100) }));
    if (!battles.length) return null;
    const ex = list(x.ex, 12).map(obj).filter((e) => Object.hasOwn(JOKES.exp, String(e.kind))).map((e) => ({ kind: String(e.kind) as ExpeditionKind, king: KINGS.find((k) => k === e.king) ?? null, won: e.won === true, after: num(e.after, battles.length) }));
    return { ...base, kind: "pillage", battles, ex, rumOut: x.rumOut === true };
  }
  if (x.kind === "kraken") {
    const entries = list(x.entries, 40).map(obj).map((e) => ({ ink: num(e.ink, 1000), eggs: num(e.eggs, 1000), pods: num(e.pods, 1000), other: num(e.other, 1000), bombs: num(e.bombs, 500) }));
    return entries.length ? { ...base, kind: "kraken", entries, by: counts(x.by, 1000), lost: x.lost === true } : null;
  }
  if (x.kind === "atlantis") {
    const b = obj(x.boxes), boxes = { sunken: num(b.sunken, 100_000), ancient: num(b.ancient, 100_000), ante: num(b.ante, 100_000) };
    return { ...base, kind: "atlantis", place: words(x.place, 60), segments: num(x.segments, 200), citadels: num(x.citadels, 50), boxes: boxes.sunken + boxes.ancient + boxes.ante ? boxes : null };
  }
  return null;
}

// ---------- The app's side ----------

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // without the ones that look alike
function newCode(): string { return [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b % LETTERS.length]).join(""); }
const hiddenOf = (r: Row) => new Set(read<string[]>(r.hidden) ?? []);

async function unnamedOf(db: Db): Promise<Set<string>> {
  return new Set((await db.prepare("SELECT key FROM pirate_page_unnamed").all<{ key: string }>()).results.map((r) => r.key));
}
/** Names off this issue, and names that never go on a page. */
const hiddenIn = (r: Row, o: Issue, unnamed: Set<string>) => new Set([...hiddenOf(r), ...[...unnamed].filter((k) => k.startsWith(`${o.ocean.toLowerCase()}/`)).map((k) => k.slice(o.ocean.length + 1))]);
/** The headline as the app types it in the game's chat: plain letters, short, and nothing that looks like a web address or a command. */
export const chatHeadline = (o: Issue, hidden: ReadonlySet<string>) => named(o.head, hidden).normalize("NFKD").replace(/[‘’]/g, "'").replace(/[“”]/g, "'").replace(/[^A-Za-z0-9 ,:!?'%&.-]/g, "").replace(/\.(?=\S)/g, "").replace(/\s+/g, " ").trim().slice(0, 100);

/** /api/bugle…: only for the app's sign-in, and only your own issues. */
export async function handleBugleApi(request: Request, env: ModEnv, pathname: string): Promise<Response> {
  const s = await requestSession(request, env.SESSION_SECRET);
  if (!s || s.kind !== "app") return json({ error: "Sign in with Discord first." }, 401);
  if (request.method !== "POST") return json({ error: "not_found" }, 404);
  const text = await request.text(), db = env.DB, now = nowSeconds(), what = pathname.slice("/api/bugle".length);
  if (text.length > MOST_BYTES) return json({ error: "That's too much for one newspaper." }, 413);
  const body = obj(read(text));
  if (what === "/delete") {
    const gone = await db.prepare("DELETE FROM bugles WHERE code = ? AND owner = ?").bind(String(body.code ?? ""), s.uid).run();
    return json({ ok: true, deleted: !!gone.meta.changes });
  }
  if (what !== "") return json({ error: "not_found" }, 404);
  const run = String(body.run ?? "");
  if (!/^[\w:.-]{4,80}$/.test(run)) return json({ error: "That isn't a run." }, 400);
  const unnamed = await unnamedOf(db), facts = cleanFacts(body.facts, unnamed, now);
  if (!facts) return json({ error: "There's nothing to print about that run." }, 400);
  const mine = () => db.prepare("SELECT * FROM bugles WHERE owner = ? AND run = ?").bind(s.uid, run).first<Row>();
  const answer = (r: Row) => { const o = read<Issue>(r.issue)!; return json({ ok: true, code: r.code, headline: chatHeadline(o, hiddenIn(r, o, unnamed)) }); };

  const had = await mine();
  if (had) { // the same run again: the same issue, with an Atlantis haul's newer numbers
    const o = read<Issue>(had.issue);
    if (o && facts.kind === "atlantis" && o.scene !== "l-blank") {
      had.issue = JSON.stringify({ ...o, ...haulOf(facts as AtlantisFacts) });
      await db.prepare("UPDATE bugles SET issue = ? WHERE code = ?").bind(had.issue, had.code).run();
    }
    return answer(had);
  }
  const today = await db.prepare("SELECT COUNT(*) AS n FROM bugles WHERE owner = ? AND created_at > ?").bind(s.uid, now - 86_400).first<{ n: number }>();
  if ((today?.n ?? 0) >= MOST_A_DAY) return json({ error: `That's ${MOST_A_DAY} issues today. The press needs a rest.` }, 429);
  const recent = (await db.prepare("SELECT keys FROM bugles WHERE owner = ? ORDER BY created_at DESC LIMIT ?").bind(s.uid, MEMORY).all<{ keys: string }>()).results.flatMap((r) => read<string[]>(r.keys) ?? []);
  const { issue, keys } = press(facts, crypto.getRandomValues(new Int32Array(1))[0], recent);
  await db.prepare("INSERT OR IGNORE INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newCode(), s.uid, run, JSON.stringify(issue), JSON.stringify(keys), now).run();
  const made = await mine();
  return made ? answer(made) : json({ error: "The press jammed. Please try again." }, 503);
}

// ---------- The pages people see ----------

const headers = (form: boolean) => ({
  "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": `default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action ${form ? "'self'" : "'none'"}; frame-ancestors 'none'`,
});
const html = (title: string, about: string, picture: string, body: string, status = 200, form = false) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><meta property="og:type" content="article"><meta property="og:site_name" content="The Barnacle Bugle"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="https://barnacle.here${picture}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/bugle/bugle.css"></head><body>${body}</body></html>`, { status, headers: headers(form) });
const nothing = () => html("No paper here · The Barnacle Bugle", "The funny newspaper of the seas, from Barnacle.", "/img/social-card.png",
  notePage("This paper has sunk", `<p>Every issue of The Barnacle Bugle goes to the bottom of the sea after 30 days, and captains can sink one sooner. Barney reads the old ones down there.</p><p><a class="btn" href="/download">Get yer own ship in the news</a></p>`), 404);

/** barnacle.here/bugle/<code>, and /names under it. Null: not the Bugle's address. */
export async function handleBugle(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), m = /^\/bugle\/([a-z0-9]{6})(\/names)?\/?$/i.exec(url.pathname);
  if (!m) return null;
  const code = m[1].toLowerCase(), names = !!m[2], post = request.method === "POST";
  if (request.method !== "GET" && request.method !== "HEAD" && !(post && names)) return new Response("Not allowed", { status: 405, headers: { Allow: names ? "GET, HEAD, POST" : "GET, HEAD" } });
  let row: Row | null = null;
  try { row = await db.prepare("SELECT * FROM bugles WHERE code = ? AND created_at > ?").bind(code, nowSeconds() - BUGLE_DAYS * 86_400).first<Row>(); } catch { /* migration 0018 not run yet: there are no issues */ }
  const issue = read<Issue>(row?.issue);
  if (!row || !issue || (await isBanned(db, row.owner))) return nothing();
  if (names) {
    let note = "";
    if (post) {
      const name = normalizePirateName(String((await request.formData().catch(() => null))?.get("name") ?? "")), one = new Set([name?.toLowerCase() ?? ""]);
      if (!name) note = "That isn't a pirate's name: one word, only letters.";
      else if (hiddenOf(row).has(name.toLowerCase())) note = `${name} is already off this issue.`;
      else if (![...issue.story, ...issue.wanted.flat(), issue.head, issue.sub, issue.captain, issue.stop?.text ?? "", issue.stop?.head ?? ""].some((t) => isNamed(t, one))) note = `${name} isn't in this issue.`;
      else {
        await db.prepare("UPDATE bugles SET hidden = ? WHERE code = ?").bind(JSON.stringify([...hiddenOf(row), name.toLowerCase()]), code).run();
        note = `Done. ${name} is off this issue.`;
      }
    }
    return html("Take a name off · The Barnacle Bugle", "Leave your pirate's name off one issue.", "/img/social-card.png", namesForm(code, note), 200, true);
  }
  const hidden = hiddenIn(row, issue, await unnamedOf(db));
  const page = await db.prepare("SELECT address FROM pirate_pages WHERE key = ? AND owner = ? AND is_on = 1 AND paused = 0 AND taken_down = 0").bind(`${issue.ocean}/${issue.captain.slice(2, -2)}`.toLowerCase(), row.owner).first<{ address: string }>().catch(() => null);
  return html(named(issue.head, hidden), issue.sub ? named(issue.sub, hidden) : `${issue.title}, ${issue.date}`, `/bugle/${issue.scene}.png`, issuePage(issue, code, hidden, page && !isNamed(issue.captain, hidden) ? `/${page.address}` : null));
}

// ---------- Cleaning up, and the admin page ----------

export const cleanBugles = (db: Db, now: number): DbStatement => db.prepare("DELETE FROM bugles WHERE created_at < ?").bind(now - BUGLE_DAYS * 86_400);

export async function buglesSection(db: Db, btn: (label: string, fields: Record<string, string>, cls?: string) => string, when: (s: number) => string, token: string): Promise<string> {
  try {
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM bugles").first<{ n: number }>())?.n ?? 0;
    const rows = (await db.prepare("SELECT * FROM bugles ORDER BY created_at DESC LIMIT 20").all<Row>()).results;
    return `<h2 id="bugle">The Barnacle Bugle (${n})</h2><p class="quiet small">Every issue is deleted after ${BUGLE_DAYS} days. A name that's left off everybody's pages (above) is left off here too.</p>
${rows.length ? `<table><tr><th>Issue</th><th>Headline</th><th>Captain</th><th>Printed</th><th></th></tr>${rows.map((r) => { const o = read<Issue>(r.issue); return `<tr><td><a href="https://barnacle.here/bugle/${esc(r.code)}">${esc(r.code)}</a></td><td>${esc(o ? named(o.head, new Set()) : "")}</td><td>${esc(o ? named(o.captain, new Set()) : "")} <span class="quiet small">${esc(r.owner)}</span></td><td>${when(r.created_at)}</td><td>${btn("Delete", { action: "bugle-delete", id: r.code, back: "/admin#bugle" }, "danger")}</td></tr>`; }).join("")}</table>` : ""}
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="bugle-delete"><input type="hidden" name="back" value="/admin#bugle"><p>barnacle.here/bugle/<input name="id" maxlength="6" pattern="[a-z0-9]{6}" aria-label="Issue" required> <button>Delete this issue</button></p></form>`;
  } catch { return ""; } // migration 0018 not run yet
}
export async function bugleAction(db: Db, action: string, id: string): Promise<string> {
  if (action !== "bugle-delete") return "Nothing changed.";
  return (await db.prepare("DELETE FROM bugles WHERE code = ?").bind(id).run()).meta.changes ? "The issue is deleted. Its link says the paper has sunk." : "Nothing changed: there's no such issue.";
}
