// Kraken trophies on the Crew tab (SMH mode, 1.8): look up a pirate, and see the job applicants' best trophies.
// Reading the pages is in trophies.ts; how often they're asked for is decided in main.ts, together with the skills pages.
import { invoke } from "@tauri-apps/api/core";
import { LADDERS, addPage, failed, isFresh, nextPage, parseTrophies, type Ladder, type TrophyEntry } from "./trophies";
import { $, el, load, save } from "./util";

export interface TrophyHost {
  /** SMH mode is on: the trophies are only shown, and looked up, then. */
  active(): boolean;
  ocean(): string | null;
  applicants(): { pirate: string; at: string }[];
  /** Jobbers aboard, from the Crew list. */
  jobbers(): string[];
  aboard(pirate: string): boolean;
  /** The blocklist's reason, if they're on it. */
  listed(pirate: string): string | null;
  skills(pirate: string): HTMLElement | null;
  shortcut(): string | null;
  /** The picker changed: the job applicants move between this card and the usual list. */
  changed(): void;
  /** Someone was typed in: no need to wait for the next turn if Yoweb hasn't been asked anything for a while. */
  hurry(): void;
  error(text: string): void;
}

interface Seen { pirate: string; what: string; time: string }
interface Row { pirate: string; note: string; typed: boolean }

const MAX_LOOKUPS = 10;
const MAX_SEEN = 300;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const hm = (t: string) => t.slice(0, 5);
/** "PENGYBR" → "Pengybr", or null if it can't be a pirate's name. */
const pirateName = (text: string) => /^[A-Za-z]{2,30}$/.test(text) ? text[0].toUpperCase() + text.slice(1).toLowerCase() : null;

export function setupTrophies(host: TrophyHost) {
  const cache = new Map(Object.entries(load<Record<string, TrophyEntry>>("ivt_trophies", {})).filter(([, e]) => isFresh(e, Date.now())));
  let auto = load<boolean>("ivt_trophies_on", false);
  let ladders = load<Ladder[]>("ivt_trophy_ladders", ["eggs", "bombs", "ink"]);
  let place = "";                   // the ocean the two lists below are for
  let lookups: string[] = [];       // typed in, newest first; until the app closes
  const seen = new Map<string, Seen>(); // names from the log, oldest first
  let matches: Seen[] = [];
  let picked = -1;                  // the match chosen with the arrow keys

  const keyOf = (pirate: string) => `${host.ocean()}:${pirate}`.toLowerCase();
  const input = $<HTMLInputElement>("tro-name");

  function checkOcean() {
    const now = host.ocean() ?? "";
    if (now === place) return;
    place = now;
    lookups = [];
    seen.clear();
  }

  /** Everyone the card shows. Applicants and jobbers only once Kraken is ticked. */
  function rows(): Row[] {
    checkOcean();
    const applied = host.applicants();
    const out: Row[] = lookups.map((pirate) => {
      const a = applied.find((x) => same(x.pirate, pirate));
      return { pirate, typed: true, note: a ? `applied ${hm(a.at)}` : host.aboard(pirate) ? "aboard" : "looked up" };
    });
    if (auto) {
      const add = (pirate: string, note: string) => { if (!out.some((r) => same(r.pirate, pirate))) out.push({ pirate, note, typed: false }); };
      for (const a of applied) add(a.pirate, `applied ${hm(a.at)}`);
      for (const j of host.jobbers()) add(j, "aboard");
    }
    return out;
  }

  /** The next page to read, if any: pirates typed in come first. */
  function next(typedOnly: boolean): { pirate: string; which: "first" | number } | null {
    if (!host.active() || !host.ocean()) return null;
    for (const r of rows()) {
      if (typedOnly && !r.typed) continue;
      const which = nextPage(cache.get(keyOf(r.pirate)), Date.now());
      if (which !== null) return { pirate: r.pirate, which };
    }
    return null;
  }

  async function lookup(job: { pirate: string; which: "first" | number }) {
    const { pirate, which } = job;
    const k = keyOf(pirate);
    const ocean = host.ocean()!.toLowerCase();
    const old = cache.get(k);
    try {
      const html = await invoke<string>("fetch_trophy_page", { ocean, pirate, group: which === "first" ? null : which });
      cache.set(k, addPage(old, which, parseTrophies(html), Date.now()));
    } catch (e) {
      cache.set(k, failed(old, which, String(e), Date.now()));
    }
    const { error } = cache.get(k)!;
    if (error) host.error(error);
    save("ivt_trophies", Object.fromEntries(cache));
    render();
  }

  function trophies(pirate: string): HTMLElement {
    const e = cache.get(keyOf(pirate));
    const box = el("div", { className: "tro-tags" });
    const say = (text: string) => el("span", { className: "tro-none", textContent: text });
    if (!e) { box.append(say("Looking up…")); return box; }
    if (!e.any) { box.append(say(e.error ? "Couldn't read their trophy page. Trying again in an hour" : "No trophies on Yoweb. Is the name right?")); return box; }
    for (const l of LADDERS) {
      if (!ladders.includes(l.id)) continue;
      const step = e.best[l.id];
      if (!step) {
        const tag = say(`${l.short}: ${e.error ? "?" : e.folded.length ? "…" : "none"}`);
        tag.title = e.error ? "Couldn't read their hidden trophies. Trying again in an hour" : e.folded.length ? "Checking their hidden trophies…" : `No kraken trophy for ${l.name.toLowerCase()}`;
        box.append(tag);
        continue;
      }
      const [name, n] = l.steps[step - 1];
      const tag = el("span", { className: "tro-tag" }, el("span", { textContent: l.short }), el("b", { textContent: name }), el("i", { textContent: `${step}/${l.steps.length}` }));
      tag.title = `${name}: ${n.toLocaleString("en-US")} or more`;
      box.append(tag);
    }
    return box;
  }

  function render() {
    const on = host.active();
    $("tro-wrap").hidden = $("tro-pick").hidden = !on;
    if (!on) return;
    const list = rows();
    const keys = host.shortcut();
    $("tro-label").textContent = `Look up a pirate${keys ? ` · ${keys} from the game` : ""}`;
    $("tro-summary").textContent = auto ? "Kraken" : "none";
    $<HTMLInputElement>("tro-on").checked = auto;
    $("tro-on").closest("label")!.classList.toggle("on", auto);
    $("tro-empty").hidden = list.length > 0;
    $("tro-empty").textContent = auto ? "Nobody has applied for the job yet." : "Look up a pirate above, or tick Kraken under Trophies shown to see everyone who applies.";
    const focused = (document.activeElement as HTMLElement | null)?.dataset.tro;
    $("tro-chips").replaceChildren(...LADDERS.map((l) => {
      const b = el("button", { type: "button", className: "tro-chip", textContent: l.name });
      b.setAttribute("aria-pressed", String(ladders.includes(l.id)));
      b.dataset.tro = `ladder:${l.id}`;
      b.addEventListener("click", () => {
        ladders = ladders.includes(l.id) ? ladders.filter((x) => x !== l.id) : [...ladders, l.id];
        save("ivt_trophy_ladders", ladders);
        render();
      });
      return b;
    }));
    $("tro-rows").replaceChildren(...list.map((r) => {
      const top = el("div", { className: "tro-who" }, el("span", { textContent: r.pirate }), el("span", { className: "tro-note", textContent: r.note }));
      if (r.typed) {
        const x = el("button", { type: "button", className: "link small", textContent: "×", title: `Take ${r.pirate} off this list` });
        x.setAttribute("aria-label", x.title);
        x.dataset.tro = `x:${r.pirate}`;
        x.addEventListener("click", () => { lookups = lookups.filter((p) => p !== r.pirate); render(); input.focus(); });
        top.append(x);
      }
      const li = el("li", {}, top);
      const reason = host.listed(r.pirate);
      if (reason) { li.classList.add("listed"); li.append(el("span", { className: "listed-tag", textContent: `On the blocklist: ${reason}` })); }
      li.append(trophies(r.pirate));
      const skills = r.typed && !host.applicants().some((a) => same(a.pirate, r.pirate)) ? null : host.skills(r.pirate);
      if (skills) li.append(skills);
      return li;
    }));
    if (focused) [...document.querySelectorAll<HTMLElement>("#tro-wrap [data-tro]")].find((b) => b.dataset.tro === focused)?.focus();
  }

  // ---------- The lookup box ----------

  function suggest() {
    const text = input.value.trim().toLowerCase();
    checkOcean();
    if (!text) matches = [];
    else {
      const all = [...seen.values()].reverse();
      for (const a of host.applicants()) if (!all.some((s) => same(s.pirate, a.pirate))) all.unshift({ pirate: a.pirate, what: "applied", time: a.at });
      matches = all.filter((s) => s.pirate.toLowerCase().startsWith(text)).slice(0, 5);
    }
    picked = -1;
    drawMatches();
  }

  function drawMatches() {
    const n = input.value.trim().length;
    $("tro-matches").hidden = matches.length === 0;
    input.setAttribute("aria-expanded", String(matches.length > 0));
    if (picked >= 0) input.setAttribute("aria-activedescendant", `tro-match-${picked}`); else input.removeAttribute("aria-activedescendant");
    $("tro-matches").replaceChildren(...matches.map((s, i) => {
      const li = el("li", { id: `tro-match-${i}`, className: i === picked ? "on" : "" },
        el("span", {}, el("b", { textContent: s.pirate.slice(0, n) }), s.pirate.slice(n)),
        el("span", { className: "tro-note", textContent: `${s.what} ${hm(s.time)}` }));
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(i === picked));
      li.addEventListener("mousedown", (e) => { e.preventDefault(); go(s.pirate); }); // before the box loses the focus
      return li;
    }));
  }

  function go(text: string) {
    const pirate = pirateName(text.trim());
    if (!host.ocean()) $("tro-problem").textContent = "Open the game first, so Barnacle knows which ocean to look on.";
    else if (!pirate) $("tro-problem").textContent = "Type one pirate's name, letters only.";
    else {
      checkOcean();
      $("tro-problem").textContent = "";
      lookups = [pirate, ...lookups.filter((p) => p !== pirate)].slice(0, MAX_LOOKUPS);
      input.value = "";
      suggest();
      render();
      host.hurry();
    }
  }

  input.addEventListener("input", () => { $("tro-problem").textContent = ""; suggest(); });
  input.addEventListener("blur", () => { matches = []; picked = -1; drawMatches(); });
  input.addEventListener("focus", suggest);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") go(picked >= 0 ? matches[picked].pirate : input.value);
    else if (e.key === "Escape") { matches = []; picked = -1; drawMatches(); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length) {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      picked = (Math.max(picked, step > 0 ? -1 : 0) + step + matches.length) % matches.length;
      drawMatches();
    }
  });
  $<HTMLInputElement>("tro-on").addEventListener("change", (e) => {
    auto = (e.target as HTMLInputElement).checked;
    save("ivt_trophies_on", auto);
    host.changed();
  });
  $("tro-ladders").replaceChildren(...LADDERS.flatMap((l) => [
    el("dt", { textContent: l.name }),
    el("dd", { textContent: l.steps.map(([name, n]) => `${name} ${n.toLocaleString("en-US")}`).join(" · ") }),
  ]));

  return {
    render,
    next,
    lookup,
    /** Job applicants are listed here instead of under "Applied for the job". */
    takesApplicants: () => auto && host.active(),
    /** A name in the chat log, for the lookup box to suggest. */
    saw(pirate: string, what: string, time: string) {
      checkOcean();
      const k = pirate.toLowerCase();
      seen.delete(k);
      seen.set(k, { pirate, what, time });
      if (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value!);
    },
    focus: () => { input.focus(); input.select(); },
  };
}
