// Barnacle for Business: what's worth being glad about. Goals that are nearly there, and the best of the last days in the
// records. Only good news: what needs you is on the Shoppes tab and in the Warnings. Nothing is read or drawn here.
import { progress, type Progress } from "./biz-goals";
import { profitOf, sum, together, weeksOf, type Sum } from "./biz-ledger";
import type { Book } from "./biz-known";
import { num, plural } from "./history-look";
import { daysTo, type Goal, type Shoppe } from "./biz-types";

const DAY = 86_400_000, NEAR = 0.75;

export interface NearGoal { goal: Goal; p: Progress; /** Done, nearly there, or on its way. */ state: "done" | "near" | "going"; /** What's still missing, or when it's for. */ words: string }
/** The goals, closest first. One that was done long ago isn't news any more. */
export function goalNews(goals: Goal[], shoppes: Shoppe[], me: string, now: number): NearGoal[] {
  return goals.map((goal): NearGoal => {
    const p = progress(goal, shoppes, me), state = p.done ? "done" : p.part >= NEAR ? "near" : "going";
    const left = [...p.aims.filter((a) => a.hold + a.ready < a.qty).map((a) => `${num(a.qty - a.hold - a.ready)} ${a.item}`), ...(p.poe && p.poe.have < p.poe.want ? [`${num(p.poe.want - p.poe.have)} PoE`] : [])];
    const days = goal.by === null ? null : daysTo(goal.by, now), when = days === null || days < 0 ? "" : days === 0 ? ", for today" : days === 1 ? ", for tomorrow" : `, in ${days} days`;
    return { goal, p, state, words: p.done ? "All of it is there." : `${left.slice(0, 2).join(" and ")}${left.length > 2 ? ` and ${plural(left.length - 2, "other thing", "other things")}` : ""} to go${when}` };
  }).filter((g) => g.state !== "done" || g.goal.by === null || daysTo(g.goal.by, now) >= -7).sort((a, b) => b.p.part - a.p.part);
}

export interface Highlight { key: "week" | "profit" | "sale" | "earner" | "shoppe"; title: string; words: string; /** The thing it's about. */ item?: string }
/** The best of the last seven days, from the Building Records. Empty: nothing good, or nothing was pasted. */
export function highlights(books: Book[], now: number): Highlight[] {
  const out: Highlight[] = [], end = now + 2 * DAY, kept = books.filter((b) => b.all.length); // the game's clock can be ahead of this PC's
  const over = (from: number, to: number): { s: Shoppe; sum: Sum }[] => kept.map((b) => ({ s: b.s, sum: sum(b.all, from, to, b.known) })), all = (l: { sum: Sum }[]) => l.reduce((t, x) => t + x.sum.profit, 0);
  const here = over(now - 7 * DAY, end), profit = all(here), whole = together(here.map((x) => x.sum));

  // The best week: only against weeks that are all in the records
  const first = Math.min(...kept.map((b) => b.all[0].at)), days = weeksOf(now, 12), weeks = days.slice(0, -1).map((from, i) => ({ from, to: days[i + 1] })).filter((w) => w.from >= first).map((w) => ({ ...w, profit: all(over(w.from, w.to === days[days.length - 1] ? end : w.to)) }));
  const best = weeks.length >= 3 ? weeks.reduce((a, b) => (b.profit > a.profit ? b : a)) : null, at = best ? weeks.length - 1 - weeks.indexOf(best) : 9;
  if (best && best.profit > 0 && at < 2) out.push({ key: "week", title: at === 0 ? "This is your best week yet" : "Last week was your best yet", words: `${num(best.profit)} PoE profit, the most of the last ${weeks.length} weeks.` });
  if (profit > 0) {
    const before = now - 14 * DAY >= first ? all(over(now - 14 * DAY, now - 7 * DAY)) : 0, more = before > 0 ? Math.round((100 * (profit - before)) / before) : 0;
    out.push({ key: "profit", title: `${num(profit)} PoE profit in 7 days`, words: more > 0 ? (more >= 100 ? `${(profit / before).toFixed(1)} times the 7 days before.` : `${more}% more than the 7 days before.`) : "What came in, after what it cost you." });
  }
  const sales = kept.flatMap((b) => b.all.filter((e) => (e.kind === "sold" || e.kind === "order") && e.poe > 0 && e.at >= now - 7 * DAY && e.at < end).map((e) => ({ s: b.s, e }))), top = sales.length > 1 ? sales.reduce((a, b) => (b.e.poe > a.e.poe ? b : a)) : null;
  if (top) out.push({ key: "sale", title: `Biggest sale: ${num(top.e.poe)} PoE`, words: `${num(top.e.qty!)} ${top.e.item} at ${top.s.name}.`, item: top.e.item });
  const made = whole.products.filter((p) => profitOf(p) > 0).sort((a, b) => profitOf(b) - profitOf(a))[0];
  if (made && whole.products.length > 1) out.push({ key: "earner", title: `${made.item} earned the most`, words: `${num(profitOf(made))} PoE profit on ${num(made.qty)} sold.`, item: made.item });
  const good = here.filter((x) => x.sum.profit > 0).sort((a, b) => b.sum.profit - a.sum.profit);
  if (good.length > 1) out.push({ key: "shoppe", title: `${good[0].s.name} leads your shoppes`, words: `${num(good[0].sum.profit)} PoE profit in 7 days, ahead of ${good[1].s.name}.` });
  return out;
}
