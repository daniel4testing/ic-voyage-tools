// The Kraken tab (SMH mode, 1.8). It reads the logs of every game that's open on the same ocean, not only the pirate
// being followed: each game misses some of the others' loads, and only your own game knows about your own boat.
// What it all adds up to is worked out in kraken.ts.
import { invoke } from "@tauri-apps/api/core";
import { isPreviousLog, ownerFromLines } from "./clientlog";
import type { HistoryEntry } from "./history";
import { mmss } from "./hunt";
import {
  BOATS_OUT_MS, CALL_MOVES, ENTRY_MS, GameLogReader, HEAD_TURNS, LINES, LINE_MAX, LOOTS, TURN_MS, applyKraken, bombView, chatEvents, entryEnds, entryLeft, entryLines, fixLoot, fixSunk, headDown, headsSunk, lootText,
  mineFromTotals, newRun, openEntry, parseBreakIn, peteChecking, runLines, runSummary, runSunk, saidText, setBomber, sunkText, tallyEntry, tallyRun, timeOutEntry, typeable,
  type Bomb, type Counts, type KrakenEntry, type KrakenEvent, type KrakenRun, type Line, type Loot, type OwnBoat, type Said, type Tally, type Words,
} from "./kraken";
import { cleanPirate } from "./lists";
import { splitLines } from "./matcher";
import { $, el, load, save } from "./util";
import { COPIES } from "./platform";

type Who = { pirate: string; ocean: string };

/** What the tab needs from the rest of the app. */
export interface KrakenHost {
  /** SMH mode is on: the logs are only read then. */
  active(): boolean;
  followed(): Who | null;
  open(): Who[];
  chatLog(who: Who): Promise<string | null>;
  gameLogFolder(): string | null;
  /** The ship the followed pirate is aboard, if known. */
  vessel(): string | null;
  /** Who's aboard, as far as the chat log says. */
  crew(): string[];
  /** Types lines into vessel chat. By hand it brings the game forward; by itself it only goes ahead if it's in front. */
  post(lines: string[], manual: boolean): Promise<string>;
  copy(lines: string[], what: string): Promise<void>;
  history(): HistoryEntry[];
  addHistory(e: HistoryEntry): void;
  removeHistory(e: HistoryEntry): void;
  /** Corrects a run that's already in History. */
  fixHistory(endedAt: number, counts: Counts & { bombs: number; topEggs: string | null }, run: KrakenRun, own: string[]): void;
  /** A run is over: its details are saved too. */
  runOver(run: KrakenRun, own: string[], at: number): void;
  /** An entry has just started, or Head down was pressed from the game. */
  show(why: "entry" | "bomb"): void;
  confirm(text: string): Promise<boolean>;
  /** The keys of one of the shortcuts (shortcuts.ts), if they work now. */
  shortcut(id: string): string | null;
  /** The player changed a line's words: Settings names its shortcut by them. */
  wordsChanged(): void;
}

interface Reading { path: string; offset: number }
interface Reader { who: Who; chat: Reading | null; game: (Reading & { log: GameLogReader }) | null; lookAt: number }

/** How far back to look when the tab starts reading: one whole entry. */
const LOOK_BACK_MS = 35 * 60_000;
/** The next entry usually begins within a few minutes. */
const BETWEEN_ENTRIES_MS = 15 * 60_000;
const NEW_RUN_AFTER_MS = 2 * 60 * 60_000;
/** A keg's or a sinking's warning is only typed this soon after it: a late one would mislead. */
const WARN_WITHIN_MS = 8_000;
/** A turn's warning waits until the last moves have played, or this long if the log doesn't say (they take 6 to 12 s): said before that, it sounds like the turn still on screen. */
const PLAYED_BY_MS = 12_000;
/** With less than this left in the turn, its warning comes too late. */
const WARN_LEFT_MS = 3_000;
const CALL_AGAIN_MS = 2_000;
const TAIL = 1024 * 1024;

const keyOf = (w: Who) => `${w.pirate}@${w.ocean}`.toLowerCase();
const total = (c: Counts) => LOOTS.reduce((s, l) => s + c[l], 0);
const NAMES: Record<Loot, string> = { eggs: "Eggs", pods: "Pods", ink: "Ink", other: "Other" };
const clock = (t: number) => new Date(t).toTimeString().slice(0, 5);

export function setupKraken(host: KrakenHost) {
  let run: KrakenRun = { ...newRun(), ...load<Partial<KrakenRun>>("ivt_kraken", {}) };
  if (!Array.isArray(run.entries)) run = newRun();
  let saved: HistoryEntry | null = null; // this run's place in History, until a new one starts
  let view: "entry" | "run" = "entry";
  const readers = new Map<string, Reader>();
  const turns = new Map<string, number[]>();
  const playedAt = new Map<string, number>();
  const kits = new Map<string, string>();
  /**
   * The count that's going on. `pirate`: whose game log it follows. `auto`: that log said the head went down, rather
   * than you pressing. `mine`: you're the bomber, so the ship hears from you. `up`: the game said the head is back.
   */
  let bomb: (Bomb & { warned: number; pirate: string; auto: boolean; mine: boolean; up: boolean }) | null = null;
  const keep = () => save("ivt_kraken", run);
  /** The entry whose counts are being corrected by hand, in the table at the top or in the list of entries. */
  let editing: { entry: KrakenEntry; top: boolean } | null = null;
  const isEditing = (e: KrakenEntry | undefined, top: boolean) => !!e && editing?.entry === e && editing.top === top;
  const me = () => host.followed()?.pirate ?? null;
  const own = () => { const p = me(); return p ? [p] : []; };
  const autoPost = () => !COPIES && localStorage.getItem("ivt_kraken_warn") === "post";

  // ---------- Reading the logs of every open game ----------

  /** Reads on from where it was, in pieces if there's a lot. */
  async function readOn(r: Reading): Promise<string[]> {
    const lines: string[] = [];
    for (let i = 0; i < 20; i++) {
      const c = await invoke<{ text: string; offset: number; size: number }>("read_log", { path: r.path, offset: r.offset });
      r.offset = c.offset;
      if (c.text) lines.push(...splitLines(c.text));
      if (!c.text || c.offset >= c.size) break;
    }
    return lines;
  }
  async function startAt(path: string): Promise<Reading> {
    const { size } = await invoke<{ size: number }>("read_log", { path, offset: null });
    return { path, offset: Math.max(0, size - TAIL) };
  }

  async function findGameLog(who: Who, games: number): Promise<string | null> {
    const files = (await invoke<{ path: string; place: string }[] | null>("find_client_logs", { extra: host.gameLogFolder() }))?.filter((f) => !isPreviousLog(f.path));
    const chosen = (files ?? []).filter((f) => f.place === "chosen folder");
    const recent = (chosen.length ? chosen : files ?? []).slice(0, Math.max(2, games + 1));
    for (const f of recent) {
      const tail = await invoke<string>("read_log_tail", { path: f.path, maxBytes: 2 * TAIL }).catch(() => "");
      if (ownerFromLines(splitLines(tail)) === who.pirate) return f.path;
    }
    return games === 1 ? recent[0]?.path ?? null : null; // with two games open, wait until a log names its pirate
  }

  let reading = false;
  async function read() {
    if (reading) return;
    if (!host.active()) { readers.clear(); return; }
    reading = true;
    try {
      const followed = host.followed();
      const games = host.open().filter((w) => w.ocean === followed?.ocean);
      for (const k of [...readers.keys()]) if (!games.some((w) => keyOf(w) === k)) readers.delete(k);
      const fresh: KrakenEvent[] = [], old: KrakenEvent[] = [];
      for (const who of games) {
        let r = readers.get(keyOf(who));
        if (!r) readers.set(keyOf(who), r = { who, chat: null, game: null, lookAt: 0 });
        const look = Date.now() >= r.lookAt;
        if (look) r.lookAt = Date.now() + 15_000;
        // Only the followed pirate's voyage ends the run: the other game's may be on another ship by then
        const mine = (e: KrakenEvent) => e.kind !== "over" || keyOf(who) === keyOf(followed!);
        const take = (e: KrakenEvent[], first: boolean) => (first ? old : fresh).push(...e.filter(mine));
        try {
          const first = !r.chat;
          if (first && look) { const path = await host.chatLog(who); if (path) r.chat = await startAt(path); }
          if (r.chat) take(chatEvents(await readOn(r.chat), Date.now(), who.pirate), first);
        } catch { r.chat = null; }
        try {
          const first = !r.game;
          if (first && look) {
            const path = await findGameLog(who, games.length);
            if (path) r.game = { ...(await startAt(path)), log: new GameLogReader(who.pirate) };
          }
          const g = r.game;
          if (g) take((await readOn(g)).map((l) => g.log.read(l)).filter((e): e is KrakenEvent => e !== null), first);
        } catch { r.game = null; } // the game was closed: its next session has another log
      }
      if (!host.active()) return;
      if (catchUp(old) || fresh.length) { for (const e of fresh.sort((a, b) => a.t - b.t)) take(e, false); keep(); render(); }
    } finally { reading = false; }
  }

  /** Lines from before Barnacle was watching: only the entry that's going on (or just ended) is worth having. */
  function catchUp(events: KrakenEvent[]): boolean {
    if (!events.length) return false;
    events.sort((a, b) => a.t - b.t);
    const lair = events.filter((e) => e.kind === "lair").at(-1);
    if (lair) take(lair, true);
    const recent = (t: number) => t > Date.now() - LOOK_BACK_MS;
    const last = run.entries.at(-1);
    const from = last && recent(last.startedAt) ? last.startedAt : events.filter((e) => e.kind === "start" && recent(e.t)).at(-1)?.t;
    if (from !== undefined) for (const e of events) if (e.kind !== "lair" && e.t >= (e.kind === "left" ? from - BOATS_OUT_MS : from)) take(e, true);
    return true;
  }

  function take(e: KrakenEvent, old: boolean) {
    if (e.kind === "turn") { turns.set(e.pirate, [...(turns.get(e.pirate) ?? []), e.t].slice(-12)); return; }
    if (e.kind === "played") { playedAt.set(e.pirate, e.t); return; }
    if (e.kind === "boat") { kits.set(e.pirate, e.code); return; }
    if (e.kind === "over") {
      const last = run.entries.at(-1);
      if (last && !run.over && e.t > run.since && e.t > last.startedAt) finishRun(e.why, e.t);
      return;
    }
    if (e.kind === "headup") { if (bomb && e.t > bomb.downAt) { bomb.up = true; renderBomb(); } return; }
    const before = run.entries.length;
    if (e.t > run.since && (e.kind === "start" || (e.kind === "out" && !old))) {
      const last = run.entries.at(-1);
      if (last && !run.over && e.t - (last.endedAt ?? entryEnds(last)) > NEW_RUN_AFTER_MS) finishRun("The last entry was over two hours ago", last.endedAt ?? entryEnds(last));
      if (run.over) { run = newRun(run.since, run.lair); saved = null; editing = null; }
    }
    const count = run.entries.length;
    const changed = applyKraken(run, e, host.vessel(), old);
    if (run.entries.length > count && (before === 0 || changed)) { bomb = null; view = "entry"; host.show("entry"); }
    if (e.kind === "end" && changed) bomb = null;
    if (e.kind === "sunk" && bomb && !old && e.pirate === me() && bomb.mine && e.t > bomb.downAt) sank();
    if (e.kind === "headdown" && changed) downFromLog(e);
  }

  // ---------- The run's end ----------

  function finishRun(why: string, at = Date.now()) {
    const open = openEntry(run);
    if (open) open.endedAt = Math.min(at, entryEnds(open));
    bomb = null;
    run.over = { at, why };
    run.since = at;
    const s = runSummary(run, own(), Date.now());
    saved = { kind: "kraken", endedAt: at, minutes: s.minutes, entries: s.entries, ...s.total, bombs: s.bombs, topEggs: s.topEggs?.pirates.join(" and ") ?? null };
    host.addHistory(saved);
    host.runOver(run, own(), at);
    keep();
    render();
  }

  // ---------- Bombing ----------

  /** The player's own words for the lines, and what's said now. */
  const words = load<Words>("ivt_kraken_words", {});
  const textOf = (what: Said) => saidText(what, words);
  /** Lines said with a shortcut, and when. */
  const said = new Map<Said, number>();
  async function post(text: string, manual: boolean): Promise<string> {
    const how = await host.post([text], manual);
    $("kr-chat-status").textContent = `"${text}" ${how}`;
    return how;
  }
  function warn(what: Said) {
    if (!autoPost() || Date.now() - (said.get(what) ?? 0) < TURN_MS) return; // the ship has just heard it from you
    void post(textOf(what), false);
  }
  /** A line's own shortcut, for when Barnacle's call is wrong, late or off: it goes out at once, with "I copy them" too. */
  async function say(what: Said) {
    if (!host.active()) return;
    const now = Date.now();
    if (now - (said.get(what) ?? 0) < CALL_AGAIN_MS) return;
    said.set(what, now);
    if ((await post(textOf(what), true)).startsWith("Not posted") && said.get(what) === now) said.delete(what);
  }
  let calledAt = 0;
  /** "Down 1": the bomber's own call before the keg lands. The count still starts when the head really goes down. */
  async function call(move: (typeof CALL_MOVES)[number]) {
    if (Date.now() - calledAt < CALL_AGAIN_MS) return; // a double click calls once
    calledAt = Date.now();
    if (autoPost()) { warn(`move${move}`); return; }
    await copyWarning(textOf(`move${move}`));
  }
  async function copyWarning(text: string) {
    try { await navigator.clipboard.writeText(text); $("kr-chat-status").textContent = `Copied: "${text}"`; }
    catch { $("kr-chat-status").textContent = "Couldn't copy."; }
  }
  /** The game log said the head went down, so there's nothing to press. */
  function downFromLog(e: Extract<KrakenEvent, { kind: "headdown" }>) {
    const now = Date.now();
    const mine = e.mine && e.pirate === me();
    // You pressed for this same keg, or both open games said so: one count, one warning, one bomb
    if (bomb && !bomb.up && Math.abs(e.t - bomb.downAt) < TURN_MS) {
      const entry = openEntry(run);
      if (!bomb.auto && e.mine && entry?.bombs) { entry.bombs--; keep(); }
      const told = !bomb.auto || bomb.mine;
      const at = bomb.auto ? {} : { ...headDown(turns.get(e.pirate) ?? [], e.t), pirate: e.pirate };
      bomb = { ...bomb, ...at, auto: true, mine: bomb.mine || mine };
      renderBomb();
      if (mine && !told && now - e.t <= WARN_WITHIN_MS) warn("down");
      return;
    }
    if (now - e.t >= HEAD_TURNS * TURN_MS || !openEntry(run)) return; // read late: that head is up again
    bomb = { ...headDown(turns.get(e.pirate) ?? [], e.t), warned: 0, pirate: e.pirate, auto: true, mine, up: false };
    $("kr-chat-status").textContent = "";
    renderBomb();
    if (mine && now - e.t <= WARN_WITHIN_MS) warn("down");
  }
  function down(fromGame = false) {
    if (fromGame && !host.active()) return;
    const now = Date.now();
    // Pressed just after the game log had already started the count
    if (bomb?.auto && !bomb.up && now - bomb.downAt < TURN_MS) { if (fromGame) host.show("bomb"); return; }
    const pirate = me() ?? "";
    bomb = { ...headDown(turns.get(pirate) ?? [], now), warned: 0, pirate, auto: false, mine: true, up: false };
    const entry = openEntry(run);
    if (entry) { entry.bombs++; if (pirate) entry.pressedBy = pirate; keep(); }
    if (fromGame) host.show("bomb");
    $("kr-chat-status").textContent = "";
    renderBomb();
    warn("down");
  }
  function sank() {
    if (!bomb) return;
    bomb = null;
    renderBomb();
    warn("sunk");
  }

  function renderBomb() {
    const v = bomb && bombView(bomb, turns.get(bomb.pirate) ?? [], Date.now());
    if (v && bomb!.up) v.late = true;
    // Five turns and the game hasn't said the head is back: another keg hit it, in a turn with no tentacles to show it
    const still = !!v && v.late && v.synced && bomb!.auto && !bomb!.up;
    const kit = kits.get(me() ?? "") === "powderboat";
    const keys = host.shortcut("krakenDown");
    $("kr-bomb-on").hidden = $("kr-sank").hidden = !v;
    $("kr-bomb-hint").hidden = !!v;
    $("kr-down").textContent = v ? "Head down again" : "Head down";
    $("kr-bomb-note").textContent = v ? `Head down since ${clock(bomb!.downAt)}` : kit ? "You have the powder boat" : keys ? `Ready · ${keys}` : "";
    $("kr-bomb").classList.toggle("on", !!v);
    if (!v || !bomb) return;
    $("kr-bomb-left").textContent = still ? "Still down" : v.late ? "Head up" : mmss(v.leftMs);
    $("kr-bomb-phase").textContent = still ? "The head isn't back yet: another keg must have hit it. Barnacle shows when it rises."
      : v.late ? "The head is back. The count starts again when the next keg sinks it."
      : `left in turn ${v.turn} · ${v.synced ? "in step with the game's turns" : bomb.auto ? "timed from the game log" : "timed from your press"}`;
    for (const li of $("kr-turns").querySelectorAll("li")) {
      const n = Number(li.dataset.turn);
      li.className = v.late || n < v.turn ? "done" : n === v.turn ? "now" : "";
      if (n === v.turn && !v.late) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    }
    const into = TURN_MS - v.leftMs, played = (playedAt.get(bomb.pirate) ?? 0) > Date.now() - into;
    if ((v.turn === 4 || v.turn === 5) && !v.late && bomb.warned < v.turn && (played || into >= PLAYED_BY_MS)) {
      bomb.warned = v.turn;
      if (bomb.mine && v.leftMs >= WARN_LEFT_MS) warn(v.turn);
    }
  }

  function renderChat() {
    const auto = autoPost();
    $("kr-post").classList.toggle("on", auto);
    $("kr-copy").classList.toggle("on", !auto);
    $("kr-post").setAttribute("aria-pressed", String(auto));
    $("kr-copy").setAttribute("aria-pressed", String(!auto));
    $("kr-chat-how").textContent = auto
      ? "Barnacle types each of these with /vessel at its turn, once the last moves have played, and only while the game or Barnacle is in front."
      : "Copy a warning and paste it in vessel chat yourself. Barnacle types nothing by itself.";
    if (!rewriting) renderLines();
    for (const [i, b] of [...$("kr-calls").querySelectorAll("button")].entries()) {
      const keys = host.shortcut(`sayMove${CALL_MOVES[i]}`);
      b.title = keys ? `Say it from the game: ${keys}` : "";
    }
  }

  /** The line whose words are being changed. */
  let rewriting: Line | null = null;
  const WHEN = [["Head down", "down", "sayDown"], ["Turn 4", 4, "sayOoz"], ["Turn 5", 5, "sayHeadUp"], ["You sank", "sunk", "saySunk"], ["Down 1 to 4", "move", null]] as const;
  function renderLines(focus?: Line) {
    $("kr-msgs").replaceChildren(...WHEN.map(([when, line, id]) => {
      if (rewriting === line) return rewrite(when, line);
      const keys = id && host.shortcut(id);
      const text = line === "move" ? words.move ?? LINES.move : textOf(line);
      const change = el("button", { type: "button", className: "kr-words", textContent: text, title: "Double-click to change it" });
      change.addEventListener("dblclick", () => { rewriting = line; renderLines(); });
      change.addEventListener("click", (e) => { if (!e.detail) { rewriting = line; renderLines(); } }); // Enter or space on it
      const copy = el("button", { type: "button", className: "secondary small-btn", textContent: "Copy", ariaLabel: `Copy the warning for ${when.toLowerCase()}` });
      if (line !== "move") copy.addEventListener("click", () => void copyWarning(textOf(line)));
      const li = el("li", {}, el("span", { className: "quiet", textContent: when }), el("span", {}, change, ...(keys ? [" ", el("span", { className: "quiet small kr-keys", textContent: keys })] : [])), line === "move" ? "" : copy);
      if (focus === line) queueMicrotask(() => change.focus());
      return li;
    }));
    $("kr-msgs").querySelector("input")?.select();
  }
  /** One line's words in a box. Enter or clicking elsewhere keeps them, Esc doesn't. Empty: Barney's words again. */
  function rewrite(when: string, line: Line) {
    const box = el("input", { type: "text", value: words[line] ?? LINES[line], maxLength: LINE_MAX, ariaLabel: `Your words for ${when.toLowerCase()}` });
    const note = el("p", { className: "hint keep warn", hidden: true });
    const plain = (raw: string) => raw.replaceAll("{move}", "1");
    const check = () => {
      note.textContent = typeable(plain(box.value)) === plain(box.value).replace(/\s+/g, " ").trim() ? "" : `Barnacle can't type some of these signs. It says: ${typeable(plain(box.value)) || "Barney's words"}`;
      note.hidden = !note.textContent;
    };
    let done = false;
    const finish = (value: string | null, back: boolean) => {
      if (done) return;
      done = true;
      rewriting = null;
      if (value !== null) {
        const own = value.trim();
        if (own && own !== LINES[line] && typeable(plain(own))) words[line] = own; else delete words[line];
        save("ivt_kraken_words", words);
        host.wordsChanged();
      }
      renderLines(back ? line : undefined);
    };
    box.addEventListener("input", check);
    box.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish(e.key === "Enter" ? box.value : null, true);
    });
    box.addEventListener("blur", () => finish(box.value, false));
    const barneys = el("button", { type: "button", className: "link small", textContent: "Back to Barney's words" });
    barneys.addEventListener("mousedown", (e) => e.preventDefault()); // or leaving the box would keep its words first
    barneys.addEventListener("click", () => finish("", true));
    check();
    return el("li", { className: "kr-rewrite" }, el("span", { className: "quiet", textContent: when }), el("div", {}, box, note,
      ...(line === "move" ? [el("p", { className: "hint keep", textContent: "{move} becomes the move you press, 1 to 4." })] : []), barneys));
  }

  // ---------- Drawing ----------

  function renderClock() {
    const now = Date.now();
    const e = openEntry(run);
    const n = run.entries.length;
    $("kr-clock").classList.toggle("paused", !e);
    $("kr-fix-open").hidden = !e || !$("kr-fix").hidden;
    if (!e) $("kr-fix").hidden = true;
    const last = run.entries.at(-1);
    if (!e) {
      $("kr-title").textContent = (!run.over && run.lair) || "Not in a lair";
      $("kr-left").textContent = "–";
      $("kr-phase").textContent = last?.endedAt && !run.over ? `Entry ${n} ended at ${clock(last.endedAt)}. The next one starts the clock again.` : "The clock starts by itself when your lifeboats go out.";
      return;
    }
    const left = entryLeft(e, now);
    $("kr-title").textContent = `Entry ${n}${e.lair ? ` · ${e.lair}` : ""}`;
    $("kr-left").textContent = mmss(left);
    $("kr-phase").textContent = peteChecking(e, now) ? "Purser Pete is checking: the clock waits for him" : !left ? "The lair is closing" : e.approx ? "counted from the first boat: fix the clock below if it's off" : "left in this entry";
  }

  /** `entry`: its counts, when only one entry is shown. `edit`: with boxes to type them in. */
  function lootTable(t: Tally, tags: boolean, entry?: KrakenEntry, edit = false): HTMLTableRowElement[] {
    // While editing, a pirate set to nothing stays, and nobody moves
    const shown = edit ? [...t.rows].sort((a, b) => a.pirate.localeCompare(b.pirate)) : t.rows.filter((r) => r.own || total(r.counts));
    return shown.map((r) => {
      const name = el("td", {}, r.pirate);
      if (entry && LOOTS.some((l) => entry.fix[r.pirate]?.[l])) name.append(el("span", { className: "kr-tag", textContent: "edited" }));
      if (r.pirate === me()) name.append(el("span", { className: "kr-tag", textContent: "you" }));
      if (entry && bomberOf(entry) === r.pirate) name.append(el("span", { className: "kr-tag", textContent: "bomber" }));
      const boat = tags ? t.own[r.pirate]?.boat ?? [] : [];
      if (boat.length) name.append(el("span", { className: "kr-boat", textContent: `in ${r.pirate === me() ? "your" : "the"} boat: ${boat.map((l) => lootText({ eggs: 0, pods: 0, ink: 0, other: 0, [l]: 1 })).join(" and ")}` }));
      return el("tr", {}, name, ...LOOTS.map((l) => {
        const cell = el("td", { className: "num" });
        cell.append(edit && entry ? countBox(entry, r.pirate, l, r.counts[l]) : String(r.counts[l]));
        return cell;
      }));
    });
  }

  const countBox = (entry: KrakenEntry, pirate: string, loot: Loot, n: number) =>
    numberBox(`${pirate} ${loot}`, `${pirate}, ${NAMES[loot].toLowerCase()}`, n, (v) => fixLoot(entry, pirate, loot, v, own(), Date.now()));
  function numberBox(key: string, label: string, n: number, set: (v: number) => void) {
    const box = Object.assign(document.createElement("input"), { type: "number", min: "0", max: "999", step: "1", value: String(n), className: "kr-count", ariaLabel: label });
    box.dataset.box = key;
    box.addEventListener("focus", () => box.select());
    // Saved with each key, so nothing typed is lost if a new load redraws the table
    box.addEventListener("input", () => {
      const v = Math.floor(Number(box.value));
      if (!box.value.trim() || !(v >= 0 && v <= 999)) return;
      set(v);
      fixed();
    });
    box.addEventListener("blur", () => { if (!box.value.trim()) render(); });
    return box;
  }

  /** Picked by hand, or your own pirate in the powder boat. */
  const bomberOf = (entry: KrakenEntry) => entry.bomber ?? headsSunk(entry, own()).by[0] ?? (openEntry(run) === entry ? own().find((p) => kits.get(p) === "powderboat") : undefined);
  /** The list to pick the bomber from: everyone aboard or in the table. */
  function bomberList(entry: KrakenEntry) {
    const now = bomberOf(entry) ?? "";
    const names = new Set([...host.crew(), ...(entry.crew ?? []), ...tallyEntry(entry, own(), Date.now()).rows.map((r) => r.pirate), ...own(), ...(now ? [now] : [])]);
    const list = document.createElement("select");
    list.ariaLabel = "The bomber in this entry";
    list.append(new Option("Not picked", ""), ...[...names].sort((a, b) => a.localeCompare(b)).map((p) => new Option(p, p)));
    list.value = now;
    list.addEventListener("change", () => { setBomber(entry, list.value || null); fixed(); });
    return list;
  }

  /** "Add a pirate" and Done, under the table being edited: for someone the game never named. */
  function editTools(entry: KrakenEntry) {
    const input = Object.assign(document.createElement("input"), { type: "text", maxLength: 40, placeholder: "Add a pirate", autocomplete: "off", spellcheck: false, ariaLabel: "Add a pirate to this entry" });
    input.dataset.box = "add";
    const add = el("button", { type: "button", className: "secondary small-btn", textContent: "Add" });
    const done = el("button", { type: "button", className: "primary small-btn", textContent: "Done" });
    const go = () => {
      const pirate = cleanPirate(input.value);
      if (!pirate) { $("kr-status").textContent = "Type a pirate's name, letters only."; return; }
      $("kr-status").textContent = "";
      input.value = "";
      entry.fix[pirate] ??= { eggs: 0, pods: 0, ink: 0, other: 0 };
      fixed();
      document.querySelector<HTMLElement>(`[data-box="${pirate} eggs"]`)?.focus();
    };
    add.addEventListener("click", go);
    input.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") go(); });
    done.addEventListener("click", () => edit(null));
    const sunk = numberBox("sunk", "Times the kraken was sunk", headsSunk(entry, own()).n, (v) => fixSunk(entry, v));
    const line = el("p", { className: "small kr-bomber" }), names = el("div", { className: "row" }), box = el("div", { className: "kr-edit-tools" });
    line.append("Kraken sunk", sunk, "times by", bomberList(entry));
    names.append(input, add, done);
    box.append(line, names);
    return box;
  }

  /** The boxes already show these numbers: redrawing them would take the cursor, or the button being clicked, away. */
  function boxesShow(where: HTMLElement, t: Tally, entry: KrakenEntry) {
    const boxes = [...where.querySelectorAll<HTMLInputElement>(".kr-count")];
    const want = new Map([...t.rows.flatMap((r) => LOOTS.map((l) => [`${r.pirate} ${l}`, r.counts[l]] as const)), ["sunk", headsSunk(entry, own()).n]]);
    return boxes.length === want.size && boxes.every((b) => (b === document.activeElement && !b.value) || Number(b.value) === want.get(b.dataset.box!));
  }

  function edit(to: typeof editing) {
    if (!to && editing) for (const [p, f] of Object.entries(editing.entry.fix)) if (LOOTS.every((l) => !f[l])) delete editing.entry.fix[p];
    editing = to;
    $("kr-status").textContent = $("kr-mine-status").textContent = "";
    keep(); render();
  }

  /** A count was corrected: a run that's already in History is put right there too. */
  function fixed() {
    if (run.over) {
      const s = runSummary(run, own(), Date.now());
      host.fixHistory(run.over.at, { ...s.total, bombs: s.bombs, topEggs: s.topEggs?.pirates.join(" and ") ?? null }, run, own());
    }
    keep(); render();
  }

  function renderMine(entry: KrakenEntry | undefined, t: Tally) {
    const pirate = me();
    const b: OwnBoat | undefined = pirate ? t.own[pirate] : undefined;
    $("kr-mine").hidden = !b;
    if (!b || !pirate) return;
    const lost = total(b.lostSunk) + total(b.lostTime);
    const stat = (n: number, label: string, cls = "") => el("div", { className: cls }, el("b", { textContent: String(n) }), el("span", { textContent: label }));
    $("kr-mine-stats").replaceChildren(stat(b.picked, "picked up"), stat(b.delivered, "delivered"), stat(b.boat.length, "in your boat"), stat(lost, "lost", lost ? "kr-lost" : ""));
    const linked = [...readers.values()].some((r) => r.who.pirate === pirate && r.game);
    const warn = b.unsure ? `${b.unsure} ${b.unsure === 1 ? "pickup" : "pickups"} couldn't be checked, so ${b.unsure === 1 ? "it isn't" : "they aren't"} counted. Add what got home with Edit.`
      : openEntry(run) && !linked ? "Barnacle hasn't found this game's own log yet, so it can't tell when your boat gets home. Fix your count with Edit." : "";
    $("kr-mine-warn").textContent = warn;
    $("kr-mine-warn").hidden = !warn;
    $("kr-totals").hidden = !isEditing(entry, true);
  }

  let posting = false;
  /** More clicks are ignored until the post is done, so a double click posts once. The entries' buttons are redrawn meanwhile, so this can't be kept on the button. */
  async function postByHand(lines: () => string[]) {
    if (posting) return;
    posting = true;
    $("kr-status").textContent = "Posting…";
    try { $("kr-status").textContent = await host.post(lines(), true); } finally { posting = false; }
  }

  function renderEntries() {
    if (editing && !editing.top && boxesShow($("kr-entries"), tallyEntry(editing.entry, own(), Date.now()), editing.entry)) return;
    const open = new Set([...$("kr-entries").querySelectorAll<HTMLDetailsElement>("details[open]")].map((d) => d.dataset.n));
    const now = Date.now();
    const done = run.entries.map((e, i) => ({ e, i })).filter(({ e }) => e.endedAt !== null).reverse();
    $("kr-entries-title").hidden = !done.length;
    $("kr-entries").replaceChildren(...done.map(({ e, i }) => {
      const t = tallyEntry(e, own(), now);
      const post = el("button", { type: "button", className: "secondary small-btn", textContent: "Post to vessel", ariaLabel: `Post entry ${i + 1} to vessel` });
      const copy = el("button", { type: "button", className: "secondary small-btn", textContent: "Copy", ariaLabel: `Copy entry ${i + 1}` });
      post.addEventListener("click", () => void postByHand(() => entryLines(run, i, own(), Date.now())));
      copy.addEventListener("click", () => void host.copy(entryLines(run, i, own(), Date.now()), `Entry ${i + 1}`));
      const inEdit = isEditing(e, false);
      const change = el("button", { type: "button", className: "link small", textContent: "Edit", ariaLabel: `Edit entry ${i + 1}`, hidden: inEdit });
      change.addEventListener("click", () => edit({ entry: e, top: false }));
      const d = el("details", { open: open.has(String(i)) },
        el("summary", {}, el("span", {}, `Entry ${i + 1} `, el("span", { className: "quiet small", textContent: `${clock(e.startedAt)} to ${clock(e.endedAt!)}` })), el("span", { className: "small", textContent: lootText(t.total, " · ", "no treasure") })),
        el("table", { className: "grid kr-loot" }, el("tbody", {}, el("tr", {}, el("th", { textContent: "Pirate" }), ...LOOTS.map((l) => el("th", { className: "num", textContent: NAMES[l] }))), ...lootTable(t, false, e, inEdit))),
        ...(headsSunk(e, own()).n && !inEdit ? [el("p", { className: "small", textContent: `Kraken sunk ${sunkText(headsSunk(e, own()))}` })] : []),
        ...(inEdit ? [editTools(e)] : []),
        el("div", { className: "row" }, post, copy, change));
      d.dataset.n = String(i);
      return el("li", {}, d);
    }));
  }

  function renderOver() {
    $("kr-over").hidden = !run.over;
    $("kr-end").hidden = !run.entries.length || !!run.over;
    if (!run.over) return;
    const s = runSummary(run, own(), Date.now());
    const stat = (n: number, label: string) => el("div", {}, el("b", { textContent: String(n) }), el("span", { textContent: label }));
    $("kr-over-why").textContent = `${run.over.why}. Run of ${s.entries} ${s.entries === 1 ? "entry" : "entries"}.`;
    $("kr-over-stats").replaceChildren(stat(s.total.eggs, "eggs"), stat(s.total.pods, "pods"), stat(s.total.ink, "ink"), stat(s.total.other, "other"));
    const line = (k: string, v: string) => [el("dt", { textContent: k }), el("dd", { textContent: v })];
    const best = (x: { pirates: string[]; n: number } | null) => (x ? `${x.pirates.join(", ")} (${x.n})` : "nobody");
    const lost = [total(s.lostSunk) ? `${lootText(s.lostSunk)} (sunk)` : "", total(s.lostTime) ? `${lootText(s.lostTime)} (time ran out)` : ""].filter(Boolean).join(", ");
    $("kr-over-list").replaceChildren(...line("Most eggs", best(s.topEggs)), ...line("Most pods", best(s.topPods)), ...line("You lost", lost || "nothing"),
      ...(s.sunk.n ? line("Kraken sunk", sunkText(s.sunk)) : []), ...line("Time in lairs", `${Math.floor(s.minutes / 60)} h ${String(s.minutes % 60).padStart(2, "0")} min`));
  }

  function renderToday() {
    const today = new Date().toDateString();
    const done = host.history().filter((h) => h.kind === "kraken" && new Date(h.endedAt).toDateString() === today) as Extract<HistoryEntry, { kind: "kraken" }>[];
    const now = run.over ? null : runSummary(run, own(), Date.now());
    const entries = done.reduce((s, h) => s + h.entries, now?.entries ?? 0);
    const eggs = done.reduce((s, h) => s + h.eggs, now?.total.eggs ?? 0);
    $("kr-today").hidden = !entries;
    $("kr-today").textContent = `Today: ${entries} ${entries === 1 ? "entry" : "entries"}, ${eggs} ${eggs === 1 ? "egg" : "eggs"}`;
  }

  let bomberShown = "";
  /** Drawn again only when the names change, or it would close while you're picking. */
  function renderBomber() {
    const entry = openEntry(run);
    $("kr-bomber-row").hidden = !entry;
    const list = entry && bomberList(entry);
    const shown = list ? `${run.entries.length} ${[...list.options].map((o) => o.value).join()} ${list.value}` : "";
    if (shown === bomberShown) return;
    bomberShown = shown;
    $("kr-bomber").replaceChildren(...(list ? [list] : []));
  }

  function render() {
    renderClock();
    renderBomb();
    renderBomber();
    // The boxes are drawn again: the cursor stays in the same one, and so does a name being typed
    const at = document.activeElement as HTMLInputElement | null;
    const typing = at?.dataset?.box !== undefined ? { box: at.dataset.box, list: !!at.closest("#kr-entries"), value: at.value } : null;
    const now = Date.now();
    const entry = run.entries.at(-1);
    const n = run.entries.length;
    const t = view === "run" ? tallyRun(run, own(), now) : entry ? tallyEntry(entry, own(), now) : null;
    $("kr-loot-title").textContent = view === "run" ? "Whole run" : openEntry(run) || !n ? "This entry" : `Entry ${n}`;
    $("kr-view-entry").classList.toggle("on", view === "entry");
    $("kr-view-run").classList.toggle("on", view === "run");
    const inEdit = view === "entry" && isEditing(entry, true);
    const rows = t ? lootTable(t, !!openEntry(run), view === "entry" ? entry : undefined, inEdit) : [];
    const sunk = view === "run" ? runSunk(run, own()) : entry ? headsSunk(entry, own()) : null;
    $("kr-sunk").hidden = !sunk?.n || inEdit;
    if (sunk) $("kr-sunk").textContent = `Kraken sunk ${sunkText(sunk)}`;
    $("kr-report").hidden = !t || (!total(t.total) && !sunk?.n);
    $("kr-edit").hidden = view === "run" || !entry || inEdit;
    const kept = inEdit && boxesShow($("kr-loot"), t!, entry!);
    if (!kept) {
      $("kr-rows").replaceChildren(...rows);
      $("kr-edit-tools").replaceChildren(...(inEdit ? [editTools(entry!)] : []));
    }
    $("kr-total").replaceChildren(...(t && rows.length ? [el("tr", {}, el("td", { textContent: "Total" }), ...LOOTS.map((l) => el("td", { className: "num", textContent: String(t.total[l]) })))] : []));
    $("kr-empty").hidden = !!t && total(t.total) > 0;
    const both = [...readers.values()].filter((r) => r.chat).length > 1;
    $("kr-both").hidden = !both;
    $("kr-single").hidden = both;
    if (t) renderMine(entry, t); else $("kr-mine").hidden = true;
    renderEntries();
    renderOver();
    renderToday();
    if (!typing) return;
    const again = [...document.querySelectorAll<HTMLInputElement>("#tab-kraken [data-box]")].find((x) => x.dataset.box === typing.box && !!x.closest("#kr-entries") === typing.list);
    if (again && again !== document.activeElement) { again.focus(); if (typing.box === "add") again.value = typing.value; }
  }

  // ---------- Buttons ----------

  $("kr-down").addEventListener("click", () => down());
  $("kr-calls").replaceChildren(...CALL_MOVES.map((move) => {
    const b = el("button", { type: "button", className: "secondary", textContent: `Down ${move}` });
    b.addEventListener("click", () => void call(move));
    return b;
  }));
  $("kr-sank").addEventListener("click", sank);
  for (const [id, v] of [["kr-post", "post"], ["kr-copy", "copy"]] as const) $(id).addEventListener("click", () => { localStorage.setItem("ivt_kraken_warn", v); renderChat(); });
  $("kr-view-entry").addEventListener("click", () => { view = "entry"; render(); });
  $("kr-view-run").addEventListener("click", () => { view = "run"; render(); });
  $("kr-edit").addEventListener("click", () => { const entry = run.entries.at(-1); if (entry) edit({ entry, top: true }); });
  $("kr-fix-open").addEventListener("click", () => { $("kr-fix").hidden = false; $("kr-fix-open").hidden = true; $("kr-fix-time").focus(); });
  const fixClock = () => {
    const e = openEntry(run);
    const left = parseBreakIn($<HTMLInputElement>("kr-fix-time").value);
    $("kr-fix-error").textContent = left === null ? "Type it like the game shows it, for example 18:40." : "";
    if (!e || left === null) return;
    e.startedAt = Date.now() + left - ENTRY_MS;
    delete e.pete;
    delete e.approx;
    $<HTMLInputElement>("kr-fix-time").value = "";
    $("kr-fix").hidden = true;
    keep(); render();
  };
  $("kr-fix-go").addEventListener("click", fixClock);
  $("kr-fix-time").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") fixClock(); });
  $("kr-totals-go").addEventListener("click", () => {
    const entry = run.entries.at(-1), pirate = me();
    if (!entry || !pirate) return;
    const typed: Partial<Counts> = {};
    for (const i of document.querySelectorAll<HTMLInputElement>("#kr-totals [data-total]")) {
      const v = Math.floor(Number(i.value));
      if (i.value.trim() && v >= 0 && v <= 999) typed[i.dataset.total as Loot] = v;
    }
    const mine = mineFromTotals(entry, pirate, typed, own(), Date.now());
    for (const l of LOOTS) if (mine[l] !== undefined) fixLoot(entry, pirate, l, mine[l]!, own(), Date.now());
    $("kr-mine-status").textContent = Object.keys(mine).length ? `Yours is now: ${LOOTS.filter((l) => mine[l] !== undefined).map((l) => `${NAMES[l].toLowerCase()} ${mine[l]}`).join(", ")}.` : "Type at least one total.";
    fixed();
  });
  $("kr-end").addEventListener("click", async () => {
    if (await host.confirm("End this kraken run? It's added to History, and the next entry starts a new run.")) finishRun("You ended it");
  });
  $("kr-over-undo").addEventListener("click", () => {
    if (!run.over) return;
    const at = run.over.at;
    const h = saved ?? host.history().find((x) => x.kind === "kraken" && x.endedAt === at);
    if (h) host.removeHistory(h);
    saved = null;
    run.over = null;
    keep(); render();
  });
  // Whichever the table shows: this entry pirate by pirate, or the whole run
  const report = () => (view === "run" ? runLines(run, own(), Date.now()) : entryLines(run, run.entries.length - 1, own(), Date.now()));
  $("kr-loot-post").addEventListener("click", () => void postByHand(report));
  $("kr-loot-copy").addEventListener("click", () => void host.copy(report(), view === "run" ? "Run report" : `Entry ${run.entries.length}`));
  $("kr-over-post").addEventListener("click", () => void postByHand(() => runLines(run, own(), Date.now())));
  $("kr-over-copy").addEventListener("click", () => void host.copy(runLines(run, own(), Date.now()), "Run summary"));
  $("kr-lines-hide").addEventListener("click", () => { $("kr-lines").hidden = true; $("kr-status").textContent = ""; });

  renderChat();
  render();
  setInterval(() => void read(), 1000);
  setInterval(() => {
    if (!host.active()) return;
    if (timeOutEntry(run, Date.now())) { bomb = null; keep(); render(); return; }
    renderClock();
    if (bomb) renderBomb();
  }, 500);
  // A docked boat counts a few seconds after the log says so (kraken.ts), and games get linked: draw again when that changes something
  let drawn = "";
  setInterval(() => {
    if (!host.active()) return;
    const last = run.entries.at(-1);
    const now = JSON.stringify([last && tallyEntry(last, own(), Date.now()), [...readers.values()].map((r) => [r.who.pirate, !!r.chat, !!r.game]), new Date().getDate()]);
    if (now !== drawn) { drawn = now; render(); }
  }, 1000);

  /** The run that's going on, for your Discord profile: between two entries too, but not long after the last one. */
  const going = () => {
    const first = run.entries[0], last = run.entries.at(-1);
    if (!first || !last || run.over || Date.now() - (last.endedAt ?? entryEnds(last)) > BETWEEN_ENTRIES_MS) return null;
    const end = entryEnds(last);
    return { startedAt: first.startedAt, endsAt: last.endedAt === null && end > Date.now() ? end : null, sunk: runSunk(run, own()).n };
  };

  return { /** The run going on or the last one, and your own pirates, for the Bugle. */ current: () => ({ run, own: own() }), render, down: () => down(true), say: (what: Said) => void say(what), renderKeys: renderChat, wordsOf: (what: Said) => (words[(String(what).startsWith("move") ? "move" : what) as Line] ? textOf(what) : null), inLair: () => !!openEntry(run), going };
}
