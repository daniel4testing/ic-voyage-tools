// 1.8: anonymous daily totals for Barnacle Lite, barnacle.here/try, and nothing else on the site or in the app.
// The page says "one more visit" or "still open after 5 minutes" and we add one to that day's number. No cookie, no ID, no
// address and nothing from a chat log comes with it or is kept, so we can't tell who it was or whether they came back.
import type { Db } from "./db";
import type { LimitEnv } from "./gate";

/** What can be counted, and its heading on the admin page. */
const COUNTED: [string, string][] = [["visit", "Opened"], ["m1", "1 min"], ["m5", "5 min"], ["m15", "15 min"], ["m60", "1 hour"], ["demo", "Demo to the end"], ["log", "Own chat log"], ["get", "Download"]];
const MOST = 100_000; // a day's number stops there, so nobody can fill the database with nonsense
const KEEP_DAYS = 400, SHOW_DAYS = 14;
const day = (now: number) => new Date(now * 1000).toISOString().slice(0, 10);

export interface CountEnv extends LimitEnv { DB?: Db }

/** POST /try/count?what=visit. Always the same empty answer: the page has nothing to do with it. */
export async function countTry(request: Request, env: CountEnv, now: number): Promise<Response> {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  const what = new URL(request.url).searchParams.get("what") ?? "";
  // Only our own page may count, and only so many in a minute, all visitors together: no address is looked at
  if (!env.DB || !COUNTED.some(([w]) => w === what) || request.headers.get("sec-fetch-site") !== "same-origin") return done;
  try {
    if (env.API_LIMIT && !(await env.API_LIMIT.limit({ key: "try-count" })).success) return done;
    await env.DB.prepare("INSERT INTO try_days (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1 WHERE n < ?").bind(day(now), what, MOST).run();
  } catch (err) { console.warn("Not counted:", err instanceof Error ? err.message : err); } // e.g. migration 0020 not run yet
  return done;
}

export const cleanTry = (db: Db, now: number) => db.prepare("DELETE FROM try_days WHERE day < ?").bind(day(now - KEEP_DAYS * 86_400));

/** The admin page's table: the last two weeks, and the last 30 days together. */
export async function trySection(db: Db, now: number): Promise<string> {
  const head = `<h2 id="try">Barnacle in the browser</h2>`;
  let rows: { day: string; what: string; n: number }[];
  try { rows = (await db.prepare("SELECT day, what, n FROM try_days WHERE day > ?").bind(day(now - 30 * 86_400)).all<{ day: string; what: string; n: number }>()).results; }
  catch (err) {
    if (!/no such table/i.test(err instanceof Error ? err.message : String(err))) throw err;
    return `${head}<p>Not set up yet: the database needs <code>migrations/0020_try_days.sql</code>.</p>`;
  }
  const cells = (some: typeof rows) => COUNTED.map(([w]) => `<td>${some.filter((r) => r.what === w).reduce((sum, r) => sum + r.n, 0)}</td>`).join("");
  const days = Array.from({ length: SHOW_DAYS }, (_, i) => day(now - i * 86_400));
  return `${head}
<p class="quiet small">Totals for <a href="https://barnacle.here/try">barnacle.here/try</a>, by UTC day. "5 min" is how many stayed open at least that long. Opening the page again counts again, because it can't tell who came back.</p>
<div style="overflow-x:auto"><table><tr><th>Day</th>${COUNTED.map(([, name]) => `<th>${name}</th>`).join("")}</tr>
<tr><td><b>Last 30 days</b></td>${cells(rows)}</tr>
${days.map((d) => `<tr><td>${d}</td>${cells(rows.filter((r) => r.day === d))}</tr>`).join("\n")}</table></div>`;
}
