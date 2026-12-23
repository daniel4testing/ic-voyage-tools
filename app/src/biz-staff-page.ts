// Barnacle for Business: who works at your shoppes, their badges, and when they have to renew their labor.
import { BADGE_DAYS, LABORS, LABOR_DAYS, MOST_JOBS, dayStart, daysTo, type Helper, type Job, type Shoppe } from "./biz-types";
import { check, date, dateOf, dueDay, field, form, head, hint, card, link, main, pick, row, small, text } from "./biz-look";
import { headRow, quiet, table, td } from "./history-look";
import { open, reload, render, say, shoppeById, shoppes, staff, state, store } from "./biz-state";
import { removeHelper } from "./biz-db";
import { person, talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { el } from "./util";

let sort: "soon" | "name" = "soon", only = "";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const badgeText = (h: Helper, now: number) => {
  if (h.badge === "yes") return el("span", { className: "won", textContent: "Has a badge" });
  if (!h.badge) return quiet("No badge");
  const d = daysTo(h.badge.dusts, now);
  return el("span", { className: d < 0 ? "lost" : d <= 3 ? "kb" : "", textContent: d < 0 ? `Dusted ${dueDay(h.badge.dusts, now).replace(", passed", "")}` : dueDay(h.badge.dusts, now) });
};
const renewText = (t: number | null, now: number) => { if (t === null) return quiet("Not set"); const d = daysTo(t, now); return el("span", { className: d < 0 ? "lost" : d <= 3 ? "kb" : "", textContent: dueDay(t, now) }); };
const soonest = (h: Helper) => Math.min(h.badge && h.badge !== "yes" ? h.badge.dusts : Infinity, ...h.jobs.map((j) => j.renewBy ?? Infinity));
export const laborText = (j: Job) => { const can = LABORS.filter((l) => j.labor[l]); return can.length ? cap(can.join(", ")) : "Labor not set"; };

/** The form for one pirate. With `at`, a new one starts with a job there. */
export function helperForm(h: Helper | null, at: Shoppe | null): HTMLElement {
  const now = Date.now(), pirate = text(h?.pirate ?? "", "Pirate", 30);
  const jobs: Job[] = (h?.jobs ?? []).map((j) => ({ ...j, labor: { ...j.labor } }));
  if (at && !jobs.some((j) => j.shoppe === at.id) && jobs.length < MOST_JOBS) jobs.push({ shoppe: at.id, labor: { basic: true, skilled: false, expert: false }, renewBy: null });
  const has = check("Has a labor badge", !!h?.badge), dusts = date(h?.badge && h.badge !== "yes" ? h.badge.dusts : null, "Badge dusts on");
  const list = el("div");
  const drawJobs = () => {
    list.replaceChildren(...jobs.map((j) => {
      const s = shoppeById(j.shoppe), by = date(j.renewBy, `Renew labor by, ${s?.name ?? "shoppe"}`);
      by.addEventListener("change", () => { j.renewBy = dateOf(by); });
      const boxes = LABORS.map((l) => { const c = check(cap(l), j.labor[l]); c.input.addEventListener("change", () => { j.labor[l] = c.input.checked; }); return c.box; });
      return el("div", { className: "bz-line" }, el("div", {}, el("b", { textContent: s?.name ?? "A shoppe that was deleted" }), el("div", {}, ...boxes)),
        el("div", { className: "bz-right" }, field("Renew labor by", by), row(link(`${LABOR_DAYS} days from today`, () => { j.renewBy = dayStart(now, LABOR_DAYS); drawJobs(); }), link("Remove job", () => { jobs.splice(jobs.indexOf(j), 1); drawJobs(); }))));
    }));
    const free = shoppes().filter((s) => !jobs.some((j) => j.shoppe === s.id));
    if (jobs.length >= MOST_JOBS) list.append(hint(`A pirate can have ${MOST_JOBS} jobs. Remove one to add another.`));
    else if (free.length) {
      const add = pick("Add a job", [["", "Add a job at…"], ...free.map((s): [string, string] => [s.id, s.name])], "");
      add.addEventListener("change", () => { jobs.push({ shoppe: add.value, labor: { basic: true, skilled: false, expert: false }, renewBy: null }); drawJobs(); });
      list.append(row(add));
    }
  };
  drawJobs();
  const save = () => {
    const name = pirate.value.trim();
    if (!/^[A-Za-z]{2,24}(?:-(?:East|West))?$/i.test(name)) return "Type the pirate's name, letters only.";
    const proper = name.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("-");
    if (staff().some((x) => x.pirate === proper && x.id !== h?.id)) return `${proper} is already on your staff.`;
    state.form = null;
    const day = dateOf(dusts);
    void store({ staff: [{ id: h?.id ?? crypto.randomUUID(), ocean: state.ocean, pirate: proper, badge: has.input.checked ? (day !== null ? { dusts: day } : "yes") : null, jobs, changedAt: now }] });
    return null;
  };
  dusts.addEventListener("change", () => { if (dusts.value) has.input.checked = true; });
  const month = link(`New badge today, ${BADGE_DAYS} days`, () => { const t = new Date(dayStart(now, BADGE_DAYS)); dusts.value = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; has.input.checked = true; });
  const gone = h ? [small("Remove from staff", () => {
    state.form = null;
    void removeHelper(h.id).then(reload).then(() => { render(); say(`${h.pirate} removed.`, () => void store({ staff: [h] })); });
  })] : [];
  return card(h ? h.pirate : "Add staff", form([el("div", { className: "bz-fields" }, field("Pirate", pirate), field("Badge dusts on (optional)", dusts), has.box, month), list], save, () => open(null), "Save", ...gone));
}

export function staffPage(): Node[] {
  const now = Date.now(), everyone = staff();
  const top = head("Staff", everyone.length ? `${everyone.length} ${everyone.length === 1 ? "pirate" : "pirates"} across your shoppes` : "", ...(everyone.length ? [
    changed(pick("Shoppe", [["", "Every shoppe"], ...shoppes().map((s): [string, string] => [s.id, s.name])], only), (v) => { only = v; }),
    changed(pick("Order", [["soon", "Soonest first"], ["name", "By name"]], sort), (v) => { sort = v as typeof sort; }), main("Add staff", () => open("staff:new"))] : []));
  const out: Node[] = [top];
  if (everyone.length && !state.form) out.push(talk("cheer", SAYINGS.staffPage));
  if (state.form === "staff:new") out.push(helperForm(null, null));
  if (!everyone.length && state.form !== "staff:new") {
    out.push(el("section", { className: "hp empty" }, talk("sad", SAYINGS.noStaff), el("h2", { textContent: "No staff yet" }), el("p", { textContent: "Add the pirates who work at your shoppes to see when a badge dusts and who has to renew their labor. Or watch the game and open a shoppe's Staff page there: Barnacle adds everyone on it." }), row(main("Add staff", () => open("staff:new")))));
  }
  if (!everyone.length) return out;
  const list = everyone.filter((h) => !only || h.jobs.some((j) => j.shoppe === only)).sort((a, b) => (sort === "name" ? a.pirate.localeCompare(b.pirate) : soonest(a) - soonest(b) || a.pirate.localeCompare(b.pirate)));
  out.push(card("Everyone", table(headRow("Pirate", "Works at", "#Jobs", "Badge dusts", "Renew labor by", ""), list.flatMap((h) => {
    const next = h.jobs.map((j) => j.renewBy).filter((x): x is number => x !== null).sort((a, b) => a - b)[0] ?? null;
    const line = el("tr", {}, el("td", {}, person(h.pirate)), el("td", { className: "wrap" }, ...h.jobs.map((j) => el("span", { className: "chip", textContent: shoppeById(j.shoppe)?.name ?? "?", title: laborText(j) })), ...(h.jobs.length ? [] : [quiet("Nowhere")])),
      td(`${h.jobs.length} of ${MOST_JOBS}`, h.jobs.length >= MOST_JOBS ? "num kb" : "num"), td(badgeText(h, now)), td(renewText(next, now)), td(small("Edit", () => open(`staff:${h.id}`), `staff:${h.id}`)));
    return state.form === `staff:${h.id}` ? [line, el("tr", { className: "det" }, el("td", { colSpan: 6 }, helperForm(h, null)))] : [line];
  })), hint(`"Renew labor by" shows the nearest date. Labor stops when a pirate hasn't done that shoppe's puzzle for ${LABOR_DAYS} days, and each trade has its own.`)));
  return out;
}
const changed = (s: HTMLSelectElement, go: (v: string) => void) => { s.addEventListener("change", () => { go(s.value); render(); }); return s; };

/** The Staff tab of one shoppe. */
export function shoppeStaff(s: Shoppe): Node[] {
  const now = Date.now(), here = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id));
  const others = staff().filter((h) => !here.includes(h) && h.jobs.length < MOST_JOBS);
  const out: Node[] = [head("Staff", [`${here.length} here`, ...(s.throughput ? [`up to ${s.throughput} labor an hour`] : [])].join(", "), ...(others.length ? [changed(pick("Someone you know", [["", "Someone you know…"], ...others.map((h): [string, string] => [h.id, h.pirate])], ""), (v) => { state.form = `staff:${v}`; })] : []), main("Add staff", () => open("staff:new")))];
  if (state.form === "staff:new") out.push(helperForm(null, s));
  const known = others.find((h) => state.form === `staff:${h.id}`);
  if (known) out.push(helperForm(known, s));
  if (!here.length) out.push(el("section", { className: "hp empty" }, talk("sad", SAYINGS.noStaff), el("p", { textContent: "Nobody here yet. Add them by hand, or watch the game and open Manage labor force, then Staff." })));
  else out.push(card("", table(headRow("Pirate", "Labor", "Badge dusts", "Renew labor by", ""), here.flatMap((h) => {
    const job = h.jobs.find((j) => j.shoppe === s.id)!;
    const line = el("tr", {}, el("td", {}, person(h.pirate)), td(laborText(job)), td(badgeText(h, now)), td(renewText(job.renewBy, now)), td(small("Edit", () => open(`staff:${h.id}`), `staff:${h.id}`)));
    return state.form === `staff:${h.id}` ? [line, el("tr", { className: "det" }, el("td", { colSpan: 5 }, helperForm(h, s)))] : [line];
  }))));
  return out;
}
