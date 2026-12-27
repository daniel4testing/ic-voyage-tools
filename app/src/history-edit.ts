// The Edit form of the history window. Every field can be changed; the game's own value stays saved and can be put back.
import type { RunRecord } from "./run-details";
import { BOXES, BOX_NAMES, editLabel, shipName, shown, type Booty, type EditPatch, type RunEdit } from "./run-edits";
import { SHIPS } from "./ships";
import { routeFields, rememberRoute } from "./suggest";
import { el, selectEl } from "./util";
import { hm, num, tagFor, dayFormat } from "./history-look";

type Value = string | number | string[] | null;
/** One field: how it's shown, how it's read back (undefined: not something that can be saved), and the game's own value. */
/** Numbers the game never gives: they're added, not corrected. */
const ADDED = /^booty\.|\.(us|them)$/;
interface Field { key: string; game: Value; box: HTMLElement; input: HTMLInputElement | HTMLSelectElement; read(): Value | undefined; note: HTMLElement }

export const readNumber = (t: string): number | null | undefined => {
  const s = t.trim().replace(/[,\s]/g, "");
  return s === "" ? null : /^\d{1,12}$/.test(s) ? Number(s) : undefined;
};
/** "1h 35m", "95m" or "95" → 95. */
export const readLength = (t: string): number | null | undefined => {
  const s = t.trim().toLowerCase();
  if (!s) return null;
  const m = /^(?:(\d{1,3})\s*h)?\s*(?:(\d{1,4})\s*m?)?$/.exec(s);
  return m && (m[1] || m[2]) ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : undefined;
};
const same = (a: Value | undefined, b: Value) => JSON.stringify(a) === JSON.stringify(b);

export function editForm(run: RunRecord, edit: RunEdit | null, save: (patch: EditPatch) => void, cancel: () => void): HTMLElement {
  const now = shown(run, edit ?? undefined);
  const fields: Field[] = [];
  const tag = el("span");
  const problem = el("span", { className: "lost" });
  problem.setAttribute("role", "alert");

  /** The game's text beside a changed field, with "Put back". */
  const show = (f: Field) => {
    const v = f.read();
    const changed = v !== undefined && !same(v, f.game);
    f.box.classList.toggle("chg", changed);
    f.input.setAttribute("aria-invalid", String(v === undefined));
    f.note.replaceChildren();
    if (!changed || ADDED.test(f.key)) return;
    const back = el("button", { type: "button", className: "link", textContent: "Put back" });
    back.addEventListener("click", () => { f.input.value = f.input.dataset.game!; update(); f.input.focus(); });
    f.note.append(`Game: ${f.input.dataset.game ? (f.input instanceof HTMLSelectElement ? f.input.selectedOptions.length && [...f.input.options].find((o) => o.value === f.input.dataset.game)?.textContent : f.input.dataset.game) : "no number"}`, back);
  };
  const changes = () => {
    const set: NonNullable<RunEdit["set"]> = {};
    for (const f of fields) { const v = f.read(); if (v !== undefined && !same(v, f.game) && !ADDED.test(f.key)) set[f.key] = v ?? 0; }
    return set;
  };
  const update = () => { fields.forEach(show); tag.replaceChildren(...tagFor(editLabel(run, { id: run.id, who: run.who, set: changes() }))); };
  const add = (f: Omit<Field, "note" | "box">, game: string, tagName: "td" | "div" = "td"): HTMLElement => {
    const note = el("span", { className: "was" });
    const box: HTMLElement = tagName === "td" ? el("td", {}, f.input, note) : el("div", {}, f.input, note);
    f.input.dataset.game = game;
    f.input.dataset.key = f.key;
    fields.push({ ...f, box, note });
    f.input.addEventListener("input", update);
    return box;
  };
  const number = (key: string, value: number | null | undefined, game: number | null | undefined, label: string, box: "td" | "div" = "td") => {
    const input = el("input", { type: "text", inputMode: "numeric", value: value === null || value === undefined ? "" : num(value), ariaLabel: label });
    return add({ key, game: game ?? null, input, read: () => readNumber(input.value) }, game === null || game === undefined ? "" : num(game), box);
  };
  const text = (key: string, value: string | null, game: string | null, label: string, box: "td" | "div" = "td") => {
    const input = el("input", { type: "text", value: value ?? "", maxLength: 60, ariaLabel: label });
    return add({ key, game: game ?? "", input, read: () => input.value.trim() }, game ?? "", box);
  };
  const pick = (key: string, options: [string, string][], value: string, game: string, label: string, box: "td" | "div" = "td") => {
    const input = selectEl(label, options, value);
    return add({ key, game, input, read: () => input.value }, game, box);
  };
  const ships = (...known: (string | null)[]): [string, string][] => [["", "Not known"], ...[...new Set([...SHIPS.map((s) => s.name), ...known.map(shipName).filter((x): x is string => !!x)])].map((n): [string, string] => [n, n])];
  const labelled = (name: string, box: HTMLElement) => { box.classList.add("fl"); box.prepend(el("span", { textContent: name })); return box; };
  const ship = () => labelled("Our ship", pick("ship", ships(run.ship, now.ship), shipName(now.ship) ?? "", shipName(run.ship) ?? "", "Our ship", "div"));

  const route = run.kind === "pillage" ? routeFields(run.who, { name: now.route ?? "", from: now.from ?? "", to: now.to ?? "" }) : null;
  const runBy = el("input", { type: "text", value: now.runBy ?? "", maxLength: 24, ariaLabel: "Run by" });
  const length = el("input", { type: "text", value: now.minutes === null ? "" : hm(now.minutes), ariaLabel: "Length" });
  const lengthBox = labelled("Length", add({ key: "minutes", game: run.minutes, input: length, read: () => readLength(length.value) }, run.minutes === null ? "" : hm(run.minutes), "div"));
  const aboard = el("input", { type: "text", value: now.aboard.join(", "), ariaLabel: "Pirates aboard" });
  const aboardBox = labelled("Pirates aboard", add({ key: "aboard", game: run.aboard, input: aboard, read: () => aboard.value.split(",").map((x) => x.trim()).filter(Boolean) }, run.aboard.join(", "), "div"));
  aboardBox.classList.add("wide");
  const runByBox = el("div", { className: "fl" }, el("span", { textContent: "Run by" }), runBy);

  const body: HTMLElement[] = [];
  if (run.kind === "pillage" && now.kind === "pillage") {
    body.push(el("div", { className: "fr" }, ...route!.parts, ship()));
    const head = ["#Battle", "Enemy", "Enemy ship", "Pirates", "Against", "Result", "PoE per pirate", "PoE plundered", "Greedies"];
    body.push(el("div", { className: "scroll" }, el("table", { className: "grid ed" }, el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { className: h[0] === "#" ? "num" : "", textContent: h.replace("#", "") })))),
      el("tbody", {}, ...run.battles.map((b, i) => {
        const s = now.battles[i], of = `, battle ${i + 1}`;
        return el("tr", {}, el("td", { className: "num", textContent: String(i + 1) }), text(`b.${i}.enemy`, s.enemy, b.enemy, `Enemy${of}`), pick(`b.${i}.ship`, ships(b.ship, s.ship), shipName(s.ship) ?? "", shipName(b.ship) ?? "", `Enemy ship${of}`),
          number(`b.${i}.us`, s.us, null, `Pirates${of}`), number(`b.${i}.them`, s.them, null, `Against${of}`), pick(`b.${i}.result`, [["won", "Won"], ["lost", "Lost"]], s.won ? "won" : "lost", b.result === "won" ? "won" : "lost", `Result${of}`),
          number(`b.${i}.cut`, (edit?.set?.[`b.${i}.cut`] as number | undefined) ?? b.cut, b.cut, `PoE per pirate${of}`), number(`b.${i}.plunder`, (edit?.set?.[`b.${i}.plunder`] as number | undefined) ?? b.plunder, b.plunder, `PoE plundered${of}`),
          number(`b.${i}.greedies`, s.hits, Object.values(b.greedies).reduce((x, y) => x + y, 0), `Greedies${of}`));
      })))));
    body.push(el("div", { className: "fr" }, labelled("PoE at the division", number("share", now.share, run.share, "PoE at the division", "div")), lengthBox, runByBox, aboardBox));
  } else {
    const n = (key: string, name: string, value: number | null | undefined, game: number | null | undefined) => labelled(name, number(key, value, game, name, "div"));
    const own = [n("share", "Your cut at the division", now.share, run.share), n("chestPoe", "PoE out of your chests", now.chestPoe, run.chestPoe)];
    const chests = [n("chests.opened", "Chests opened", now.chests?.opened, run.chests?.opened), n("chests.poe", "PoE in the chests", now.chests?.poe, run.chests?.poe), n("chests.aside", "Set aside for the ship's owner", now.chests?.aside, run.chests?.aside)];
    if (run.kind === "atlantis" && now.kind === "atlantis") {
      body.push(el("div", { className: "fr" }, labelled("Outpost", text("place", now.place, run.place, "Outpost", "div")), ship(), lengthBox, runByBox,
        n("segments", "Segments", now.segments, run.segments), n("citadels", "Citadels won", now.citadels, run.citadels), n("treasure", "Treasure Haul, all segments", now.treasure, run.treasure), ...own, ...chests, aboardBox));
      const b = now.booty;
      body.push(el("h3", { textContent: "The booty before porting" }), el("div", { className: "fr" }, ...BOXES.map((k) => n(`booty.${k}`, BOX_NAMES[k], b?.[k], null)), n("booty.poe", "PoE in the booty", b?.poe, null)));
    } else if (run.kind === "kraken" && now.kind === "kraken") {
      body.push(el("div", { className: "fr" }, labelled("Lair", text("lair", now.lair, run.lair, "Lair", "div")), ship(), lengthBox, runByBox,
        n("entryCount", "Entries", now.entryCount, run.entries.length), n("lairMinutes", "Minutes in the lair", now.lairMinutes, run.lairMinutes), n("bombs", "Heads you bombed", now.bombs, run.bombs), ...own, ...chests, aboardBox));
      const L = ["eggs", "pods", "ink", "other"] as const;
      body.push(el("table", { className: "grid ed loot" }, el("thead", {}, el("tr", {}, ...["Pirate", "Eggs", "Pods", "Ink", "Other"].map((h) => el("th", { textContent: h })))),
        el("tbody", {}, ...Object.keys(now.loot).map((p) => el("tr", {}, el("td", { textContent: p }), ...L.map((l) => number(`loot.${p}.${l}`, now.loot[p][l], run.loot[p]?.[l], `${p}, ${l}`)))))));
    }
  }

  const go = el("button", { type: "submit", className: "primary", textContent: "Save changes" });
  const stop = el("button", { type: "button", className: "secondary", textContent: "Cancel" });
  stop.addEventListener("click", cancel);
  const form = el("form", { className: "hp editing" }, el("h2", {}, `Edit ${dayFormat.format(run.endedAt)}`, el("small", { textContent: "The game's own numbers are kept, and you can put them back" })), ...body,
    el("div", { className: "rt" }, go, stop, tag, problem),
    el("p", { className: "quiet small", textContent: "A changed number adds a label to the run: \"Some numbers edited\", or \"Manually edited\" when every number the game gave was changed. Names, routes, the booty before porting, Kraken's blood and notes never add one." }));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const bad = fields.find((f) => f.read() === undefined);
    if (bad) { problem.textContent = bad.key === "minutes" ? "Write the length like 1h 35m." : "Use numbers only here."; bad.input.focus(); return; }
    const by = runBy.value.trim();
    const patch: EditPatch = { set: Object.keys(changes()).length ? changes() : undefined, runBy: by.toLowerCase() === (run.runBy ?? "").toLowerCase() ? undefined : by };
    for (const side of ["us", "them"] as const) {
      const v = Object.fromEntries(fields.filter((f) => f.key.endsWith(`.${side}`)).map((f): [string, Value | undefined] => [f.key.split(".")[1], f.read()]).filter((x) => x[1] !== null)) as Record<number, number>;
      if (run.kind === "pillage") patch[side] = Object.keys(v).length ? v : undefined;
    }
    if (run.kind === "atlantis") {
      const booty = Object.fromEntries(fields.filter((f) => f.key.startsWith("booty.")).map((f) => [f.key.slice(6), f.read()])) as unknown as Booty;
      patch.booty = Object.values(booty).some((v) => v !== null) ? booty : undefined;
    }
    if (route) { const r = route.value(); Object.assign(patch, { route: r.name || undefined, from: r.from || undefined, to: r.to || undefined }); rememberRoute(run.who, r); }
    save(patch);
  });
  update();
  return form;
}
