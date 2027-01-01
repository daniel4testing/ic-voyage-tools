// 1.8: The Barnacle Bugle: a funny newspaper page about one pillage, kraken hunt or Atlantis run, barnacle.here/bugle/<code>.
// The captain's app sends the run's facts when the booty is being divided, and posts the link in the crew's chat (or the
// captain copies it). Only pirates' names, ships and numbers are taken: never chat, never what a greedy was paid, never who
// was planked. The facts themselves aren't kept, only the finished issue, and that's deleted after 30 days (an ocean or
// special edition that's out: after a year).
import { blockadeNews } from "./bugle-blockades";
import { cleanFacts, obj } from "./bugle-facts";
import { haulOf, isNamed, named, press, type AtlantisFacts, type Issue } from "./bugle-press";
import { chatHeadline, newCode } from "./bugle-print";
import { FRESH, freshSince, hiddenIn, hiddenOf, html, nothing, read, unnamedOf, type Row } from "./bugle-shared";
import { discordCard, issuePage, namesForm } from "./bugle-view";
import type { Db, DbStatement } from "./db";
import { isBanned, json, requestSession, type ModEnv } from "./moderation";
import { normalizePirateName } from "./names";

const MOST_A_DAY = 40; // for each account
const MOST_BYTES = 60_000;
const MEMORY = 20; // issues of the same captain whose jokes wait their turn
const nowSeconds = () => Math.floor(Date.now() / 1000);

// ---------- The app's side ----------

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

/** barnacle.here/bugle/<code>, and /names under it. Null: not the Bugle's address. */
export async function handleBugle(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), m = /^\/bugle\/([a-z0-9]{6})(\/names)?\/?$/i.exec(url.pathname);
  if (!m) return null;
  const code = m[1].toLowerCase(), names = !!m[2], post = request.method === "POST";
  if (request.method !== "GET" && request.method !== "HEAD" && !(post && names)) return new Response("Not allowed", { status: 405, headers: { Allow: names ? "GET, HEAD, POST" : "GET, HEAD" } });
  let row: Row | null = null;
  try { row = await db.prepare(`SELECT * FROM bugles WHERE code = ? AND ${FRESH}`).bind(code, ...freshSince(nowSeconds())).first<Row>(); } catch { /* migration 0018 not run yet: there are no issues */ }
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
    discordCard(issue, `https://barnacle.here/bugle/${code}${draft ? `?draft=${draft}` : ""}`, hidden), "",
    // A paper about an ocean or a chat that names no pirate may be found with a search engine. All others ask to be left out
    issue.edition && !draft && !issue.edition.unlisted && !/\[\[[^"[]/.test(row.issue) ? `/bugle/${code}` : "");
}

// ---------- Cleaning up ----------

export const cleanBugles = (db: Db, now: number): DbStatement => db.prepare(`DELETE FROM bugles WHERE NOT ${FRESH}`).bind(...freshSince(now));
