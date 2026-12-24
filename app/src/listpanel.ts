// "Move or mute a list" on the Warnings tab (1.8): saves a blocklist as a file, adds one from a file on another PC, and
// types /mute in the game for the pirates on it. The file itself is written and checked by src-tauri/src/listfile.rs.
import { invoke } from "@tauri-apps/api/core";
import { notListed, withoutEnded, type ListEntry } from "./lists";
import { muteAll, muteTime } from "./mutes";
import { $, el } from "./util";

/** A pirate in a blocklist file. */
export interface SavedEntry { pirate: string; ocean: string; reason?: string; expiresAt?: number }

/** The reason for a pirate whose file entry has none. */
export const FILE_REASON = "From a saved blocklist";

/** What the panel needs from the rest of the app. */
export interface ListPanelHost {
  followed(): { pirate: string; ocean: string } | null;
  gameOpen(): boolean;
  inPuzzle(): boolean;
  autoPlank(): boolean;
  /** Your own list, and the shared ones you can change, with who's on them. */
  lists(): { id: string; name: string; shared: boolean; entries: ListEntry[] }[];
  /** Adds pirates to a blocklist. `progress` runs as a shared list fills up. Returns how many went on, and what went wrong. */
  add(list: string, entries: SavedEntry[], progress: (done: number) => void): Promise<{ added: number; error: string | null }>;
  typeMute(pirate: string): Promise<unknown>;
  noteError(where: string, what: string): void;
}

const FILE = "file";
const count = (n: number) => `${n} ${n === 1 ? "pirate" : "pirates"}`;
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const keyOf = (e: { pirate: string; ocean: string }) => `${e.ocean}:${e.pirate.toLowerCase()}`;

export function setupListPanel(host: ListPanelHost) {
  let from = "my";                      // a blocklist's id, or FILE
  let file: SavedEntry[] | null = null; // the file opened last
  let ocean = "";
  const off = new Set<string>();        // unticked
  const muted = new Set<string>();      // /mute typed since Barnacle started
  let drawn = "";
  let busy = false;
  let muting = false, stopIt = false, garbled = false;

  const say = (text: string, bad = false) => { $("mu-msg").textContent = text; $("mu-msg").classList.toggle("warn", bad); };
  const ticked = (e: { pirate: string; ocean: string }) => !off.has(keyOf(e));

  /** Everyone on the list or in the file, on every ocean. */
  function all(): SavedEntry[] {
    const entries = from === FILE ? file ?? [] : host.lists().find((l) => l.id === from)?.entries ?? [];
    return withoutEnded(entries as ListEntry[]).map((e) => ({ pirate: e.pirate, ocean: e.ocean, ...(e.reason ? { reason: e.reason } : {}), ...(e.expiresAt != null ? { expiresAt: e.expiresAt } : {}) }));
  }
  const target = () => host.lists().find((l) => l.id === $<HTMLSelectElement>("mu-target").value) ?? host.lists()[0];
  const toAdd = () => notListed(all().filter(ticked), target().entries);
  /** On the ocean showing, without yourself. */
  const toMute = () => all().filter((e) => e.ocean === ocean && ticked(e) && !muted.has(keyOf(e)) && e.pirate.toLowerCase() !== host.followed()?.pirate.toLowerCase());

  /** Why /mute can't be typed now, or null. */
  function cantMute(): string | null {
    const who = host.followed();
    if (!who || !host.gameOpen()) return "Open Puzzle Pirates first.";
    return who.ocean === ocean ? null : `These are on the ${ocean} ocean. Log in there to mute them.`;
  }

  function choose(source: string) {
    from = source;
    off.clear();
    ocean = host.followed()?.ocean ?? "";
    render();
  }

  function options(id: string, list: { value: string; text: string }[], value: string) {
    const sel = $<HTMLSelectElement>(id);
    sel.replaceChildren(...list.map((o) => el("option", { value: o.value, textContent: o.text })));
    sel.value = value;
    sel.disabled = busy;
  }

  function render() {
    const lists = host.lists();
    if (from !== FILE && !lists.some((l) => l.id === from)) from = "my";
    options("mu-from", [...lists.map((l) => ({ value: l.id, text: l.name })), ...(file ? [{ value: FILE, text: "Opened file" }] : [])], from);
    $<HTMLButtonElement>("mu-open").disabled = busy;

    const everyone = all();
    $("mu-found").hidden = !everyone.length;
    $("mu-empty").hidden = everyone.length > 0;
    if (!everyone.length) return;

    const perOcean = new Map<string, number>();
    for (const e of everyone) perOcean.set(e.ocean, (perOcean.get(e.ocean) ?? 0) + 1);
    if (!perOcean.has(ocean)) ocean = [...perOcean.keys()].sort()[0];
    options("mu-ocean", [...perOcean].sort(([a], [b]) => a.localeCompare(b)).map(([o, n]) => ({ value: o, text: `${o}: ${count(n)}` })), ocean);

    // The names are only made again when they change: there can be hundreds
    const here = everyone.filter((e) => e.ocean === ocean);
    const names = here.map(keyOf).join();
    if (names !== drawn) {
      drawn = names;
      $("mu-names").replaceChildren(...here.map((e) => {
        const box = document.createElement("input"), key = keyOf(e);
        box.type = "checkbox";
        box.addEventListener("change", () => { if (box.checked) off.delete(key); else off.add(key); render(); });
        const row = el("li", {}, el("label", { className: "check" }, box, ` ${e.pirate}`), el("span", { className: "quiet small" }));
        row.dataset.key = key;
        return row;
      }));
    }
    const into = lists.find((l) => l.id === $<HTMLSelectElement>("mu-target").value) ?? lists[0];
    const fresh = new Set(notListed(here, into.entries).map(keyOf));
    for (const row of $("mu-names").children as HTMLCollectionOf<HTMLElement>) {
      const key = row.dataset.key!, box = row.querySelector("input")!;
      box.checked = !off.has(key);
      box.disabled = busy;
      row.lastElementChild!.textContent = [from === FILE && !fresh.has(key) && "on the list", muted.has(key) && "muted"].filter(Boolean).join(", ");
    }
    const n = here.filter(ticked).length;
    $("mu-count").textContent = `${n} of ${here.length} ticked`;
    $("mu-all").textContent = n === here.length ? "Untick all" : "Tick all";
    $<HTMLButtonElement>("mu-all").disabled = busy;

    const picked = everyone.filter(ticked).length;
    $("mu-save-box").hidden = from === FILE;
    $<HTMLButtonElement>("mu-save").disabled = busy || !picked;

    $("mu-add-box").hidden = from !== FILE;
    options("mu-target", lists.map((l) => ({ value: l.id, text: l.name })), into.id);
    $("mu-target-row").hidden = lists.length < 2;
    const adding = toAdd().length, already = picked - adding;
    const add = $<HTMLButtonElement>("mu-add");
    add.textContent = adding ? `Add ${count(adding)} to ${into.name}` : picked ? "All on the list already" : "Nobody ticked";
    add.disabled = busy || !adding;
    $("mu-add-note").textContent = [
      perOcean.size > 1 ? "Adds everyone ticked, on every ocean." : "",
      already && adding ? `${already} already on the list ${already === 1 ? "stays as it is" : "stay as they are"}.` : "",
      into.shared ? "This list is shared: everyone in it will be warned about them too." : "",
      host.autoPlank() ? "Auto-plank is on: anyone you add is planked when they come aboard." : "",
    ].filter(Boolean).join(" ");
    $("mu-add-note").classList.toggle("warn", host.autoPlank());

    const left = toMute().length, cant = cantMute();
    const go = $<HTMLButtonElement>("mu-mute");
    go.textContent = left ? `Mute ${count(left)} on ${ocean}` : n ? "All muted" : "Nobody ticked";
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

  $("mu-open").addEventListener("click", () => void run("blocklist file", async () => {
    const entries = await invoke<SavedEntry[] | null>("open_list_file");
    if (entries) { file = entries; choose(FILE); }
  }));

  $("mu-save").addEventListener("click", () => void run("blocklist file", async () => {
    const name = await invoke<string | null>("save_list_file", { entries: all().filter(ticked) });
    if (name) say(`Saved as "${name}". Copy it to the other PC, then open it there with Open a file.`);
  }));

  $("mu-add").addEventListener("click", () => void run("blocklist file", async () => {
    const entries = toAdd(), into = target();
    const r = await host.add(into.id, entries, (done) => say(`Adding to ${into.name}: ${done} of ${entries.length}…`));
    say(r.error ? `${r.added} added, then: ${r.error}` : `${count(r.added)} added to ${into.name}.`, !!r.error);
  }));

  $("mu-mute").addEventListener("click", () => void run("mute", async () => {
    const pirates = toMute().map((e) => e.pirate), who = host.followed();
    if (!who || !pirates.length) return;
    const total = pirates.length;
    let done = 0, waiting: string | null = null;
    const progress = () => say(waiting ? `${waiting} ${done} of ${total} muted.` : `Muting: ${done} of ${total}…`);
    muting = true; stopIt = garbled = false;
    render();
    progress();
    try {
      const why = await muteAll(pirates, {
        type: (p) => host.typeMute(p),
        idleSeconds: () => invoke<number>("idle_seconds"),
        inPuzzle: () => host.inPuzzle(),
        blocked: () => {
          const now = host.followed();
          return now?.pirate === who.pirate && now.ocean === who.ocean ? null : `Stopped: you're not playing ${who.pirate} any more.`;
        },
        stopped: () => stopIt,
        garbled: () => { const g = garbled; garbled = false; return g; },
        done: (p) => { muted.add(keyOf({ pirate: p, ocean: who.ocean })); done++; render(); progress(); },
        waiting: (w) => { if (w !== waiting) { waiting = w; progress(); } },
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        now: () => Date.now(),
      });
      say(why ? `${why} ${done} of ${total} muted. Press Mute again to carry on.` : `Done: /mute was typed for ${count(done)}. Check them in the game under Options, Mute list.`, !!why);
    } finally {
      muting = false;
    }
  }));
  $("mu-stop").addEventListener("click", () => { stopIt = true; });

  $("mu-from").addEventListener("change", () => { say(""); choose($<HTMLSelectElement>("mu-from").value); });
  $("mu-ocean").addEventListener("change", () => { ocean = $<HTMLSelectElement>("mu-ocean").value; render(); });
  $("mu-target").addEventListener("change", render);
  $("mu-all").addEventListener("click", () => {
    const here = all().filter((e) => e.ocean === ocean), clear = here.every(ticked);
    for (const e of here) if (clear) off.add(keyOf(e)); else off.delete(keyOf(e));
    render();
  });

  const toggle = (open: boolean) => {
    $("mute-panel").hidden = !open;
    if (!open) return;
    if (busy) render(); else choose(from);
    $("mute-panel").scrollIntoView({ block: "nearest" });
  };
  $("mute-panel-btn").addEventListener("click", () => toggle($("mute-panel").hidden));
  $("mu-close").addEventListener("click", () => toggle(false));

  let seen = "";
  return {
    /** Called often: draws again only when the pirate being played, auto-plank or the blocklists have changed. */
    refresh: () => {
      if ($("mute-panel").hidden) return;
      const who = host.followed();
      const key = JSON.stringify([who?.pirate, who?.ocean, host.gameOpen(), host.autoPlank(), host.lists().map((l) => [l.id, l.name, l.shared, l.entries.map(keyOf)])]);
      if (key !== seen) { seen = key; render(); }
    },
    /** The game couldn't read a command ("Unknown command '…'"). */
    unknownCommand: (text: string) => { if (muting && /\/mute\b/i.test(text)) garbled = true; },
  };
}
