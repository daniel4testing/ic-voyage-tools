// barnacle.here/<ocean>, the ship's log, and its newest lines on the front page. The frame is league-shell.ts.
import { addDays, gameDay } from "./crew-league";
import type { Db } from "./db";
import { leagueHtml } from "./league-shell";
import { esc } from "./moderation";
import { OCEANS, type Ocean } from "./names";
import { ahead, entriesBefore, say, type Entry, type Tool } from "./ocean-log";

const DAYS = 10; // days with something in them, on one page
const line = (tool: Tool, title: string, text: string, link = "", picture = "") => `<div class="ev"><span class="t">${tool}</span><div><h3>${link ? `<a href="${esc(link)}">${esc(title)}</a>` : esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}</div>${picture ? `<img src="/bugle/${esc(picture)}.svg" alt="" width="1000" height="480" loading="lazy">` : ""}</div>`;
const entry = (e: Entry) => line(e.tool, e.title, e.text, e.link, e.picture);
/** "Today, January 1", and the year when it isn't this one. */
const dayName = (day: string, today: string) => `${day === today ? "Today, " : day === addDays(today, -1) ? "Yesterday, " : ""}${say(day, { month: "long", day: "numeric", ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }) })}`;

/** Null: not an ocean's address. */
export async function handleOceanLog(request: Request, db: Db): Promise<Response | null> {
  const url = new URL(request.url), word = /^\/([a-z]+)\/?$/i.exec(url.pathname)?.[1].toLowerCase(), o = OCEANS.find((x) => x.toLowerCase() === word);
  if (!o) return null;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  const now = Math.floor(Date.now() / 1000), today = gameDay(now), asked = url.searchParams.get("before") ?? "", before = /^\d{4}-\d\d-\d\d$/.test(asked) && asked <= today && !Number.isNaN(Date.parse(asked)) ? asked : null;
  const all = await entriesBefore(db, o, before ?? addDays(today, 1), now), days = [...new Set(all.map((e) => e.day))], shown = days.slice(0, DAYS), base = `/${o.toLowerCase()}`;
  const coming = before ? [] : await ahead(db, o, now).catch(() => []), newest = all.find((e) => !e.everywhere);
  const body = `<div class="log">${coming.length ? `<h2 class="day">Coming up</h2>${coming.map((a) => line(a.tool, `${a.day === today ? "Today" : say(a.day, { weekday: "long", month: "long", day: "numeric" })}: ${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}`, a.text)).join("")}` : ""}
${shown.map((d) => `<h2 class="day">${dayName(d, today)}</h2>${all.filter((e) => e.day === d).map(entry).join("")}`).join("")}${shown.length ? "" : `<h2 class="day">${before ? "That's the first page" : "Nothing yet"}</h2><p>${before ? "Before this, nobody was writing things down." : "Calm seas. Barney has sharpened his quill."}</p>`}</div>
${days.length > DAYS || before ? `<p class="turn">${before ? `<a href="${base}">The newest</a>` : ""}${days.length > DAYS ? `<a href="${base}?before=${shown[shown.length - 1]}">Earlier days</a>` : ""}</p>` : ""}`;
  const title = before ? `${o} Ocean before ${say(before, { month: "long", day: "numeric", year: "numeric" })}: the ship's log` : `${o} Ocean today: Puzzle Pirates news, leagues and prices`;
  return leagueHtml({ league: "log", ocean: o, title, about: `${newest ? `${newest.title}. ` : ""}What's happening on Puzzle Pirates' ${o} Ocean: blockades, crew battles, market prices and the Barnacle Bugle.`, address: before ? `${base}?before=${before}` : base, body, index: !before, picture: `/bugle/${newest?.picture ?? "battle"}.png` });
}

// ---------- The front page ----------

/** In help-site/index.html, where the newest lines go. What stands between the two marks is there for when they can't be read. */
export const SPOT = /<!--log-->[\s\S]*?<!--\/log-->/;
let kept: { at: number; html: string } | null = null;
/** The newest line of each ocean. Remembered for five minutes, so a busy front page doesn't read the database each time. */
export async function newestLines(db: Db, now: number): Promise<string> {
  if (kept && now >= kept.at && now - kept.at < 300) return kept.html;
  const today = gameDay(now), names: Ocean[] = ["Emerald", "Meridian", "Cerulean", "Obsidian"];
  const rows = await Promise.all(names.map(async (o) => { const all = await entriesBefore(db, o, addDays(today, 1), now, 1), e = all.find((x) => !x.everywhere) ?? all[0]; return [o, e] as const; }));
  const html = rows.map(([o, e]) => `<li><a class="oc" href="/${o.toLowerCase()}">${o}</a>${e ? `<a class="nw" href="${esc(e.link)}">${esc(e.title)}</a><span>${e.tool}, ${e.day === today ? "today" : say(e.day)}</span>` : "<span>Calm seas so far</span>"}</li>`).join("");
  kept = { at: now, html };
  return html;
}
/** For the tests. */
export const forgetLines = () => { kept = null; };
