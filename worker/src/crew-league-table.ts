// The Crew League's tables, for its own pages (crew-league-view.ts) and for the Bugle (bugle-view.ts).
import { DIVISIONS, addDays, percent, type Standing, type Week } from "./crew-league";
import { esc } from "./moderation";

export const n0 = (x: number) => x.toLocaleString("en-US");
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
export const short = (day: string, year = false) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
export const span = (week: string) => { const end = addDays(week, 6); return `${short(week, week.slice(0, 4) !== end.slice(0, 4))} to ${short(end, true)}`; };
export const plural = (n: number, one: string) => `${n0(n)} ${one}${n === 1 ? "" : "s"}`;

/** What happened to a crew's place since last week, for the table and in words. */
export function moved(c: Standing): [mark: string, words: string] {
  if (c.move === null) return c.from ? [`from ${c.from}`, `came from the ${c.from}`] : ["", ""];
  return c.move > 0 ? [`▲${c.move}`, `up ${plural(c.move, "place")}`] : c.move < 0 ? [`▼${-c.move}`, `down ${plural(-c.move, "place")}`] : ["=", "same place as last week"];
}
/** The three tables, as the league's page and the Bugle show them. `link`: a crew's address, or none. */
export const tables = (w: Week, most: number, link?: (c: Standing) => string, me?: number) => `<div class="lg">${DIVISIONS.map((d) => {
  const all = w.crews.filter((c) => c.division === d.name);
  return `<div><h4>${d.name}</h4><small>${d.text}</small>${all.length ? `<table><thead><tr><th>Place</th><th>Crew</th><th>Won</th><th>Since last week</th></tr></thead><tbody>${all.slice(0, most).map((c) => { const [mark, words] = moved(c); return `<tr${c.id === me ? ' class="me"' : ""}><td class="p">${c.place}</td><td>${link ? `<a href="${esc(link(c))}">${esc(c.name)}</a>` : esc(c.name)}<small>${plural(c.battles, "battle")}</small></td><td class="n">${percent(c)}%</td><td class="m"${words ? ` title="${words}"` : ""}>${mark}</td></tr>`; }).join("")}</tbody></table>` : "<p>Nobody this week.</p>"}</div>`;
}).join("")}</div>`;
export const awardBoxes = (list: [name: string, text: string][]) => `<ul class="aw">${list.map(([name, text]) => `<li><b>${esc(name)}</b>${esc(text)}</li>`).join("")}</ul>`;
