import "@fontsource/bree-serif/latin-400.css"; // the 2.0 look's heading font, bundled with the app
// The full history window (2.0). It reads the saved runs itself (through its worker), so the main window does nothing for it.
import { copiedPicture, pastedPicture, readBooty } from "./booty-read";
import { LITE } from "./edition";
import { historyWorker } from "./history-ask";
import { KEEP_DELETED_MS, lootOf, type HistoryFilter, type HistoryView, type PillageGroup } from "./history-calc";
import { editForm, readNumber } from "./history-edit";
import { bars, button, clock, dash, day, hm, headRow, num, plural, quiet, section, short, shipPic, shortDay, table, tagFor, td } from "./history-look";
import { HISTORY_CHANNEL, HISTORY_KIND, HISTORY_WHO, editsOf, historyChanged, putEdits, putRuns, runsOf } from "./run-db";
import { BOXES, BOX_NAMES, shipName, type EditPatch, type Shown, type ShownAtlantis, type ShownKraken, type ShownPillage } from "./run-edits";
import { rememberRoute, routeFields, savedRoutes } from "./suggest";
import { shortIsland } from "./islands";
import { $, el } from "./util";
import { kept } from "./page-api";
import { talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { HISTORY_HELP } from "./help-pages";
import { helpBeside, newHere, windowFoot } from "./window-help";
import { fileName, historyFile, readHistoryFile } from "./history-file";

const PAGE = 50;
const { ask } = historyWorker();
const channel = new BroadcastChannel(HISTORY_CHANNEL);
const filter: HistoryFilter = { kind: "pillage", whose: "mine", days: 30, route: null, ship: null, rows: PAGE };
let who = "default";
let opened: string | null = null;  // the run whose details are shown
let form: HTMLElement | null = null; // its Edit form
let asking: { id: string; what: string } | null = null; // a small field that's open: a note, the route, the booty, who ran it
let picked: Set<string> | null = null; // choosing several runs
let allMates = false;
let view: HistoryView | null = null;
let stale = false; // something was saved while the Edit form was open

const WORDS = { pillage: ["pillage", "pillages"], atlantis: ["run", "runs"], kraken: ["run", "runs"] } as const;
const me = () => { const n = who.split("@")[0]; return n.charAt(0).toUpperCase() + n.slice(1); };
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : "–");
const places = (r: Shown) => [r.from, r.to].filter((x): x is string => !!x).map(shortIsland).join(" to ");
const from = (r: Shown) => (r.startedAt !== null ? r.startedAt : r.minutes !== null ? r.endedAt - r.minutes * 60_000 : null);

// ---------- Changing things ----------

async function change(edits: { id: string; patch: EditPatch }[]) {
  try { await ask({ ask: "edit", edits }); channel.postMessage(1); } catch (e) { say(`That couldn't be saved (${String(e)}).`); }
  await render();
}
const edit = (id: string, patch: EditPatch) => change([{ id, patch }]);

let undoTimer = 0;
function say(text: string, undo?: () => void) {
  clearTimeout(undoTimer);
  $("undo").replaceChildren(text, ...(undo ? [button("Undo", "link", () => { $("undo").hidden = true; undo(); })] : []));
  $("undo").hidden = false;
  undoTimer = window.setTimeout(() => { $("undo").hidden = true; }, 12_000);
}
function remove(ids: string[]) {
  if (!ids.length) return;
  if (opened && ids.includes(opened)) opened = null;
  picked = null;
  say(`${plural(ids.length, WORDS[filter.kind][0], WORDS[filter.kind][1])} deleted.`, () => void change(ids.map((id) => ({ id, patch: { deletedAt: undefined } }))));
  void change(ids.map((id) => ({ id, patch: { deletedAt: Date.now() } })));
}

/** A small form in place of a button: Enter or the button saves, Escape closes. */
let readPicture: ((picture: Blob) => Promise<void>) | null = null; // the booty form that's open
document.addEventListener("paste", (e) => {
  const picture = pastedPicture(e);
  if (picture && readPicture && asking?.what === "booty") { e.preventDefault(); void readPicture(picture); }
});
function small(parts: Node[], save: () => void | false, word = "Save"): HTMLElement {
  const f = el("form", { className: "small-form" }, ...parts, el("button", { type: "submit", className: "secondary small-btn", textContent: word }), button("Cancel", "link", () => { asking = null; void render(); }));
  f.addEventListener("submit", (e) => { e.preventDefault(); const was = asking; asking = null; if (save() === false) asking = was; });
  f.addEventListener("keydown", (e) => { if (e.key === "Escape") { asking = null; void render(); } });
  setTimeout(() => f.querySelector("input")?.focus());
  return f;
}
const askFor = (id: string, what: string) => { asking = { id, what }; void render(); };
const isAsking = (id: string, what: string) => asking?.id === id && asking.what === what;

// ---------- Numbers at the top, charts and groups ----------

const kpi = (b: string, t: string) => el("div", {}, el("b", { textContent: b }), el("span", { textContent: t }));
const barCell = (value: number | null, max: number, width: number) => {
  const i = el("i");
  i.style.width = `${(width * (value ?? 0)) / Math.max(1, max)}%`;
  return td(el("span", { className: "barwrap" }, i, el("span", { textContent: dash(value) })), "barcell");
};
const kbText = (g: { kb: number; kbOf: number }) => (g.kbOf ? el("span", {}, `${pct(g.kb, g.kbOf)} `, el("small", { textContent: `${g.kb} of ${g.kbOf}` })) : quiet("–"));
const groupTable = (title: string, none: string, list: PillageGroup[]) => section(`By ${title.toLowerCase()}`, "", table(headRow(title, "PoE per pirate", "#Battles with KB", "#PoE an hour", "#Battles"), list.slice(0, 12).map((g) =>
  el("tr", {}, el("td", {}, g.name || quiet(none), ...(g.places ? [el("small", { className: "isl", textContent: g.places.replaceAll(" Island", "") })] : [])),
    barCell(g.typical, Math.max(...list.map((x) => x.typical ?? 0)), 58), td(kbText(g), "num"), td(dash(g.perHour), "num"), td(num(g.battles), "num")))));

function drawStats(v: HistoryView) {
  const s = v.stats;
  $("stats").replaceChildren();
  $("more-stats").replaceChildren();
  $("kpis").hidden = $("stats").hidden = !s.runs || !!filter.deleted;
  $("more-stats").hidden = $("kpis").hidden;
  if (!s.runs || filter.deleted) return;
  const runs = kpi(num(s.runs), `${WORDS[filter.kind][s.runs === 1 ? 0 : 1]}, ${hm(s.avgMinutes)} on average`);
  const chart = (title: string, small: string, names: (n: number) => string, one: string, many: string) =>
    section(title, small, bars(title, s.bars.map((b) => ({ value: b.value, name: names(b.n), sub: one === many ? `${b.sub} ${one}` : plural(b.sub, one, many) }))));
  if (s.pillage) {
    const p = s.pillage;
    $("kpis").replaceChildren(kpi(dash(p.typical), "PoE per pirate, typical won battle"), kpi(dash(s.perHour), "your PoE an hour, with the division"), kpi(pct(p.won, p.battles), `battles won (${p.won} of ${p.battles})`),
      kpi(num(p.kb), p.kbOf ? `Kraken's blood, in ${p.kb} of ${p.kbOf} recorded battles` : "Kraken's blood. No battles recorded yet"), runs);
    $("stats").replaceChildren(el("div", { className: "two wide" }, chart("How the booty grows", "PoE per pirate after a typical won battle", (n) => `Battle ${n}`, "won", "won"), groupTable("Route", "Not named", p.byRoute)));
    if (p.best.length) $("stats").append(section("Best battles", "by PoE per pirate", table(headRow("##", "Date", "Route", "Ships and pirates", "#PoE per pirate", "#Plundered", "KB", "Navigated by", "Note"), p.best.map((x, i) =>
      el("tr", {}, td(String(i + 1), "num"), td(shortDay.format(x.at)), td(x.route ?? quiet("Not named")), el("td", { className: "vs" }, shipPic(x.ourShip), x.b.us === null ? "" : String(x.b.us), el("em", { textContent: "vs" }), shipPic(x.b.ship), x.b.them === null ? "" : String(x.b.them)),
        el("td", { className: "num" }, el("b", { className: "kb", textContent: dash(x.b.cut) })), td(dash(x.b.plunder), "num"), td(x.b.kb === null ? quiet("?") : x.b.kb ? el("span", { className: "kb", textContent: "KB" }) : "–"), td(x.b.nav ?? ""), td(x.b.note ?? "", "quiet wrap"))))));
    const mates = section("Pirates who sailed with you", "", table(headRow("Pirate", "#Pillages", "#Last sailed"), p.mates.slice(0, allMates ? undefined : 6).map((m) => el("tr", {}, td(m.pirate), td(num(m.runs), "num"), td(shortDay.format(m.last), "num")))));
    if (p.mates.length > 6) mates.append(button(allMates ? "Show fewer" : `Show all ${num(p.mates.length)}`, "secondary small-btn more", () => { allMates = !allMates; drawStats(v); }));
    $("more-stats").replaceChildren(el("div", { className: "two" }, groupTable("Ship", "Not known", p.byShip), mates));
  } else if (s.atlantis) {
    const a = s.atlantis, max = Math.max(...a.byShip.map((g) => g.perHour ?? 0));
    $("kpis").replaceChildren(kpi(dash(s.perHour), "your PoE an hour"), kpi(num(a.chests), "chests opened by the crew"), kpi(short(a.chestPoe), "PoE in those chests"), kpi(num(a.citadels), "citadels won in Atlantis"), runs);
    $("stats").replaceChildren(el("div", { className: "two wide" }, chart("Your Atlantis runs", s.runs > 12 ? "chests opened in each of the last 12" : "chests opened in each", (n) => shortDay.format(n), "segment", "segments"),
      section("By ship", "", table(headRow("Ship", "Your PoE an hour", "#Chests a segment", "#Runs"), a.byShip.map((g) => el("tr", {}, td(g.name || quiet("Not known")), barCell(g.perHour, max, 52), td(dash(g.perSegment), "num"), td(num(g.runs), "num")))))));
  } else if (s.kraken) {
    const k = s.kraken;
    $("kpis").replaceChildren(kpi(num(k.loot.eggs), "eggs"), kpi(num(k.loot.pods), "pods"), kpi(num(k.loot.ink), k.entries ? `ink, ${num(k.loot.ink / k.entries)} an entry on average` : "ink"), kpi(num(k.entries), `entries, ${hm(k.lairMinutes)} in lairs`), runs);
    $("stats").replaceChildren(el("div", { className: "two wide" }, chart("Ink brought aboard", s.runs > 12 ? "in each of the last 12 runs" : "in each run", (n) => shortDay.format(n), "entry", "entries"),
      section("Who brought what", "all runs together", table(headRow("Pirate", "#Runs", "#Eggs", "#Pods", "#Ink", "#Other"), k.who.slice(0, 8).map((w) => el("tr", {}, td(w.pirate), td(num(w.runs), "num"), ...lootCells(w.loot)))))));
  }
}
const lootCells = (c: { eggs: number; pods: number; ink: number; other: number }) => [c.eggs, c.pods, c.ink, c.other].map((n) => td(n ? num(n) : "–", "num"));

// ---------- The list ----------

const COLUMNS = {
  pillage: ["Date", "Route", "Ship", "#Pirates", "#Won", "#PoE per pirate", "#An hour", "#Plundered", "#Length", "#KB", ""],
  atlantis: ["Date", "Outpost", "Ship", "#Length", "#Segments", "#Chests", "#PoE in chests", "#PoE in booty", "#Your PoE", "#An hour", ""],
  kraken: ["Date", "Lair", "Ship", "#Length", "#Entries", "#Eggs", "#Pods", "#Ink", "#Other", "#Chests", "#Your PoE", ""],
};
const perHour = (r: Shown) => (r.minutes ? (r.own / r.minutes) * 60 : null);
const times = (r: Shown) => { const a = from(r); return el("td", { className: "num" }, hm(r.minutes), ...(a === null ? [] : [el("small", { className: "isl", textContent: `${clock(a)} to ${clock(r.endedAt)}` })])); };

function cells(r: Shown): HTMLElement[] {
  const ship = td(shipName(r.ship) ?? quiet("Not known"));
  const own = td(el("b", { textContent: num(r.own) }), "num");
  if (r.kind === "pillage") {
    const won = r.battles.filter((b) => b.won), kb = won.filter((b) => b.kb).length, unknown = won.filter((b) => b.kb === null).length;
    return [el("td", {}, r.route ?? quiet("Not named"), ...(places(r) ? [el("small", { className: "isl", textContent: places(r) })] : [])), ship, td(num(r.aboard.length + 1), "num"), td(`${won.length} of ${r.battles.length}`, "num"), own,
      td(dash(perHour(r)), "num"), td(num(won.reduce((s, b) => s + (b.plunder ?? 0), 0)), "num"), td(hm(r.minutes), "num"),
      el("td", { className: "num" }, kb ? num(kb) : "–", ...(unknown ? [el("small", { textContent: ` ${unknown} not recorded` })] : []))];
  }
  if (r.kind === "atlantis") return [td(r.place ? cap(r.place) : quiet("Not known")), ship, times(r), td(num(r.segments), "num"), td(dash(r.chests?.opened), "num"), td(short(r.chests?.poe), "num"),
    td(r.booty?.poe !== null && r.booty?.poe !== undefined ? short(r.booty.poe) : button("Add", "link", () => { opened = r.id; askFor(r.id, "booty"); }, `booty:${r.id}`), "num"), own, td(dash(perHour(r)), "num")];
  return [td(r.lair ? cap(r.lair) : quiet("Not known")), ship, times(r), td(num(r.entryCount), "num"), ...lootCells(lootOf(r)), td(dash(r.chests?.opened), "num"), own];
}
/** "the Sunken Citadel" → "Sunken Citadel": as it's named on the notice board. */
const cap = (place: string) => { const p = place.replace(/^the /i, ""); return p.charAt(0).toUpperCase() + p.slice(1); };

/** "Who ran this one?": you left before the division, or ended it by hand. */
function whoRan(r: Shown): HTMLElement {
  if (isAsking(r.id, "who")) {
    const input = el("input", { type: "text", maxLength: 24, placeholder: "Pirate name", ariaLabel: "Who ran it" });
    return small([input], () => { const n = input.value.trim(); if (n) void edit(r.id, { runBy: n.charAt(0).toUpperCase() + n.slice(1) }); else void render(); });
  }
  const guess = view!.runners.filter((n) => r.aboard.includes(n)).slice(0, 2);
  return el("div", { className: "rt" }, el("b", { textContent: "Who ran this one?" }), el("span", { textContent: "Barnacle didn't see the booty being divided." }),
    ...[me(), ...guess].map((n, i) => button(i ? n : "Me", "secondary small-btn", () => void edit(r.id, { runBy: n }), `ran:${r.id}:${n}`)), button("Someone else", "link", () => askFor(r.id, "who"), `who:${r.id}`));
}

function row(r: Shown): HTMLElement[] {
  const open = opened === r.id, columns = COLUMNS[filter.kind].length;
  const date = picked
    ? el("label", { className: "pick" }, el("input", { type: "checkbox", className: "ck", checked: picked.has(r.id) }), day(r.endedAt))
    : button(`${open ? "▾" : "▸"} ${day(r.endedAt)}`, "tw", () => { opened = open ? null : r.id; form = null; asking = null; void render(); }, `open:${r.id}`);
  if (picked) date.querySelector("input")!.addEventListener("change", () => { if (!picked!.delete(r.id)) picked!.add(r.id); draw(); });
  else date.setAttribute("aria-expanded", String(open));
  const tags = [...(r.owner === "other" ? [el("span", { className: "pill some", textContent: `Jobbing for ${r.runBy}` })] : []), ...tagFor(r.label)];
  const out = [el("tr", { className: r.owner === "ask" && !picked ? "asks" : open || picked?.has(r.id) ? "open" : "" }, el("td", {}, date), ...cells(r), el("td", { className: "tags" }, ...tags))];
  if (r.owner === "ask" && !picked) out.push(el("tr", { className: "askrow" }, el("td", { colSpan: columns }, whoRan(r))));
  if (open && !picked) out.push(el("tr", { className: "det" }, el("td", { colSpan: columns }, form ?? details(r))));
  return out;
}

const pairs = (list: [string, string | Node][]) => table(null, list.map(([k, v]) => el("tr", {}, td(k), td(v, "num"))));
const runTimes = (r: Shown): [string, string][] => { const a = from(r); return [...(a === null ? [] : [["Started", clock(a)] as [string, string]]), ["Ended", clock(r.endedAt)], ["Length", hm(r.minutes)]]; };
const ranBy = (r: Shown): [string, string][] => (r.runBy ? [["Run by", r.runBy]] : []);
const buttons = (r: Shown) => el("div", { className: "rt" }, button(`Edit this ${WORDS[r.kind][0]}`, "secondary small-btn", () => void openForm(r.id), `edit:${r.id}`), button("Delete", "secondary small-btn danger", () => remove([r.id])),
  ...(r.owner === "me" && kept(who)?.on ? [button(r.hidden ? "Show on my page" : "Hide from my page", "link", () => void edit(r.id, { hidden: r.hidden ? undefined : true }), `hide:${r.id}`)] : []));
const aboard = (r: Shown) => el("p", { className: "rt wrap" }, `Aboard: ${[me(), ...r.aboard].join(", ")}`);

async function openForm(id: string) {
  const a = await ask({ ask: "run", id });
  if (!a.run) return;
  const close = () => { form = null; if (stale) void reload(); else void render(); };
  form = editForm(a.run, a.edit ?? null, (patch) => { form = null; void edit(id, patch); }, close);
  draw();
  form.querySelector("input")?.focus();
}

function details(r: Shown): HTMLElement {
  return el("div", {}, ...(r.kind === "pillage" ? pillageDetails(r) : r.kind === "atlantis" ? atlantisDetails(r) : krakenDetails(r)), aboard(r), buttons(r));
}

function pillageDetails(p: ShownPillage): HTMLElement[] {
  const put = <T,>(old: Record<number, T> | undefined, i: number, v: T | undefined) => { const o = { ...old }; if (v === undefined || v === "") delete o[i]; else o[i] = v; return Object.keys(o).length ? o : undefined; };
  const map = <T,>(get: (b: ShownPillage["battles"][number]) => T | null) => Object.fromEntries(p.battles.flatMap((b, i) => (get(b) === null ? [] : [[i, get(b)!]]))) as Record<number, T>;
  const rows = p.battles.map((b, i) => {
    const kb = (v: boolean) => { const x = button(v ? "Yes" : "No", b.kb === v ? "on" : "", () => void edit(p.id, { kb: put(map((q) => q.kb), i, b.kb === v ? undefined : v) }), `kb:${p.id}:${i}:${v}`); x.setAttribute("aria-pressed", String(b.kb === v)); return x; };
    const seg = el("span", { className: "seg yn" }, kb(true), kb(false));
    seg.setAttribute("role", "group");
    seg.ariaLabel = `Kraken's blood in battle ${i + 1}`;
    const nav = el("select", { ariaLabel: `Navigated battle ${i + 1}` }, el("option", { value: "", textContent: "–" }), ...[...new Set([me(), ...p.aboard, ...(b.nav ? [b.nav] : [])])].map((n) => el("option", { value: n, textContent: n, selected: n === b.nav })));
    nav.dataset.k = `nav:${p.id}:${i}`;
    nav.addEventListener("change", () => void edit(p.id, { nav: put(map((q) => q.nav), i, nav.value) }));
    const noteOpen = isAsking(p.id, `note:${i}`);
    const input = noteOpen ? el("input", { type: "text", value: b.note ?? "", maxLength: 120, ariaLabel: `Note for battle ${i + 1}` }) : null;
    const note = input ? small([input], () => void edit(p.id, { notes: put(map((q) => q.note), i, input.value.trim()) }))
      : button(b.note ?? "Add", "link", () => askFor(p.id, `note:${i}`), `note:${p.id}:${i}`);
    return el("tr", {}, td(String(i + 1), "num"), el("td", { className: "vs" }, shipPic(b.ship), b.enemy), td(b.us === null && b.them === null ? "–" : `${b.us ?? "?"} vs ${b.them ?? "?"}`), td(b.won ? "Won" : b.result === "disengaged" ? "Got away" : "Lost", b.won ? "won" : "lost"),
      td(el("b", { textContent: b.won ? dash(b.cut) : "–" }), "num"), td(b.won ? dash(b.plunder) : "–", "num"), td(num(b.hits), "num"), td(nav), el("td", {}, b.won ? seg : "–", ...(b.won && b.kb === null ? [el("span", { className: "quiet nr", textContent: "Not recorded" })] : [])), td(note, "wrap"));
  });
  const total = (name: string, v: string, cls = "") => el("tr", { className: "tot" }, td(""), el("td", { colSpan: 3 }, name), td(el("b", { className: cls, textContent: v }), "num"), el("td", { colSpan: 5 }));
  rows.push(total("When the booty was divided", dash(p.share)), total("Your PoE for the pillage", num(p.own), "kb"));
  let route: HTMLElement;
  if (isAsking(p.id, "route")) {
    const last = savedRoutes(who)[0];
    const f = routeFields(who, p.route || p.from || p.to ? { name: p.route ?? "", from: p.from ?? "", to: p.to ?? "" } : last ?? {});
    route = small(f.parts, () => { const v = f.value(); rememberRoute(who, v); void edit(p.id, { route: v.name || undefined, from: v.from || undefined, to: v.to || undefined }); });
    route.classList.add("route-form");
  } else route = el("div", { className: "rt" }, el("span", {}, "Route: ", el("b", { textContent: p.route ?? "Not named" }), places(p) ? `, ${places(p)}` : ""), button(p.route ? "Change" : "Add the route", "link", () => askFor(p.id, "route"), `route:${p.id}`));
  return [table(headRow("#Battle", "Enemy", "Pirates", "Result", "#PoE per pirate", "#PoE plundered", "#Greedies", "Navigated by", "Kraken's blood", "Note"), rows), route];
}

const together = (name: string, v: number): [string, Node] => [name, el("b", { className: "kb", textContent: num(v) })];
function atlantisDetails(r: ShownAtlantis): HTMLElement[] {
  const b = r.booty;
  let booty: HTMLElement;
  if (isAsking(r.id, "booty")) {
    const f = [...BOXES.map((k) => [k, BOX_NAMES[k], b?.[k]] as const), ["poe", "PoE in the booty", b?.poe] as const].map(([k, name, v]) => ({ k, name, input: el("input", { type: "text", inputMode: "numeric", value: v === null || v === undefined ? "" : num(v) }) }));
    const said = el("span", { className: "quiet" });
    booty = small(f.map((x) => el("label", {}, x.name, x.input)), () => {
      const bad = f.find((x) => readNumber(x.input.value) === undefined);
      if (bad) { said.textContent = "Use numbers only here."; bad.input.focus(); return false; }
      void edit(r.id, { booty: Object.fromEntries(f.map((x) => [x.k, readNumber(x.input.value)])) as unknown as NonNullable<ShownAtlantis["booty"]> });
    });
    booty.classList.add("booty-form");
    const paste = el("button", { type: "button", className: "link", textContent: "Paste a screenshot" });
    said.setAttribute("role", "status");
    readPicture = async (picture) => {
      said.textContent = "Reading the picture. This takes a few seconds.";
      try {
        const got = await readBooty(picture);
        let n = 0;
        for (const x of f) { const v = got[x.k as keyof typeof got]; if (v !== null) { x.input.value = num(v); n++; } }
        said.textContent = !n ? "No booty found in that picture." : n < f.length ? "Some numbers weren't read. Check them all, then save." : "Check the numbers, then save.";
      } catch { said.textContent = "The picture couldn't be read. Type the numbers instead."; }
    };
    paste.addEventListener("click", async () => {
      try { const picture = await copiedPicture(); if (picture) await readPicture?.(picture); else said.textContent = "There's no picture copied yet."; }
      catch { said.textContent = "Press Ctrl+V to paste it."; }
    });
    if (LITE) readPicture = null; // the picture reader is a big download: only in the app
    booty.append(...(LITE ? [] : [paste]), said);
  } else booty = el("div", {}, table(headRow("", "#Before porting", "#From citadels", "#To mercenaries"), [
      ...BOXES.map((k) => el("tr", {}, td(BOX_NAMES[k]), td(el("b", { textContent: dash(b?.[k]) }), "num"), td(num(r.citadel[k]), "num"), td(num(r.mercenaries[k]), "num"))),
      el("tr", {}, td("PoE in the booty"), td(el("b", { textContent: dash(b?.poe) }), "num"), td(""), td("")), el("tr", {}, td("PoE in the chests"), td(el("b", { textContent: dash(r.chests?.poe) }), "num"), td(""), td(""))]),
    el("p", { className: "rt" }, el("span", { textContent: r.chests ? `${num(r.chests.opened)} chests opened, ${num(r.chests.aside)} set aside for the ship's owner.` : "No chests were opened that Barnacle saw." }), button(b ? "Change the booty" : "Add the booty", "link", () => askFor(r.id, "booty"), `booty2:${r.id}`)));
  return [el("div", { className: "three" },
    el("div", {}, el("h2", { textContent: "The run" }), pairs([...runTimes(r), ["Segments", num(r.segments)], ["Citadels won", dash(r.citadels)], ...ranBy(r)])),
    el("div", {}, el("h2", { textContent: "The booty" }), booty),
    el("div", {}, el("h2", { textContent: "Your PoE" }), pairs([["Treasure Haul, all segments", num(r.treasure)], ["When the booty was divided", dash(r.share)], ["Out of your chests", num(r.chestPoe)], together("Together", r.own)])))];
}

function krakenDetails(r: ShownKraken): HTMLElement[] {
  const lost = (["eggs", "pods", "ink", "other"] as const).map((l) => [r.lostSunk[l] + r.lostTime[l], l] as const).filter(([n]) => n > 0).map(([n, l]) => `${n} ${n === 1 ? l.replace(/s$/, "") : l}`).join(", ");
  const list = Object.entries(r.loot).sort((a, b) => b[1].ink - a[1].ink), all = lootOf(r);
  return [el("div", { className: "three" },
    el("div", {}, el("h2", { textContent: "The run" }), pairs([...runTimes(r), ["Entries", num(r.entryCount)], ["Time in the lair", hm(r.lairMinutes)], ["Heads you bombed", num(r.bombs)], ...ranBy(r)])),
    el("div", {}, el("h2", { textContent: "Who brought what" }), table(headRow("Pirate", "#Eggs", "#Pods", "#Ink", "#Other"), [...list.map(([p, c]) => el("tr", {}, td(p), ...lootCells(c))),
      el("tr", {}, td(el("b", { textContent: "Together" })), ...[all.eggs, all.pods, all.ink, all.other].map((n) => td(el("b", { textContent: num(n) }), "num")))]), el("p", { className: "rt", textContent: "Other is cuttle boxes, chests and tentacle lockers." })),
    el("div", {}, el("h2", { textContent: "The chests" }), pairs([["Chests opened", dash(r.chests?.opened)], ["PoE in the chests", dash(r.chests?.poe)], ["Set aside for the ship's owner", dash(r.chests?.aside)], ...(r.share ? [["When the booty was divided", num(r.share)] as [string, string]] : []), together("Your PoE", r.own)]),
      el("p", { className: "rt", textContent: lost ? `You lost ${lost} by sinking or running out of time.` : "You lost nothing." })))];
}

function deletedRow(r: Shown) {
  const left = Math.max(1, Math.ceil((r.deletedAt! + KEEP_DELETED_MS - Date.now()) / 86_400_000));
  return el("tr", {}, td(day(r.endedAt)), td(r.kind === "pillage" ? r.route ?? quiet("Not named") : cap((r.kind === "atlantis" ? r.place : r.lair) ?? "Not known")), td(shipName(r.ship) ?? quiet("Not known")), td(num(r.own), "num"), td(plural(left, "day", "days"), "num"),
    td(button("Put back", "secondary small-btn", () => void edit(r.id, { deletedAt: undefined }), `back:${r.id}`), "num"));
}

function drawList(v: HistoryView) {
  const [one, many] = WORDS[filter.kind], title = filter.kind === "pillage" ? "Pillages" : filter.kind === "atlantis" ? "Atlantis runs" : "Kraken runs";
  const out: Node[] = [];
  if (filter.deleted) {
    out.push(el("h2", {}, "Recently deleted", el("small", { textContent: "Kept for 30 days, then gone for good" })), el("p", { className: "rt" }, button(`Back to the ${many}`, "link", () => { filter.deleted = false; void render(); })));
    out.push(v.rows.length ? table(headRow("Date", filter.kind === "pillage" ? "Route" : filter.kind === "atlantis" ? "Outpost" : "Lair", "Ship", "#Your PoE", "#Time left", ""), v.rows.map(deletedRow)) : el("p", { className: "quiet", textContent: "Nothing here." }));
    $("list").replaceChildren(...out);
    return;
  }
  const small = filter.whose === "both" && v.matching ? `${num(v.mine)} ${v.mine === 1 ? "is" : "are"} your own and count in your totals` : filter.kind === "pillage" ? "PoE per pirate is your cut after each battle, plus the division" : "";
  const head = el("h2", {}, title, ...(small ? [el("small", { textContent: small })] : []));
  if (v.rows.length && !picked) head.append(button("Select", "link right", () => { picked = new Set(); opened = null; form = null; void render(); }, "select"));
  out.push(head);
  if (picked) {
    out.push(el("div", { className: "selbar" }, el("b", { textContent: `${picked.size} selected` }), button("Select all shown", "link", () => { picked = new Set(v.rows.map((r) => r.id)); draw(); }, "all"),
      Object.assign(button("Delete", "secondary small-btn danger", () => remove([...picked!]), "delete"), { disabled: !picked.size }), button("Cancel", "link", () => { picked = null; draw(); }, "cancel")));
  }
  if (v.rows.length) out.push(table(headRow(...COLUMNS[filter.kind]), v.rows.flatMap(row)));
  else out.push(el("p", { className: "quiet", textContent: filter.whose === "jobbing" ? `No ${many} here that you jobbed on.` : filter.days || filter.route || filter.ship ? `No ${many} here. Try a longer time, or every route and ship.` : `No ${many} saved yet. A ${one} is added here when its booty is divided.` }));
  if (v.matching > v.rows.length) out.push(button(`Show ${Math.min(PAGE, v.matching - v.rows.length)} more (${num(v.matching - v.rows.length)} left)`, "secondary small-btn more", () => { filter.rows += PAGE; void render(); }, "more"));
  if (v.deleted) out.push(el("p", { className: "rt" }, button(`Recently deleted (${v.deleted})`, "link", () => { filter.deleted = true; opened = null; picked = null; void render(); }, "deleted")));
  $("list").replaceChildren(...out);
}

const options = (id: string, every: string, names: string[], now: string | null) =>
  $<HTMLSelectElement>(id).replaceChildren(el("option", { value: "", textContent: every }), ...names.map((x) => el("option", { value: x, textContent: x, selected: x === now })));

function draw() {
  if (!view) return;
  const at = (document.activeElement as HTMLElement | null)?.dataset.k;
  drawStats(view);
  drawList(view);
  options("route", "Every route", view.routes, filter.route);
  options("ship", "Every ship", view.ships, filter.ship);
  $("route").hidden = filter.kind !== "pillage";
  for (const [group, now] of [["kind", filter.kind], ["whose", filter.whose], ["days", String(filter.days ?? "")]]) for (const b of document.querySelectorAll<HTMLElement>(`[data-${group}]`)) {
    b.classList.toggle("on", b.dataset[group] === now);
    b.setAttribute("aria-pressed", String(b.dataset[group] === now));
  }
  if (at) [...document.querySelectorAll<HTMLElement>("[data-k]")].find((b) => b.dataset.k === at)?.focus();
  document.body.dataset.ready = String(view.matching);
}

let drawing = 0;
async function render() {
  if (stale && !form && !asking) return void reload(); // what was saved while a form was open
  const mine = ++drawing;
  try {
    const a = await ask({ ask: "view", filter: { ...filter } });
    if (mine !== drawing || !a.view) return; // a newer choice is on its way
    view = a.view;
    draw();
  } catch (e) { broken(e); }
}
const broken = (e: unknown) => { $("list").replaceChildren(el("p", { className: "quiet", textContent: `Your saved history couldn't be read (${String(e)}).` })); };

async function reload() {
  const next = localStorage.getItem(HISTORY_WHO) ?? "default";
  const kind = localStorage.getItem(HISTORY_KIND) as HistoryFilter["kind"] | null;
  localStorage.removeItem(HISTORY_KIND); // only for the click that set it
  const other = !!kind && Object.hasOwn(WORDS, kind) && kind !== filter.kind && !form && !asking;
  if (other) filter.kind = kind;
  if (next !== who || other) { opened = null; form = null; asking = null; picked = null; filter.route = filter.ship = null; filter.rows = PAGE; filter.deleted = false; }
  else if (form || asking) { stale = true; return; } // never wipe what's being typed
  stale = false;
  who = next;
  const ocean = who.split("@")[1];
  $("whose").textContent = ocean ? `${me()} on ${ocean.charAt(0).toUpperCase() + ocean.slice(1)}. Kept on this PC.` : "Kept on this PC.";
  try { await ask({ ask: "load", who }); await render(); } catch (e) { broken(e); }
}

function choose(f: Partial<HistoryFilter>) {
  Object.assign(filter, f, { rows: PAGE, deleted: false });
  opened = null; form = null; asking = null; picked = null;
  void (stale ? reload() : render());
}
for (const b of document.querySelectorAll<HTMLElement>("[data-kind]")) b.addEventListener("click", () => choose({ kind: b.dataset.kind as HistoryFilter["kind"], route: null, ship: null }));
for (const b of document.querySelectorAll<HTMLElement>("[data-whose]")) b.addEventListener("click", () => choose({ whose: b.dataset.whose as HistoryFilter["whose"] }));
for (const b of document.querySelectorAll<HTMLElement>("[data-days]")) b.addEventListener("click", () => choose({ days: b.dataset.days ? Number(b.dataset.days) : null }));
$("route").addEventListener("change", (e) => choose({ route: (e.target as HTMLSelectElement).value || null }));
$("ship").addEventListener("change", (e) => choose({ ship: (e.target as HTMLSelectElement).value || null }));
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText((await ask({ ask: "table", filter: { ...filter } })).text!); $("copied").textContent = "Copied. Paste it into a spreadsheet."; }
  catch { $("copied").textContent = "Couldn't copy."; }
  setTimeout(() => { $("copied").textContent = ""; }, 6000);
});
// ---------- To another PC, and back ----------

$("file-save").addEventListener("click", async () => {
  const say = (t: string) => { $("file-status").textContent = t; };
  try {
    const now = Date.now(), url = URL.createObjectURL(new Blob([JSON.stringify(historyFile(who, await runsOf(who), await editsOf(who), now))], { type: "application/json" }));
    const a = el("a", { href: url, download: fileName(who, now) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    say(`Saved to your Downloads folder as "${a.download}". It has the names of pirates who sailed with you, so keep it to yourself.`);
  } catch (e) { say(`Couldn't save it (${String(e)}).`); }
});
$("file-load").addEventListener("click", () => $("file-pick").click());
$<HTMLInputElement>("file-pick").addEventListener("change", async (e) => {
  const input = e.target as HTMLInputElement, file = input.files?.[0], whose = who, say = (t: string) => { $("file-status").textContent = t; };
  input.value = ""; // the same file can be picked again
  if (!file) return;
  if (file.size > 100_000_000) return say("That file is too big to be a history file from Barnacle.");
  try {
    const got = readHistoryFile(await file.text(), whose, await runsOf(whose), await editsOf(whose));
    if ("error" in got) return say(got.error);
    await putRuns(got.runs);
    await putEdits(got.edits);
    say([got.runs.length ? `${got.runs.length} run${got.runs.length === 1 ? "" : "s"} added.` : "Nothing new in that file.", got.already ? `${got.already} already here.` : "", got.bad ? `${got.bad} couldn't be read.` : ""].filter(Boolean).join(" "));
    historyChanged();
    await reload();
  } catch (err) { say(`Couldn't load it (${String(err)}).`); }
});

// ---------- Help, and the first time ----------

const NEW = "ivt_seen_history";
function welcome() {
  const card = newHere(NEW, talk("calm", SAYINGS.history), [
    ["Every run is saved by itself.", "Pillages, Atlantis runs and kraken runs, from Barnacle 1.8 on, all kept on this PC."],
    ["Older pillages can come too.", "In the main window, open Pillage, then History, and click Add past runs from my chat log."],
    ["Click a date to open a run.", "See each battle, add Kraken's blood, the route and notes, or correct a number."],
  ], () => {});
  $("new-here").replaceChildren(...(card ? [card] : []));
}
welcome();
helpBeside(document.querySelector<HTMLElement>("main")!, HISTORY_HELP);
windowFoot($("foot"), { page: "history", again: { words: "What's this window?", go: () => { localStorage.removeItem(NEW); welcome(); $("new-here").scrollIntoView({ block: "center" }); } } });

channel.onmessage = () => void reload();
void reload();
