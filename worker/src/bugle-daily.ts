// A paper a day: once a day the timer prints a draft for each ocean the admin ticked, and the bot sends the admin a DM about
// it with two buttons. Nothing goes out by itself: readers only ever get what the admin published.
import { postPaper } from "./bugle-news";
import { lastWeek } from "./crew-league";
import { gameDay, globalLine, newCode, printEdition, putOut } from "./bugle-print";
import { hiddenOf, read, type Row } from "./bugle-shared";
import { named, type Issue } from "./bugle-press";
import type { Db } from "./db";
import { EPHEMERAL, ResponseType, type Interaction, type InteractionResponse } from "./discord";
import { dmAdmin, esc, type ModEnv } from "./moderation";
import { OCEANS } from "./names";

/** From 10:00 UTC the day's market prices come in. Without them the draft waits until 13:00, and is then printed anyway. */
const FIRST = 10, LAST = 13;
/** On a Monday the draft waits for the weekend: the last blockades are over by 12:00 UTC, and then the crews are read one by one,
 *  which takes Emerald about four hours. At 18:00 it's printed without the league's table if that isn't there. */
const WEEKEND_OVER = 12, LAST_MONDAY = 18;
/** `edition:daily:…` is a draft nobody has touched: tomorrow's takes its place. Whatever the admin changes in it makes it his own. */
const DAILY = "edition:daily:";
export const KEEP = `run = CASE WHEN run LIKE '${DAILY}%' THEN 'edition:' || substr(run, ${DAILY.length + 1}) ELSE run END`;
const SITE = "https://barnacle.here", ADMIN_PAGE = "https://lists.barnacle.here/admin#bugle";

/** At most one draft in one run of the timer. True: it printed one. */
export async function dailyDraft(env: ModEnv, now: number): Promise<boolean> {
  const db = env.DB, hour = new Date(now * 1000).getUTCHours(), day = gameDay(now);
  if (hour < FIRST || !env.ADMIN_DISCORD_ID) return false;
  let ocean = "";
  try {
    const due = (await db.prepare("SELECT ocean FROM bugle_daily WHERE day < ? ORDER BY ocean").bind(day).all<{ ocean: string }>()).results;
    const monday = new Date(`${day}T12:00:00Z`).getUTCDay() === 1;
    for (const d of due) {
      if (monday && hour < LAST_MONDAY && (hour < WEEKEND_OVER || !(await lastWeek(db, d.ocean, now)))) continue;
      if (hour < LAST && !(await db.prepare("SELECT 1 AS x FROM market_days WHERE ocean = ? AND day = ?").bind(d.ocean, new Date(now * 1000).toISOString().slice(0, 10)).first())) continue;
      // Taken first, so two runs of the timer never print two
      if ((await db.prepare("UPDATE bugle_daily SET day = ? WHERE ocean = ? AND day < ?").bind(day, d.ocean, day).run()).meta.changes) { ocean = d.ocean; break; }
    }
    if (!ocean) return false;
    await db.prepare(`DELETE FROM bugles WHERE run LIKE '${DAILY}' || ? || ':%' AND json_extract(issue, '$.edition.draft') IS NOT NULL`).bind(ocean).run();
    // The admin was first today: no second one
    const last = await db.prepare("SELECT created_at FROM bugles WHERE run LIKE 'edition:%' AND json_extract(issue, '$.ocean') = ? AND json_extract(issue, '$.edition.special') IS NULL AND json_extract(issue, '$.edition.unlisted') IS NULL ORDER BY created_at DESC LIMIT 1").bind(ocean).first<{ created_at: number }>();
    if (last && gameDay(last.created_at) === day) return false;
    const { issue, keys } = await printEdition(db, ocean, "", "", [], now), code = newCode();
    await db.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(code, env.ADMIN_DISCORD_ID, `${DAILY}${ocean}:${day}`, JSON.stringify(issue), JSON.stringify(keys), now).run();
    await dmAdmin(env, draftNote(code, ocean, issue), draftButtons(code, issue)).catch(() => false);
    return true;
  } catch (err) {
    if (/no such table/i.test(String(err))) return false; // migration 0025 not run yet
    console.warn("The Bugle's daily draft:", err instanceof Error ? err.message : err);
    if (ocean) await dmAdmin(env, `The press jammed: there's no Bugle draft for ${ocean} today. You can print one yourself: ${ADMIN_PAGE}`).catch(() => false);
    return false;
  }
}

const flat = (s: string) => s.replace(/[\\`*_~|<>[\]()#@]/g, "\\$&");
function draftNote(code: string, ocean: string, o: Issue): string {
  const ed = o.edition!, n = ed.fresh ?? 0;
  return `📰 **Today's Bugle for ${ocean} is ready to read.** It's a draft, so nobody else has seen it.
> ${flat(named(o.head, new Set()))}
${n ? `There ${n === 1 ? "is 1 piece" : `are ${n} pieces`} of real news in it.` : "**No real news today, only jokes.** You may want to skip this one."}
Read it: <${SITE}/bugle/${code}?draft=${ed.draft}>
Change it: <${ADMIN_PAGE}>
If you leave it alone, tomorrow's draft takes its place.`;
}
const draftButtons = (code: string, o: Issue) => [{ type: 1, components: [
  { type: 2, style: 3, label: "Publish it", custom_id: `bugle-out:${code}:${o.edition!.draft}` },
  { type: 2, style: 5, label: "Read the draft", url: `${SITE}/bugle/${code}?draft=${o.edition!.draft}` },
  { type: 2, style: 2, label: "Throw it away", custom_id: `bugle-bin:${code}:${o.edition!.draft}` },
] }];

const BUTTON = /^bugle-(out|bin):([a-z0-9]{6}):([0-9a-f]{16})$/;
export const isDraftButton = (id: string | undefined) => !!id && BUTTON.test(id);
/** The buttons under the DM. Only for the admin, and only for the draft the DM was about. `later`: work for after the answer, which Discord wants within three seconds. */
export async function handleDraftButton(i: Interaction, env: ModEnv, later: (work: Promise<unknown>) => void, now: number): Promise<InteractionResponse> {
  const [, what, code, draft] = BUTTON.exec(i.data?.custom_id ?? "")!, db = env.DB;
  const say = (content: string): InteractionResponse => ({ type: ResponseType.UPDATE_MESSAGE, data: { content, allowed_mentions: { parse: [] }, components: [] } });
  if (!env.ADMIN_DISCORD_ID || (i.member?.user ?? i.user)?.id !== env.ADMIN_DISCORD_ID) return { type: ResponseType.CHANNEL_MESSAGE, data: { content: "Only the editor can press that.", flags: EPHEMERAL, allowed_mentions: { parse: [] } } };
  const row = await db.prepare("SELECT * FROM bugles WHERE code = ? AND run LIKE 'edition:%'").bind(code).first<Row>(), o = read<Issue>(row?.issue), ed = o?.edition;
  if (!row || !o || !ed) return say("That draft is gone: it was thrown away, or a newer one took its place.");
  if (!ed.draft) return say(`It's already out: ${SITE}/bugle/${code}`);
  if (ed.draft !== draft) return say(`You've printed this one again since, so I left it alone. The newest is on the admin page: <${ADMIN_PAGE}>`);
  if (what === "bin") {
    await db.prepare("DELETE FROM bugles WHERE code = ? AND json_extract(issue, '$.edition.draft') = ?").bind(code, draft).run();
    return say("Thrown away. No Bugle today, and nobody will know.");
  }
  const out = await putOut(db, row, now);
  if (!out) return say(`It's already out: ${SITE}/bugle/${code}`);
  later(postPaper(env, out).then((said) => (/isn't in Discord|couldn't/.test(said) ? dmAdmin(env, said.trim()) : false)).catch(() => false));
  return say(`It's out! ${SITE}/bugle/${code}\nFor the game's chat:\n\`${globalLine(code, o, hiddenOf(row)).replace(/`/g, "'")}\``);
}

// ---------- On the admin page ----------

/** Which oceans get a draft each day. */
export async function dailyForm(db: Db, form: string): Promise<string> {
  let on: string[];
  try { on = (await db.prepare("SELECT ocean FROM bugle_daily").all<{ ocean: string }>()).results.map((r) => r.ocean); }
  catch { return `<p>The daily draft isn't ready yet: the database needs <code>migrations/0025_bugle_daily.sql</code>.</p>`; }
  return `${form}<input type="hidden" name="action" value="bugle-daily"><fieldset><legend>A draft every day for</legend>${OCEANS.map((o) => `<label class="tick"><input type="checkbox" name="daily" value="${esc(o)}"${on.includes(o) ? " checked" : ""}> ${esc(o)}</label>`).join("<br>")}</fieldset>
<p class="quiet small">It's printed in the morning, and the bot sends you a DM with a button to publish it. Nothing goes out by itself. A draft you leave alone makes way for the next day's.</p><p><button>Save</button></p></form>`;
}
export async function setDaily(db: Db, chosen: string[], now: number): Promise<string> {
  const want = OCEANS.filter((o) => chosen.includes(o)), have = (await db.prepare("SELECT ocean FROM bugle_daily").all<{ ocean: string }>()).results.map((r) => r.ocean);
  for (const o of have) if (!(want as string[]).includes(o)) await db.prepare("DELETE FROM bugle_daily WHERE ocean = ?").bind(o).run();
  // Ticked today: the first one comes tomorrow morning, not in five minutes
  for (const o of want) if (!have.includes(o)) await db.prepare("INSERT INTO bugle_daily (ocean, day) VALUES (?, ?)").bind(o, gameDay(now)).run();
  return want.length ? `Saved. There's a draft every morning for ${want.join(", ")}.` : "Saved. No more daily drafts.";
}
