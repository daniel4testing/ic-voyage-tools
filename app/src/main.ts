import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { clearToken, getToken, setToken, signIn } from "./auth";
import { WORKER_URL } from "./config";
import { applyAction, damageMessage, newDamage, type DamageAction, type DamageState, type Side } from "./damage";
import { createCard, createCompact } from "./card";
import { SHORTCUTS, defaultShortcutMap, duplicates, fromKeyEvent, prettyKeys } from "./shortcuts";
import { register, unregisterAll } from "@tauri-apps/plugin-global-shortcut";
import { listen } from "@tauri-apps/api/event";
import { shipFromLogType } from "./ships";
import { NOT_ABOARD, aboardFromLines, enemyFromLines, nextAboard, parseClientTitle, parseLine, type Aboard, type LogEvent } from "./logparse";
import { AlertMaker, Blocklist, splitLines, type Alert, type BlockEntry, type PlankState } from "./matcher";
import { DEFAULT_RULES, PillageTracker, computePayouts, countGreedies, greedyCountLines, summarize, summaryLines, type Battle, type PayRules, type Pillage } from "./pillage";
import { playTick, playWarning } from "./sound";

import { $, el, load, save } from "./util";
import { lastUpdateError, setupUpdates } from "./updates";
import { aboardNow, crewFromLines, emptyCrew, gone, nextCrew, type Crew } from "./crew";
import { clientStateFromLines, emptyClientState, nextClientState, ownerFromLines, parseClientLine, type ClientEvent, type ClientState } from "./clientlog";
import { getVersion } from "@tauri-apps/api/app";
const poe = (n: number) => n.toLocaleString("en-US");

// ---------- Saved settings and state ----------



const settings = {
  /** The chat log for the pirate on screen; each pirate has its own log file. */
  get logPath(): string | null {
    const pirate = clientKey();
    if (pirate) return logPaths[pirate] ?? null;
    return localStorage.getItem("ivt_log_path"); // game not open: the last log used
  },
  set logPath(v: string | null) {
    const pirate = clientKey();
    if (pirate) { if (v) logPaths[pirate] = v; else delete logPaths[pirate]; save("ivt_log_paths", logPaths); }
    v ? localStorage.setItem("ivt_log_path", v) : localStorage.removeItem("ivt_log_path");
  },
  get manualOcean() { return localStorage.getItem("ivt_ocean") ?? ""; },
  set manualOcean(v: string) { localStorage.setItem("ivt_ocean", v); },
  get sound() { return localStorage.getItem("ivt_sound") !== "off"; },
  set sound(v: boolean) { localStorage.setItem("ivt_sound", v ? "on" : "off"); },
  get autoPlank() { return localStorage.getItem("ivt_autoplank") === "on"; },
  set autoPlank(v: boolean) { localStorage.setItem("ivt_autoplank", v ? "on" : "off"); },
  get dock() { return (localStorage.getItem("ivt_dock") ?? "off") as "off" | "left" | "right"; },
  set dock(v: "off" | "left" | "right") { localStorage.setItem("ivt_dock", v); },
  get greedyPost() { return localStorage.getItem("ivt_greedy_post") === "auto"; },
  set greedyPost(v: boolean) { localStorage.setItem("ivt_greedy_post", v ? "auto" : "off"); },
  get layout() { return (localStorage.getItem("ivt_layout") ?? "auto") as Layout; },
  set layout(v: Layout) { localStorage.setItem("ivt_layout", v); },
  get shortcutsOn() { return localStorage.getItem("ivt_shortcuts_on") === "1"; },
  set shortcutsOn(v: boolean) { localStorage.setItem("ivt_shortcuts_on", v ? "1" : "0"); },
  get cardsReversed() { return localStorage.getItem("ivt_cards_reversed") === "1"; },
  set cardsReversed(v: boolean) { localStorage.setItem("ivt_cards_reversed", v ? "1" : "0"); },
  get holdInPuzzle() { return localStorage.getItem("ivt_hold_puzzle") !== "off"; },
  set holdInPuzzle(v: boolean) { localStorage.setItem("ivt_hold_puzzle", v ? "on" : "off"); },
  get postMode() { return (localStorage.getItem("ivt_post") ?? "button") as "off" | "button" | "auto"; },
  set postMode(v: "off" | "button" | "auto") { localStorage.setItem("ivt_post", v); },
};

/** The last few problems, for Settings → Copy diagnostics (no log contents, no tokens). */
const recentErrors: string[] = [];
export function noteError(where: string, message: string) {
  recentErrors.unshift(`${new Date().toTimeString().slice(0, 8)} ${where}: ${message}`.slice(0, 200));
  recentErrors.splice(15);
}
let lastLineReadAt: number | null = null;

/** Auto actions pause when nobody has touched the keyboard or mouse for this long (no unattended use). */
const AWAY_AFTER_SECONDS = 5 * 60;
const PLANK_CONFIRM_MS = 15_000;
const PAY_CONFIRM_MS = 60_000;

let client: { pirate: string; ocean: string } | null = null;
const clientKey = () => (client ? `${client.pirate}@${client.ocean}`.toLowerCase() : null);
const logPaths: Record<string, string> = load("ivt_log_paths", {});
let viewerName: string | null = null;
let blocklist = new Blocklist();
let listEtag: string | null = null;
let listLoadedAt: number | null = null;
let listError: string | null = null;
let logOffset: number | null = null; // null = start at the end of the file
let logError: string | null = null;
const alertMaker = new AlertMaker();
const alerts: Alert[] = [];
let unseenAlerts = 0;
let activeTab = "warnings";

// Each pirate has its own pillage, greedy pay and damage counter, saved under "<key>:<pirate>@<ocean>".
const profileKey = () => clientKey() ?? "default";
const keyed = (base: string) => `${base}:${profileKey()}`;
const tracker = new PillageTracker();
let paid: Record<string, number> = {};
let rules: PayRules = load("ivt_rules", DEFAULT_RULES);
let damage: DamageState = newDamage();
let crew: Crew = emptyCrew();

/** Loads the followed pirate's saved state. Data saved before 0.9.5 (one shared copy) goes to the first pirate followed. */
function loadProfile() {
  const legacy = localStorage.getItem("ivt_legacy_moved") !== "1" && profileKey() !== "default";
  const pick = <T,>(base: string, fallback: T): T => {
    const own = load<T | null>(keyed(base), null);
    if (own !== null) return own;
    return legacy ? load<T>(base, fallback) : fallback;
  };
  tracker.loadPillage(pick<Pillage | null>("ivt_pillage", null));
  paid = pick("ivt_paid", {});
  damage = pick("ivt_damage", newDamage());
  crew = load<Crew>(keyed("ivt_crew"), emptyCrew());
  if (!Array.isArray(damage.events) || damage.events.some((e) => typeof e !== "object")) damage = newDamage(damage);
  if (legacy) localStorage.setItem("ivt_legacy_moved", "1");
}
loadProfile();
let score = load("ivt_score", { wins: 0, losses: 0 });
const statsHidden: Record<Side, boolean> = load("ivt_stats_hidden", { us: false, them: false });
/** Which ship type each of your vessels is, remembered when you pick "Our ship". */
const vesselTypes: Record<string, string> = load("ivt_vessels", {});
/** Where you are, worked out from the log (the game doesn't log you leaving a ship). */
let aboard: Aboard = NOT_ABOARD;
let currentVessel: string | null = null;
let currentCrew: string | null = null;

const currentOcean = () => client?.ocean ?? (settings.manualOcean || null);
const savePillage = () => { save(keyed("ivt_pillage"), tracker.pillage); save(keyed("ivt_paid"), paid); };
const isIdle = async () => (await invoke<number>("idle_seconds").catch(() => 0)) > AWAY_AFTER_SECONDS;

type GameCommand = { kind: "plank"; pirate: string } | { kind: "pay"; pirate: string; amount: number } | { kind: "vessel"; text: string };
/** Typed only into the followed pirate's game window, never another pirate's. */
const gameCommand = (command: GameCommand, bringToFront: boolean) =>
  invoke("game_command", { command, bringToFront, pirate: client?.pirate ?? null });

// ---------- Tabs ----------

function showTab(name: string) {
  activeTab = name;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === name));
  }
  for (const tab of document.querySelectorAll<HTMLElement>(".tab")) tab.hidden = tab.id !== `tab-${name}`;
  if (name === "warnings") { unseenAlerts = 0; renderBadge(); }
  if (name === "damage" && splitFailed) { splitFailed = false; renderDamage(); } // try Split again
  void updateEnemyWindow();
}

function renderBadge() {
  const badge = $("badge");
  badge.hidden = unseenAlerts === 0;
  badge.textContent = String(unseenAlerts);
}

// ---------- Warnings and settings rendering ----------

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function renderStatusLine() {
  const items: [string, boolean][] = [
    [client ? (clientOpen ? `Game: ${client.pirate}` : `Game closed (${client.pirate})`) : "Game not found", !!client && clientOpen],
    [logError ? "Chat log error" : settings.logPath ? (lastLineReadAt ? "Chat log: reading" : "Chat log: waiting for lines") : "No chat log", !!settings.logPath && !logError],
    [getToken() ? (listError ? "Blocklist offline" : `Blocklist: ${blocklist.size}`) : "Not signed in", !!getToken() && !listError],
  ];
  const clientItem = clientLogPath
    ? (clientState.puzzle ? `Game log: in a puzzle${held.length ? `, ${held.length} waiting` : ""}` : "Game log: linked")
    : "Game log: not linked yet";
  $("status-line").replaceChildren(...items.map(([t, ok]) => el("li", { className: ok ? "" : "bad", textContent: t })),
    el("li", { className: clientLogPath ? "" : "off", textContent: clientItem }));
}

function renderStatus() {
  renderChecklist();
  renderStatusLine();
  $("add-block-btn").hidden = !getToken();
  const signedIn = !!getToken();
  $("signin").hidden = signedIn;
  $("signout-btn").hidden = !signedIn;
  $("account").textContent = signedIn ? `Signed in${viewerName ? ` as ${viewerName}` : ""}` : "Not signed in";
  $("who").textContent = client?.pirate ?? viewerName ?? "";

  const clientEl = $("client");
  clientEl.textContent = client
    ? `${client.pirate} on ${client.ocean}${clientOpen ? "" : " (game closed)"}`
    : "Not found. Open Puzzle Pirates.";
  clientEl.classList.toggle("warn", !client || !clientOpen);
  $("ocean-row").hidden = !!client;
  $<HTMLSelectElement>("ocean-select").value = settings.manualOcean;

  const logEl = $("log");
  logEl.textContent = logError ?? (settings.logPath ? fileName(settings.logPath) : "Not chosen");
  logEl.classList.toggle("warn", !!logError || !settings.logPath);
  $("log-btn").textContent = settings.logPath ? "Change" : "Choose";

  const listEl = $("list");
  const ocean = currentOcean();
  if (!signedIn) listEl.textContent = "Sign in to load the blocklist.";
  else if (listError) listEl.textContent = listError;
  else if (listLoadedAt === null) listEl.textContent = "Loading the blocklist…";
  else {
    const n = blocklist.countForOcean(ocean);
    const mins = Math.round((Date.now() - listLoadedAt) / 60_000);
    listEl.textContent = `${n} ${n === 1 ? "pirate" : "pirates"} listed${ocean ? ` on ${ocean}` : ""}, updated ${mins < 1 ? "just now" : `${mins} min ago`}.`;
  }
  listEl.classList.toggle("warn", !!listError);

  const hint = $("setup-hint");
  const missing = [!settings.logPath && "choose your chat log", !ocean && "open Puzzle Pirates or pick your ocean"].filter(Boolean);
  hint.hidden = missing.length === 0 || !$("checklist").hidden;
  hint.textContent = missing.length ? `To get warnings, ${missing.join(" and ")} in Settings.` : "";
}

// ---------- Crew panel ----------

function renderCrew() {
  const here = aboardNow(crew);
  const left = gone(crew);
  const greedies = countGreedies(tracker.pillage, "all");
  const ocean = currentOcean();
  const jobbers = here.filter((m) => m.role === "jobber").length;
  const where = currentVessel ? ` on the ${currentVessel}` : currentCrew ? ` (jobbing for ${currentCrew})` : "";
  $("crew-summary").textContent = here.length
    ? `${here.length} aboard${where}: ${here.length - jobbers} crew, ${jobbers} ${jobbers === 1 ? "jobber" : "jobbers"}.`
    : `Nobody listed yet${where}.`;
  $("crew-empty").hidden = here.length > 0;
  $("crew-rows").replaceChildren(...here.map((m) => {
    const listed = ocean ? blocklist.find(ocean, m.pirate) : null;
    const name = el("td", {}, m.pirate, el("span", { className: `role ${m.role}`, textContent: m.role }));
    if (listed) name.append(el("span", { className: "listed-tag", textContent: `On the blocklist: ${listed.reason}` }));
    const action = el("td", { className: "num" });
    if (!listed && getToken()) {
      const b = el("button", { className: "link small", textContent: "Block" });
      b.addEventListener("click", () => openBlockForm({ mode: "add", pirate: m.pirate }));
      action.append(b);
    }
    return el("tr", { className: listed ? "listed" : "" }, name,
      el("td", { className: "since", textContent: m.since }),
      el("td", { className: "num", textContent: String(greedies[m.pirate] ?? 0) }),
      action);
  }));
  $("crew-gone-wrap").hidden = left.length === 0;
  $("crew-gone-title").textContent = `Left or planked (${left.length})`;
  $("crew-gone").replaceChildren(...left.map((m) => el("tr", {},
    el("td", { textContent: m.pirate }),
    el("td", { textContent: m.status === "planked" ? "Planked" : "Left" }),
    el("td", { className: "since", textContent: m.changedAt }))));
}

// ---------- Changing the blocklist from the app ----------

type FormMode = { mode: "add"; pirate?: string } | { mode: "reason"; pirate: string; ocean: string; reason: string };
let formMode: FormMode | null = null;

function openBlockForm(m: FormMode) {
  formMode = m;
  $("block-form").hidden = false;
  $("bf-title").textContent = m.mode === "add" ? "Add to the blocklist" : `Change the reason for ${m.pirate}`;
  const pirate = $<HTMLInputElement>("bf-pirate");
  pirate.value = m.pirate ?? "";
  pirate.disabled = m.mode === "reason";
  const ocean = $<HTMLSelectElement>("bf-ocean");
  ocean.value = m.mode === "reason" ? m.ocean : currentOcean() ?? "Emerald";
  ocean.disabled = m.mode === "reason";
  $<HTMLInputElement>("bf-reason").value = m.mode === "reason" ? m.reason : "";
  $<HTMLInputElement>("bf-days").value = "";
  $("bf-days-row").hidden = m.mode === "reason";
  $("bf-save").textContent = m.mode === "add" ? "Add" : "Save reason";
  $("bf-error").textContent = "";
  (m.pirate ? $("bf-reason") : pirate).focus();
  $("main-area").scrollTop = 0;
}

function closeBlockForm() {
  formMode = null;
  $("block-form").hidden = true;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
function toast(text: string, bad = false, undo?: () => void) {
  const t = $("toast");
  t.hidden = false;
  t.className = `toast${bad ? " bad" : ""}`;
  t.replaceChildren(text);
  if (undo) {
    const b = el("button", { className: "link small", textContent: "Undo" });
    b.addEventListener("click", () => { t.hidden = true; undo(); });
    t.append(" ", b);
  }
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 12_000);
}

/** Sends a change to the Worker, which checks your access and posts it in the blocklist channel. */
async function changeBlocklist(body: Record<string, unknown>): Promise<{ ok: boolean; message: string; pirate?: string }> {
  const token = getToken();
  if (!token) return { ok: false, message: "Sign in first." };
  try {
    const res = await invoke<{ status: number; body: string }>("blocklist_change", {
      url: `${WORKER_URL}/api/blocklist/change`, token, json: JSON.stringify(body),
    });
    let data: { ok?: boolean; message?: string; pirate?: string; posted?: boolean } = {};
    try { data = JSON.parse(res.body); } catch { /* not JSON */ }
    if (res.status === 200 && data.ok) {
      listEtag = null;
      void syncBlocklist();
      return { ok: true, message: data.posted === false ? "Done, but it couldn't be posted in the Discord channel." : "", pirate: data.pirate };
    }
    // Discord-style formatting isn't wanted here.
    const msg = (data.message ?? `The server answered ${res.status}.`).replace(/\*\*/g, "").replace(/<@\d+>/g, "someone").split("\n")[0];
    return { ok: false, message: msg };
  } catch (e) {
    noteError("blocklist change", String(e));
    return { ok: false, message: "Couldn't reach the server. Try again." };
  }
}

async function saveBlockForm() {
  if (!formMode) return;
  const pirate = $<HTMLInputElement>("bf-pirate").value.trim();
  const ocean = $<HTMLSelectElement>("bf-ocean").value;
  const reason = $<HTMLInputElement>("bf-reason").value.trim();
  const daysText = $<HTMLInputElement>("bf-days").value.trim();
  if (!pirate) { $("bf-error").textContent = "Enter the pirate's name."; return; }
  if (!reason) { $("bf-error").textContent = "Add a short reason so other officers know why."; return; }
  const btn = $<HTMLButtonElement>("bf-save");
  btn.disabled = true;
  const result = formMode.mode === "add"
    ? await changeBlocklist({ action: "add", pirate, ocean, reason, days: daysText ? Number(daysText) : undefined })
    : await changeBlocklist({ action: "reason", pirate: formMode.pirate, ocean: formMode.ocean, reason });
  btn.disabled = false;
  if (!result.ok) { $("bf-error").textContent = result.message; return; }
  const name = result.pirate ?? pirate;
  const wasAdd = formMode.mode === "add";
  closeBlockForm();
  toast(result.message || (wasAdd ? `${name} is on the blocklist.` : `Reason updated for ${name}.`), !!result.message);
}

async function removeFromBlocklist(pirate: string, ocean: string) {
  if (!(await confirm(`Remove ${pirate} from the blocklist? It's posted in the Discord channel and can be undone.`, { title: "Remove from the blocklist", kind: "warning" }))) return;
  const result = await changeBlocklist({ action: "remove", pirate, ocean });
  if (!result.ok) { toast(result.message, true); return; }
  toast(result.message || `${pirate} was removed from the blocklist.`, !!result.message, async () => {
    const back = await changeBlocklist({ action: "restore", pirate, ocean });
    toast(back.ok ? (back.message || `${pirate} is back on the blocklist.`) : back.message, !back.ok || !!back.message);
  });
}

// ---------- Getting started checklist ----------

function renderChecklist() {
  const items = [
    { done: lastLineReadAt !== null, text: "Turn on chat logging in the game",
      how: "Ye → Options → Chat → Chat logging. This ticks itself once new lines appear in your log." },
    { done: !!getToken(), text: "Sign in with Discord", how: "Use the Sign in button below." },
    { done: !!settings.logPath, text: client ? `Choose ${client.pirate}'s chat log` : "Choose your chat log", how: "", action: "Choose", run: () => void chooseLog() },
    { done: !!client, text: "Open Puzzle Pirates", how: "The app finds the game window by itself." },
    { done: settings.dock !== "off", text: "Dock the app beside the game (optional)", how: "", action: "Settings", run: () => showTab("settings") },
  ];
  const hidden = localStorage.getItem("ivt_checklist_hidden") === "1";
  $("checklist").hidden = hidden || items.every((i) => i.done);
  $("checklist-items").replaceChildren(...items.map((i) => {
    const li = el("li", { className: i.done ? "done" : "" }, el("span", { className: "tick", textContent: i.done ? "✓" : "○" }));
    const body = el("span", {}, i.text);
    if (!i.done && i.how) body.append(el("span", { className: "how", textContent: i.how }));
    li.append(body);
    if (!i.done && i.action) {
      const b = el("button", { className: "link small", textContent: i.action });
      b.addEventListener("click", i.run!);
      li.append(b);
    }
    return li;
  }));
}

const PLANK_TEXT: Record<PlankState, string> = {
  sending: "Planking…",
  sent: "Plank sent, waiting for the game to confirm",
  done: "Walked the plank",
  skipped: "",
  failed: "",
};

function plankLine(a: Alert): HTMLElement {
  const state = a.plank?.state;
  const row = el("div", { className: `plank ${state ?? ""}` });
  const text = state ? a.plank!.note || PLANK_TEXT[state] : "";
  if (text) row.append(el("span", { textContent: text }));
  if (state !== "sending" && state !== "sent" && state !== "done") {
    const btn = el("button", { className: "plank-btn", textContent: "Plank now" });
    btn.addEventListener("click", () => void plank(a, true));
    row.append(btn);
  }
  return row;
}

function renderAlerts() {
  $("alerts").replaceChildren(...alerts.map((a, i) => {
    const li = el("li", { className: i === 0 && Date.now() - a.at < 10_000 ? "fresh" : "" },
      el("div", { className: "pirate", textContent: a.pirate }),
      el("div", { className: `what ${a.kind}`, textContent: a.kind === "boarded" ? "Came aboard" : "Applied for the job" }),
      el("div", { className: "reason", textContent: a.reason }),
      el("div", { className: "meta", textContent: `${a.time} in game. Listed by ${a.addedBy}.` }),
    );
    if (a.kind === "boarded" && a.id !== 0) li.append(plankLine(a)); // no plank button on the test warning
    const entry = a.id !== 0 && getToken() ? blocklist.find(a.ocean, a.pirate) : null;
    if (entry) {
      const edit = el("button", { className: "link small", textContent: "Edit reason" });
      edit.addEventListener("click", () => openBlockForm({ mode: "reason", pirate: entry.pirate, ocean: entry.ocean, reason: entry.reason }));
      const remove = el("button", { className: "link small", textContent: "Remove from blocklist" });
      remove.addEventListener("click", () => void removeFromBlocklist(entry.pirate, entry.ocean));
      li.append(el("div", { className: "card-actions" }, edit, remove));
    }
    return li;
  }));
  $("no-alerts").hidden = alerts.length > 0;
}

/** True while reading lines written while this pirate wasn't followed (or the app was closed). */
let catchingUp = false;

function raise(alert: Alert) {
  if (catchingUp) {
    // An old line: list it, but no sound, flashing or auto-plank.
    alert.plank = { state: "skipped", note: "Seen while catching up on the log, so not planked automatically.", at: Date.now() };
    alerts.unshift(alert);
    alerts.splice(30);
    if (activeTab !== "warnings") { unseenAlerts++; renderBadge(); }
    renderAlerts();
    return;
  }
  alerts.unshift(alert);
  alerts.splice(30);
  if (activeTab !== "warnings") { unseenAlerts++; renderBadge(); }
  renderAlerts();
  if (settings.sound) playWarning();
  void getCurrentWindow().requestUserAttention(UserAttentionType.Critical).catch(() => {});
  if (alert.kind === "boarded" && settings.autoPlank && alert.id !== 0) {
    const waiting = whenFree("plank", () => {
      // Still aboard? Only then plank.
      if (crew.members[alert.pirate]?.status === "aboard" || !crew.members[alert.pirate]) void plank(alert, false);
      else setPlank(alert, "skipped", "Not planked: they left while you were in your puzzle.");
    }, `plank:${alert.id}`);
    if (waiting) setPlank(alert, "skipped", "Waiting until you finish your puzzle to plank. Use Plank now to do it anyway.");
  }
}

// ---------- Planking ----------

function setPlank(a: Alert, state: PlankState, note = "") {
  if (a.plank?.state === "done" && state !== "done") return; // the game already confirmed it
  a.plank = { state, note, at: Date.now() };
  renderAlerts();
}

async function plank(a: Alert, manual: boolean) {
  if (manual) { // planking by hand replaces any automatic plank still waiting
    for (let i = held.length - 1; i >= 0; i--) if (held[i].key === `plank:${a.id}`) held.splice(i, 1);
  }
  if (!manual && (await isIdle())) return setPlank(a, "skipped", "Not planked: you've been away from the keyboard.");
  setPlank(a, "sending");
  try {
    await gameCommand({ kind: "plank", pirate: a.pirate }, manual);
    setPlank(a, "sent");
  } catch (e) {
    const message = String(e);
    if (message === "not_in_front") setPlank(a, "skipped", "Not planked: another program was in front of the game.");
    else { setPlank(a, "failed", `Couldn't plank: ${message}`); noteError("plank", message); }
  }
}

function confirmPlank(pirate: string, by: string) {
  const a = alerts.find((x) => x.kind === "boarded" && x.pirate.toLowerCase() === pirate.toLowerCase() && Date.now() - x.at < 30 * 60_000);
  if (a) setPlank(a, "done", `Walked the plank (by ${by})`);
}

function checkUnconfirmedPlanks() {
  for (const a of alerts) {
    if (a.plank?.state === "sent" && Date.now() - a.plank.at > PLANK_CONFIRM_MS) {
      setPlank(a, "failed", "The game didn't confirm the plank. Check you can plank on this ship, and that the chat box was empty.");
    }
  }
}

// ---------- Pillage and greedy pay ----------

const RESULT_TEXT: Record<Battle["result"], string> = {
  ongoing: "In progress", checking: "Ending…", won: "Won", lost: "Lost", disengaged: "Disengaged", sunk: "Sunk",
};

type PayStatus = { state: "sending" | "waiting" | "failed"; note?: string };
const payStatus: Record<string, PayStatus> = {};
let paying = false;
let stopPaying = false;
let awaitingPay: { pirate: string; amount: number; resolve: (ok: boolean, note?: string) => void } | null = null;

function battleTotals(b: Battle) {
  return Object.values(b.greedies).reduce((s, n) => s + n, 0);
}

function renderPillage() {
  const p = tracker.pillage;
  const battles = p.battles;
  const counts = (r: Battle["result"]) => battles.filter((b) => b.result === r).length;
  let summary: string;
  if (!p.startedAt && battles.length === 0) {
    summary = "No pillage yet. Tracking starts when the vessel is set to Pillaging or meets a brigand.";
  } else {
    const parts = [`${battles.length} ${battles.length === 1 ? "battle" : "battles"}`];
    if (counts("won")) parts.push(`${counts("won")} won`);
    if (counts("lost")) parts.push(`${counts("lost")} lost`);
    summary = `Pillage since ${p.startedAt ?? battles[0].startedAt}: ${parts.join(", ")}.${p.ended ? " The booty has been divided." : ""}`;
  }
  $("pillage-summary").textContent = summary;

  const card = $("summary-card");
  card.hidden = !p.ended || battles.length === 0;
  if (!card.hidden) {
    const sum = summarize(p, paid);
    const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
    const rows: [string, string][] = [
      ["Battles", `${sum.battles} (${sum.won} won, ${sum.lost} lost)`],
      ["Plunder", `${poe(sum.plunder)} PoE`],
      ["Greedies", sum.top ? `${sum.greedies} (top: ${sum.top.pirate}, ${sum.top.greedies})` : String(sum.greedies)],
      ...(sum.minutes !== null ? [["Time", fmtMin(sum.minutes)] as [string, string]] : []),
      ["Greedy pay sent", `${poe(sum.paid)} PoE`],
    ];
    $("summary-list").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })]));
  }

  $("battles").replaceChildren(...battles.map((b) => {
    const unfinished = b === battles.at(-1) ? false : b.result === "ongoing" || b.result === "checking";
    const cls = unfinished ? "unfinished" : b.result;
    const label = unfinished ? "Unfinished" : RESULT_TEXT[b.result];
    const g = battleTotals(b);
    return el("li", {}, el("span", { textContent: `${b.enemy}${g ? ` · ${g} ${g === 1 ? "greedy" : "greedies"}` : ""}` }), el("span", { className: `res ${cls}`, textContent: label }));
  }));

  const rows = computePayouts(p, rules, client?.pirate ?? null);
  $("greedy-rows").replaceChildren(...rows.map((r) => {
    const st = paid[r.pirate] !== undefined ? { cls: "paid", text: "Paid" } : payStatus[r.pirate]
      ? { cls: payStatus[r.pirate].state, text: payStatus[r.pirate].state === "failed" ? payStatus[r.pirate].note ?? "Failed" : payStatus[r.pirate].state === "sending" ? "Sending…" : "Waiting for game" }
      : { cls: "", text: "" };
    return el("tr", {},
      el("td", {}, r.pirate, ...(r.note ? [el("div", { className: "note", textContent: r.note })] : [])),
      el("td", { className: "num", textContent: String(r.greedies) }),
      el("td", { className: "num", textContent: r.pay ? poe(r.pay) : "–" }),
      el("td", { className: `st ${st.cls}`, textContent: st.text }),
    );
  }));
  $("no-greedies").hidden = rows.length > 0;

  const toPay = rows.filter((r) => r.pay > 0 && paid[r.pirate] === undefined);
  const total = toPay.reduce((s, r) => s + r.pay, 0);
  const payBtn = $<HTMLButtonElement>("pay-btn");
  payBtn.textContent = toPay.length ? `Pay ${toPay.length} ${toPay.length === 1 ? "pirate" : "pirates"} (${poe(total)} PoE)` : "Nobody left to pay";
  payBtn.disabled = paying || toPay.length === 0;
  payBtn.hidden = paying;
  $("stop-btn").hidden = !paying;
  $("r-rate-row").hidden = rules.mode !== "perGreedy";
  $("r-pot-row").hidden = rules.mode !== "pot";
}

function waitForPayment(pirate: string, amount: number): Promise<{ ok: boolean; note?: string }> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { awaitingPay = null; resolve({ ok: false, note: "No answer from the game" }); }, PAY_CONFIRM_MS);
    awaitingPay = {
      pirate, amount,
      resolve: (ok, note) => { clearTimeout(timer); awaitingPay = null; resolve({ ok, note }); },
    };
  });
}

async function payAll() {
  const rows = computePayouts(tracker.pillage, rules, client?.pirate ?? null).filter((r) => r.pay > 0 && paid[r.pirate] === undefined);
  paying = true;
  stopPaying = false;
  $("pay-status").textContent = "";
  renderPillage();
  let done = 0;
  for (const r of rows) {
    if (stopPaying) break;
    payStatus[r.pirate] = { state: "sending" };
    renderPillage();
    try {
      await gameCommand({ kind: "pay", pirate: r.pirate, amount: r.pay }, true);
    } catch (e) {
      payStatus[r.pirate] = { state: "failed", note: `Couldn't type: ${String(e)}` };
      noteError("pay", String(e));
      renderPillage();
      break; // typing failed, so later ones would too
    }
    payStatus[r.pirate] = { state: "waiting" };
    renderPillage();
    const result = await waitForPayment(r.pirate, r.pay);
    if (result.ok) { delete payStatus[r.pirate]; done++; }
    else payStatus[r.pirate] = { state: "failed", note: result.note };
    renderPillage();
  }
  paying = false;
  const failed = Object.values(payStatus).filter((s) => s.state === "failed").length;
  $("pay-status").textContent = `${done} paid${failed ? `, ${failed} not paid (see the list)` : ""}${stopPaying ? ". Stopped." : "."}`;
  renderPillage();
}

function onPaymentEvent(e: Extract<LogEvent, { kind: "paid" | "payFailed" }>) {
  if (e.kind === "paid") {
    paid[e.pirate] = (paid[e.pirate] ?? 0) + e.amount;
    savePillage();
    if (awaitingPay && awaitingPay.pirate.toLowerCase() === e.pirate.toLowerCase()) awaitingPay.resolve(true);
  } else if (awaitingPay) {
    awaitingPay.resolve(false, e.reason);
  }
  renderPillage();
}

function bindRules() {
  const num = (id: string, key: keyof PayRules) => {
    const input = $<HTMLInputElement>(id);
    input.value = String(rules[key]);
    input.addEventListener("change", () => { (rules as any)[key] = Math.max(0, Math.floor(Number(input.value) || 0)); input.value = String(rules[key]); save("ivt_rules", rules); renderPillage(); });
  };
  const sel = (id: string, key: keyof PayRules) => {
    const s = $<HTMLSelectElement>(id);
    s.value = String(rules[key]);
    s.addEventListener("change", () => { (rules as any)[key] = s.value; save("ivt_rules", rules); renderPillage(); });
  };
  const box = (id: string, key: keyof PayRules) => {
    const c = $<HTMLInputElement>(id);
    c.checked = Boolean(rules[key]);
    c.addEventListener("change", () => { (rules as any)[key] = c.checked; save("ivt_rules", rules); renderPillage(); });
  };
  sel("r-mode", "mode"); num("r-rate", "rate"); num("r-pot", "pot"); num("r-min", "minGreedies"); num("r-cap", "cap");
  sel("r-battles", "battles"); box("r-planked", "excludePlanked"); box("r-left", "excludeLeft");
}

// ---------- Damage counter ----------

let lastPostAt = 0;
let postTimer: ReturnType<typeof setTimeout> | null = null;
/** Shown for a few seconds after a battle turn resolves: "add this turn's hits". */
let turnNudge = false;
let turnNudgeTimer: ReturnType<typeof setTimeout> | null = null;
/** Bumped on every damage change, so a turn's post only happens when something changed. */
let damageVersion = 0;
let lastPostedVersion = -1;

type Layout = "auto" | "split" | "compact";
type Mode = "wide" | "compact" | "split";
/** Split was chosen but there's no room on the other side of the game: use compact instead. */
let splitNoRoom = false;
/** The enemy window couldn't start; use compact until the layout setting is changed or the app restarts. */
let splitFailed = false;
let enemyOpen = false;
let enemyClosedByUser = false;

function damageMode(): Mode {
  if (settings.layout === "compact") return "compact";
  if (settings.layout === "split") return splitNoRoom || splitFailed ? "compact" : "split";
  return window.innerWidth >= 620 ? "wide" : "compact";
}

/** Everything that changes the damage counter goes through here (buttons, enemy window, shortcuts). */
function dispatch(a: DamageAction) {
  if (!applyAction(damage, a)) return;
  if (a.type === "pick" && a.side === "us" && currentVessel) { vesselTypes[currentVessel] = a.ship; save("ivt_vessels", vesselTypes); }
  damageChanged(a.type !== "pick");
}

function toggleStats(side: Side) {
  statsHidden[side] = !statsHidden[side];
  save("ivt_stats_hidden", statsHidden);
  renderDamage();
}

const cardHandlers = { dispatch, toggleStats };
const cardUs = createCard($("card-us"), "us", cardHandlers);
const cardThem = createCard($("card-them"), "them", cardHandlers);
const compact = createCompact($("compact"), cardHandlers);

/** The enemy window docks on the opposite side of the game from this one. */
/** In Split, Reverse cards swaps which side of the game each window docks on. */
const splitSwapped = () => damageMode() === "split" && settings.cardsReversed;
const opposite = (side: "left" | "right") => (side === "left" ? "right" : "left");
/** Where this window docks: the Dock setting, swapped in Split when the cards are reversed. */
const mainDockSide = (): "off" | "left" | "right" =>
  settings.dock === "off" ? "off" : splitSwapped() ? opposite(settings.dock) : settings.dock;
/** The enemy window docks on the other side of the game from this one. */
const enemySide = (): "left" | "right" => {
  const main = mainDockSide();
  if (main !== "off") return opposite(main);
  return settings.cardsReversed && damageMode() === "split" ? "left" : "right";
};

/** Hands the damage state to the native side, which keeps it for the enemy window and passes it on. */
function broadcast() {
  if (settings.layout !== "split") return;
  const json = JSON.stringify({ damage, currentVessel, currentCrew, statsHidden, enemySide: enemySide(), pirate: client?.pirate ?? null });
  void invoke("set_damage_state", { json }).catch(() => {});
}

const battleInProgress = () => {
  const last = tracker.pillage.battles.at(-1);
  return !!last && (last.result === "ongoing" || last.result === "checking");
};

/** Opens or closes the enemy window to match the layout, the open tab and the battle. */
let enemyHelloTimer: ReturnType<typeof setTimeout> | null = null;

async function updateEnemyWindow() {
  const want = damageMode() === "split" && !enemyClosedByUser && (activeTab === "damage" || battleInProgress());
  if (want && !enemyOpen) {
    enemyOpen = true;
    // If the enemy window doesn't report in, don't leave a blank window: close it and use compact.
    if (enemyHelloTimer) clearTimeout(enemyHelloTimer);
    // 20 seconds: while you drag or resize a window, Windows pauses the app until you let go.
    enemyHelloTimer = setTimeout(() => {
      noteError("enemy window", "didn't start within 20 seconds");
      splitFailed = true;
      void invoke("close_enemy_window").catch(() => {});
      enemyOpen = false;
      renderDamage();
    }, 20_000);
    try { await invoke("open_enemy_window"); }
    catch (e) {
      noteError("enemy window", String(e));
      if (enemyHelloTimer) clearTimeout(enemyHelloTimer);
      enemyOpen = false;
      splitFailed = true;
      renderDamage();
    }
  } else if (!want && enemyOpen) {
    enemyOpen = false;
    await invoke("close_enemy_window").catch(() => {});
  }
}

function renderDamage() {
  const mode = damageMode();
  const tab = $("tab-damage");
  tab.classList.toggle("mode-wide", mode === "wide");
  tab.classList.toggle("mode-compact", mode === "compact");
  tab.classList.toggle("mode-split", mode === "split");
  $<HTMLDetailsElement>("more-tools").open = mode === "wide" ? true : $<HTMLDetailsElement>("more-tools").open;

  const ctx = { damage, currentVessel, currentCrew, statsHidden, shortStats: mode === "split" };
  if (mode === "compact") compact.render(ctx);
  else { cardUs.render(ctx); if (mode === "wide") cardThem.render(ctx); }

  $("wins").textContent = String(score.wins);
  $("losses").textContent = String(score.losses);
  const turnEl = $("turn-line");
  const showTurn = !!clientLogPath && clientState.inBattle;
  turnEl.hidden = !showTurn;
  turnEl.classList.toggle("nudge", showTurn && turnNudge);
  turnEl.textContent = !showTurn ? "" : turnNudge
    ? `Turn ${clientState.turn} done: add this turn's hits.`
    : clientState.turnRunning ? `Turn ${clientState.turn + 1} playing out…` : `Turn ${clientState.turn + 1}`;
  $("tab-damage").classList.toggle("turn-nudge", showTurn && turnNudge);
  $("post-btn").hidden = settings.postMode === "off";
  const note = $("layout-note");
  note.hidden = !(settings.layout === "split" && (splitNoRoom || splitFailed));
  note.textContent = splitFailed
    ? "The enemy window didn't start in time, so the compact layout is used for now. It tries again when you open the Damage tab or a battle starts. If it keeps happening, please send Copy diagnostics."
    : "There isn't room on the other side of the game for the enemy window, so the compact layout is used for now. It tries again at the next battle.";
  broadcast();
  void updateEnemyWindow();
}

function damageChanged(post = true) {
  save(keyed("ivt_damage"), damage);
  damageVersion++;
  if (post && turnNudge) { turnNudge = false; }
  renderDamage();
  if (!post || settings.postMode !== "auto" || damage.events.length === 0) return;
  // With the client log, posts happen once per battle turn (see onClientEvent), not on a timer.
  if (clientLogPath && clientState.inBattle) return;
  // Wait for a pause in clicking, and post at most every 30 seconds.
  if (postTimer) clearTimeout(postTimer);
  const wait = Math.max(5000, lastPostAt + 30_000 - Date.now());
  postTimer = setTimeout(() => void postDamage(false), wait);
}

async function postDamage(manual: boolean) {
  const status = $("post-status");
  // Automatic posts only when something changed since the last post, whatever triggered them
  // (turn end, timer, end of a puzzle), so the same line is never typed twice.
  if (!manual && damageVersion === lastPostedVersion) return;
  if (!manual && postTimer) { clearTimeout(postTimer); postTimer = null; }
  if (!manual && settings.holdInPuzzle && inPuzzle()) {
    // Hold it (once) and post when the puzzle ends. Never re-queue itself: it runs the real post.
    if (!held.some((h) => h.key === "damage-post")) {
      held.push({ label: "damage post", at: Date.now(), key: "damage-post", run: () => void postDamage(false) });
      renderStatus();
    }
    status.textContent = "Waiting until you finish your puzzle to post.";
    return;
  }
  if (!manual && (await isIdle())) { status.textContent = "Not posted: you've been away from the keyboard."; return; }
  try {
    const turn = clientLogPath && clientState.inBattle && clientState.turn ? `Turn ${clientState.turn} ` : "";
    await gameCommand({ kind: "vessel", text: `${turn}${damageMessage(damage)}` }, manual);
    lastPostAt = Date.now();
    lastPostedVersion = damageVersion;
    status.textContent = `Posted at ${new Date().toTimeString().slice(0, 8)}.`;
  } catch (e) {
    status.textContent = String(e) === "not_in_front" ? "Not posted: another program was in front of the game." : `Not posted: ${String(e)}`;
  }
}

/** Types several vessel chat lines one after another, a moment apart. */
async function postLines(lines: string[], manual: boolean): Promise<string> {
  if (!manual && (await isIdle())) return "Not posted: you've been away from the keyboard.";
  try {
    for (const [i, line] of lines.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1500));
      await gameCommand({ kind: "vessel", text: line }, manual && i === 0);
    }
    return `Posted at ${new Date().toTimeString().slice(0, 8)}.`;
  } catch (e) {
    if (String(e) !== "not_in_front") noteError("vessel post", String(e));
    return String(e) === "not_in_front" ? "Not posted: another program was in front of the game." : `Not posted: ${String(e)}`;
  }
}

async function postGreedyCount(battle: Battle | null, manual: boolean) {
  const lines = greedyCountLines(tracker.pillage, battle, rules.battles);
  if (lines.length === 0) { $("greedy-post-status").textContent = "No greedies to post yet."; return; }
  $("greedy-post-status").textContent = await postLines(lines, manual);
}

/** A new battle: keep our ship, take the enemy's type from the log line, clear the damage. */
function startBattleDamage(shipType: string, enemy: string) {
  damage = newDamage({ ourShip: damage.ourShip, enemyShip: shipFromLogType(shipType)?.id ?? damage.enemyShip, enemyName: enemy });
  enemyClosedByUser = false; // a new battle brings the enemy window back
  splitNoRoom = false; // and tries Split again
  splitFailed = false;
  damageChanged(false);
}

function setAboard(next: Aboard) {
  if (next.vessel === aboard.vessel && next.crew === aboard.crew) return;
  aboard = next;
  currentVessel = next.vessel;
  currentCrew = next.crew;
  const known = currentVessel ? vesselTypes[currentVessel] : undefined;
  if (known && known !== damage.ourShip) { damage.ourShip = known; damageChanged(false); }
  else renderDamage();
}

/** Counts a battle's result once, when the log settles it, and posts the greedy count if wanted. */
function battleEnded(battle: Battle) {
  countResult(battle.result);
  void updateEnemyWindow();
  // Swordfights and rumbles both log "A melee breaks out", and both can have greedies.
  const fought = battle.melee || Object.keys(battle.greedies).length > 0;
  if (settings.greedyPost && !catchingUp && fought && (battle.result === "won" || battle.result === "lost")) {
    setTimeout(() => {
      if (whenFree("greedy count", () => void postGreedyCount(battle, false))) $("greedy-post-status").textContent = "Waiting until you finish your puzzle to post.";
    }, 3000); // after the booty lines settle
  }
}

/** Set when a win or loss is counted, so the log position is saved right after. */
let countedSinceSave = false;

function countResult(result: string) {
  countedSinceSave = result === "won" || result === "lost" || result === "sunk" || countedSinceSave;
  if (result === "won") score.wins++;
  else if (result === "lost" || result === "sunk") score.losses++;
  else return;
  save("ivt_score", score);
  renderDamage();
}

// ---------- Client window and docking ----------

/** Game windows open right now. */
let openClients: { pirate: string; ocean: string }[] = [];
/** The log isn't read until the game windows have been checked once, so lines go to the right pirate. */
let clientChecked = false;
/** Whether the followed pirate's game window is open. */
let clientOpen = false;
const sameClient = (a: { pirate: string; ocean: string } | null, b: { pirate: string; ocean: string } | null) =>
  !!a && !!b && a.pirate === b.pirate && a.ocean === b.ocean;
const keyOf = (c: { pirate: string; ocean: string }) => `${c.pirate}@${c.ocean}`.toLowerCase();

/**
 * Keeps following the same pirate even when another game window is brought to the front. Only
 * switches when that pirate's window is gone and another is open, or when you pick one in Settings.
 */
async function detectClient() {
  try {
    const titles = await invoke<string[]>("find_client_windows");
    openClients = titles.map(parseClientTitle).filter((c): c is { pirate: string; ocean: string } => c !== null);
    let next = client;
    if (!client || !openClients.some((c) => sameClient(c, client))) {
      const wanted = localStorage.getItem("ivt_follow");
      next = openClients.find((c) => keyOf(c) === wanted) ?? openClients[0] ?? client; // keep the last pirate if no game is open
    }
    clientOpen = !!next && openClients.some((c) => sameClient(c, next));
    if (!sameClient(next, client) && next) await followClient(next);
    clientChecked = true;
    renderFollowing();
    renderStatus();
  } catch {
    // Not fatal: the ocean can be picked by hand.
  }
}

/** Switches to following another pirate: their own log, pillage and damage counter. */
async function followClient(next: { pirate: string; ocean: string }) {
  rememberOffset(true);
  savePillage();
  save(keyed("ivt_damage"), damage);
  client = next;
  localStorage.setItem("ivt_follow", keyOf(next));
  loadProfile();
  for (const k of Object.keys(payStatus)) delete payStatus[k];
  if (!settings.logPath) {
    // A pirate we haven't seen: look for their log beside the last one used.
    const near = localStorage.getItem("ivt_log_path");
    const guess = near ? await invoke<string | null>("find_chat_log", { near, pirate: next.pirate, ocean: next.ocean }).catch(() => null) : null;
    if (guess) settings.logPath = guess;
  }
  logError = null;
  restartLog(); // carry on from where this pirate's log was last read
  resetClientLog();
  aboard = NOT_ABOARD; currentVessel = null; currentCrew = null;
  renderStatus();
  renderPillage();
  renderDamage();
  renderCrew();
}

function renderFollowing() {
  const row = $("follow-row");
  row.hidden = openClients.length < 2 && sameClient(openClients[0] ?? null, client);
  const select = $<HTMLSelectElement>("follow");
  const options = [...openClients];
  if (client && !options.some((c) => sameClient(c, client))) options.unshift(client);
  const want = options.map((c) => `${keyOf(c)}|${c.pirate} on ${c.ocean}${sameClient(c, client) && !clientOpen ? " (game closed)" : ""}`).join(",");
  if (select.dataset.options !== want) {
    select.dataset.options = want;
    select.replaceChildren(...options.map((c) => new Option(`${c.pirate} on ${c.ocean}${sameClient(c, client) && !clientOpen ? " (game closed)" : ""}`, keyOf(c))));
  }
  if (client) select.value = keyOf(client);
}

let docking = false;
async function dock() {
  const side = mainDockSide();
  if (side === "off" || docking) return;
  docking = true;
  try { await invoke("dock_to_client", { side, pirate: client?.pirate ?? null }); } catch { /* try again next time */ } finally { docking = false; }
}

// ---------- Chat log ----------

/** Where each log file was last read up to, so the app can catch up instead of skipping lines. */
const logOffsets: Record<string, number> = load("ivt_log_offsets", {});
/** Catch up at most this much missed log; beyond that, start from the end (it would be very old). */
const MAX_CATCH_UP = 2 * 1024 * 1024;
let needsResume = true;
let lastOffsetSave = 0;

function rememberOffset(force = false) {
  const path = settings.logPath;
  if (!path || logOffset === null) return;
  logOffsets[path] = logOffset;
  if (force || Date.now() - lastOffsetSave > 10_000) { save("ivt_log_offsets", logOffsets); lastOffsetSave = Date.now(); }
}
window.addEventListener("beforeunload", () => rememberOffset(true));

/**
 * Changes whenever the log being read changes (another pirate, or another file chosen). A read that
 * started before the change is thrown away, so one log's position is never used on another log
 * (that replayed old lines as new ones in 0.9.4).
 */
let logGeneration = 0;
const restartLog = () => { logGeneration++; logOffset = null; needsResume = true; };

let reading = false;
async function readLog() {
  const path = settings.logPath;
  if (!path || reading || !clientChecked) return;
  reading = true;
  const gen = logGeneration;
  const stale = () => gen !== logGeneration || settings.logPath !== path;
  try {
    if (needsResume) {
      needsResume = false;
      // Where are we now? Check the log's end for the vessel and any battle still going.
      const tail = splitLines(await invoke<string>("read_log_tail", { path, maxBytes: 512 * 1024 }).catch(() => ""));
      if (stale()) return;
      setAboard(aboardFromLines(tail));
      crew = crewFromLines(tail);
      save(keyed("ivt_crew"), crew);
      renderCrew();
      const enemy = enemyFromLines(tail);
      if (damage.enemyName !== enemy) { damage.enemyName = enemy; damageChanged(false); }
      // Then carry on from where this log was last read, if that isn't too far back.
      const saved = logOffsets[path];
      logOffset = saved ?? null;
      catchingUp = saved !== undefined;
    }
    const startedAt = logOffset;
    const chunk = await invoke<{ text: string; offset: number; size: number }>("read_log", { path, offset: logOffset });
    if (stale()) return; // switched logs while reading: this chunk belongs to the old one
    if (catchingUp && startedAt !== null && chunk.size - startedAt > MAX_CATCH_UP) {
      logOffset = null; // too far behind: skip to the end
      catchingUp = false;
      return;
    }
    logOffset = chunk.offset;
    if (logError) { logError = null; renderStatus(); }
    if (!chunk.text) return;
    if (lastLineReadAt === null) { lastLineReadAt = Date.now(); renderStatus(); } else lastLineReadAt = Date.now();
    let pillageChanged = false;
    let crewChanged = false;
    for (const line of splitLines(chunk.text)) {
      const event = parseLine(line);
      const before = tracker.pillage;
      const last = before.battles.at(-1);
      const lastResult = last?.result;
      if (tracker.line(event)) pillageChanged = true;
      if (last && last.result !== lastResult) battleEnded(last);
      if (tracker.pillage !== before) { paid = {}; for (const k of Object.keys(payStatus)) delete payStatus[k]; } // a new pillage began
      if (!event) continue;
      switch (event.kind) {
        case "applied":
        case "boarded": {
          const alert = alertMaker.check(event, blocklist, currentOcean(), client?.pirate ?? null);
          if (alert) raise(alert);
          break;
        }
        case "planked":
          confirmPlank(event.pirate, event.by);
          alertMaker.forget(event.pirate);
          pillageChanged = true;
          break;
        case "left":
          alertMaker.forget(event.pirate);
          break;
        case "battleStart":
          startBattleDamage(event.shipType, event.enemy);
          break;
        case "session":
        case "ferry":
          // Logged in again, or took a ferry: no battle in progress.
          if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
          break;
        case "bootyDivided":
          if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
          break;
        case "paid":
        case "payFailed":
          onPaymentEvent(event);
          break;
      }
      // Boarding, jobbing, ferries, log-ins, and our ship's name from the first grapple.
      setAboard(nextAboard(aboard, event, damage.enemyName));
      const nc = nextCrew(crew, event);
      if (nc !== crew) { crew = nc; crewChanged = true; }
    }
    if (chunk.offset >= chunk.size) catchingUp = false; // caught up
    // Save where we got to. Straight away if a battle, greedy or result was recorded, so a restart
    // (e.g. to install an update) can never read those lines again and count them twice.
    rememberOffset(pillageChanged || countedSinceSave);
    countedSinceSave = false;
    if (pillageChanged) { savePillage(); renderPillage(); renderDamage(); }
    if (crewChanged || pillageChanged) { save(keyed("ivt_crew"), crew); renderCrew(); }
  } catch (e) {
    const message = typeof e === "string" ? e : "Can't read the chat log";
    if (logError !== message) { logError = message; noteError("chat log", message); renderStatus(); }
  } finally {
    reading = false;
  }
}

async function chooseLog() {
  const picked = await open({ multiple: false, directory: false, title: "Choose your Puzzle Pirates chat log" });
  if (typeof picked !== "string") return;
  rememberOffset(true);
  settings.logPath = picked;
  restartLog();
  logError = null;
  renderStatus();
}

// ---------- Game client log (yohoho_*.log) ----------
// Battle turns, the puzzle you're in, and boarding/leaving a ship. Optional: everything works
// without it, just less precisely.

let clientLogPath: string | null = null;
let clientLogOffset: number | null = null;
let clientState: ClientState = emptyClientState();
let clientLogChecking = false;
let lastClientLogSearch = 0;
let clientLogGen = 0;
const linkedPirate = () => client?.pirate ?? null;

/** Finds the followed pirate's client log: one whose duty puzzles name them, or the only one in use. */
async function findClientLog() {
  if (clientLogChecking || Date.now() - lastClientLogSearch < 15_000) return;
  clientLogChecking = true;
  lastClientLogSearch = Date.now();
  const gen = clientLogGen;
  try {
    const files = await invoke<{ path: string; modified_ms: number; size: number }[]>("find_client_logs");
    const recent = files.filter((f) => Date.now() - f.modified_ms < 15 * 60_000);
    let pick: string | null = null;
    for (const f of recent) {
      const tail = splitLines(await invoke<string>("read_log_tail", { path: f.path, maxBytes: 2 * 1024 * 1024 }).catch(() => ""));
      if (linkedPirate() && ownerFromLines(tail) === linkedPirate()) { pick = f.path; break; }
    }
    // Only one game open and one log in use: it must be this one.
    if (!pick && recent.length === 1 && openClients.length <= 1) pick = recent[0].path;
    if (gen !== clientLogGen || !pick) return;
    // Read the last stretch of the file from a known position and carry on from exactly where
    // that read ended, so no line written meanwhile is skipped.
    const { size } = await invoke<{ size: number }>("read_log", { path: pick, offset: null });
    const chunk = await invoke<{ text: string; offset: number }>("read_log", { path: pick, offset: Math.max(0, size - 512 * 1024) });
    if (gen !== clientLogGen) return;
    clientLogPath = pick;
    clientState = clientStateFromLines(splitLines(chunk.text));
    clientLogOffset = chunk.offset;
    renderStatus();
    renderDamage();
  } catch (e) {
    noteError("client log", String(e));
  } finally {
    clientLogChecking = false;
  }
}

/** Forget the client log (another pirate followed): it's looked for again. */
function resetClientLog() {
  clientLogGen++;
  clientLogPath = null;
  clientLogOffset = null;
  clientState = emptyClientState();
  lastClientLogSearch = 0;
  releaseHeld("pirate changed");
}

let readingClientLog = false;
async function readClientLog() {
  if (!clientLogPath) { void findClientLog(); return; }
  if (readingClientLog) return;
  readingClientLog = true;
  const path = clientLogPath;
  const gen = clientLogGen;
  try {
    const chunk = await invoke<{ text: string; offset: number; size: number }>("read_log", { path, offset: clientLogOffset });
    if (gen !== clientLogGen) return;
    clientLogOffset = chunk.offset;
    for (const line of splitLines(chunk.text)) {
      const e = parseClientLine(line);
      if (!e) continue;
      const before = clientState;
      clientState = nextClientState(clientState, e);
      onClientEvent(e, before);
    }
  } catch {
    // The game was closed (a new file is made next time): look for it again.
    clientLogPath = null;
  } finally {
    readingClientLog = false;
  }
}

function onClientEvent(e: ClientEvent, before: ClientState) {
  switch (e.kind) {
    case "skirmishStart":
    case "turnStart":
      turnNudge = false;
      renderDamage();
      break;
    case "turnEnd":
      // A turn just resolved: nudge to enter its hits, and post the damage once per turn.
      turnNudge = true;
      if (turnNudgeTimer) clearTimeout(turnNudgeTimer);
      turnNudgeTimer = setTimeout(() => { turnNudge = false; renderDamage(); }, 15_000);
      renderDamage();
      if (settings.postMode === "auto" && damage.events.length && damageVersion !== lastPostedVersion) {
        setTimeout(() => void postDamage(false), 1500);
      }
      break;
    case "skirmishEnd":
      turnNudge = false;
      renderDamage();
      break;
    case "puzzleStart":
      renderStatus();
      break;
    case "puzzleEnd":
      if (before.puzzle) releaseHeld("puzzle finished");
      renderStatus();
      break;
    case "vesselChange":
      if (e.to < 0) {
        // You left the ship (the chat log never says so).
        setAboard(NOT_ABOARD);
        if (aboardNow(crew).length || gone(crew).length) { crew = emptyCrew(); save(keyed("ivt_crew"), crew); renderCrew(); }
        if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
      }
      releaseHeld("ship changed");
      break;
  }
}

// ---------- Holding automatic actions while you're in a puzzle ----------

type Held = { label: string; at: number; run: () => void; key?: string };
const held: Held[] = [];
const HOLD_LIMIT_MS = 30 * 60_000;
const inPuzzle = () => !!clientLogPath && !!clientState.puzzle;

/** Runs an automatic action now, or holds it until you're out of your puzzle. Returns true if held. */
function whenFree(label: string, run: () => void, key?: string): boolean {
  if (!settings.holdInPuzzle || !inPuzzle()) { run(); return false; }
  held.push({ label, at: Date.now(), run, key });
  renderStatus();
  return true;
}

function releaseHeld(_why: string) {
  if (inPuzzle() && _why === "puzzle finished") return; // a new puzzle already started
  const ready = held.splice(0);
  for (const h of ready) if (Date.now() - h.at < HOLD_LIMIT_MS) h.run();
  renderStatus();
}
setInterval(() => {
  // Safety: never hold for longer than the limit, in case a puzzle's end is ever missed.
  if (held.length && Date.now() - held[0].at > HOLD_LIMIT_MS) { clientState = { ...clientState, puzzle: null }; releaseHeld("time limit"); }
}, 30_000);

// ---------- Blocklist ----------

async function syncBlocklist() {
  const token = getToken();
  if (!token) return;
  try {
    const res = await invoke<{ status: number; etag: string | null; refreshed_token: string | null; body: string | null }>(
      "fetch_blocklist", { url: `${WORKER_URL}/api/blocklist`, token, etag: listEtag },
    );
    if (res.refreshed_token) setToken(res.refreshed_token);

    if (res.status === 401 || res.status === 403) {
      clearToken();
      listEtag = null; blocklist = new Blocklist(); listLoadedAt = null; listError = null; viewerName = null;
      $("signin-text").textContent = res.status === 403
        ? "This Discord account can no longer see the blocklist channel. Ask an officer, or sign in with another account."
        : "Your sign-in expired. Sign in again to keep the blocklist up to date.";
      return;
    }
    if (res.status === 304) { listLoadedAt = Date.now(); listError = null; return; }
    if (res.status !== 200 || !res.body) throw new Error(`server answered ${res.status}`);
    const data = JSON.parse(res.body) as { viewer: string; entries: BlockEntry[] };
    blocklist = new Blocklist(data.entries);
    renderCrew();
    renderAlerts();
    viewerName = data.viewer;
    listEtag = res.etag;
    listLoadedAt = Date.now();
    listError = null;
  } catch (e) {
    noteError("blocklist", String(e));
    listError = listLoadedAt ? "Offline, using the last copy of the blocklist." : "Can't reach the server.";
  } finally {
    renderStatus();
  }
}

// ---------- Wiring ----------

for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  btn.addEventListener("click", () => showTab(btn.dataset.tab!));
}

$("signin-btn").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("signin-btn");
  btn.disabled = true;
  btn.textContent = "Waiting for Discord…";
  try {
    const result = await signIn();
    if (result.ok) { listEtag = null; await syncBlocklist(); }
    else {
      $("signin-text").textContent = {
        no_access: "That Discord account can't see the blocklist channel. Ask an officer for access, or use another account.",
        login_failed: "Sign-in didn't finish. Try again.",
        timeout: "Sign-in took too long. Try again.",
      }[result.error];
    }
  } catch {
    $("signin-text").textContent = "Couldn't open the browser for sign-in. Try again.";
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign in with Discord";
    renderStatus();
  }
});

$("signout-btn").addEventListener("click", () => {
  clearToken();
  blocklist = new Blocklist(); listEtag = null; listLoadedAt = null; viewerName = null;
  $("signin-text").textContent = "Sign in with the Discord account that can see the blocklist channel.";
  renderStatus();
  showTab("warnings");
});

$("log-btn").addEventListener("click", () => void chooseLog());
$<HTMLSelectElement>("ocean-select").addEventListener("change", (e) => { settings.manualOcean = (e.target as HTMLSelectElement).value; renderStatus(); });

const dockSelect = $<HTMLSelectElement>("dock");
dockSelect.value = settings.dock;
dockSelect.addEventListener("change", () => { settings.dock = dockSelect.value as typeof settings.dock; void dock(); });

const plankBox = $<HTMLInputElement>("autoplank");
const renderPlankToggle = () => { $("autoplank-label").textContent = plankBox.checked ? "On" : "Off"; };
plankBox.checked = settings.autoPlank;
renderPlankToggle();
plankBox.addEventListener("change", () => { settings.autoPlank = plankBox.checked; renderPlankToggle(); });

const holdBox = $<HTMLInputElement>("hold-puzzle");
holdBox.checked = settings.holdInPuzzle;
holdBox.addEventListener("change", () => { settings.holdInPuzzle = holdBox.checked; if (!holdBox.checked) releaseHeld("setting off"); });

const soundBox = $<HTMLInputElement>("sound");
soundBox.checked = settings.sound;
soundBox.addEventListener("change", () => { settings.sound = soundBox.checked; });

$("test-btn").addEventListener("click", () => {
  raise({ id: 0, kind: "boarded", pirate: "Testpirate", ocean: currentOcean() ?? "Emerald", reason: "This is a test warning.",
    addedBy: "nobody", time: new Date().toTimeString().slice(0, 8), at: Date.now() });
});

// Pillage
bindRules();
const greedyPostSelect = $<HTMLSelectElement>("greedy-post");
greedyPostSelect.value = settings.greedyPost ? "auto" : "off";
greedyPostSelect.addEventListener("change", () => { settings.greedyPost = greedyPostSelect.value === "auto"; });
$("greedy-post-btn").addEventListener("click", () => {
  const last = [...tracker.pillage.battles].reverse().find((b) => b.melee || Object.keys(b.greedies).length > 0) ?? null;
  void postGreedyCount(last, true);
});
$("pay-btn").addEventListener("click", () => { $("pay-confirm").hidden = false; });
$("pay-cancel").addEventListener("click", () => { $("pay-confirm").hidden = true; });
$("pay-go").addEventListener("click", () => { $("pay-confirm").hidden = true; void payAll(); });
$("stop-btn").addEventListener("click", () => { stopPaying = true; awaitingPay?.resolve(false, "Stopped"); });
$("new-pillage-btn").addEventListener("click", async () => {
  const unpaid = computePayouts(tracker.pillage, rules, client?.pirate ?? null).some((r) => r.pay > 0 && paid[r.pirate] === undefined);
  if (unpaid && !(await confirm("Some greedies haven't been paid yet. Start a new pillage anyway?", { title: "Start a new pillage", kind: "warning" }))) return;
  tracker.reset(); paid = {}; for (const k of Object.keys(payStatus)) delete payStatus[k];
  savePillage(); renderPillage();
  $("pay-status").textContent = "";
});

// Damage
const applyCardOrder = () => $("cards2").classList.toggle("reversed", settings.cardsReversed);
applyCardOrder();
$("reverse-btn").addEventListener("click", () => {
  settings.cardsReversed = !settings.cardsReversed;
  applyCardOrder();
  broadcast(); // in Split, tells the enemy window its new side
  void dock();
});

// Wins and losses: counted from the log, and corrected by hand with − and +.
for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-score]")) {
  btn.addEventListener("click", () => {
    const key = btn.dataset.score as "wins" | "losses";
    score[key] = Math.max(0, score[key] + Number(btn.dataset.delta));
    save("ivt_score", score);
    renderDamage();
  });
}
window.addEventListener("resize", () => { if (settings.layout === "auto") renderDamage(); });

// Clicks from the enemy window (Split layout), passed on by the native side.
void listen<string>("damage-action-json", (e) => {
  let msg: DamageAction | { type: "hello" } | { type: "toggleStats"; side: Side } | { type: "noRoom" };
  try { msg = JSON.parse(e.payload); } catch { return; }
  if (msg.type === "noRoom") { splitNoRoom = true; renderDamage(); return; }
  if (msg.type === "hello") {
    if (enemyHelloTimer) { clearTimeout(enemyHelloTimer); enemyHelloTimer = null; }
    broadcast();
  } else if (msg.type === "toggleStats") toggleStats(msg.side);
  else dispatch(msg);
});
void listen("enemy-closed", () => {
  if (enemyOpen) enemyClosedByUser = true; // closed with its ✕, not by the app
  enemyOpen = false;
});

const layoutSelect = $<HTMLSelectElement>("layout");
layoutSelect.value = settings.layout;
layoutSelect.addEventListener("change", () => {
  settings.layout = layoutSelect.value as Layout;
  splitNoRoom = false;
  splitFailed = false;
  enemyClosedByUser = false;
  renderDamage();
});
$("reset-btn").addEventListener("click", () => { damage = newDamage(damage); damageChanged(false); });
$("reset-score-btn").addEventListener("click", () => { score = { wins: 0, losses: 0 }; save("ivt_score", score); renderDamage(); });
$("copy-btn").addEventListener("click", async () => {
  const text = `${damageMessage(damage)}. Wins ${score.wins}, losses ${score.losses}.`;
  try { await navigator.clipboard.writeText(text); $("post-status").textContent = "Score copied."; }
  catch { $("post-status").textContent = text; }
});
const postSelect = $<HTMLSelectElement>("post-mode");
postSelect.value = settings.postMode;
postSelect.addEventListener("change", () => { settings.postMode = postSelect.value as typeof settings.postMode; renderDamage(); });
$("post-btn").addEventListener("click", () => void postDamage(true));

// Blocklist form
$("add-block-btn").addEventListener("click", () => openBlockForm({ mode: "add" }));
$("bf-cancel").addEventListener("click", closeBlockForm);
$("bf-save").addEventListener("click", () => void saveBlockForm());
for (const id of ["bf-pirate", "bf-reason", "bf-days"]) {
  $(id).addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") void saveBlockForm(); });
}

// Pillage summary, checklist, diagnostics
$("summary-copy").addEventListener("click", async () => {
  const text = summaryLines(summarize(tracker.pillage, paid)).join(" ");
  try { await navigator.clipboard.writeText(text); $("summary-status").textContent = "Copied."; }
  catch { $("summary-status").textContent = text; }
});
$("summary-post").addEventListener("click", async () => {
  $("summary-status").textContent = await postLines(summaryLines(summarize(tracker.pillage, paid)), true);
});
$("checklist-hide").addEventListener("click", () => { localStorage.setItem("ivt_checklist_hidden", "1"); renderStatus(); });

$<HTMLSelectElement>("follow").addEventListener("change", (e) => {
  const key = (e.target as HTMLSelectElement).value;
  const next = openClients.find((c) => keyOf(c) === key);
  if (next && !sameClient(next, client)) void followClient(next).then(() => { clientOpen = true; renderFollowing(); renderStatus(); });
});

$("diag-btn").addEventListener("click", async () => {
  const ago = (t: number | null) => (t === null ? "never" : `${Math.round((Date.now() - t) / 1000)} s ago`);
  const lines = [
    `IC's Voyage Tools ${await getVersion().catch(() => "?")}`,
    `System: ${navigator.userAgent.match(/Windows NT [\d.]+/)?.[0] ?? navigator.platform}`,
    `Window: ${window.innerWidth}x${window.innerHeight}, layout ${settings.layout} (showing ${damageMode()}), dock ${settings.dock}${splitSwapped() ? " (swapped)" : ""}, enemy window ${enemyOpen ? "open" : "closed"}${splitNoRoom ? " (no room)" : ""}${splitFailed ? " (failed to start)" : ""}`,
    `Game windows open: ${openClients.length}; following: ${client ? `${client.ocean} pirate${clientOpen ? "" : " (window closed)"}` : "none"}`,
    `Aboard: ${currentVessel ? "named vessel" : currentCrew ? "jobbing, name not known yet" : "no"}; catching up: ${catchingUp ? "yes" : "no"}`,
    `Chat log: ${settings.logPath ? "chosen" : "not chosen"}, last new line ${ago(lastLineReadAt)}${logError ? `, error: ${logError}` : ""}`,
    `Signed in: ${getToken() ? "yes" : "no"}; blocklist: ${listLoadedAt ? `${blocklist.size} entries, updated ${ago(listLoadedAt)}` : "not loaded"}${listError ? `, ${listError}` : ""}`,
    `Auto-plank ${settings.autoPlank ? "on" : "off"}, damage posts ${settings.postMode}, greedy posts ${settings.greedyPost ? "on" : "off"}, shortcuts ${settings.shortcutsOn ? "on" : "off"}, sound ${settings.sound ? "on" : "off"}`,
    `Pillage: ${tracker.pillage.battles.length} battles${tracker.pillage.ended ? ", ended" : ""}`,
    `Game client log: ${clientLogPath ? `linked; ${clientState.inBattle ? `battle turn ${clientState.turn}` : "no battle"}; ${clientState.puzzle ? `in ${clientState.puzzle} puzzle` : "no puzzle"}; ${held.length} held` : "not linked"}`,
    ...(lastUpdateError ? [`Last update check error: ${lastUpdateError}`] : []),
    `Recent errors:${recentErrors.length ? "" : " none"}`,
    ...recentErrors.map((e) => `  ${e}`),
  ];
  try { await navigator.clipboard.writeText(lines.join("\n")); $("diag-status").textContent = "Copied. Paste it into your bug report."; }
  catch { $("diag-status").textContent = lines.join(" | "); }
});

// ---------- Keyboard shortcuts ----------

let shortcutMap: Record<string, string> = load("ivt_shortcuts", defaultShortcutMap());
const shortcutErrors: Record<string, string> = {};
let recording: string | null = null;

async function registerShortcuts() {
  await unregisterAll().catch(() => {});
  for (const k of Object.keys(shortcutErrors)) delete shortcutErrors[k];
  if (!settings.shortcutsOn || recording) { renderShortcuts(); return; }
  const dupes = duplicates(shortcutMap);
  for (const def of SHORTCUTS) {
    const keys = shortcutMap[def.id];
    if (!keys) continue;
    if (dupes.has(def.id)) { shortcutErrors[def.id] = "Used twice"; continue; }
    try {
      await register(keys, (event) => {
        if (event.state !== "Pressed") return;
        dispatch(structuredClone(def.action));
        if (settings.sound) playTick();
      });
    } catch {
      shortcutErrors[def.id] = "Taken by another program";
    }
  }
  renderShortcuts();
}

function renderShortcuts() {
  $<HTMLInputElement>("shortcuts-on").checked = settings.shortcutsOn;
  $("shortcut-list").hidden = !settings.shortcutsOn;
  $("shortcut-rows").replaceChildren(...SHORTCUTS.map((def) => {
    const keys = shortcutMap[def.id];
    const btn = el("button", { className: `key-btn${recording === def.id ? " recording" : ""}`,
      textContent: recording === def.id ? "Press the keys… (Esc cancels)" : keys ? prettyKeys(keys) : "Not set" });
    btn.addEventListener("click", () => startRecording(def.id));
    const clear = el("button", { className: "link small", textContent: "Clear" });
    clear.addEventListener("click", () => { shortcutMap[def.id] = ""; save("ivt_shortcuts", shortcutMap); void registerShortcuts(); });
    return el("div", { className: "sc-row" },
      el("span", { className: "sc-label", textContent: def.label }),
      el("span", { className: "sc-keys" }, btn, keys ? clear : ""),
      ...(shortcutErrors[def.id] ? [el("span", { className: "sc-error warn", textContent: shortcutErrors[def.id] })] : []));
  }));
}

function startRecording(id: string) {
  recording = id;
  $("shortcut-msg").textContent = "";
  void unregisterAll().catch(() => {}); // so the keys reach this window while recording
  renderShortcuts();
}

document.addEventListener("keydown", (e) => {
  if (!recording) return;
  e.preventDefault();
  if (e.key === "Escape") { recording = null; void registerShortcuts(); return; }
  const r = fromKeyEvent(e);
  if (!r.ok) { if (r.reason) $("shortcut-msg").textContent = r.reason; return; }
  shortcutMap[recording] = r.keys;
  save("ivt_shortcuts", shortcutMap);
  recording = null;
  $("shortcut-msg").textContent = "";
  void registerShortcuts();
}, true);

$<HTMLInputElement>("shortcuts-on").addEventListener("change", (e) => {
  settings.shortcutsOn = (e.target as HTMLInputElement).checked;
  void registerShortcuts();
});
$("shortcuts-reset").addEventListener("click", () => {
  shortcutMap = defaultShortcutMap();
  save("ivt_shortcuts", shortcutMap);
  void registerShortcuts();
});

renderStatus();
renderAlerts();
renderCrew();
renderPillage();
renderDamage();
void detectClient();
void syncBlocklist();
setInterval(() => void readLog(), 1000);
setInterval(() => void readClientLog(), 1000);
setInterval(() => void detectClient(), 3000);
setInterval(() => void dock(), 400);
setInterval(() => void syncBlocklist(), 60_000);
setInterval(renderStatus, 30_000);
setInterval(checkUnconfirmedPlanks, 3000);
void registerShortcuts();
void setupUpdates();
