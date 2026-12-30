// Barnacle for Business: who works at your shoppes, their badges, and when they have to renew their labor.
import { AWAY_DAYS, BADGE_DAYS, LABORS, LABOR_DAYS, PUZZLES, PUZZLE_TRADES, craftOf, dayStart, daysTo, hasBadges, limitOf, mostJobs, type Helper, type Job, type Labor, type PerLabor, type Shoppe, type Trade } from "./biz-types";
import { check, date, dateOf, dueDay, field, form, head, hint, card, line as entry, link, main, number, numberOf, pick, row, small, text } from "./biz-look";
import { headRow, quiet, table, td } from "./history-look";
import { open, reload, render, say, setWages, shoppeById, shoppes, staff, state, store } from "./biz-state";
import { removeHelper } from "./biz-db";
import { LEVEL_NAMES, proper, readLevels, withLevels } from "./biz-levels";
import { DELUXE_HOURS, NORMAL_HOURS, canDo, dayOf, ownPay, payAt, shareAt, tooMuch, wagesOf, withPay, type Extra } from "./biz-labor";
import { person, room, talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { laborStrip } from "./biz-labor-bar";
import { el } from "./util";

let sort: "soon" | "name" = "soon", only = "";
/** With more pirates than this there's a box to find one. What's typed stays with the page it was typed on. */
const MANY = 6;
let find = { at: "", words: "" };
/** The pirates whose name or note has what was typed, and the box for it. The one you're editing always stays. */
function finder(at: string, all: Helper[]): { shown: Helper[]; box: HTMLElement[] } {
  const words = find.at === at ? find.words : "", t = words.trim().toLowerCase();
  if (all.length <= MANY && !t) return { shown: all, box: [] };
  const shown = t ? all.filter((h) => state.form === `staff:${h.id}` || h.pirate.toLowerCase().includes(t) || (h.notes ?? "").toLowerCase().includes(t)) : all;
  const i = text(words, "Find a pirate", 40); i.placeholder = "Find a pirate or a note"; i.dataset.k = `find-staff:${at}`;
  i.addEventListener("input", () => { find = { at, words: i.value }; render(); });
  return { shown, box: [row(i, quiet(shown.length === all.length ? `${all.length} pirates` : `${shown.length} of ${all.length} pirates`))] };
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const badgeText = (h: Helper, now: number) => {
  if (h.badge === "yes") return el("span", { className: "won", textContent: h.deluxe ? "Has a deluxe badge" : "Has a badge" });
  if (!h.badge) return quiet("No badge");
  const d = daysTo(h.badge.dusts, now);
  return el("span", { className: d < 0 ? "lost" : d <= 3 ? "kb" : "", textContent: d < 0 ? `Dusted ${dueDay(h.badge.dusts, now).replace(", passed", "")}` : `${dueDay(h.badge.dusts, now)}${h.deluxe ? ", deluxe" : ""}` });
};
/** What of their day this shoppe gets, going by who pays the most. */
function hoursText(h: Helper, s: Shoppe, now: number): HTMLElement {
  const { hours, before, same, unknown } = shareAt(s, h, shoppes(), now), names = (l: Shoppe[]) => l.map((x) => x.name).join(" and ");
  if (hours === null) return quiet("Badge not set");
  if (!hours) return el("span", { className: "lost", textContent: "None now" });
  const [first, then] = before.length ? [`Up to ${hours}`, `after ${names(before)}, which ${before.length === 1 ? "pays" : "pay"} more`]
    : unknown.length ? [`Up to ${hours}`, `set the wages to compare with ${names(unknown)}`] : same.length ? [`Up to ${hours}`, `shared with ${names(same)}, same pay`] : [String(hours), h.jobs.length > 1 ? "here first, best pay" : ""];
  return el("span", {}, el("b", { textContent: first }), ...(then ? [el("small", { className: "isl quiet", textContent: then })] : []));
}
const renewText = (t: number | null, now: number) => { if (t === null) return quiet("Not set"); const d = daysTo(t, now); return el("span", { className: d < 0 ? "lost" : d <= 3 ? "kb" : "", textContent: dueDay(t, now) }); };
/** The renew days that matter: only for the trades they work in. */
const renewals = (h: Helper) => PUZZLE_TRADES.filter((t) => worksIn(h.jobs, t)).map((t) => craftOf(h, t).renewBy).filter((x): x is number => x !== null);
const worksIn = (jobs: Job[], t: Trade) => jobs.some((j) => shoppeById(j.shoppe)?.trade === t);
const soonest = (h: Helper) => Math.min(hasBadges(h.ocean) && h.badge && h.badge !== "yes" ? h.badge.dusts : Infinity, ...renewals(h));
const laborText = (h: Helper, t: Trade) => (!PUZZLES[t] ? "Any labor" : cap(craftOf(h, t).level ?? "labor not set"));

/** Who they are, with your note about them under it. */
const who = (h: Helper) => el("span", {}, person(h.pirate), ...(h.notes ? [el("small", { className: "isl quiet staff-note", textContent: h.notes })] : []));
/** What an hour of theirs costs here, for each labor they can do. */
function payText(h: Helper, s: Shoppe): HTMLElement {
  const pay = wagesOf(s, h), can = canDo(s, h).filter((l) => pay[l] !== null), own = ownPay(s, h);
  if (!can.length) return quiet("Not set");
  return el("span", {}, el("b", { textContent: can.map((l) => pay[l]).join(" / ") }), ...(own && can.some((l) => own[l] !== null) ? [el("small", { className: "isl kb", textContent: "their own pay" })] : []));
}
/** The three wages of a shoppe, saved as soon as one is changed. */
const wageInputs = (s: Shoppe) => LABORS.map((l) => {
  const i = number(s.wages[l], `${cap(l)} labor at ${s.name}, an hour`, "–");
  i.dataset.k = `wage:${s.id}:${l}`;
  i.addEventListener("change", () => { const v = numberOf(i); if (v === undefined) { say("Use whole numbers for the wages."); i.value = String(s.wages[l] ?? ""); return; } setWages(s, { ...(shoppeById(s.id) ?? s).wages, [l]: v }); });
  return i;
});
/** For who still has the pay they took the job for: everyone gets what the shoppe pays now. Costs count what the staff get, so
 *  without this a new wage doesn't change them. Nothing when nobody has their own pay. */
export function samePay(s: Shoppe): HTMLElement[] {
  const own = staff().filter((h) => ownPay(s, h));
  return own.length ? [el("div", { className: "bz-row" }, hint(`${own.length === 1 ? `${own[0].pirate} has` : `${own.length} pirates have`} their own pay at ${s.name}, and Costs count that.`),
    small("Pay everyone the same", () => void store({ staff: own.map((h) => withPay(h, s, s.wages)) }).then(() => say(`Everyone at ${s.name} gets what the shoppe pays now.`, () => void store({ staff: own }))), `same-pay:${s.id}`))] : [];
}
/** On a shoppe's own Staff tab it also says when there's nothing to do, for who comes looking for the button. */
const allSame = (s: Shoppe) => (staff().some((h) => h.jobs.some((j) => j.shoppe === s.id)) && LABORS.some((l) => s.wages[l] !== null) ? [hint("Everyone here already gets what the shoppe pays.")] : []);
export const wagesCard = (s: Shoppe) => { const inputs = wageInputs(s); return card("What this shoppe pays, an hour", el("div", { className: "bz-fields" }, ...LABORS.map((l, i) => field(`${cap(l)} labor`, inputs[i]))), hint("Staff keep the pay they took the job for, like in the game. When you change a wage here, a button lets you give the new one to everyone.")); };

const readToday = (h: Helper) => !!h.levelsAt && dayStart(h.levelsAt) === dayStart(Date.now());

/** Reads one pirate's page and saves their levels. Says so when a level they had is a different one now. */
async function refresh(h: Helper): Promise<boolean> {
  let v: Partial<Record<Trade, Labor>>;
  try { v = await readLevels(h.ocean, h.pirate); } catch { return false; }
  const now = state.all.staff.find((x) => x.id === h.id);
  if (!now || state.form === `staff:${h.id}`) return false; // gone, or being changed by hand
  const news = PUZZLE_TRADES.filter((t) => v[t] && craftOf(now, t).level && craftOf(now, t).level !== v[t]).map((t) => `${v[t]} at ${PUZZLES[t]}`);
  await store({ staff: [{ ...now, crafts: withLevels(now.crafts, v), levelsAt: Date.now() }] });
  if (news.length) say(`${now.pirate} is now ${news.join(" and ")}.`);
  return true;
}

/** Once a day, when a shoppe is opened: the levels of who works there. A page that couldn't be read is tried again an hour later. */
const tried = new Map<string, number>();
export function freshen(s: Shoppe) {
  const now = Date.now();
  if (!PUZZLES[s.trade]) return;
  const due = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id) && !readToday(h) && now - (tried.get(h.id) ?? 0) > 3_600_000);
  for (const h of due) { tried.set(h.id, now); void refresh(h); }
}

/** Everyone whose levels weren't read today, when you click for it. */
let readingAll = false;
async function readAll() {
  const all = staff().filter((h) => !readToday(h));
  let done = 0;
  readingAll = true;
  render();
  for (const [i, h] of all.entries()) {
    say(`Reading pirate pages: ${h.pirate}, ${i + 1} of ${all.length}…`);
    tried.set(h.id, Date.now());
    if (await refresh(h)) done++;
  }
  readingAll = false;
  if (!state.form) render();
  say(`Read the levels of ${done} staff.${done < all.length ? ` Couldn't read ${all.length - done}.` : ""}`);
}

/** The form for one pirate. With `at`, a new one starts with a job there. */
export function helperForm(h: Helper | null, at: Shoppe | null): HTMLElement {
  const now = Date.now(), pirate = text(h?.pirate ?? "", "Pirate", 30), notes = text(h?.notes ?? "", "Notes", 200);
  notes.placeholder = "Whose account it is, for example";
  const jobs: Job[] = (h?.jobs ?? []).map((j) => ({ ...j }));
  let crafts: Helper["crafts"] = { ...h?.crafts }, levelsAt = h?.levelsAt;
  if (at && !jobs.some((j) => j.shoppe === at.id) && jobs.length < mostJobs(state.ocean)) jobs.push({ shoppe: at.id });
  const has = check("Has a labor badge", !!h?.badge), dusts = date(h?.badge && h.badge !== "yes" ? h.badge.dusts : null, "Badge dusts on");
  const deluxe = check(`Deluxe badge (${DELUXE_HOURS} hours a day, not ${NORMAL_HOURS})`, !!h?.deluxe);
  deluxe.input.addEventListener("change", () => { if (deluxe.input.checked) has.input.checked = true; });
  const list = el("div"), badges = hasBadges(state.ocean);
  const wrong = new Set<HTMLInputElement>();
  const drawJobs = () => {
    wrong.clear();
    list.replaceChildren(el("h3", { textContent: "Works at" }), ...jobs.map((j) => {
      const s = shoppeById(j.shoppe);
      const pays = s ? LABORS.map((l) => {
        const i = number(j.pay?.[l] ?? null, `${cap(l)} labor at ${s.name}, their own pay`, s.wages[l] === null ? "–" : String(s.wages[l]));
        i.addEventListener("input", () => { const v = numberOf(i); wrong[v === undefined ? "add" : "delete"](i); if (v !== undefined) j.pay = { basic: null, skilled: null, expert: null, ...j.pay, [l]: v }; });
        return field(cap(l), i);
      }) : [];
      return el("div", { className: "bz-job" }, el("div", { className: "bz-line" }, el("span", { className: "thing" }, ...(s ? [room(s.trade, "mini")] : []), el("b", { textContent: s?.name ?? "A shoppe that was deleted" })),
        el("div", { className: "bz-right" }, link("Remove job", () => { jobs.splice(jobs.indexOf(j), 1); drawJobs(); }))), ...(pays.length ? [el("div", { className: "bz-pay" }, el("span", { className: "quiet", textContent: "Paid an hour" }), ...pays)] : []));
    }), ...(jobs.length ? [hint("Leave the pay empty when it's what the shoppe pays now, shown in grey. Fill it in for somebody who took the job at another wage.")] : []));
    const free = shoppes().filter((s) => !jobs.some((j) => j.shoppe === s.id));
    if (jobs.length >= mostJobs(state.ocean)) list.append(hint(`A pirate can have ${mostJobs(state.ocean)} jobs. Remove one to add another.`));
    else if (free.length) {
      const add = pick("Add a job", [["", "Add a job at…"], ...free.map((s): [string, string] => [s.id, s.name])], "");
      add.addEventListener("change", () => { jobs.push({ shoppe: add.value }); drawJobs(); });
      list.append(row(add));
    }
    drawCrafts();
  };
  const levels = el("div"), told = el("span", { className: "quiet" });
  const drawCrafts = () => levels.replaceChildren(el("h3", { textContent: "Crafting puzzles" }), ...PUZZLE_TRADES.map((t) => {
    const puzzle = PUZZLES[t]!, c = craftOf({ crafts } as Helper, t), set = (v: Partial<typeof c>) => { crafts = { ...crafts, [t]: { ...craftOf({ crafts } as Helper, t), ...v } }; };
    const level = pick(`${puzzle} labor`, [["", "Not set"], ...LABORS.map((l): [string, string] => [l, LEVEL_NAMES[l]])], c.level ?? "");
    level.addEventListener("change", () => set({ level: (level.value || null) as Labor | null }));
    const by = date(c.renewBy, `Renew labor by, ${puzzle}`);
    by.addEventListener("change", () => set({ renewBy: dateOf(by) }));
    return el("div", { className: "bz-line craft" }, el("b", { textContent: puzzle }), level,
      worksIn(jobs, t) ? el("div", { className: "craft-by" }, field("Renew labor by", by), link(`${LABOR_DAYS} days from today`, () => { set({ renewBy: dayStart(now, LABOR_DAYS) }); drawCrafts(); })) : el("div", { className: "craft-by" }));
  }), row(look, told));
  const look = small("Read from their pirate page", () => {
    const name = proper(pirate.value);
    if (!name) { told.textContent = "Type the pirate's name first."; return; }
    look.disabled = true;
    told.textContent = "Reading…";
    void readLevels(h?.ocean ?? state.ocean, name).then((v) => { crafts = withLevels(crafts, v); levelsAt = Date.now(); drawCrafts(); told.textContent = "Done. Save to keep them."; },
      () => { told.textContent = `Couldn't read ${name}'s page. Check the name, or set the levels by hand.`; }).finally(() => { look.disabled = false; });
  });
  drawJobs();
  const save = () => {
    const name = proper(pirate.value);
    if (!name) return "Type the pirate's name, letters only.";
    if (staff().some((x) => x.pirate === name && x.id !== h?.id)) return `${name} is already on your staff.`;
    if (wrong.size) return "Use whole numbers for the pay.";
    state.form = null;
    const day = dateOf(dusts), about = notes.value.trim();
    const paid = jobs.map((j) => { const s = shoppeById(j.shoppe); return j.pay && s ? withPay({ jobs: [j] } as Helper, s, { ...s.wages, ...given(j.pay) }).jobs[0] : j; });
    void store({ staff: [{ id: h?.id ?? crypto.randomUUID(), ocean: state.ocean, pirate: name, badge: has.input.checked ? (day !== null ? { dusts: day } : "yes") : null, deluxe: has.input.checked && deluxe.input.checked, jobs: paid, ...(about ? { notes: about } : {}), crafts, ...(levelsAt ? { levelsAt } : {}), changedAt: now }] });
    return null;
  };
  dusts.addEventListener("change", () => { if (dusts.value) has.input.checked = true; });
  const month = link(`New badge today, ${BADGE_DAYS} days`, () => { const t = new Date(dayStart(now, BADGE_DAYS)); dusts.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; has.input.checked = true; });
  const gone = h ? [small("Remove from staff", () => {
    state.form = null;
    void removeHelper(h.id).then(reload).then(() => { render(); say(`${h.pirate} removed.`, () => void store({ staff: [h] })); });
  })] : [];
  return card(h ? h.pirate : "Add staff", form([el("div", { className: "bz-fields" }, field("Pirate", pirate), field("Notes", notes), ...(badges ? [field("Badge dusts on (optional)", dusts), has.box, deluxe.box, month] : [])), list, levels], save, () => open(null), "Save", ...gone));
}

const readAllButton = () => { const b = small("Read everyone's levels", () => void readAll(), "levels"); b.disabled = readingAll; b.title = "From their public pirate pages, one every few seconds"; return b; };

export function staffPage(): Node[] {
  const now = Date.now(), everyone = staff(), badges = hasBadges(state.ocean);
  const top = head("Staff", everyone.length ? `${everyone.length} ${everyone.length === 1 ? "pirate" : "pirates"} across your shoppes` : "", ...(everyone.length ? [
    changed(pick("Shoppe", [["", "Every shoppe"], ...shoppes().map((s): [string, string] => [s.id, s.name])], only), (v) => { only = v; }),
    changed(pick("Order", [["soon", "Soonest first"], ["name", "By name"]], sort), (v) => { sort = v as typeof sort; }), ...(everyone.some((h) => !readToday(h)) || readingAll ? [readAllButton()] : []), main("Add staff", () => open("staff:new"))] : []));
  const out: Node[] = [top];
  if (everyone.length && !state.form) out.push(talk("cheer", SAYINGS.staffPage));
  if (state.form === "staff:new") out.push(helperForm(null, null));
  if (!everyone.length && state.form !== "staff:new") {
    out.push(el("section", { className: "hp empty" }, talk("sad", SAYINGS.noStaff), el("h2", { textContent: "No staff yet" }), el("p", { textContent: "Add the pirates who work at your shoppes to see when a badge dusts and who has to renew their labor. Or watch the game and open a shoppe's Staff page there: Barnacle adds everyone on it." }), row(main("Add staff", () => open("staff:new")))));
  }
  if (!everyone.length) return out;
  const list = everyone.filter((h) => !only || h.jobs.some((j) => j.shoppe === only)).sort((a, b) => (sort === "name" ? a.pirate.localeCompare(b.pirate) : soonest(a) - soonest(b) || a.pirate.localeCompare(b.pirate)));
  const { shown, box } = finder("", list);
  out.push(card("Everyone", ...box, table(headRow("Pirate", "Works at", "Also good at", "#Jobs", ...(badges ? ["Badge dusts"] : []), "Renew labor by", ""), shown.flatMap((h) => {
    const next = renewals(h).sort((a, b) => a - b)[0] ?? null;
    const line = el("tr", {}, el("td", { className: "wrap" }, who(h)), el("td", { className: "wrap" }, ...h.jobs.map((j) => { const s = shoppeById(j.shoppe); return el("span", { className: "chip" }, s?.name ?? "?", ...(s && craftOf(h, s.trade).level ? [levelMark(craftOf(h, s.trade).level!)] : []), ...(s && payAt(s, h) !== null ? [el("b", { className: "pay", textContent: String(payAt(s, h)), title: "PoE an hour for their best labor" })] : [])); }), ...(h.jobs.length ? [] : [quiet("Nowhere")])),
      el("td", { className: "wrap" }, ...PUZZLE_TRADES.filter((t) => !worksIn(h.jobs, t) && [`skilled`, `expert`].includes(craftOf(h, t).level ?? "")).map((t) => el("span", { className: "chip" }, PUZZLES[t]!, levelMark(craftOf(h, t).level!)))),
      td(`${h.jobs.length} of ${mostJobs(state.ocean)}`, h.jobs.length >= mostJobs(state.ocean) ? "num kb" : "num"), ...(badges ? [td(badgeText(h, now))] : []), td(renewText(next, now)), td(small("Edit", () => open(`staff:${h.id}`), `staff:${h.id}`)));
    return state.form === `staff:${h.id}` ? [line, el("tr", { className: "det" }, el("td", { colSpan: 7 }, helperForm(h, null)))] : [line];
  }), "everyone"), hint(`"Renew labor by" shows the nearest date. Labor stops when a pirate hasn't done that puzzle for ${LABOR_DAYS} days, and each puzzle has its own. Someone who doesn't log in for ${AWAY_DAYS} days loses all their jobs. The number beside a shoppe is what they earn there an hour, for the best labor they can do.`)));
  const paying = shoppes().filter((s) => !only || s.id === only);
  if (paying.length) out.push(card("What your shoppes pay, an hour", table(headRow("Shoppe", "#Basic", "#Skilled", "#Expert"), paying.map((s) => el("tr", {}, el("td", { className: "wrap" }, s.name), ...wageInputs(s).map((i) => td(i, "num"))))), ...paying.flatMap(samePay), hint("Change a wage here when you change it in the game. Staff keep the pay they took the job for until they take it again. After a change, a button here lets you give the new one to everyone.")));
  return out;
}
/** Only what was filled in. */
const given = (p: PerLabor<number | null>) => Object.fromEntries(LABORS.filter((l) => p[l] !== null).map((l) => [l, p[l]])) as Partial<PerLabor<number>>;
const levelMark = (l: Labor) => el("span", { className: `lvl ${l}`, textContent: cap(l) });
const changed = (s: HTMLSelectElement, go: (v: string) => void) => { s.addEventListener("change", () => { go(s.value); render(); }); return s; };

/** More labor than the shoppe may use: who has hours to spare, and which shoppes have room. */
function overCard(s: Shoppe, over: Extra): HTMLElement {
  const all = shoppes(), puzzle = (t: Trade) => (PUZZLES[t] ? "" : ", any level");
  const jobs = (pirate: string) => staff().find((h) => h.pirate === pirate);
  return card("More labor than it can use", el("p", { textContent: `This shoppe can use ${dayOf(s, staff(), all, Date.now()).most} hours a day, and its staff have ${over.hours} more that no shoppe of yours takes. Moving somebody puts them to work.` }),
    ...over.who.slice(0, 6).map((w) => { const h = jobs(w.pirate)!; return entry(person(w.pirate), row(quiet(`${w.hours} hours a day to spare`), small("Edit jobs", () => open(`staff:${h.id}`), `move:${h.id}`))); }),
    ...(over.who.length > 6 ? [hint(`And ${over.who.length - 6} more.`)] : []),
    hint(over.room.length ? `Room for more: ${over.room.slice(0, 4).map((r) => `${r.shoppe.name} (${r.hours} hours a day${puzzle(r.shoppe.trade)})`).join(", ")}.` : "None of your other shoppes has room for a whole day of labor, so you may have more staff than you need."));
}

function dayText(s: Shoppe, now: number): string {
  const d = dayOf(s, staff(), shoppes(), now);
  return [d.most && d.sure > d.most ? `Staff here give ${d.sure} hours of labor a day, and this shoppe can use ${d.most}.` : `You can count on ${d.sure} hours of labor a day${d.most ? `, of the ${d.most} this shoppe can use` : ""}.`, ...(d.perhaps ? [`Up to ${d.perhaps} more when their other shoppes have no work for them.`] : []), ...(d.unset ? [`${d.unset} ${d.unset === 1 ? "pirate isn't" : "pirates aren't"} counted: no badge set.`] : []),
    "The best-paying shoppe gets a pirate's hours first. Barnacle only knows the shoppes on your list, and the pay you filled in.", ...(hasBadges(s.ocean) ? [] : [`The ${DELUXE_HOURS} hours are shared by all the pirates on an account.`])].join(" ");
}

/** The Staff tab of one shoppe. */
export function shoppeStaff(s: Shoppe): Node[] {
  const now = Date.now(), badges = hasBadges(s.ocean), most = s.throughput ?? limitOf(s.trade, s.size).basic, here = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id));
  const rank = (h: Helper) => LABORS.indexOf(craftOf(h, s.trade).level as Labor);
  const others = staff().filter((h) => !here.includes(h) && h.jobs.length < mostJobs(state.ocean)).sort((a, b) => rank(b) - rank(a) || a.pirate.localeCompare(b.pirate));
  const out: Node[] = [head("Staff", [`${here.length} here`, ...(most ? [`up to ${most} labor an hour`] : [])].join(", "), ...(others.length ? [changed(pick("Someone you know", [["", "Someone you know…"], ...others.map((h): [string, string] => [h.id, craftOf(h, s.trade).level ? `${h.pirate} (${craftOf(h, s.trade).level})` : h.pirate])], ""), (v) => { state.form = `staff:${v}`; })] : []), main("Add staff", () => open("staff:new")))];
  if (state.form === "staff:new") out.push(helperForm(null, s));
  const known = others.find((h) => state.form === `staff:${h.id}`);
  if (known) out.push(helperForm(known, s));
  const over = tooMuch(shoppes(), staff(), now).get(s.id);
  if (over && !state.form) out.push(overCard(s, over));
  if (!state.form) {
    const strip = laborStrip(s, null);
    if (strip.length) out.push(card("How much labor it has", ...strip));
    out.push(wagesCard(s));
    const same = samePay(s);
    out.push(...(same.length ? same : allSame(s)));
  }
  const { shown, box } = finder(s.id, here);
  if (!here.length) out.push(el("section", { className: "hp empty" }, talk("sad", SAYINGS.noStaff), el("p", { textContent: "Nobody here yet. Add them by hand, or watch the game and open Manage labor force, then Staff." })));
  else out.push(card("", ...box, table(headRow("Pirate", "Labor", "Pay an hour", "Hours a day", ...(badges ? ["Badge dusts"] : []), "Renew labor by", ""), shown.flatMap((h) => {
    const line = el("tr", {}, el("td", { className: "wrap" }, who(h)), td(laborText(h, s.trade)), td(payText(h, s)), el("td", { className: "wrap" }, hoursText(h, s, now)), ...(badges ? [td(badgeText(h, now))] : []), td(renewText(PUZZLES[s.trade] ? craftOf(h, s.trade).renewBy : null, now)), td(small("Edit", () => open(`staff:${h.id}`), `staff:${h.id}`)));
    return state.form === `staff:${h.id}` ? [line, el("tr", { className: "det" }, el("td", { colSpan: 7 }, helperForm(h, s)))] : [line];
  })), hint(dayText(s, now)), ...(PUZZLES[s.trade] ? [hint("Levels come from everyone's public pirate page, once a day when you open this shoppe.")] : [])));
  return out;
}
