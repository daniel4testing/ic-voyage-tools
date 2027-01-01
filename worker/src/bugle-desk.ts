// The Bugle on the admin page: the drafts, printing new ones, every paper that's out, who gets them, and crews' own papers.
import { KEEP, dailyForm, setDaily } from "./bugle-daily";
import { SECTIONS, withSections, type SectionId } from "./bugle-edition";
import { marketNote } from "./bugle-market";
import { deletePost, postButtonMessage, postPaper, postsOf, readersSection, removeChannel, setChannel, type Channel } from "./bugle-news";
import { named, type Issue } from "./bugle-press";
import { gameDay, globalLine, newCode, newDraft, printEdition, putOut, takeBack } from "./bugle-print";
import { pressRelease, RELEASES } from "./bugle-releases";
import { BUGLE_DAYS, EDITION_DAYS, hiddenOf, read, type Row } from "./bugle-shared";
import { cleanSpecial, pressSpecial, SPECIAL_SECTIONS } from "./bugle-special";
import type { Db } from "./db";
import { esc, type ModEnv } from "./moderation";
import { OCEANS } from "./names";

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;
const back = "/admin#bugle", HEAD_MAX = 90, NOTE_MAX = 400, MOST_BYTES = 60_000, A_PAGE = 20;
const seed = () => crypto.getRandomValues(new Int32Array(1))[0];
const line = (v: unknown, most: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f[\]{}]+/g, " ").replace(/\s+/g, " ").trim().slice(0, most);
const IS_DRAFT = "json_extract(issue, '$.edition.draft') IS NOT NULL";

/** The tick boxes: ticked is in the paper. */
const ticks = (skip: readonly SectionId[], all: readonly SectionId[] = Object.keys(SECTIONS) as SectionId[]) => `<input type="hidden" name="sections" value="1">${all.map((s) => `<label class="tick"><input type="checkbox" name="show" value="${s}"${skip.includes(s) ? "" : " checked"}> ${esc(SECTIONS[s])}</label>`).join("<br>")}`;
/** The sections without a tick. */
const unticked = (form: FormData): SectionId[] => (form.get("sections") ? (Object.keys(SECTIONS) as SectionId[]).filter((s) => !form.getAll("show").includes(s)) : []);
const kind = (o: Issue) => o.edition!.release ? `Barnacle ${o.edition!.release}` : o.edition!.special ? "Special" : o.ocean;

export interface DeskLook { /** Asks Discord for the server's channels. */ channels: (() => Promise<Channel[] | string>) | null; /** Which page of the papers that are out, from 1. */ page: number }
export async function buglesSection(db: Db, btn: Button, when: (s: number) => string, token: string, look: DeskLook): Promise<string> {
  try {
    const start = (action: string, id = "") => `<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}"><input type="hidden" name="action" value="${action}">${id ? `<input type="hidden" name="id" value="${esc(id)}">` : ""}`;
    const plainForm = `<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}">`;
    const list = async (sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<Row>()).results.flatMap((row) => { const o = read<Issue>(row.issue); return o?.edition ? [{ row, o, ed: o.edition }] : []; });
    const drafts = await list(`SELECT * FROM bugles WHERE run LIKE 'edition:%' AND ${IS_DRAFT} ORDER BY created_at DESC LIMIT 30`);
    const many = (await db.prepare(`SELECT COUNT(*) AS n FROM bugles WHERE run LIKE 'edition:%' AND NOT ${IS_DRAFT}`).first<{ n: number }>())?.n ?? 0, pages = Math.max(1, Math.ceil(many / A_PAGE)), page = Math.min(pages, Math.max(1, Math.floor(look.page) || 1));
    const out = await list(`SELECT * FROM bugles WHERE run LIKE 'edition:%' AND NOT ${IS_DRAFT} ORDER BY created_at DESC, code LIMIT ? OFFSET ?`, A_PAGE, (page - 1) * A_PAGE);
    const crews = (await db.prepare("SELECT * FROM bugles WHERE run NOT LIKE 'edition:%' ORDER BY created_at DESC LIMIT 20").all<Row>()).results, crewsMany = (await db.prepare("SELECT COUNT(*) AS n FROM bugles WHERE run NOT LIKE 'edition:%'").first<{ n: number }>())?.n ?? 0;
    const { channel, posted } = await postsOf(db), last = [...drafts, ...out].find(({ ed }) => !ed.special)?.ed.skip ?? [];
    const headForm = (row: Row, o: Issue) => `${start("bugle-head", row.code)}<p><label class="wide">Change the headline<br><input name="head" maxlength="${HEAD_MAX}" size="60" value="${esc(named(o.head, new Set()))}" required></label> <button>Save</button></p></form>`;
    const sections = (row: Row, o: Issue) => `${start("bugle-sections", row.code)}<fieldset><legend>What's in it</legend>${ticks(o.edition!.skip ?? [], o.edition!.special ? SPECIAL_SECTIONS : undefined)}</fieldset><p><button>Save</button> <span class="quiet small">The link stays the same. If the headline is about something you leave out, you get a new one.</span></p></form>`;
    const draftBox = ({ row, o, ed }: (typeof drafts)[number]) => `<h4>${esc(kind(o))}, ${esc(o.date)}: ${esc(named(o.head, hiddenOf(row)))}</h4>
<p><a href="https://barnacle.here/bugle/${esc(row.code)}?draft=${esc(ed.draft!)}">Look at the draft</a>. Only this link opens it.${ed.fresh === 0 ? " <b>No real news in it, only jokes.</b>" : ""}</p>
<p>${btn("Publish it", { action: "bugle-publish", id: row.code, back, ...(ed.release ? { release: ed.release } : {}) })} ${btn("Publish it as private", { action: "bugle-publish", id: row.code, back, private: "1", ...(ed.release ? { release: ed.release } : {}) })} ${ed.special ? "" : btn("Print it again, with other jokes", { action: "bugle-again", id: row.code, back })} ${btn("Throw it away", { action: "bugle-delete", id: row.code, back }, "danger")}</p>
<details><summary>Change it</summary>${headForm(row, o)}${sections(row, o)}</details>`;
    const outRow = ({ row, o, ed }: (typeof out)[number]) => `<tr><td>${when(row.created_at)}</td><td>${esc(kind(o))}</td><td><a href="https://barnacle.here/bugle/${esc(row.code)}">${esc(named(o.head, hiddenOf(row)))}</a>${ed.unlisted ? " <b>Private</b>" : ""}
<details><summary>Change it, or share it</summary><p><label class="wide">For the game's chat (click it, then Ctrl+A and Ctrl+C)<br><input readonly size="60" value="${esc(globalLine(row.code, o, hiddenOf(row)))}"></label></p>${headForm(row, o)}${sections(row, o)}<p>${ed.unlisted ? `${btn("Make it public", { action: "bugle-public", id: row.code, back })} <span class="quiet small">It goes in the archive and the feeds. The bot posts it, and readers get it if it's less than two days old.</span>` : `${btn("Make it private", { action: "bugle-private", id: row.code, back })} <span class="quiet small">Its link still works, but it leaves the archive, the feeds and the bot's channel. Feed readers and DMs that have it already keep it.</span>`}</p>
<p>${btn("Take it back", { action: "bugle-back", id: row.code, back })} <span class="quiet small">It becomes a draft again, and its link says the paper has sunk. Whoever got it already has read it.</span></p></details></td>
<td>${ed.unlisted ? "Private" : posted.has(row.code) ? "Posted" : channel ? btn("Post it in Discord", { action: "bugle-post", id: row.code, back }) : "No"}</td><td>${btn("Delete", { action: "bugle-delete", id: row.code, back }, "danger")}</td></tr>`;
    const turn = (n: number, words: string) => `<a href="/admin?papers=${n}#bugle-out">${words}</a>`;
    return `<h2 id="bugle">The Barnacle Bugle</h2>
<p><a href="#bugle-new">Print a new one</a> · <a href="#bugle-out">Papers that are out (${many})</a> · <a href="#bugle-who">Who gets it</a> · <a href="#bugle-crews">Crews' own papers (${crewsMany})</a></p>
<h3>Drafts (${drafts.length})</h3>
${drafts.map(draftBox).join("\n") || "<p>None right now.</p>"}
${await dailyForm(db, plainForm)}
<h3 id="bugle-new">Print a new one</h3>
<details><summary>An ocean edition</summary>
<p>It has the newest Crew League, the weekend's blockades, prices that went up or down, made-up news, and captains and hiring shoppes from pirate pages that are switched on. What an earlier paper of that ocean told already is left out. You see a draft first.</p>
<p class="quiet small">${esc(await marketNote(db))}</p>
${start("bugle-edition")}<p><label>Ocean <select name="ocean">${OCEANS.map((o) => `<option>${o}</option>`).join("")}</select></label></p>
<p><label class="wide">Your own headline (or leave it to Barney)<br><input name="head" maxlength="${HEAD_MAX}" size="60"></label></p>
<p><label class="wide">A word from you (optional)<br><textarea name="note" maxlength="${NOTE_MAX}" rows="3" cols="60"></textarea></label></p>
<fieldset><legend>What goes in it</legend>${ticks(last)}</fieldset><p><button>Print a draft</button></p></form></details>
<details><summary>A special edition, about a chat</summary>
<p>A paper about a chat, written on your private page. Press Copy there, and paste it here. You see a draft first.</p>
${start("bugle-special")}<p><label class="wide">The paper<br><textarea name="paper" rows="3" cols="60" required></textarea></label></p><p><button>Make it a draft</button></p></form></details>
<details><summary>A paper about a new Barnacle</summary>
<p>Already written. Make it a draft to read it, and publish it once everybody can download that version.</p>
<p>${Object.keys(RELEASES).map((v) => btn(`Make the ${v} paper a draft`, { action: "bugle-release", version: v, back })).join(" ")}</p></details>
<h3 id="bugle-out">Papers that are out (${many})</h3>
${out.length ? `<table class="stack"><tr><th>Published</th><th>Paper</th><th>Headline</th><th>In Discord</th><th></th></tr>${out.map(outRow).join("")}</table>` : "<p>None yet.</p>"}
${pages > 1 ? `<p>Page ${page} of ${pages}. ${[page > 1 ? turn(page - 1, "Newer papers") : "", page < pages ? turn(page + 1, "Older papers") : ""].filter(Boolean).join(" · ")}</p>` : ""}
<p class="quiet small">They stay for ${EDITION_DAYS} days. Drafts and crews' papers are deleted after ${BUGLE_DAYS}. A name that's left off everybody's pages (above) is left off here too.</p>
<div id="bugle-who">${await readersSection(db, token, btn, look.channels)}</div>
<h3 id="bugle-crews">Crews' own papers (${crewsMany})</h3>
${crews.length ? `<details><summary>The newest ${crews.length}</summary><table class="stack"><tr><th>Headline</th><th>Captain</th><th>Printed</th><th></th></tr>${crews.map((r) => { const o = read<Issue>(r.issue); return `<tr><td><a href="https://barnacle.here/bugle/${esc(r.code)}">${esc(o ? named(o.head, new Set()) : r.code)}</a></td><td>${esc(o ? named(o.captain, new Set()) : "")} <span class="quiet small">${esc(r.owner)}</span></td><td>${when(r.created_at)}</td><td>${btn("Delete", { action: "bugle-delete", id: r.code, back }, "danger")}</td></tr>`; }).join("")}</table></details>` : "<p>None right now.</p>"}
${start("bugle-delete")}<p>Delete any paper by its link: barnacle.here/bugle/<input name="id" maxlength="6" pattern="[a-z0-9]{6}" aria-label="Issue" required> <button>Delete this issue</button></p></form>`;
  } catch { return ""; } // migration 0018 not run yet
}

/** What the admin page's buttons do. `admin`: the admin's own Discord ID, who an edition belongs to. */
export async function bugleAction(env: ModEnv, action: string, form: FormData, admin: string, now: number): Promise<string> {
  const db = env.DB, id = String(form.get("id") ?? "");
  const add = (issue: Issue, keys: string[]) => db.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(newCode(), admin, `edition:${crypto.randomUUID()}`, JSON.stringify(issue), JSON.stringify(keys), now).run();
  if (action === "bugle-delete") {
    if (!(await db.prepare("DELETE FROM bugles WHERE code = ?").bind(id).run()).meta.changes) return "Nothing changed: there's no such issue.";
    return `The issue is deleted. Its link says the paper has sunk.${await deletePost(env, id)}`;
  }
  if (action === "bugle-channel") return setChannel(env, String(form.get("channel")));
  if (action === "bugle-channel-off") return removeChannel(db);
  if (action === "bugle-button") return postButtonMessage(env);
  if (action === "bugle-daily") return setDaily(db, form.getAll("daily").map(String), now);
  if (action === "bugle-edition") {
    const ocean = String(form.get("ocean"));
    if (!(OCEANS as readonly string[]).includes(ocean)) return "Nothing printed: that isn't an ocean.";
    const { issue, keys } = await printEdition(db, ocean, line(form.get("head"), HEAD_MAX), line(form.get("note"), NOTE_MAX), unticked(form), now);
    issue.edition!.ownHead = !!line(form.get("head"), HEAD_MAX);
    await add(issue, keys);
    return "The draft is printed. Look at it below, then publish it, or print it again.";
  }
  if (action === "bugle-special") {
    const text = String(form.get("paper") ?? ""), paper = text.length > MOST_BYTES ? "That's too much for one newspaper." : cleanSpecial(read(text.trim()));
    if (typeof paper === "string") return `Nothing printed. ${paper}`;
    const issue = pressSpecial(paper, gameDay(now));
    issue.edition!.draft = newDraft();
    await add(issue, []);
    return "The special edition is a draft now. Look at it below, then publish it.";
  }
  if (action === "bugle-release") {
    const issue = pressRelease(String(form.get("version")), gameDay(now));
    if (!issue) return "Nothing printed: there's no paper about that version.";
    issue.edition!.draft = newDraft();
    await add(issue, []);
    return "It's a draft now. Look at it below, and publish it once everybody can download that version.";
  }
  const row = await db.prepare("SELECT * FROM bugles WHERE code = ? AND run LIKE 'edition:%'").bind(id).first<Row>(), was = read<Issue>(row?.issue), ed = was?.edition;
  if (!row || !was || !ed) return "Nothing changed: there's no such paper.";
  const save = (o: Issue) => db.prepare(`UPDATE bugles SET issue = ?, ${KEEP} WHERE code = ?`).bind(JSON.stringify(o), id).run();
  const stays = (await postsOf(db)).posted.has(id) ? " The bot's post in Discord keeps the old headline." : "";
  if (action === "bugle-sections") {
    const o = withSections(was, unticked(form), seed());
    await save(o);
    return `Saved. The paper has only what you ticked, with the same link.${o.head === was.head ? "" : stays}`;
  }
  if (action === "bugle-head") {
    const head = line(form.get("head"), HEAD_MAX);
    if (!head) return "Nothing changed: a headline needs words.";
    if (head === named(was.head, new Set())) return "Nothing changed: that's the headline it has.";
    const { about: _, ...rest } = ed;
    await save({ ...was, head, edition: { ...rest, ownHead: true } });
    return `The headline is changed.${stays}`;
  }
  if (!ed.draft) {
    if (action === "bugle-post" && ed.unlisted) return "Nothing posted: this paper is private.";
    if (action === "bugle-post") return (await postPaper(env, row)).trim() || "Nothing posted: pick a channel first.";
    if (action === "bugle-private" || action === "bugle-public") {
      const hide = action === "bugle-private", { unlisted, ...rest } = ed;
      if (!!unlisted === hide) return `Nothing changed: it's ${hide ? "private" : "public"} already.`;
      const issue = JSON.stringify({ ...was, edition: hide ? { ...rest, unlisted: true } : rest });
      await db.prepare("UPDATE bugles SET issue = ? WHERE code = ?").bind(issue, id).run();
      return hide ? `It's private now: only its link opens it.${await deletePost(env, id)}` : `It's public now.${await postPaper(env, { ...row, issue })}`;
    }
    if (action === "bugle-back") { await takeBack(db, row, now); return `It's a draft again.${await deletePost(env, id)}`; }
    return "Nothing changed: that paper is out already.";
  }
  if (action === "bugle-again" && !ed.special) {
    const { issue, keys } = await printEdition(db, was.ocean, ed.ownHead ? named(was.head, new Set()) : "", ed.note, ed.skip ?? [], now);
    issue.edition!.ownHead = ed.ownHead;
    if (ed.out) issue.edition!.out = ed.out;
    await db.prepare(`UPDATE bugles SET issue = ?, keys = ?, created_at = ?, ${KEEP} WHERE code = ?`).bind(JSON.stringify(issue), JSON.stringify(keys), now, id).run();
    return "Printed again. The draft has a new link, below.";
  }
  if (action === "bugle-publish") {
    if (ed.release && form.get("sure") !== "1") return "Nothing published: say first that the new version can be downloaded.";
    const out = await putOut(db, row, now, form.get("private") === "1");
    if (out && form.get("private") === "1") return "It's out as private. Only its link opens it, and it isn't listed or sent anywhere.";
    return out ? `It's out! The line for the game's chat is below, under "Change it, or share it".${await postPaper(env, out)}` : "Nothing changed: it's out already.";
  }
  return "Nothing changed.";
}
