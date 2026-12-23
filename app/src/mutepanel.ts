// "Game mute list" on the Warnings tab (1.8). From the game on this PC: copy the pirates you've muted into a blocklist,
// or save them as a file. On another PC: open that file, add them to a blocklist, or have /mute typed for each one.
import { invoke } from "@tauri-apps/api/core";
import type { ListEntry } from "./lists";
import { muteAll, muteTime, notListed, type MuteList } from "./mutes";
import { $, el } from "./util";

/** What the panel needs from the rest of the app. */
export interface MutePanelHost {
  followed(): { pirate: string; ocean: string } | null;
  gameOpen(): boolean;
  inPuzzle(): boolean;
  autoPlank(): boolean;
  /** The blocklists that can be added to, with who's on them. */
  lists(): { id: string; name: string; shared: boolean; entries: ListEntry[] }[];
  /** Adds pirates to a blocklist. `progress` runs as a shared list fills up. Returns how many went on, and what went wrong. */
  add(list: string, ocean: string, pirates: string[], reason: string, progress: (done: number) => void): Promise<{ added: number; error: string | null }>;
  typeMute(pirate: string): Promise<unknown>;
  noteError(where: string, what: string): void;
}

const REASON = "On my mute list in the game";
const count = (n: number) => `${n} ${n === 1 ? "pirate" : "pirates"}`;
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function setupMutePanel(host: MutePanelHost) {
  let from: "game" | "file" | null = null;
  let found: MuteList[] = [];
  let at = 0;
  let off = new Set<string>();   // unticked, in the list showing
  let muted = new Set<string>(); // "Emerald:Abe": typed since this file was opened
  let busy = false;
  let muting = false, stopIt = false, garbled = false;

  const list = () => found[at] as MuteList | undefined;
  const ticked = () => (list()?.pirates ?? []).filter((p) => !off.has(p));
  const target = () => host.lists().find((l) => l.id === $<HTMLSelectElement>("mu-target").value) ?? host.lists()[0];
  const isMuted = (p: string) => muted.has(`${list()?.ocean}:${p}`);
  const toAdd = () => notListed(ticked(), list()!.ocean, target().entries);
  const toMute = () => ticked().filter((p) => !isMuted(p) && p.toLowerCase() !== host.followed()?.pirate.toLowerCase());
  const say = (text: string, bad = false) => { $("mu-msg").textContent = text; $("mu-msg").classList.toggle("warn", bad); };

  /** Why /mute can't be typed now, or null. */
  function cantMute(): string | null {
    const who = host.followed(), ocean = list()?.ocean;
    if (!who || !host.gameOpen()) return "Open Puzzle Pirates on this PC first.";
    if (who.ocean !== ocean) return `These are from the ${ocean} ocean. Log in there to mute them.`;
    return null;
  }

  function show(lists: MuteList[], source: "game" | "file") {
    found = lists; from = source; muted = new Set(); off = new Set();
    const here = host.followed()?.ocean;
    at = Math.max(0, found.findIndex((l) => l.ocean === here));
    renderNames();
    render();
  }

  /** The names, drawn only when another list is shown: there can be hundreds. */
  function renderNames() {
    $("mu-names").replaceChildren(...(list()?.pirates ?? []).map((p) => {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.addEventListener("change", () => { if (box.checked) off.delete(p); else off.add(p); render(); });
      const row = el("li", {}, el("label", { className: "check" }, box, ` ${p}`), el("span", { className: "quiet small" }));
      row.dataset.pirate = p;
      return row;
    }));
  }

  function render() {
    const l = list();
    $("mu-found").hidden = !l;
    for (const id of ["mu-read", "mu-open"]) $<HTMLButtonElement>(id).disabled = busy;
    if (!l) return;

    const which = $<HTMLSelectElement>("mu-which");
    which.replaceChildren(...found.map((f, i) => el("option", { value: String(i), textContent: `${f.ocean}${f.account ? ` (${f.account})` : ""}: ${count(f.pirates.length)}` })));
    which.value = String(at);
    which.disabled = busy;
    $("mu-source").textContent = from === "game" ? "Muted in the game on this PC:" : "In the file you opened:";

    const lists = host.lists(), sel = $<HTMLSelectElement>("mu-target");
    const chosen = lists.some((x) => x.id === sel.value) ? sel.value : lists[0].id;
    sel.replaceChildren(...lists.map((x) => el("option", { value: x.id, textContent: x.name })));
    sel.value = chosen;
    sel.disabled = busy;
    $("mu-target-row").hidden = lists.length < 2;

    const into = target(), listed = new Set(l.pirates.filter((p) => !notListed([p], l.ocean, into.entries).length));
    for (const row of $("mu-names").children as HTMLCollectionOf<HTMLElement>) {
      const p = row.dataset.pirate!;
      const box = row.querySelector("input")!;
      box.checked = !off.has(p);
      box.disabled = busy;
      row.lastElementChild!.textContent = [listed.has(p) && "on the list", isMuted(p) && "muted"].filter(Boolean).join(", ");
    }
    const n = ticked().length;
    $("mu-count").textContent = `${n} of ${l.pirates.length} ticked`;
    $<HTMLButtonElement>("mu-all").textContent = n === l.pirates.length ? "Untick all" : "Tick all";
    $<HTMLButtonElement>("mu-all").disabled = busy;

    const adding = toAdd().length, already = n - adding;
    const add = $<HTMLButtonElement>("mu-add");
    add.textContent = adding ? `Add ${count(adding)} to ${into.name}` : n ? "All on the list already" : "Nobody ticked";
    add.disabled = busy || !adding;
    $<HTMLInputElement>("mu-reason").disabled = busy;
    $("mu-add-note").textContent = [
      already && adding ? `${already} already on the list ${already === 1 ? "stays" : "stay"} as ${already === 1 ? "it is" : "they are"}.` : "",
      into.shared ? "This list is shared: everyone in it will be warned about them too." : "",
      host.autoPlank() ? "Auto-plank is on: anyone you add is planked when they come aboard." : "",
    ].filter(Boolean).join(" ");
    $("mu-add-note").classList.toggle("warn", host.autoPlank());

    $("mu-save-box").hidden = from !== "game";
    const saving = found.reduce((s, f) => s + (f === l ? n : f.pirates.length), 0);
    $<HTMLButtonElement>("mu-save").disabled = busy || !saving;

    $("mu-mute-box").hidden = from !== "file";
    const left = toMute().length, cant = cantMute();
    const go = $<HTMLButtonElement>("mu-mute");
    go.textContent = left ? `Mute ${count(left)} in the game` : n ? "All muted" : "Nobody ticked";
    go.disabled = busy || !left || !!cant;
    go.hidden = muting;
    $("mu-stop").hidden = !muting;
    $("mu-mute-note").textContent = cant ?? (left ? `Types /mute for each one as ${host.followed()!.pirate}: ${muteTime(left)}. Keep the game in front, and don't type in it meanwhile.` : "");
  }

  /** Runs one thing at a time, with the buttons off meanwhile. */
  async function run(where: string, job: () => Promise<void>) {
    if (busy) return;
    busy = true;
    say("");
    render();
    try { await job(); } catch (e) { host.noteError(where, errorText(e)); say(errorText(e), true); }
    busy = false;
    render();
  }

  $("mu-read").addEventListener("click", () => void run("mute list", async () => {
    const lists = await invoke<MuteList[]>("read_mute_lists");
    show(lists, "game");
    if (!lists.length) say("No mute list found on this PC. Muted someone just now? The game can take a moment to save it.");
  }));

  $("mu-open").addEventListener("click", () => void run("mute list file", async () => {
    const lists = await invoke<MuteList[] | null>("open_mute_file");
    if (lists) show(lists, "file");
  }));

  $("mu-save").addEventListener("click", () => void run("mute list file", async () => {
    const lists = found.map((f, i) => ({ ocean: f.ocean, pirates: i === at ? ticked() : f.pirates })).filter((f) => f.pirates.length);
    const name = await invoke<string | null>("save_mute_file", { lists });
    if (name) say(`Saved as "${name}". Copy it to the other PC, then open it there with Open a file.`);
  }));

  $("mu-add").addEventListener("click", () => {
    const reason = $<HTMLInputElement>("mu-reason").value.trim();
    if (!reason) { say("Add a short reason, so you remember why.", true); return; }
    void run("mute list import", async () => {
      const names = toAdd(), into = target();
      const r = await host.add(into.id, list()!.ocean, names, reason, (done) => say(`Adding to ${into.name}: ${done} of ${names.length}…`));
      say(r.error ? `${r.added} added, then: ${r.error}` : `${count(r.added)} added to ${into.name}.`, !!r.error);
    });
  });

  $("mu-mute").addEventListener("click", () => void run("mute", async () => {
    const names = toMute(), who = host.followed();
    if (!who || !names.length) return;
    const key = `${who.pirate}@${who.ocean}`;
    let done = 0, waiting: string | null = null;
    const progress = () => say(waiting ? `${waiting} ${done} of ${names.length} muted.` : `Muting: ${done} of ${names.length}…`);
    muting = true; stopIt = garbled = false;
    render();
    progress();
    try {
      const why = await muteAll(names, {
        type: (p) => host.typeMute(p),
        idleSeconds: () => invoke<number>("idle_seconds"),
        inPuzzle: () => host.inPuzzle(),
        blocked: () => {
          const now = host.followed();
          return !now || `${now.pirate}@${now.ocean}` !== key ? `Stopped: you're not playing ${who.pirate} any more.` : null;
        },
        stopped: () => stopIt,
        garbled: () => { const g = garbled; garbled = false; return g; },
        done: (p) => { muted.add(`${who.ocean}:${p}`); done++; render(); progress(); },
        waiting: (w) => { if (w !== waiting) { waiting = w; progress(); } },
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        now: () => Date.now(),
      });
      say(why ? `${why} ${done} of ${names.length} muted. Press Mute again to carry on.` : `Done: /mute was typed for ${count(done)}. Check them in the game under Options, Mute list.`, !!why);
    } finally {
      muting = false;
    }
  }));
  $("mu-stop").addEventListener("click", () => { stopIt = true; });

  $("mu-which").addEventListener("change", () => { at = Number($<HTMLSelectElement>("mu-which").value); off = new Set(); renderNames(); render(); });
  $("mu-target").addEventListener("change", render);
  $("mu-all").addEventListener("click", () => { off = ticked().length === list()!.pirates.length ? new Set(list()!.pirates) : new Set(); render(); });
  $("mu-reason").setAttribute("value", REASON);

  const toggle = (open: boolean) => { $("mute-panel").hidden = !open; if (open) { render(); $("mute-panel").scrollIntoView({ block: "nearest" }); } };
  $("mute-panel-btn").addEventListener("click", () => toggle($("mute-panel").hidden));
  $("mu-close").addEventListener("click", () => toggle(false));

  let seen = "";
  return {
    /** Called often: draws again only when the pirate being played, auto-plank or the blocklists have changed. */
    refresh: () => {
      if ($("mute-panel").hidden) return;
      const who = host.followed();
      const key = JSON.stringify([who?.pirate, who?.ocean, host.gameOpen(), host.autoPlank(), host.lists().map((l) => [l.id, l.name, l.shared, l.entries.length])]);
      if (key !== seen) { seen = key; render(); }
    },
    /** The game couldn't read a command ("Unknown command '…'"). */
    unknownCommand: (text: string) => { if (muting && /\/mute\b/i.test(text)) garbled = true; },
  };
}
