// The main window's part of the full history (2.0): Kraken's blood and the route during a pillage, the booty of an
// Atlantis run, this week's numbers, and who sailed with you before. It only writes; the adding up is done by a
// worker that ends right after.
import { askSummary, historyWorker } from "./history-ask";
import type { Summary } from "./history-calc";
import { HISTORY_CHANNEL, HISTORY_KIND, HISTORY_WHO, editRun, historyChanged } from "./run-db";
import { BOXES, type Booty, type EditPatch } from "./run-edits";
import { readNumber } from "./history-edit";
import { copiedPicture, pastedPicture, readBooty } from "./booty-read";
import { rememberRoute, routeFields } from "./suggest";
import { shortIsland } from "./islands";
import type { Pillage } from "./pillage";
import { $, el, load, save } from "./util";

export interface ExtrasHost {
  who(): string;
  pillage(): Pillage;
  pillageId(): string;
  /** The Atlantis run going on (or just ended), if there is one. */
  atlantisId(): string | null;
  /** The booty was filled in: it's an Atlantis run, whatever the log says. */
  isAtlantis(): void;
  /** Its booty was saved. */
  counted(): void;
  logPath(): string | null;
  /** One piece of a log, from `offset` on. */
  readLog(path: string, offset: number): Promise<{ text: string; offset: number; size: number }>;
  ships(): Record<string, string>;
  openWindow(): Promise<unknown>;
  /** New numbers: the History view and the Crew tab are drawn again. */
  fresh(): void;
  error(where: string, what: string): void;
}

interface Now { id: string; kb: Record<number, boolean>; route: string; from: string; to: string }
interface BootyNow { id: string; booty: Booty }
/** The last battle won: only a won one can give Kraken's blood. −1: none yet. */
const lastWon = (p: Pillage) => p.battles.map((b) => b.result).lastIndexOf("won");
const noBooty = (): Booty => ({ sunken: null, ancient: null, antediluvian: null, poe: null });

export function setupExtras(host: ExtrasHost) {
  const key = (k: string) => `${k}:${host.who()}`;
  const write = (id: string, patch: EditPatch) => void editRun(id, host.who(), patch).then(historyChanged).catch((e) => host.error("history", String(e)));

  // ---------- This pillage: Kraken's blood and the route ----------

  let changing = false; // the route fields are open
  const now = (): Now => {
    const id = host.pillageId(), n = load<Partial<Now>>(key("ivt_run_extra"), {});
    return n.id === id ? (n as Now) : { id, kb: {}, route: "", from: "", to: "" };
  };
  function change(patch: Partial<Now>) {
    const n = { ...now(), ...patch };
    save(key("ivt_run_extra"), n);
    write(n.id, { kb: n.kb, route: n.route || undefined, from: n.from || undefined, to: n.to || undefined });
    render();
  }
  function render() {
    const p = host.pillage(), n = now();
    const card = $("extra-card");
    card.hidden = !p.startedAt && !p.battles.length;
    if (card.hidden) { changing = false; return; }
    const at = lastWon(p);
    $("kb-line").hidden = at < 0;
    if (at >= 0) $("kb-which").textContent = `Battle ${at + 1}, ${p.battles[at].enemy}`;
    for (const [id, v] of [["kb-yes", true], ["kb-no", false]] as const) { $(id).classList.toggle("on", n.kb[at] === v); $(id).setAttribute("aria-pressed", String(n.kb[at] === v)); }
    $("route-name").textContent = n.route ? `Route: ${n.route}` : "Route";
    $("route-places").textContent = [n.from, n.to].filter(Boolean).map(shortIsland).join(" to ") || (n.route ? "" : "Not named yet");
    $("route-change").textContent = n.route || n.from || n.to ? "Change" : "Add";
    $("route-line").hidden = changing;
    $("route-form").hidden = !changing;
  }
  const kb = (v: boolean) => {
    const at = lastWon(host.pillage()), n = now();
    if (at < 0) return;
    const next = { ...n.kb };
    if (next[at] === v) delete next[at]; else next[at] = v;
    change({ kb: next });
  };
  $("kb-yes").addEventListener("click", () => kb(true));
  $("kb-no").addEventListener("click", () => kb(false));
  $("route-change").addEventListener("click", () => {
    const n = now(), f = routeFields(host.who(), { name: n.route, from: n.from, to: n.to });
    const stop = el("button", { type: "button", className: "link", textContent: "Cancel" });
    stop.addEventListener("click", () => { changing = false; render(); });
    $("route-form").replaceChildren(...f.parts, el("div", { className: "row" }, el("button", { type: "submit", className: "primary small-btn", textContent: "Save route" }), stop));
    $("route-form").onsubmit = (e) => {
      e.preventDefault();
      const r = f.value();
      rememberRoute(host.who(), r);
      changing = false;
      change({ route: r.name, from: r.from, to: r.to });
    };
    changing = true;
    render();
    f.name.focus();
  });

  // ---------- Atlantis: the booty before porting ----------

  const fields = { sunken: $<HTMLInputElement>("booty-sunken"), ancient: $<HTMLInputElement>("booty-ancient"), antediluvian: $<HTMLInputElement>("booty-antediluvian"), poe: $<HTMLInputElement>("booty-poe") };
  const KEYS = [...BOXES, "poe"] as const;
  let drawnFor: string | null = null;
  function fill(b: Booty) { for (const k of KEYS) fields[k].value = b[k] === null ? "" : b[k]!.toLocaleString("en-US"); }
  function renderBooty() {
    const id = host.atlantisId();
    $("booty-card").hidden = !id;
    if (!id || id === drawnFor) return; // never over what's being typed
    drawnFor = id;
    const saved = load<Partial<BootyNow>>(key("ivt_booty"), {});
    fill(saved.id === id ? saved.booty! : noBooty());
    $("booty-status").textContent = $("booty-read").textContent = "";
    for (const k of KEYS) mark(k, false);
  }
  /** "Check this one" under a field the picture didn't settle. */
  function mark(k: keyof Booty, on: boolean) {
    const label = fields[k].closest("label")!;
    label.classList.toggle("bad", on);
    label.querySelector("small")?.remove();
    if (on) label.append(el("small", { textContent: "Not read, type it in" }));
  }
  let reading = false;
  async function read(picture: Blob) {
    const id = host.atlantisId(), say = (t: string) => { $("booty-read").textContent = t; };
    if (reading || !id) return;
    reading = $<HTMLButtonElement>("booty-paste").disabled = true;
    say("Reading the picture. This takes a few seconds.");
    try {
      const b = await readBooty(picture);
      if (host.atlantisId() !== id) return;
      const got = KEYS.filter((k) => b[k] !== null);
      if (got.length) {
        for (const k of got) fields[k].value = b[k]!.toLocaleString("en-US");
        for (const k of KEYS) mark(k, b[k] === null && !fields[k].value);
        $("booty-status").textContent = "";
      }
      say(got.length ? "Check the numbers, then save." : "No booty found in that picture. It needs the whole Inventory table and the Coffers beside it.");
    } catch (e) { say("The picture couldn't be read. Type the numbers instead."); host.error("booty picture", String(e)); }
    finally { reading = $<HTMLButtonElement>("booty-paste").disabled = false; }
  }
  $("booty-paste").addEventListener("click", async () => {
    try {
      const picture = await copiedPicture();
      if (picture) await read(picture); else $("booty-read").textContent = "There's no picture copied yet. Take the screenshot first.";
    } catch { $("booty-read").textContent = "Press Ctrl+V to paste it."; }
  });
  document.addEventListener("paste", (e) => {
    const picture = pastedPicture(e);
    if (!picture || !$("booty-card").checkVisibility()) return;
    e.preventDefault();
    $<HTMLDetailsElement>("booty-card").open = true;
    void read(picture);
  });
  $("booty-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = host.atlantisId();
    if (!id) return;
    const values = KEYS.map((k) => [k, readNumber(fields[k].value)] as const);
    const bad = values.find(([, v]) => v === undefined);
    if (bad) { $("booty-status").textContent = "Use numbers only."; fields[bad[0]].focus(); return; }
    const booty = Object.fromEntries(values) as unknown as Booty;
    save(key("ivt_booty"), { id, booty });
    host.isAtlantis();
    write(id, { booty: KEYS.some((k) => booty[k] !== null) ? booty : undefined });
    host.counted();
    fill(booty);
    for (const k of KEYS) mark(k, false);
    $("booty-read").textContent = "";
    $("booty-status").textContent = "Saved. It's in the full history once the run is over.";
  });

  // ---------- Numbers from the saved runs ----------

  let sum: Summary | null = null, sumOf = "", timer = 0, asked = 0;
  /** Soon, not now: a battle or a division has better things to do. Several changes close together ask once. */
  function refresh(wait = 1500) {
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const who = host.who(), mine = ++asked;
      try {
        const s = await askSummary(who);
        if (mine !== asked || who !== host.who()) return;
        sum = s; sumOf = who;
        host.fresh();
      } catch (e) { host.error("history", String(e)); }
    }, wait);
  }
  new BroadcastChannel(HISTORY_CHANNEL).onmessage = () => refresh();

  for (const b of document.querySelectorAll<HTMLElement>("[data-full-history]")) b.addEventListener("click", () => {
    if (b.dataset.fullHistory) localStorage.setItem(HISTORY_KIND, b.dataset.fullHistory); // without one: all of them
    localStorage.setItem(HISTORY_WHO, host.who());
    historyChanged(); // already open, perhaps for another pirate
    void host.openWindow().catch((e) => host.error("history window", String(e)));
  });

  // ---------- Past runs from the old chat log ----------

  $("history-old").addEventListener("click", async () => {
    const path = host.logPath(), who = host.who(), btn = $<HTMLButtonElement>("history-old"), say = (t: string) => { $("history-old-status").textContent = t; };
    if (!path) { say("No chat log is set yet. Choose it in Settings first."); return; }
    btn.disabled = true;
    const w = historyWorker();
    try {
      await w.ask({ ask: "load", who });
      let offset = 0, size = 1;
      while (offset < size) {
        const part = await host.readLog(path, offset);
        if (part.offset <= offset) break; // the end, or a last line still being written
        await w.ask({ ask: "old", text: part.text, ships: host.ships() });
        ({ offset, size } = part);
        say(`Reading your chat log: ${Math.floor((100 * offset) / size)}%`);
      }
      const { added: n = 0, corrected: c = 0 } = await w.ask({ ask: "old-done" });
      say(n || c ? `${[n ? `Added ${n} past ${n === 1 ? "run" : "runs"}.` : "", c ? `Corrected ${c} that had the wrong day.` : ""].filter(Boolean).join(" ")} See them in the full history.` : "No past runs found that aren't already here.");
      if (n || c) historyChanged();
      refresh(0);
    } catch (e) { say("Your chat log couldn't be read."); host.error("past runs", String(e)); }
    finally { w.end(); btn.disabled = false; }
  });

  return {
    render, renderBooty, refresh,
    /** Another pirate is followed. */
    switched() { sum = null; changing = false; drawnFor = null; $("history-old-status").textContent = ""; render(); renderBooty(); refresh(); },
    summary: () => (sumOf === host.who() ? sum : null),
    /** "Sailed with you 6 times, 63 greedies." Null while there's no history to go by. */
    sailed(pirate: string): string | null {
      const s = sumOf === host.who() ? sum : null;
      if (!s || !Object.keys(s.mates).length) return null;
      const m = Object.hasOwn(s.mates, pirate) ? s.mates[pirate] : null;
      return m ? `Sailed with you ${m[0] === 1 ? "once" : `${m[0]} times`}${m[1] ? `, ${m[1]} ${m[1] === 1 ? "greedy" : "greedies"}` : ""}.` : "First time with you";
    },
  };
}
