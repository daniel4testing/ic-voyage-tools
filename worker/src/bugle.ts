// 1.8: The Barnacle Bugle: a funny newspaper page about one pillage, kraken hunt or Atlantis run, barnacle.here/bugle/<code>.
// The captain's app sends the run's facts when the booty is being divided, and posts the link in the crew's chat (or the
// captain copies it). Only pirates' names, ships and numbers are taken: never chat, never what a greedy was paid, never who
// was planked. The facts themselves aren't kept, only the finished issue, and that's deleted after 30 days.
import { blockadeNews } from "./bugle-blockades";
import { pressEdition, SECTIONS, withSections, type OpenPage, type SectionId } from "./bugle-edition";
import { cleanFacts, obj } from "./bugle-facts";
import { dayOf, marketDays, marketNote, type Told } from "./bugle-market";
import { haulOf, isNamed, named, press, type AtlantisFacts, type Issue } from "./bugle-press";
import { cleanSpecial, pressSpecial, SPECIAL_SECTIONS } from "./bugle-special";
import { discordCard, issuePage, namesForm, notePage } from "./bugle-view";
import { lastWeek } from "./crew-league";
import type { Db, DbStatement } from "./db";
import { esc, isBanned, json, requestSession, type ModEnv } from "./moderation";
import { OCEANS, normalizePirateName } from "./names";
import type { Content, Look } from "./page-view";

export const BUGLE_DAYS = 30;
const MOST_A_DAY = 40; // for each account
const MOST_BYTES = 60_000;
const MEMORY = 20; // issues of the same captain whose jokes wait their turn
const nowSeconds = () => Math.floor(Date.now() / 1000);
const read = <T>(text: string | null | undefined): T | null => { try { return text ? (JSON.parse(text) as T) : null; } catch { return null; } };
interface Row { code: string; owner: string; run: string; issue: string; keys: string; hidden: string; created_at: number }

// ---------- The app's side ----------

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // without the ones that look alike
function newCode(): string { return [...crypto.getRandomValues(new Uint8Array(6))].map((b) => LETTERS[b % LETTERS.length]).join(""); }
const hiddenOf = (r: Row) => new Set(read<string[]>(r.hidden) ?? []);

async function unnamedOf(db: Db): Promise<Set<string>> {
  return new Set((await db.prepare("SELECT key FROM pirate_page_unnamed").all<{ key: string }>()).results.map((r) => r.key));
}
/** Names off this issue, and names that never go on a page. A special edition doesn't know its pirates' ocean, so there it's any ocean's. */
const hiddenIn = (r: Row, o: Issue, unnamed: Set<string>) => o.edition?.special ? new Set([...hiddenOf(r), ...[...unnamed].map((k) => k.slice(k.indexOf("/") + 1))]) : new Set([...hiddenOf(r), ...[...unnamed].filter((k) => k.startsWith(`${o.ocean.toLowerCase()}/`)).map((k) => k.slice(o.ocean.length + 1))]);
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
  const today = await db.prepare("SELECT COUNT(*) AS n FROM bugles WHERE owner = ? AND created_at > ? AND run NOT LIKE 'edition:%'").bind(s.uid, now - 86_400).first<{ n: number }>();
  if ((today?.n ?? 0) >= MOST_A_DAY) return json({ error: `That's ${MOST_A_DAY} issues today. The press needs a rest.` }, 429);
  const recent = (await db.prepare("SELECT keys FROM bugles WHERE owner = ? AND run NOT LIKE 'edition:%' ORDER BY created_at DESC LIMIT ?").bind(s.uid, MEMORY).all<{ keys: string }>()).results.flatMap((r) => read<string[]>(r.keys) ?? []);
  const { issue, keys } = press(facts, crypto.getRandomValues(new Int32Array(1))[0], recent, "real", await blockadeNews(db, facts.ocean, now));
  await db.prepare("INSERT OR IGNORE INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newCode(), s.uid, run, JSON.stringify(issue), JSON.stringify(keys), now).run();
  const made = await mine();
  return made ? answer(made) : json({ error: "The press jammed. Please try again." }, 503);
}

// ---------- The pages people see ----------

const headers = (form: boolean) => ({
  "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": `default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action ${form ? "'self'" : "'none'"}; frame-ancestors 'none'`,
});
const html = (title: string, about: string, picture: string, body: string, status = 200, form = false, card: string | null = null) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><meta property="og:type" content="article"><meta property="og:site_name" content="The Barnacle Bugle"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="https://barnacle.here${picture}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/bugle/bugle.css">${card ? `<script type="application/json" id="discord:component-embed">${card}</script>` : ""}</head><body>${body}</body></html>`, { status, headers: headers(form) });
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
  const draft = issue?.edition?.draft; // an ocean edition the admin hasn't published yet
  if (!row || !issue || (await isBanned(db, row.owner)) || (draft && (names || url.searchParams.get("draft") !== draft))) return nothing();
  if (names) {
    let note = "";
    if (post) {
      const name = normalizePirateName(String((await request.formData().catch(() => null))?.get("name") ?? "")), one = new Set([name?.toLowerCase() ?? ""]);
      if (!name) note = "That isn't a pirate's name: one word, only letters.";
      else if (hiddenOf(row).has(name.toLowerCase())) note = `${name} is already off this issue.`;
      else if (!isNamed(row.issue, one)) note = `${name} isn't in this issue.`;
      else {
        await db.prepare("UPDATE bugles SET hidden = ? WHERE code = ?").bind(JSON.stringify([...hiddenOf(row), name.toLowerCase()]), code).run();
        note = `Done. ${name} is off this issue.`;
      }
    }
    return html("Take a name off · The Barnacle Bugle", "Leave your pirate's name off one issue.", "/img/social-card.png", namesForm(code, note), 200, true);
  }
  const hidden = hiddenIn(row, issue, await unnamedOf(db));
  const page = await db.prepare("SELECT address FROM pirate_pages WHERE key = ? AND owner = ? AND is_on = 1 AND paused = 0 AND taken_down = 0").bind(`${issue.ocean}/${issue.captain.slice(2, -2)}`.toLowerCase(), row.owner).first<{ address: string }>().catch(() => null);
  return html(named(issue.head, hidden), issue.sub ? named(issue.sub, hidden) : `${issue.title}, ${issue.date}`, `/bugle/${issue.scene}.png`, issuePage(issue, code, hidden, page && !isNamed(issue.captain, hidden) ? `/${page.address}` : null), 200, false,
    discordCard(issue, `https://barnacle.here/bugle/${code}${draft ? `?draft=${draft}` : ""}`, hidden));
}

// ---------- Cleaning up, and the admin page ----------

export const cleanBugles = (db: Db, now: number): DbStatement => db.prepare("DELETE FROM bugles WHERE created_at < ?").bind(now - BUGLE_DAYS * 86_400);

/** The line to paste in the game's /global chat. */
const globalLine = (code: string, o: Issue, hidden: ReadonlySet<string>) => `/global Extra, extra! ${chatHeadline(o, hidden).replace(/[.!?]+$/, "")}. The Barnacle Bugle is out: https://barnacle.here/bugle/${code}`;

export async function buglesSection(db: Db, btn: (label: string, fields: Record<string, string>, cls?: string) => string, when: (s: number) => string, token: string): Promise<string> {
  try {
    const n = (await db.prepare("SELECT COUNT(*) AS n FROM bugles").first<{ n: number }>())?.n ?? 0;
    const rows = (await db.prepare("SELECT * FROM bugles ORDER BY created_at DESC LIMIT 20").all<Row>()).results;
    const editions = (await db.prepare("SELECT * FROM bugles WHERE run LIKE 'edition:%' ORDER BY created_at DESC LIMIT 10").all<Row>()).results.flatMap((row) => { const o = read<Issue>(row.issue); return o?.edition ? [{ row, o, draft: o.edition.draft }] : []; });
    const back = "/admin#bugle", form = `<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}">`;
    return `<h2 id="bugle">The Barnacle Bugle (${n})</h2>
<h3>Print an ocean edition</h3>
<p>A paper about a whole ocean, to share anywhere. It has last week's Crew League, the weekend's blockades, prices that went up or down, made-up news, and captains and hiring shoppes from pirate pages that are switched on. You see a draft first.</p>
<p class="quiet small">${esc(await marketNote(db))}</p>
${form}<input type="hidden" name="action" value="bugle-edition"><p><label>Ocean <select name="ocean">${OCEANS.map((o) => `<option>${o}</option>`).join("")}</select></label></p>
<p><label>Your own headline (or leave it to Barney)<br><input name="head" maxlength="${HEAD_MAX}" size="60"></label></p>
<p><label>A word from you (optional)<br><textarea name="note" maxlength="${NOTE_MAX}" rows="3" cols="60"></textarea></label></p>
<fieldset><legend>What goes in it</legend>${ticks(editions.find(({ o }) => !o.edition!.special)?.o.edition?.skip ?? [])}</fieldset><p><button>Print a draft</button></p></form>
<h3>Bring in a special edition</h3>
<p>A paper about a chat, written on your private page. Press Copy there, and paste it here. You see a draft first.</p>
${form}<input type="hidden" name="action" value="bugle-special"><p><label>The paper<br><textarea name="paper" rows="3" cols="60" required></textarea></label></p><p><button>Make it a draft</button></p></form>
<h3>Your editions</h3>
${editions.map(({ row, o, draft }) => `<h4>${esc(o.ocean)}, ${esc(o.date)}: ${esc(named(o.head, hiddenOf(row)))}</h4>
<p>${draft ? `<b>Draft.</b> Only this link opens it: <a href="https://barnacle.here/bugle/${esc(row.code)}?draft=${esc(draft)}">look at the draft</a>` : `<b>Published</b> ${when(row.created_at)}: <a href="https://barnacle.here/bugle/${esc(row.code)}">barnacle.here/bugle/${esc(row.code)}</a>`}</p>
${draft ? `<p>${btn("Publish it", { action: "bugle-publish", id: row.code, back })} ${o.edition!.special ? "" : btn("Print it again, with other jokes", { action: "bugle-again", id: row.code, back })} ${btn("Throw it away", { action: "bugle-delete", id: row.code, back }, "danger")}</p>` : `<p><label>For the game's chat (click it, then Ctrl+A and Ctrl+C)<br><input readonly size="90" value="${esc(globalLine(row.code, o, hiddenOf(row)))}"></label></p>`}
<details><summary>Choose what's in it</summary>${form}<input type="hidden" name="action" value="bugle-sections"><input type="hidden" name="id" value="${esc(row.code)}">${ticks(o.edition!.skip ?? [], o.edition!.special ? SPECIAL_SECTIONS : undefined)}<p><button>Save</button> <span class="quiet small">The link stays the same. If the headline is about something you leave out, you get a new one.</span></p></form></details>`).join("\n")}
<h3>The newest issues</h3><p class="quiet small">Every issue is deleted after ${BUGLE_DAYS} days. A name that's left off everybody's pages (above) is left off here too.</p>
${rows.length ? `<table><tr><th>Issue</th><th>Headline</th><th>Captain</th><th>Printed</th><th></th></tr>${rows.map((r) => { const o = read<Issue>(r.issue); return `<tr><td>${o?.edition?.draft ? esc(r.code) : `<a href="https://barnacle.here/bugle/${esc(r.code)}">${esc(r.code)}</a>`}</td><td>${esc(o ? named(o.head, new Set()) : "")}</td><td>${o?.edition ? `${o.edition.special ? "Special" : "Ocean"} edition${o.edition.draft ? ", draft" : ""}` : `${esc(o ? named(o.captain, new Set()) : "")} <span class="quiet small">${esc(r.owner)}</span>`}</td><td>${when(r.created_at)}</td><td>${btn("Delete", { action: "bugle-delete", id: r.code, back }, "danger")}</td></tr>`; }).join("")}</table>` : ""}
${form}<input type="hidden" name="action" value="bugle-delete"><p>barnacle.here/bugle/<input name="id" maxlength="6" pattern="[a-z0-9]{6}" aria-label="Issue" required> <button>Delete this issue</button></p></form>`;
  } catch { return ""; } // migration 0018 not run yet
}

/** The tick boxes on the admin page: ticked is in the paper. */
const ticks = (skip: readonly SectionId[], all: readonly SectionId[] = Object.keys(SECTIONS) as SectionId[]) => `<input type="hidden" name="sections" value="1">${all.map((s) => `<label class="tick"><input type="checkbox" name="show" value="${s}"${skip.includes(s) ? "" : " checked"}> ${esc(SECTIONS[s])}</label>`).join("<br>")}`;
/** The sections without a tick. */
const unticked = (form: FormData): SectionId[] => (form.get("sections") ? (Object.keys(SECTIONS) as SectionId[]).filter((s) => !form.getAll("show").includes(s)) : []);

const HEAD_MAX = 90, NOTE_MAX = 400;
const line = (v: unknown, most: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f[\]{}]+/g, " ").replace(/\s+/g, " ").trim().slice(0, most);

/** The pirate pages of an ocean that are on. Without pirates who don't want to be named, and without banned accounts. */
async function openPages(db: Db, ocean: string): Promise<OpenPage[]> {
  const rows = (await db.prepare("SELECT pirate, address, look, content FROM pirate_pages WHERE ocean = ? AND is_on = 1 AND paused = 0 AND taken_down = 0 AND key NOT IN (SELECT key FROM pirate_page_unnamed) AND owner NOT IN (SELECT user_id FROM banned_users) ORDER BY updated_at DESC LIMIT 60")
    .bind(ocean).all<{ pirate: string; address: string; look: string | null; content: string | null }>()).results;
  return rows.flatMap((r) => { const look = read<Look>(r.look), content = read<Content>(r.content); return look && content ? [{ pirate: r.pirate, address: r.address, look, content }] : []; });
}
/** The day in the game: its clock is California's. */
const gameDay = (now: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(now * 1000));
const newDraft = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);
/** The market news in this ocean's papers that are out. Drafts don't count: nobody has read them. */
async function toldBefore(db: Db, ocean: string): Promise<Told[]> {
  const rows = (await db.prepare("SELECT issue, created_at FROM bugles WHERE run LIKE 'edition:%' ORDER BY created_at DESC LIMIT 60").all<{ issue: string; created_at: number }>()).results;
  return rows.flatMap((r) => {
    const o = read<Issue>(r.issue), ed = o?.edition;
    return o?.ocean === ocean && ed?.market && !ed.draft && !ed.skip?.includes("market") ? [{ day: ed.market.day ?? dayOf(r.created_at), list: ed.market.list }] : [];
  });
}
async function printEdition(db: Db, ocean: string, head: string, note: string, skip: SectionId[], now: number): Promise<{ issue: Issue; keys: string[] }> {
  const recent = (await db.prepare("SELECT keys FROM bugles WHERE run LIKE 'edition:%' ORDER BY created_at DESC LIMIT 12").all<{ keys: string }>()).results.flatMap((r) => read<string[]>(r.keys) ?? []);
  const made = pressEdition({ ocean, day: gameDay(now), now: now * 1000, head, note, news: await blockadeNews(db, ocean, now), pages: await openPages(db, ocean), market: await marketDays(db, ocean, now), told: await toldBefore(db, ocean), league: await lastWeek(db, ocean, now), skip }, crypto.getRandomValues(new Int32Array(1))[0], recent);
  made.issue.edition!.draft = newDraft();
  return made;
}

/** What the admin page's buttons do. `admin`: the admin's own Discord ID, who an ocean edition belongs to. */
export async function bugleAction(db: Db, action: string, form: FormData, admin: string, now: number): Promise<string> {
  const id = String(form.get("id") ?? "");
  if (action === "bugle-delete") return (await db.prepare("DELETE FROM bugles WHERE code = ?").bind(id).run()).meta.changes ? "The issue is deleted. Its link says the paper has sunk." : "Nothing changed: there's no such issue.";
  if (action === "bugle-edition") {
    const ocean = String(form.get("ocean"));
    if (!(OCEANS as readonly string[]).includes(ocean)) return "Nothing printed: that isn't an ocean.";
    const { issue, keys } = await printEdition(db, ocean, line(form.get("head"), HEAD_MAX), line(form.get("note"), NOTE_MAX), unticked(form), now);
    issue.edition!.ownHead = !!line(form.get("head"), HEAD_MAX);
    await db.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newCode(), admin, `edition:${crypto.randomUUID()}`, JSON.stringify(issue), JSON.stringify(keys), now).run();
    return "The draft is printed. Look at it below, then publish it, or print it again.";
  }
  if (action === "bugle-special") {
    const text = String(form.get("paper") ?? ""), paper = text.length > MOST_BYTES ? "That's too much for one newspaper." : cleanSpecial(read(text.trim()));
    if (typeof paper === "string") return `Nothing printed. ${paper}`;
    const issue = pressSpecial(paper, gameDay(now));
    issue.edition!.draft = newDraft();
    await db.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, '[]', ?)").bind(newCode(), admin, `edition:${crypto.randomUUID()}`, JSON.stringify(issue), now).run();
    return "The special edition is a draft now. Look at it below, then publish it.";
  }
  const row = await db.prepare("SELECT * FROM bugles WHERE code = ? AND run LIKE 'edition:%'").bind(id).first<Row>(), was = read<Issue>(row?.issue);
  if (row && was?.edition && action === "bugle-sections") {
    await db.prepare("UPDATE bugles SET issue = ? WHERE code = ?").bind(JSON.stringify(withSections(was, unticked(form), crypto.getRandomValues(new Int32Array(1))[0])), id).run();
    return "Saved. The paper has only what you ticked, with the same link.";
  }
  if (!row || !was?.edition?.draft) return "Nothing changed: there's no such draft.";
  if (action === "bugle-again" && !was.edition.special) {
    const { issue, keys } = await printEdition(db, was.ocean, was.edition.ownHead ? was.head : "", was.edition.note, was.edition.skip ?? [], now);
    issue.edition!.ownHead = was.edition.ownHead;
    await db.prepare("UPDATE bugles SET issue = ?, keys = ?, created_at = ? WHERE code = ?").bind(JSON.stringify(issue), JSON.stringify(keys), now, id).run();
    return "Printed again. The draft has a new link, below.";
  }
  if (action === "bugle-publish") {
    delete was.edition.draft;
    await db.prepare("UPDATE bugles SET issue = ?, created_at = ? WHERE code = ?").bind(JSON.stringify(was), now, id).run();
    return "It's out! The line for the game's chat is below.";
  }
  return "Nothing changed.";
}
