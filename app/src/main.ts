import "@fontsource/bree-serif/latin-400.css"; // the 2.0 look's heading font, bundled with the app
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { clearToken, getToken, setToken, signIn } from "./auth";
import { setupSoon } from "./soon";
import { WORKER_URL } from "./config";
import { applyAction, damageMessage, newDamage, type DamageAction, type DamageState, type PostStyle, type Side } from "./damage";
import { createCard, createCompact } from "./card";
import { atlantisFacts, bugleLine, krakenFacts, pillageFacts, type BugleChannel } from "./bugle";
import { placeBugle, setupBugle } from "./bugletab";
import type { Booty } from "./run-edits";
import { THANKS_LINE, thanksAfterDivision } from "./thanks";
import { POST_CHECK_MS, chatShows } from "./postcheck";
import { SHORTCUTS, defaultShortcutMap, duplicates, fromKeyEvent, prettyKeys } from "./shortcuts";
import { register, unregisterAll } from "@tauri-apps/plugin-global-shortcut";
import { listen } from "@tauri-apps/api/event";
import { ListReader, readShipList } from "./ship-list";
import { shipFromLogType, shipById } from "./ships";
import { NOT_ABOARD, aboardFromLines, enemyFromLines, nextAboard, parseClientTitle, parseLine, type Aboard, type LogEvent, type WarningEvent, type ChatChannel } from "./logparse";
import { AlertMaker, Blocklist, alertExpired, splitLines, type Alert, type BlockEntry, type PlankState } from "./matcher";
import { setupLive } from "./live";
import { stillOwed } from "./live-lock";
import { DEFAULT_RULES, PAY_LIMITS, PillageTracker, limitsFor, overLimits, parseRules, withinLimits, battleGreedies, computePayouts, countGreedies, currentBattle, fixScore, greedyBattleLines, greedyTotalLines, owedOf, pillageScore, summarize, summaryLines, type Battle, type PayRules, type Pillage } from "./pillage";
import { onWarning, playDock, playTick, playWarning } from "./sound";
import { barneyReact } from "./barney-react";
import { barneyBattle, barneyDock, barneyWaiting, barneyPaid, barneyDozeIn } from "./barney-moments";
import { startSantaHat } from "./santa-hat";
import { setupTabOrder } from "./taborder";
import { setupKraken } from "./krakentab";
import { setupSink } from "./sinktab";
import { FILE_REASON, setupListPanel, type SavedEntry } from "./listpanel";
import { lairName } from "./kraken";
import { lastTimeAt, presenceFor, presenceLevel, type PresenceLevel } from "./presence";

import { setupTrophies } from "./trophytab";
import { $, el, load, save } from "./util";
import { COFFEE_KEY, COFFEE_URL, coffeeDue, coffeeLater, coffeeNote, coffeeState, coffeeThanks } from "./coffee";
import { DISCORD_INVITE, help } from "./links";
import { startWaiting } from "./waiting";
import { FIRST_LOOK_BYTES, candidates, dayText, firstLook, logDayText, type Candidate, type FirstLook, type FoundLog } from "./firstlook";
import { setupPractice } from "./practice";
import { DEFAULT_MY_LIST, MY_LIST, cleanPirate, combine, editableLists, has, upsert, without, type JoinedList, type ListEntry, type MyList, DAY_MS, MAX_DAYS, ended, untilText, withoutEnded } from "./lists";
import { describeHandoff, makeHandoffCode, mergePaid, readHandoffCode, type Handoff } from "./handoff";
import { CHANNEL_LABELS, DEFAULT_FORWARD, IDLE_SECONDS, LOGOFF_WARN_SECONDS, forwardLine, forwardingOn, migrateForward, parseWords, picksSomethingNew, takeBatch, type ForwardSettings } from "./forward";
import { openUrl } from "@tauri-apps/plugin-opener";
import { exit } from "@tauri-apps/plugin-process";
import { lastUpdateError, setupUpdates } from "./updates";
import { aboardNow, addEarly, applicantsNow, crewFromLines, crewSnapshot, emptyCrew, gone, keepEarly, mergeCrew, nextCrew, type Crew, type CrewSnapshot } from "./crew";
import { BREAK_MS, GUNNER_DEFAULTS, GUNNER_LIMITS, REPORT_MS, fixedPayout, huntPaid, huntReportLines, payCommand, gunnerAmount, gunnerLimits, type GunnerPayMode, huntPart, huntView, lineTime, mmss, parseCounter, peteAtSegmentEnd, peteEnd, peteStart, snapToEnd, startedNow, syncBreak, syncSegment, tick, type HuntClock } from "./hunt";
import { historyTable, topText, weekStats, type HistoryEntry } from "./history";
import { DUTY_SKILLS, parseSkills, type DutySkill, type SkillRating } from "./skills";
import { RunBook, pastTime, type RunNotes } from "./run-details";
import { clearRuns, historyChanged, putRun, removeRun, runsOf } from "./run-db";
import { SHOPPES, onlyThisEdition } from "./edition";
import { setupBusinessTab } from "./biztab";
import { BUSINESS_SIDE, PUZZLE_NOW } from "./biz-db";
import { setupPages } from "./pagetab";
import { setupBadges } from "./badge-card";
import { setupPhone } from "./phonetab";
import { setupSharing } from "./biz-share-sync";
import { setupNew } from "./newtab";
import { setupExtras } from "./run-extras";
import { clientStateFromLines, emptyClientState, isPreviousLog, nextClientState, ownerFromLines, parseClientLine, type ClientEvent, type ClientState } from "./clientlog";
import { getVersion } from "@tauri-apps/api/app";
import { cardGroup, dmLine, dueGroups, hasBlockades, headline, isLive, JOBBING_LEAD_MS, localClock, nextCheckIn, parseBlockades, rememberStarts, shortStatus, winnerOf, type Blockade } from "./blockades";
import { BARNEY_WAR_CANNON } from "./barney-faces";
import * as modeMenu from "./mode-menu";

onlyThisEdition(document); // before anything looks for a tab or a button
const poe = (n: number) => n.toLocaleString("en-US");
/** A game time shown to the officer: hours and minutes ("20:05"); the full time stays in the tooltip. */
const hm = (t: string | null | undefined) => (t && /^\d{1,2}:\d{2}:\d{2}$/.test(t) ? t.slice(0, -3) : t ?? "");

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
  /** A click when the window snaps beside the game. */
  get dockClick() { return localStorage.getItem("ivt_dock_click") !== "off"; },
  set dockClick(v: boolean) { localStorage.setItem("ivt_dock_click", v ? "on" : "off"); },
  /** Barney blinks and glances in the header; off: he sits still (he still looks alarmed on warnings). */
  get animateBarney() { return localStorage.getItem("ivt_animate_barney") !== "off"; },
  set animateBarney(v: boolean) { localStorage.setItem("ivt_animate_barney", v ? "on" : "off"); },
  set sound(v: boolean) { localStorage.setItem("ivt_sound", v ? "on" : "off"); },
  /** 1.6.5: the blockade warning, 35 minutes before each blockade on your ocean. */
  get blockadeWarnings() { return localStorage.getItem("ivt_blockade_warn") !== "off"; },
  set blockadeWarnings(v: boolean) { localStorage.setItem("ivt_blockade_warn", v ? "on" : "off"); },
  /** 1.7: how much Barnacle shows on your Discord profile. */
  get presence(): PresenceLevel { return presenceLevel(localStorage.getItem("ivt_presence")); },
  set presence(v: PresenceLevel) { localStorage.setItem("ivt_presence", v); },
  get autoPlank() { return localStorage.getItem("ivt_autoplank") === "on"; },
  set autoPlank(v: boolean) { localStorage.setItem("ivt_autoplank", v ? "on" : "off"); },
  /** Not docked: stay in front of every other program. */
  get onTop() { return localStorage.getItem("ivt_on_top") === "on"; },
  set onTop(v: boolean) { localStorage.setItem("ivt_on_top", v ? "on" : "off"); },
  get dock() { return (localStorage.getItem("ivt_dock") ?? "off") as "off" | "left" | "right"; },
  set dock(v: "off" | "left" | "right") { localStorage.setItem("ivt_dock", v); },
  get greedyPost() { return localStorage.getItem("ivt_greedy_post") === "auto"; },
  set greedyPost(v: boolean) { localStorage.setItem("ivt_greedy_post", v ? "auto" : "off"); },
  /** 1.7: thank the crew in vessel chat after you divide the booty (thanks.ts). On unless switched off. */
  get thanks() { return localStorage.getItem("ivt_thanks") !== "off"; },
  set thanks(v: boolean) { localStorage.setItem("ivt_thanks", v ? "on" : "off"); },
  get layout() { return (localStorage.getItem("ivt_layout") ?? "auto") as Layout; },
  set layout(v: Layout) { localStorage.setItem("ivt_layout", v); },
  get shortcutsOn() { return localStorage.getItem("ivt_shortcuts_on") === "1"; },
  set shortcutsOn(v: boolean) { localStorage.setItem("ivt_shortcuts_on", v ? "1" : "0"); },
  get cardsReversed() { return localStorage.getItem("ivt_cards_reversed") === "1"; },
  set cardsReversed(v: boolean) { localStorage.setItem("ivt_cards_reversed", v ? "1" : "0"); },
  get mode(): "pillage" | "smh" { return localStorage.getItem("ivt_mode") === "smh" ? "smh" : "pillage"; },
  set mode(v: "pillage" | "smh") { localStorage.setItem("ivt_mode", v); },
  /** The Shoppes side of Barnacle is showing (2.0). */
  get shoppesView() { return SHOPPES && localStorage.getItem("ivt_shoppes_view") === "1"; },
  set shoppesView(v: boolean) { localStorage.setItem("ivt_shoppes_view", v ? "1" : "0"); },
  get skills(): DutySkill[] { return load<DutySkill[]>("ivt_skill_pick", []).filter((x) => (DUTY_SKILLS as readonly string[]).includes(x)); },
  set skills(v: DutySkill[]) { save("ivt_skill_pick", v); },
  get showTabs(): Record<"pillage" | "damage" | "crew", boolean> { return load("ivt_show_tabs", { pillage: true, damage: true, crew: true }); },
  set showTabs(v: Record<"pillage" | "damage" | "crew", boolean>) { save("ivt_show_tabs", v); },
  /** "playing": follow the game window in front (after 10 s); "stay": stick to one pirate. */
  get followMode(): "playing" | "stay" { return localStorage.getItem("ivt_follow_mode") === "stay" ? "stay" : "playing"; },
  set followMode(v: "playing" | "stay") { localStorage.setItem("ivt_follow_mode", v); },
  get autoTabs() { return localStorage.getItem("ivt_auto_tabs") !== "off"; },
  set autoTabs(v: boolean) { localStorage.setItem("ivt_auto_tabs", v ? "on" : "off"); },
  get greedyView(): "battle" | "pillage" { return localStorage.getItem("ivt_greedy_view") === "battle" ? "battle" : "pillage"; },
  set greedyView(v: "battle" | "pillage") { localStorage.setItem("ivt_greedy_view", v); },
  get holdInPuzzle() { return localStorage.getItem("ivt_hold_puzzle") !== "off"; },
  set holdInPuzzle(v: boolean) { localStorage.setItem("ivt_hold_puzzle", v ? "on" : "off"); },
  get postMode() { return (localStorage.getItem("ivt_post") ?? "button") as "off" | "button" | "auto"; },
  /** Warnings close by themselves after this many minutes (0: only by hand). */
  get alertClearMinutes() { const v = Number(localStorage.getItem("ivt_alert_clear") ?? "30"); return [0, 15, 30, 60].includes(v) ? v : 30; },
  set alertClearMinutes(v: number) { localStorage.setItem("ivt_alert_clear", String(v)); },
  set postMode(v: "off" | "button" | "auto") { localStorage.setItem("ivt_post", v); },
  /** The damage post: "full" (shots and %) or "score" (just the score, enemy first: 2-0, max-5, max-max). */
  get postStyle(): PostStyle { return localStorage.getItem("ivt_post_style") === "score" ? "score" : "full"; },
  set postStyle(v: PostStyle) { localStorage.setItem("ivt_post_style", v); },
};

/** The last few problems, for Settings → Copy diagnostics (no log contents, no tokens). */
const recentErrors: string[] = [];
export function noteError(where: string, message: string) {
  recentErrors.unshift(`${new Date().toTimeString().slice(0, 8)} ${where}: ${message}`.slice(0, 200));
  recentErrors.splice(15);
}
let lastLineReadAt: number | null = null;
/** The chosen chat log already has chat in it (so logging is on), even before a new line arrives. */
let logHasLines = false;

/** Auto actions pause when nobody has touched the keyboard or mouse for this long (no unattended use). */
const AWAY_AFTER_SECONDS = 5 * 60;
const PLANK_CONFIRM_MS = 15_000;
const PAY_CONFIRM_MS = 60_000;

let client: { pirate: string; ocean: string } | null = null;
const clientKey = () => (client ? `${client.pirate}@${client.ocean}`.toLowerCase() : null);
const logPaths: Record<string, string> = load("ivt_log_paths", {});
let viewerName: string | null = null;
// Blocklists: your own (on this PC, or shared online) and the lists you've joined by invitation
let myList: MyList = { ...DEFAULT_MY_LIST, ...load<MyList>("ivt_mylist", DEFAULT_MY_LIST) };
let joined: JoinedList[] = load<JoinedList[]>("ivt_joined", []);
let blocklist = combine(myList, joined);
let listsSyncedAt: number | null = null;
let listsError: string | null = null;
// Kept across restarts, so a banned officer still sees why they were signed out.
const BANNED_TEXT = "This Discord account is blocked from Barnacle's online features (shared lists and Discord DMs) for breaking the terms of use. The app keeps working on this PC. Think it's a mistake? Use the contact form on the help site.";
if (localStorage.getItem("ivt_banned") === "1") listsError = BANNED_TEXT;
let listPanel: ReturnType<typeof setupListPanel> | null = null; // set further down; the lists can be drawn before that
let myListInvite: string | null = null; // your shared list's invitation link (owner only)
let logOffset: number | null = null; // null = start at the end of the file
let logError: string | null = null;
const alertMaker = new AlertMaker();
const alerts: Alert[] = [];
let unseenAlerts = 0;
let blockadeUnseen = false; // a blockade warning appeared while another tab was open
let activeTab = "warnings";

// Each pirate has its own pillage, greedy pay and damage counter, saved under "<key>:<pirate>@<ocean>".
const profileKey = () => clientKey() ?? "default";
const keyed = (base: string) => `${base}:${profileKey()}`;
const tracker = new PillageTracker();
// Barney's coffee notes (coffee.ts): declared early, because the warnings list can be drawn during start-up
let coffee = coffeeState(load<unknown>(COFFEE_KEY, null), Date.now());
save(COFFEE_KEY, coffee);
let coffeeShownKey = "";
let coffeeReady = false; // set at the end of start-up: renderAlerts can run before everything it reads exists
let paid: Record<string, number> = {};
// "Allow higher pay": this PC only, never in a hand-off code (security audit M2)
let allowHigherPay: boolean = load("ivt_allow_higher_pay", false);
// Saved rules are checked like any others; pot mode (removed in 1.5.6) falls back to the defaults
let rules: PayRules = withinLimits(parseRules({ ...DEFAULT_RULES, ...load<object>("ivt_rules", {}) }) ?? DEFAULT_RULES, allowHigherPay);
let damage: DamageState = newDamage();
let crew: Crew = emptyCrew();
let crewImport: CrewSnapshot | null = null; // a crew list that came with a taken-over pillage (its ship)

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
  crewImport = load<CrewSnapshot | null>(keyed("ivt_crew_import"), null);
  if (!Array.isArray(damage.events) || damage.events.some((e) => typeof e !== "object")) damage = newDamage(damage);
  if (legacy) localStorage.setItem("ivt_legacy_moved", "1");
}
loadProfile();
/** Wins and losses come from this pillage's battles (see pillageScore): never a separate running tally. */
const score = () => pillageScore(tracker.pillage);
const statsHidden: Record<Side, boolean> = load("ivt_stats_hidden", { us: false, them: false });
/** Which ship type each of your vessels is, remembered when you pick "Our ship". */
const vesselTypes: Record<string, string> = load("ivt_vessels", {});
/**
 * 1.7: the same, by the game's vessel id (two ships can share a name). Filled from the game log's boarding line,
 * so Barnacle still knows the type when it's opened long after you boarded and that line is out of reach.
 */
const vesselTypesById: Record<string, string> = load("ivt_vessel_ids", {});
/** Where you are, worked out from the log (the game doesn't log you leaving a ship). */
let aboard: Aboard = NOT_ABOARD;
let currentVessel: string | null = null;
let currentCrew: string | null = null;

const currentOcean = () => client?.ocean ?? (settings.manualOcean || null);
const savePillage = () => { save(keyed("ivt_pillage"), tracker.pillage); save(keyed("ivt_paid"), paid); };
const isIdle = async () => (await invoke<number>("idle_seconds").catch(() => 0)) > AWAY_AFTER_SECONDS;

type GameCommand = { kind: "plank"; pirate: string } | { kind: "mute"; pirate: string } | { kind: "pay"; pirate: string; amount: number } | { kind: "vessel"; text: string } | { kind: "say"; text: string } | { kind: "vwho"; ship: string } | { kind: "thanks" } | { kind: "bugle"; channel: BugleChannel; text: string; code: string };
/**
 * Typed only into the followed pirate's game window, never another pirate's. One at a time: each
 * waits for the one before to finish typing (two at once would interleave their letters).
 */
let typingQueue: Promise<unknown> = Promise.resolve();
// ---------- Terms of use (1.6.0) ----------
/** Raise this when the terms change: everyone is asked to accept them again. */
export const TERMS_VERSION = "2";
const termsAccepted = () => localStorage.getItem("ivt_terms_version") === TERMS_VERSION;

const gameCommand = (command: GameCommand, bringToFront: boolean) => {
  // Nothing is typed into the game before the terms are accepted.
  if (!termsAccepted()) return Promise.reject(new Error("terms not accepted"));
  const pirate = client?.pirate ?? null; // the pirate followed when it was asked for
  const run = () => invoke("game_command", { command, bringToFront, pirate });
  const done = typingQueue.then(run, run);
  typingQueue = done.catch(() => undefined);
  return done;
};

// ---------- Tabs ----------

function showTab(name: string) {
  // Coming back to Damage from another tab brings a closed enemy window back (staying on Damage doesn't).
  if (name === "damage" && activeTab !== "damage") enemyClosedByUser = false;
  activeTab = name;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === name));
  }
  for (const tab of document.querySelectorAll<HTMLElement>(".tab")) tab.hidden = tab.id !== `tab-${name}`;
  if (name === "warnings") {
    if (blockadeUnseen) setTimeout(fireBarney, 150); // the shot he fired while you were away
    unseenAlerts = 0; blockadeUnseen = false; renderBadge();
  }
  placeBugle(name);
  if (name === "highlights") void businessTab?.refresh();
  badges.tab(name);
  if (name === "damage" && splitFailed) { splitFailed = false; renderDamage(); } // try Split again
  void updateEnemyWindow();
}

function renderBadge() {
  const badge = $("badge");
  const n = unseenAlerts + (blockadeUnseen ? 1 : 0); // a new blockade warning counts too
  badge.hidden = n === 0;
  badge.textContent = String(n);
}

// ---------- Warnings and settings rendering ----------

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function renderStatusLine() {
  const items: [string, boolean][] = [
    [client ? (clientOpen ? `Game: ${client.pirate}` : `Game closed (${client.pirate})`) : "Game not found", !!client && clientOpen],
    [logError ? "Chat log error" : settings.logPath ? (lastLineReadAt ? "Chat log: reading" : "Chat log: waiting for lines") : "No chat log", !!settings.logPath && !logError],
    [listsError ? "Blocklists: offline copy" : `Blocklists: ${blocklist.size}`, !listsError],
  ];
  const clientItem = clientLogPath
    ? (clientState.puzzle ? `Game log: in a puzzle${held.length ? `, ${held.length} waiting` : ""}` : "Game log: linked")
    : `Game log: not linked yet${clientLogWaiting ? ` (${clientLogWaiting})` : ""}`;
  const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p;
  $("game-log").textContent = clientLogPath
    ? `${fileName(clientLogPath)} (${clientLogPlace === "Steam" ? "Steam folder" : clientLogPlace === "chosen folder" ? "your chosen folder" : clientLogPlace === "older install" ? "older install" : "standard folder"})`
    : `Not linked yet${clientLogWaiting ? ` (${clientLogWaiting})` : ""}`;
  $("game-log").classList.toggle("warn", !clientLogPath);
  $("game-log-auto-wrap").hidden = !chosenLogFolder();
  $("status-line").replaceChildren(...items.map(([t, ok]) => el("li", { className: ok ? "" : "bad", textContent: t })),
    el("li", { className: clientLogPath ? "" : "off", textContent: clientItem }));
  // The same at a glance in the header, on every tab: green = reading the game, amber = waiting
  // (game closed, or no lines yet), red = no chat log or an error. Click it for Settings.
  const dot = $("status-dot");
  const state = !settings.logPath || logError ? "bad" : !client || !clientOpen || !lastLineReadAt ? "warn" : "ok";
  dot.className = `status-dot ${state}`;
  const why = state === "ok" ? `Reading ${client!.pirate}'s chat log` : [items[0][0], items[1][0]].join(" · ");
  dot.title = `${why}. Click for Settings.`;
  dot.setAttribute("aria-label", `Status: ${why}`);
}

function renderStatus() {
  listPanel?.refresh();
  renderChecklist();
  renderStatusLine();
  const signedIn = !!getToken();
  $("signin").hidden = signedIn;
  $("signout-btn").hidden = $("signout-all-btn").hidden = !signedIn;
  if (!signedIn) $("signout-msg").hidden = true;
  $("account").textContent = signedIn ? "Signed in with Discord" : "Not signed in"; // pirate names only in the app
  $("who").textContent = client?.pirate ?? "";
  $("you-btn").setAttribute("aria-label", client ? `${client.pirate}: your page and full history` : "Your page and full history"); // pirate names only, and none when no game is open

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
  const n = blocklist.countForOcean(ocean);
  listEl.textContent = listsError ?? `${n} ${n === 1 ? "pirate" : "pirates"}${ocean ? ` on ${ocean}` : ""}`;
  listEl.classList.toggle("warn", !!listsError);

  const hint = $("setup-hint");
  const missing = [!settings.logPath && "choose your chat log", !ocean && "open Puzzle Pirates or pick your ocean"].filter(Boolean);
  hint.hidden = missing.length === 0 || !$("checklist").hidden;
  hint.textContent = missing.length ? `To get warnings, ${missing.join(" and ")} in Settings.` : "";
}

// ---------- Crew panel ----------

function renderCrew() {
  fillForget();
  const smhMode = settings.mode === "smh";
  const here = aboardNow(crew);
  const left = gone(crew);
  const greedies = countGreedies(tracker.pillage, "all");
  const ocean = currentOcean();
  const jobbers = here.filter((m) => m.role === "jobber").length;
  const early = here.filter((m) => m.early && m.role !== "jobber").length; // from Fill crew list: crew or jobber, the game doesn't say
  const where = currentVessel ? ` on the ${currentVessel}` : currentCrew ? ` (jobbing for ${currentCrew})` : "";
  $("crew-summary").textContent = crew.leftAt && (here.length || left.length)
    ? `You're off the ship. This list${crew.vessel ? ` for the ${crew.vessel}` : ""} is kept: it carries on if you go back aboard within 30 minutes (anyone who left meanwhile still shows), and starts over on another ship.`
    : here.length
    ? `${here.length} aboard${where}: ${here.length - jobbers - early} crew, ${jobbers} ${jobbers === 1 ? "jobber" : "jobbers"}${early ? `, ${early} already aboard` : ""}.`
    : `Nobody listed yet${where}.`;
  $("crew-empty").hidden = here.length > 0;
  const focused = (document.activeElement as HTMLElement | null)?.dataset.crewBtn; // the rows are rebuilt: keep the keyboard's place
  $("crew-rows").replaceChildren(...here.map((m) => {
    const listed = ocean ? blocklist.find(ocean, m.pirate) : null;
    const name = el("td", {}, m.pirate, el("span", { className: `role ${m.role}`, textContent: m.early && m.role === "crew" ? "already aboard" : m.role }));
    if (listed) name.append(el("span", { className: "listed-tag", textContent: `On the blocklist: ${listed.reason}` }));
    const rates = ratesFor(m.pirate);
    if (rates) name.append(rates);
    const before = extras.sailed(m.pirate);
    if (before && m.pirate.toLowerCase() !== client?.pirate.toLowerCase()) name.append(el("span", { className: "sailed", textContent: before }));
    const isMe = m.pirate.toLowerCase() === client?.pirate.toLowerCase(); // a hand-off's crew list can include you
    const planking = plankTargetFor(m.pirate);
    if (planking?.plank?.state === "failed" || (planking && planking.id === HAND_PLANK && planking.plank?.state === "skipped")) {
      name.append(el("span", { className: "plank-note", textContent: planking.plank!.note }));
    }
    const buttons = el("div", { className: "crew-actions" });
    if (!listed && !isMe) {
      const b = el("button", { className: "secondary small-btn", textContent: "Block", title: `Add ${m.pirate} to ${MY_LIST}` });
      b.dataset.crewBtn = `block:${m.pirate}`;
      b.addEventListener("click", () => { b.disabled = true; void quickBlock(m.pirate).finally(() => { b.disabled = false; }); });
      buttons.append(b);
    }
    if (!isMe) buttons.append(crewPlankButton(m.pirate, planking?.plank?.state));
    const action = el("td", { className: "num" }, buttons);
    return el("tr", { className: listed ? "listed" : "" }, name,
      el("td", { className: "since", textContent: m.early ? "earlier" : hm(m.since), title: m.early ? `From the game's list, read at ${m.since}` : m.since }),
      ...(smhMode ? [] : [el("td", { className: "num", textContent: String(greedies[m.pirate] ?? 0) })]),
      action);
  }));
  if (focused) [...document.querySelectorAll<HTMLElement>("#crew-rows [data-crew-btn]")].find((b) => b.dataset.crewBtn === focused)?.focus();
  document.querySelector("#tab-crew thead th.num")?.toggleAttribute("hidden", smhMode);
  // People who applied for the posted job, with the skills you're hiring for.
  const apps = applicantsNow(crew);
  $("applicants-wrap").hidden = apps.length === 0 || trophies.takesApplicants(); // or on the trophies card (SMH mode)
  $("applicant-rows").replaceChildren(...apps.map((a) => {
    const listed = ocean ? blocklist.find(ocean, a.pirate) : null;
    const name = el("td", {}, a.pirate);
    if (listed) name.append(el("span", { className: "listed-tag", textContent: `On the blocklist: ${listed.reason}` }));
    const rates = ratesFor(a.pirate);
    if (rates) name.append(rates);
    const before = extras.sailed(a.pirate);
    if (before) name.append(el("span", { className: "sailed", textContent: before }));
    return el("tr", { className: listed ? "listed" : "" }, name, el("td", { className: "since", textContent: hm(a.at), title: a.at }));
  }));
  $("crew-gone-wrap").hidden = left.length === 0;
  $("crew-gone-title").textContent = `Left or planked (${left.length})`;
  $("crew-gone").replaceChildren(...left.map((m) => el("tr", {},
    el("td", { textContent: m.pirate }),
    el("td", { textContent: m.status === "planked" ? "Planked" : "Left" }),
    el("td", { className: "since", textContent: hm(m.changedAt), title: m.changedAt }))));
  trophies.render();
}

/**
 * Fill crew list (1.9): types /vwho for the ship you're on, reads the names in the game's Ahoy panel and scrolls it. The
 * log never says who was aboard before you. Nobody is planked or warned about for being on it: names read off a picture
 * are only shown, with the blocklist's own tag beside them.
 */
let filling: { stop: boolean } | null = null;
const fillButton = () => { for (const b of document.querySelectorAll(".fill-crew-btn")) b.textContent = filling ? "Stop" : "Fill crew list"; };
/** The button is on the Crew, Atlantis (hunt and sink run) and Kraken tabs: they all say the same. */
let fillSaidOn: string | undefined | null = null; // the ship it was said about; null: nothing said
function fillSays(text: string, bad = false) {
  fillSaidOn = crew.vessel;
  for (const p of document.querySelectorAll(".fill-crew-msg")) { p.textContent = text; p.classList.toggle("warn", bad); }
}
/** On another ship the last answer is old: back to what the button is for. */
function fillForget() {
  if (filling || fillSaidOn === null || fillSaidOn === crew.vessel) return;
  fillSaidOn = null;
  for (const p of document.querySelectorAll<HTMLElement>(".fill-crew-msg")) { p.textContent = p.dataset.hint ?? ""; p.classList.remove("warn"); }
}
async function fillCrew() {
  if (filling) { filling.stop = true; return; }
  const me = client?.pirate, ship = (clientState.aboardVessel !== false && clientState.vessel?.name) || currentVessel;
  if (!me || !clientOpen) return fillSays("Open Puzzle Pirates first.", true);
  if (clientState.boat) return fillSays("You're out in a boat, and so is part of the crew. Try again when everyone's back on the ship.", true);
  if (!ship || crew.leftAt) return fillSays("Barnacle doesn't know which ship you're on. Go aboard and try again.", true);
  if (clientState.puzzle) return fillSays("Leave the puzzle first: the game's rules don't allow reading it meanwhile.", true);
  const run = filling = { stop: false }, reader = new ListReader(), at = crew.vessel, asked = client;
  fillButton();
  fillSays(`Asking the game who's on the ${ship}…`);
  try {
    await gameCommand({ kind: "vwho", ship }, true);
    const pirate = me;
    const got = await readShipList({
      picture: async () => {
        const raw = await invoke<ArrayBuffer>("ship_list_picture", { pirate });
        if (!(raw instanceof ArrayBuffer) || raw.byteLength < 8) return null;
        const size = new DataView(raw);
        return { width: size.getUint32(0, true), height: size.getUint32(4, true), data: new Uint8ClampedArray(raw, 8) };
      },
      scroll: (x, y, up, bar) => invoke<boolean>("ship_list_scroll", { pirate, x, y, up, bar }),
      lines: (p, box, more) => reader.lines(p, box, more),
      stop: () => run.stop ? "Stopped." : clientState.boat ? "You went out in a boat, so it stopped." : clientState.puzzle ? "You went into a puzzle, so it stopped. Try again after it." : client?.pirate !== asked?.pirate || client?.ocean !== asked?.ocean || crew.vessel !== at ? "You changed ship or pirate, so it stopped." : null,
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: () => Date.now(),
      progress: (read, total, byHand) => fillSays(byHand ? `${read} of ${total} read. Scroll down the list in the game: Barnacle reads along.` : `Reading the list: ${read} of ${total}…`),
    }, ship, me, [...new Set([...Object.keys(crew.members), ...namesSeen.keys()])]);
    if (!got.ok) return fillSays(got.why, !run.stop);
    const before = new Set(aboardNow(crew).map((m) => m.pirate)), missing = got.total - got.names.length;
    crew = addEarly(crew, got.names.filter((n) => n !== me), new Date().toTimeString().slice(0, 8), missing <= 0);
    for (const n of got.names) sawName(n);
    save(keyed("ivt_crew"), crew);
    renderCrew();
    renderHunt(); // "Others aboard"
    sink.render();
    const added = aboardNow(crew).filter((m) => !before.has(m.pirate)).length, ocean = currentOcean(), listed = ocean ? got.names.filter((n) => blocklist.find(ocean, n)).length : 0;
    fillSays(`${added ? `${added} ${added === 1 ? "pirate" : "pirates"} added. ` : missing > 0 ? "" : "Nobody was missing. "}${missing > 0 ? `${missing} of the ${got.total} couldn't be read: click again to retry.` : `The game counts ${got.total} aboard, you included.`}${listed ? ` ${listed} ${listed === 1 ? "is" : "are"} on the blocklist.` : ""}`, missing > 0);
  } catch (e) {
    fillSays(`That didn't work: ${e instanceof Error ? e.message : String(e)}`, true);
  } finally {
    reader.end();
    filling = null;
    fillButton();
  }
}
for (const b of document.querySelectorAll(".fill-crew-btn")) b.addEventListener("click", () => void fillCrew());

/** Plank, under Block. The first click asks, the second one planks. */
function crewPlankButton(pirate: string, state?: PlankState): HTMLButtonElement {
  const key = `crew:${pirate}`;
  const busy = state === "sending" || state === "sent";
  const asking = !busy && plankAsked?.key === key;
  const b = el("button", { className: `secondary small-btn${asking ? " danger" : ""}`, disabled: busy,
    textContent: busy ? "Planking…" : asking ? "Sure?" : "Plank", title: asking ? `Click again to plank ${pirate}` : `Plank ${pirate}` });
  b.dataset.crewBtn = `plank:${pirate}`;
  b.addEventListener("click", () => { if (secondClick(key)) void plankByHand(pirate); });
  return b;
}

/** Planking by hand takes two clicks, so nobody walks the plank by a slip of the mouse. */
const PLANK_ASK_MS = 4000;
let plankAsked: { key: string; at: number } | null = null;
let plankAskTimer: ReturnType<typeof setTimeout> | undefined;
/** True on the second click. A double-click counts as one: the second must come a moment later. */
function secondClick(key: string): boolean {
  const now = Date.now();
  if (plankAsked?.key === key) {
    if (now - plankAsked.at < 400) return false;
    stopAsking();
    return true;
  }
  plankAsked = { key, at: now };
  clearTimeout(plankAskTimer);
  plankAskTimer = setTimeout(stopAsking, PLANK_ASK_MS);
  renderPlankAsk();
  return false;
}
function stopAsking() {
  clearTimeout(plankAskTimer);
  if (!plankAsked) return;
  plankAsked = null;
  renderPlankAsk();
}
function renderPlankAsk() {
  const asking = plankAsked?.key === "form";
  $("bf-plank").textContent = asking ? "Sure? Click again" : "Add and plank";
  $("bf-plank").classList.toggle("danger", asking);
  renderCrew();
}

// ---------- Changing the blocklist from the app ----------

const CREW_BLOCK_REASON = "Blocked from the Crew tab";

/** Block on the Crew tab: straight onto My list, with a standard reason that can be changed afterwards. */
async function quickBlock(pirate: string) {
  const ocean = currentOcean();
  if (!ocean) return openBlockForm({ mode: "add", pirate }); // the ocean isn't known: ask
  const error = await setOnList("my", { pirate, ocean, reason: CREW_BLOCK_REASON }, { expiresAt: null });
  if (error) { toast(error, true); return; }
  dropRecheck(pirate);
  toast(`${pirate} is on ${MY_LIST}.`, false, async () => {
    const failed = await removeFromList("my", pirate, ocean);
    toast(failed ?? `${pirate} was removed from ${MY_LIST}.`, !!failed);
  }, { text: "Edit reason", run: () => openBlockForm({ mode: "reason", pirate, ocean, reason: CREW_BLOCK_REASON, list: "my" }) });
}

/** You just listed them yourself: no "came aboard" warning (or auto-plank) for a boarding you already saw. */
function dropRecheck(pirate: string) {
  listRecheck = listRecheck.filter((e) => e.pirate.toLowerCase() !== pirate.toLowerCase());
}

type FormMode = { mode: "add"; pirate?: string } | { mode: "reason"; pirate: string; ocean: string; reason: string; list: string };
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
  // How long: only when adding (editing a reason keeps the entry's end)
  $<HTMLInputElement>("bf-days").value = "";
  $("bf-days-row").hidden = m.mode === "reason";
  $("bf-days-hint").hidden = m.mode === "reason";
  // Which list: yours, or a shared list you own or edit
  const choices = editableLists(joined);
  const sel = $<HTMLSelectElement>("bf-list");
  sel.replaceChildren(...choices.map((c) => el("option", { value: c.id, textContent: c.name })));
  sel.value = m.mode === "reason" ? m.list : localStorage.getItem("ivt_add_to") && choices.some((c) => c.id === localStorage.getItem("ivt_add_to")) ? localStorage.getItem("ivt_add_to")! : "my";
  sel.disabled = m.mode === "reason";
  $("bf-list-row").hidden = choices.length < 2;
  $("bf-title").textContent = m.mode === "add" ? "Add to a blocklist" : `Change the reason for ${m.pirate}`;
  $("bf-save").textContent = m.mode === "add" ? "Add" : "Save reason";
  $("bf-plank").hidden = m.mode === "reason";
  stopAsking();
  $("bf-error").textContent = "";
  (m.pirate ? $("bf-reason") : pirate).focus();
  $("main-area").scrollTop = 0;
}

function closeBlockForm() {
  formMode = null;
  $("block-form").hidden = true;
  stopAsking();
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
function toast(text: string, bad = false, undo?: () => void, more?: { text: string; run: () => void }) {
  const t = $("toast");
  t.hidden = false;
  t.className = `toast${bad ? " bad" : ""}`;
  t.replaceChildren(text);
  for (const link of [undo && { text: "Undo", run: undo }, more]) {
    if (!link) continue;
    const b = el("button", { className: "link small", textContent: link.text });
    b.addEventListener("click", () => { t.hidden = true; link.run(); });
    t.append(" ", b);
  }
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 12_000);
}

// ---------- Blocklists: your list, shared lists, and changes ----------

const saveLists = () => { save("ivt_mylist", myList); save("ivt_joined", joined); };
function rebuildBlocklist() {
  // Temporary entries that have ended: gone from this PC's copies (the server stops sending them too)
  const now = Date.now();
  if (myList.entries.some((e) => ended(e, now)) || joined.some((j) => j.entries.some((e) => ended(e, now)))) {
    myList = { ...myList, entries: withoutEnded(myList.entries, now) };
    joined = joined.map((j) => ({ ...j, entries: withoutEnded(j.entries, now) }));
    saveLists();
  }
  blocklist = combine(myList, joined, now);
  renderCrew();
  renderAlerts();
  renderLists();
  renderStatus();
}

/** The Worker's shared-list endpoints (through the app's native side: the window has no internet). */
/** 1.6.0: the terms' fair-use line, shown where lists are shared. */
function fairUse(): HTMLElement {
  const link = el("button", { className: "link", type: "button", textContent: "terms of use" });
  link.addEventListener("click", () => void openUrl(help("terms")));
  return el("p", { className: "hint fair-use" },
    "Shared lists keep crews safe, they don't call people out: keep reasons short and factual, and never post a list in public chat (", link, ").");
}

/** 1.6.0: members can report a shared list to the maintainer (reviewed under the terms of use). */
function reportBox(list: JoinedList): HTMLElement {
  const note = document.createElement("textarea");
  note.id = "report-note";
  note.maxLength = 500;
  note.rows = 3;
  note.placeholder = "What's wrong with it? (optional)";
  const send = el("button", { className: "secondary small-btn", textContent: "Send report" });
  const cancel = el("button", { className: "link", textContent: "Cancel" });
  const box = el("div", { className: "report-box", id: "report-box" },
    el("p", { className: "hint", textContent: `Report "${list.name}" if it's used to harass or shame people. The maintainer reviews it under the terms of use; the owner isn't told who reported it.` }),
    note, el("div", { className: "row" }, send, cancel));
  box.hidden = true;
  cancel.addEventListener("click", () => { box.hidden = true; });
  send.addEventListener("click", async () => {
    send.disabled = true;
    try {
      const r = await listsApi("POST", `/api/lists/${list.id}/report`, { note: note.value.trim() });
      if (r.status !== 200) { listsMsg(errorOf(r)); return; }
      box.hidden = true;
      listsMsg(r.data?.already ? "You've already reported this list: it's waiting for review." : "Thanks. The report was sent for review.");
    } catch { listsMsg("Couldn't send the report. Try again later."); }
    finally { send.disabled = false; }
  });
  return box;
}
function openReport(_list: JoinedList) {
  const box = document.getElementById("report-box");
  if (box) { box.hidden = false; document.getElementById("report-note")?.focus(); }
}

async function listsApi(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, etag?: string | null) {
  const token = getToken();
  if (!token) return { status: 401, data: { error: "Sign in with Discord first." } as any, etag: null as string | null };
  const res = await invoke<{ status: number; body: string; etag: string | null }>("lists_api", {
    base: WORKER_URL, path, method, token, json: body === undefined ? null : JSON.stringify(body), etag: etag ?? null,
  });
  let data: any = null;
  try { data = res.body ? JSON.parse(res.body) : null; } catch { /* not JSON */ }
  if (res.status === 403 && data?.error === "banned") {
    // 1.6.0: this Discord account is blocked from the online features. Sign out (so nothing keeps
    // trying), keep every list on this PC, and say why. Reported as "signed out" to the caller, so a
    // shared list isn't mistaken for "you were removed from it".
    clearToken();
    viewerName = null;
    listsError = BANNED_TEXT;
    localStorage.setItem("ivt_banned", "1");
    renderStatus();
    return { status: 401, data: { error: BANNED_TEXT } as any, etag: null as string | null };
  }
  return { status: res.status, data, etag: res.etag };
}
const errorOf = (r: { status: number; data: any }) => r.data?.error ?? `The server answered ${r.status}.`;

/** Fetches one shared list's entries (a quick "nothing changed" if they're the same). */
/** Fetches one shared list if it changed (an ETag check: "no change" most times). True if it changed. */
async function refreshList(id: string, rebuild = true): Promise<boolean> {
  const target = id === myList.sharedId ? null : joined.find((j) => j.id === id);
  const r = await listsApi("GET", `/api/lists/${id}`, undefined, target ? target.etag : myList.etag);
  if (r.status === 304) return false;
  if (r.status === 404 || r.status === 403) {
    // Deleted, or you were removed: your own list stays on this PC
    if (target) joined = joined.filter((j) => j.id !== id);
    else myList = { ...myList, sharedId: null, etag: null };
    saveLists();
    if (rebuild) rebuildBlocklist();
    return true;
  }
  if (r.status !== 200) throw new Error(`server answered ${r.status}`);
  const entries: ListEntry[] = r.data.entries;
  if (target) Object.assign(target, { entries, etag: r.etag, role: r.data.role, showReasons: r.data.showReasons, name: r.data.name });
  else myList = { ...myList, entries, etag: r.etag, showReasons: r.data.showReasons, name: r.data.name };
  saveLists();
  if (rebuild) rebuildBlocklist();
  return true;
}

/**
 * Shared lists, kept close to live where it matters (1.5.8: every 15 minutes let a pirate added to a list
 * board another officer's ship unwarned; 1.6.1: every minute all day cost too many server requests).
 * - Every minute (plus a random few seconds, so apps don't all ask at once) only while you're aboard a ship
 *   and something is happening there: see shipBusy.
 * - Right away (at most once a minute) when you go aboard, and when a pirate applies or comes aboard; that
 *   pirate is checked again against the fresh copy, so a warning never rests on an old one.
 * - Otherwise, and after any server trouble, every 15 minutes. The full sync (names, members, new lists)
 *   stays at 15 minutes.
 * One request checks all your lists (POST /api/lists/check); a list is fetched only when it changed.
 */
const LIST_POLL_MS = 60_000, LIST_SLOW_MS = 15 * 60_000, SHIP_QUIET_MS = 15 * 60_000;
let listsBusy = false, listPollAt = 0, listTroubleUntil = 0, lastListTick = Date.now();
let listCheckedAt = 0;       // the last check that reached the server
let shipActiveAt = 0;        // the last thing that happened on your ship (chat log or game log)
let listRecheck: WarningEvent[] = []; // pirates to check again once the fresh copy is in

/**
 * Aboard a ship with something happening: a duty puzzle, or ship news in the last 15 minutes (going aboard,
 * pirates boarding, applying or leaving, battles, greedies, pay). The game's own log says when you step off
 * a ship (the chat log never does): then never. Docked and quiet, in town, or the game closed: no.
 */
function shipBusy(now: number): boolean {
  if (!client) return false;
  if (clientLogPath && clientState.aboardVessel === false) return false;
  return inPuzzle() || now - shipActiveAt < SHIP_QUIET_MS;
}
const SHIP_NEWS = new Set<LogEvent["kind"]>(["goingAboard", "jobAccepted", "boarded", "applied", "left", "planked", "melee",
  "battleStart", "greedy", "pillageStart", "plundered", "treasure", "huntStart", "segmentEnd", "paid", "stationLeft", "disengaged", "sunk"]);

/** Check the lists now (at most once a minute), and `e`'s pirate again against the fresh copy. */
function checkListsNow(e?: WarningEvent) {
  if (Date.now() - listCheckedAt < LIST_POLL_MS) return; // checked within the last minute: that copy is fresh
  if (e) listRecheck.push(e);
  void pollLists(true);
}

/** Your lists' ids with the copy each has (its ETag). */
const listIds = () => [myList.sharedId, ...joined.map((j) => j.id)].filter((x): x is string => !!x);
const etagOf = (id: string) => (id === myList.sharedId ? myList.etag : joined.find((j) => j.id === id)?.etag) ?? null;

/** One request for all your lists; fetches the ones that changed. True if any did. */
async function checkAllLists(ids: string[]): Promise<boolean> {
  let changed = false;
  const r = await listsApi("POST", "/api/lists/check", { lists: Object.fromEntries(ids.map((id) => [id, etagOf(id)])) });
  if (r.status === 404 || r.status === 405) {
    for (const id of ids) if (await refreshList(id, false)) changed = true; // a server from before 1.6.1
  } else if (r.status !== 200) {
    throw new Error(`server answered ${r.status}`);
  } else {
    for (const [id, state] of Object.entries(r.data.lists as Record<string, string>)) {
      if (state !== "same" && await refreshList(id, false)) changed = true; // "gone" comes back as 404/403 there
    }
  }
  listCheckedAt = Date.now();
  return changed;
}
async function pollLists(force = false) {
  const now = Date.now();
  const asleep = now - lastListTick > 3 * 60_000; // the PC slept (timers stopped): catch up now
  lastListTick = now;
  if (!getToken() || listsBusy) return;
  const ids = listIds();
  if (!ids.length) { listRecheck = []; return; }
  if (asleep) { void runListSync(); return; }
  if (now < listTroubleUntil && now < listPollAt) return; // backing off after trouble, even when asked
  if (!force && now < listPollAt) return;
  const fast = shipBusy(now) && now >= listTroubleUntil;
  listPollAt = now + (fast ? LIST_POLL_MS : LIST_SLOW_MS) + Math.floor(Math.random() * 10_000);
  listsBusy = true;
  try {
    if (await checkAllLists(ids)) {
      rebuildBlocklist();
      for (const e of listRecheck) { const alert = alertMaker.check(e, blocklist, currentOcean(), client?.pirate ?? null); if (alert) raise(alert); }
    }
    listRecheck = [];
    listsError = null;
  } catch (e) {
    listTroubleUntil = Date.now() + LIST_SLOW_MS; // back off: the last copy keeps warning meanwhile
    listPollAt = listTroubleUntil;
    noteError("blocklists", String(e));
  } finally { listsBusy = false; }
}
/** The full sync, never twice at once. */
async function runListSync() {
  if (listsBusy) return;
  listsBusy = true;
  try { await syncLists(); } finally { listsBusy = false; listPollAt = Date.now() + LIST_POLL_MS; }
}

/** The pirate the server last heard we play (so owners and members show by pirate name). */
let pirateSent: string | null = null;

/**
 * Tells the server which pirate we play, once per pirate: lists made before 1.5.1 get our pirate
 * name as owner or member. Returns true if it was just sent.
 */
async function tellPirate(): Promise<boolean> {
  if (!getToken() || !client || pirateSent === client.pirate) return false;
  try {
    const me = await listsApi("POST", "/api/lists/me", { pirate: client.pirate });
    if (me.status !== 200) return false;
    pirateSent = client.pirate;
    return true;
  } catch {
    return false; // tried again at the next sync
  }
}

/** Brings your lists up to date: which you own or have joined, and their entries. */
async function syncLists() {
  if (!getToken()) { if (listsError !== BANNED_TEXT) listsError = null; renderLists(); return; }
  try {
    await tellPirate(); // lists made before 1.5.1 have no pirate names yet
    const r = await listsApi("GET", "/api/lists");
    if (r.status === 401) { clearToken(); viewerName = null; renderStatus(); renderLists(); return; }
    if (r.status !== 200) throw new Error(`server answered ${r.status}`);
    viewerName = r.data.viewer ?? viewerName;
    const metas = r.data.lists as { id: string; name: string; owner: string; role: JoinedList["role"]; showReasons: boolean; invite?: string; members?: number }[];
    if (myList.sharedId) {
      const meta = metas.find((m) => m.id === myList.sharedId);
      if (!meta) { myList = { ...myList, sharedId: null, etag: null }; myListInvite = null; }
      else myListInvite = meta.invite ?? null;
    }
    joined = metas.filter((m) => m.id !== myList.sharedId).map((m) => {
      const prev = joined.find((j) => j.id === m.id);
      return { id: m.id, name: m.name, owner: m.owner, role: m.role, showReasons: m.showReasons, enabled: prev?.enabled ?? true,
        entries: prev?.entries ?? [], etag: prev?.etag ?? null, invite: m.invite, members: m.members };
    });
    const ids = listIds();
    if (ids.length) await checkAllLists(ids);
    listsSyncedAt = Date.now();
    listsError = null;
    saveLists();
    rebuildBlocklist();
  } catch (e) {
    noteError("blocklists", String(e));
    listsError = "Can't reach the server: using the last copy of your lists.";
    renderStatus();
    renderLists();
  }
}

/**
 * Adds a pirate to a list, or changes their reason. "my" is your own list. Returns an error, or null.
 * `opts.expiresAt` (ms, or null for "until removed") sets how long they stay; left out (editing a
 * reason), an entry already there keeps its end. Who added them is the pirate being played, never
 * a Discord name.
 */
async function setOnList(target: string, e: { pirate: string; ocean: string; reason: string }, opts: { expiresAt?: number | null; edit?: boolean } = {}): Promise<string | null> {
  const online = target === "my" ? myList.sharedId : target;
  const by = client?.pirate;
  const setsEnd = "expiresAt" in opts;
  if (!online) {
    myList = { ...myList, entries: upsert(myList.entries, { ...e, ...(by ? { by } : {}), addedAt: Date.now(), ...(setsEnd ? { expiresAt: opts.expiresAt ?? null } : {}) }) };
    saveLists();
    rebuildBlocklist();
    return null;
  }
  try {
    const days = setsEnd ? (opts.expiresAt == null ? null : Math.min(MAX_DAYS, Math.max(1, Math.ceil((opts.expiresAt - Date.now()) / DAY_MS)))) : undefined;
    const r = await listsApi("POST", `/api/lists/${online}/change`, { action: opts.edit ? "edit" : "add", ...e, ...(by ? { by } : {}), ...(days !== undefined ? { days } : {}) });
    if (r.status !== 200) return errorOf(r);
    await refreshList(online);
    return null;
  } catch (err) {
    noteError("blocklist change", String(err));
    return "Couldn't reach the server. Try again.";
  }
}

/** A shared list takes one pirate at a time, and the server allows about 120 requests a minute. */
const SHARED_ADD_EVERY_MS = 650;

/** Adds many pirates at once, from a blocklist file (1.8). None of them are on the list yet. */
async function addManyToList(target: string, entries: SavedEntry[], progress: (done: number) => void): Promise<{ added: number; error: string | null }> {
  const online = target === "my" ? myList.sharedId : target;
  const by = client?.pirate, now = Date.now();
  if (!online) {
    let list = myList.entries;
    for (const e of entries) list = upsert(list, { pirate: e.pirate, ocean: e.ocean, reason: e.reason ?? FILE_REASON, ...(by ? { by } : {}), addedAt: now, expiresAt: e.expiresAt ?? null });
    myList = { ...myList, entries: list };
    saveLists();
    rebuildBlocklist();
    return { added: entries.length, error: null };
  }
  let added = 0, error: string | null = null;
  try {
    for (const e of entries) {
      if (added) await sleepMs(SHARED_ADD_EVERY_MS);
      const days = e.expiresAt == null ? null : Math.min(MAX_DAYS, Math.max(1, Math.ceil((e.expiresAt - now) / DAY_MS)));
      const r = await listsApi("POST", `/api/lists/${online}/change`, { action: "add", pirate: e.pirate, ocean: e.ocean, reason: e.reason ?? FILE_REASON, ...(by ? { by } : {}), days });
      if (r.status !== 200) { error = errorOf(r); break; }
      progress(++added);
    }
    if (added) await refreshList(online);
  } catch (err) {
    noteError("blocklist file", String(err));
    error = "Couldn't reach the server. Try again.";
  }
  return { added, error };
}

async function removeFromList(target: string, pirate: string, ocean: string): Promise<string | null> {
  const online = target === "my" ? myList.sharedId : target;
  if (!online) {
    myList = { ...myList, entries: without(myList.entries, pirate, ocean) };
    saveLists();
    rebuildBlocklist();
    return null;
  }
  try {
    const r = await listsApi("POST", `/api/lists/${online}/change`, { action: "remove", pirate, ocean });
    if (r.status !== 200) return errorOf(r);
    await refreshList(online);
    return null;
  } catch (err) {
    noteError("blocklist change", String(err));
    return "Couldn't reach the server. Try again.";
  }
}

const listName = (target: string) => (target === "my" ? MY_LIST : joined.find((j) => j.id === target)?.name ?? "the list");

/** The list a warned-about pirate can be changed on: yours first, then one you own or edit. */
function editableListFor(pirate: string, ocean: string): string | null {
  if (has(myList.entries, pirate, ocean)) return "my";
  return joined.find((j) => j.role !== "member" && has(j.entries, pirate, ocean))?.id ?? null;
}

async function saveBlockForm(andPlank = false) {
  if (!formMode) return;
  const raw = $<HTMLInputElement>("bf-pirate").value.trim();
  const ocean = $<HTMLSelectElement>("bf-ocean").value;
  const reason = $<HTMLInputElement>("bf-reason").value.trim();
  const target = formMode.mode === "reason" ? formMode.list : $<HTMLSelectElement>("bf-list").value || "my";
  const pirate = cleanPirate(formMode.mode === "reason" ? formMode.pirate : raw);
  if (!raw && formMode.mode === "add") { $("bf-error").textContent = "Enter the pirate's name."; return; }
  if (!pirate) { $("bf-error").textContent = "That isn't a pirate name (one word, letters only)."; return; }
  if (!reason) { $("bf-error").textContent = "Add a short reason, so you (and anyone you share with) remember why."; return; }
  const daysRaw = formMode.mode === "add" ? $<HTMLInputElement>("bf-days").value.trim() : "";
  const days = daysRaw ? Number(daysRaw) : null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_DAYS)) { $("bf-error").textContent = `Days is a whole number from 1 to ${MAX_DAYS}, or empty to keep them until you remove them.`; return; }
  if (andPlank) {
    const here = currentOcean();
    const cant = !client || !clientOpen ? "Open Puzzle Pirates to plank someone, or use Add to only list them."
      : ocean !== here ? `You're on the ${here} ocean, so you can't plank someone on ${ocean}. Use Add to only list them.`
      : pirate.toLowerCase() === client.pirate.toLowerCase() ? "That's you! Barney won't let you plank yourself." : "";
    $("bf-error").textContent = cant;
    if (cant || !secondClick("form")) return;
  }
  const btn = $<HTMLButtonElement>("bf-save"), plankBtn = $<HTMLButtonElement>("bf-plank");
  btn.disabled = plankBtn.disabled = true;
  const error = await setOnList(target, { pirate, ocean, reason },
    formMode.mode === "add" ? { expiresAt: days === null ? null : Date.now() + days * DAY_MS } : { edit: true });
  btn.disabled = plankBtn.disabled = false;
  if (error) { $("bf-error").textContent = error; return; }
  const wasAdd = formMode.mode === "add";
  if (wasAdd) { localStorage.setItem("ivt_add_to", target); dropRecheck(pirate); }
  closeBlockForm();
  toast(wasAdd ? `${pirate} is on ${listName(target)}${days ? ` for ${days} ${days === 1 ? "day" : "days"}` : ""}.` : `Reason updated for ${pirate}.`);
  if (andPlank) void plankByHand(pirate, true);
}

async function removeFromBlocklist(target: string, pirate: string, ocean: string) {
  const entry = (target === "my" ? myList.entries : joined.find((j) => j.id === target)?.entries ?? []).find((e) => e.pirate.toLowerCase() === pirate.toLowerCase() && e.ocean === ocean);
  const shared = target !== "my" || !!myList.sharedId;
  if (!(await confirm(`Remove ${pirate} from ${listName(target)}?${shared ? " Everyone in this shared list stops being warned about them." : ""}`, { title: "Remove from a blocklist", kind: "warning" }))) return;
  const error = await removeFromList(target, pirate, ocean);
  if (error) { toast(error, true); return; }
  if (!blocklist.find(ocean, pirate)) closeAlerts((a) => a.pirate.toLowerCase() === pirate.toLowerCase() && a.ocean === ocean);
  toast(`${pirate} was removed from ${listName(target)}.`, false, entry?.reason ? async () => {
    const back = await setOnList(target, { pirate, ocean, reason: entry.reason! }, { expiresAt: entry.expiresAt ?? null });
    toast(back ?? `${pirate} is back on ${listName(target)}.`, !!back);
  } : undefined);
}

/** A <label> holding a checkbox and its text. */
function labelWith(className: string, ...children: (Node | string)[]): HTMLLabelElement {
  const l = document.createElement("label");
  l.className = className;
  l.append(...children);
  return l;
}

// ---------- Modes: Pillage and SMH (sea monster hunts) ----------

function applyMode() {
  const smh = settings.mode === "smh";
  const show = settings.showTabs;
  const shoppes = settings.shoppesView; // over either mode: a pillage or hunt goes on being followed under it
  modeMenu.show(shoppes ? "mode-shoppes" : smh ? "mode-smh" : "mode-pillage");
  const tabBtn = (name: string) => document.querySelector<HTMLButtonElement>(`.tabs [data-tab="${name}"]`)!;
  if (SHOPPES) tabBtn("shoppes").hidden = tabBtn("highlights").hidden = !shoppes;
  tabBtn("pillage").hidden = shoppes || smh || !show.pillage;
  tabBtn("hunt").hidden = tabBtn("kraken").hidden = shoppes || !smh || !show.pillage;
  tabBtn("damage").hidden = shoppes || smh || !show.damage;
  tabBtn("crew").hidden = shoppes || !show.crew; // a shoppe has no crew: Highlights has its place
  if (tabBtn(activeTab)?.hidden) showTab("warnings");
  if (smh) void updateEnemyWindow();
  renderCrew();
}

function setMode(mode: "pillage" | "smh") {
  if (settings.shoppesView) {
    settings.shoppesView = false;
    applyMode();
    if (settings.mode === mode) { showTab(mode === "smh" ? (krakenAhead() ? "kraken" : "hunt") : "pillage"); return; }
  }
  if (settings.mode === mode) return;
  if (mode === "pillage") finishHunt("Switched to Pillage mode");
  settings.mode = mode;
  $("mode-banner").hidden = true;
  applyMode();
  showTab(mode === "smh" ? (krakenAhead() ? "kraken" : "hunt") : "pillage");
}

function showShoppes() {
  settings.shoppesView = true;
  applyMode();
  showTab("shoppes");
  void businessTab?.refresh();
}

let offeredFor: string | null = null;
/** "This looks like a monster hunt. Switch to SMH mode?" Never switches by itself. */
function offerMode(mode: "pillage" | "smh") {
  const key = `${mode}:${currentVessel ?? currentCrew ?? ""}`;
  if (offeredFor === key) return; // asked once per voyage
  offeredFor = key;
  $("mode-banner-text").textContent = mode === "smh"
    ? "This looks like a sea monster hunt. Switch to SMH mode?"
    : "This vessel is pillaging. Switch back to Pillage mode?";
  $("mode-banner-yes").dataset.mode = mode;
  $("mode-banner").hidden = false;
}

// ---------- Hunt: segment clock and gunner pay ----------

// confirmed: the game wrote its segment-end line. Only then may gunners be paid automatically (1.5.7):
// the clock alone kept "ending" segments after a run was over.
// gunners: who was ticked when it ended (fixed pay counts segments from these). me: you were ticked too.
interface SegmentLog { segment: number; at: number; amount: number; results: { pirate: string; ok: boolean; note?: string }[]; skipped?: boolean; confirmed?: boolean; gunners?: string[]; me?: boolean }
interface HuntState {
  clock: HuntClock | null;
  startedAt: number | null;
  gunners: string[];
  meGunning?: boolean; // you ticked yourself. Kept out of `gunners`, so no pay code can ever /pay you
  amount: number;
  auto: boolean;
  log: SegmentLog[];
  pending: number | null; // segment waiting to be paid
  treasure: number;
  seenGunners: string[]; // left a gun this hunt (so they're aboard, even if they boarded before us)
  leftAt?: number | null; // we left the ship: the hunt is paused, not over (1.5.7)
  payMode?: GunnerPayMode; // per segment (default) or a fixed amount when the hunt ends
  fixed?: number;          // the fixed amount per gunner
  minSegments?: number;    // segments gunned to get the fixed amount
}

/** The fixed gunner pay of a hunt that just ended: paid after it's in History (or by hand from its card). */
interface HuntBonus { amount: number; pirates: { pirate: string; segments: number }[]; short: { pirate: string; segments: number }[]; min: number;
  results: { pirate: string; ok: boolean; note?: string }[]; endedAt: number; done?: boolean }
let huntBonus: HuntBonus | null = null;
let payCmdsKey = ""; // renderPayCommands: what the "copy each /pay" list last showed
const saveHuntBonus = () => save(keyed("ivt_hunt_bonus"), huntBonus);
const newHunt = (keep?: Partial<HuntState>): HuntState =>
  ({ clock: null, startedAt: null, gunners: [], amount: keep?.amount ?? GUNNER_DEFAULTS.segment, auto: keep?.auto ?? false, log: [], pending: null, treasure: 0, seenGunners: [], leftAt: null,
    payMode: keep?.payMode ?? "segment", fixed: keep?.fixed ?? GUNNER_DEFAULTS.fixed, minSegments: keep?.minSegments ?? GUNNER_DEFAULTS.minSegments });
const fixedPay = () => hunt.payMode === "fixed";
/** Away from the ship this long and the hunt really is over. */
const LEFT_SHIP_ENDS_HUNT_MS = 30 * 60_000;
const huntActive = () => !!hunt.clock || hunt.log.length > 0;
let hunt: HuntState = newHunt();
let syncKind: "segment" | "break" = "segment";
let syncSegmentNo = 1;
let payingGunners = false;
const saveHunt = () => save(keyed("ivt_hunt"), hunt);
function loadHunt() {
  hunt = { ...newHunt(), ...load<Partial<HuntState>>(keyed("ivt_hunt"), {}) };
  huntBonus = load<HuntBonus | null>(keyed("ivt_hunt_bonus"), null);
  if (huntBonus?.done) huntBonus = null;
}

/**
 * Names seen aboard this ship (boarding, guns and other stations, greedies, chat said aboard): suggestions
 * for "Add a pirate". Someone who leaves or is planked is forgotten, and boarding another ship starts over:
 * it used to suggest anyone the log had ever named (applicants, people paid or talking in port, old ships).
 */
const namesSeen = new Map<string, number>();
function sawName(pirate: string) {
  if (pirate.toLowerCase() === client?.pirate.toLowerCase()) return;
  namesSeen.delete(pirate);
  namesSeen.set(pirate, Date.now());
  if (namesSeen.size > 300) namesSeen.delete(namesSeen.keys().next().value!);
}

/** A line the game writes at a segment end: the treasure payout, or the mercenaries' share. */
function onSegmentEndLine(at: number, amount = 0) {
  hunt.treasure += amount;
  if (hunt.clock && !catchingUp) {
    // The treasure line comes when the duty report ends: the segment itself ended REPORT_MS before (#18)
    const r = snapToEnd(hunt.clock, at - REPORT_MS);
    hunt.clock = r.clock;
    if (r.ended) { segmentEnded(r.ended, true); return; }
    confirmLastSegment(at);
  }
  saveHunt();
}

/**
 * The game's segment-end line came after the clock had already ended the segment by itself (the
 * line is written a little after the game's counter reaches 0): that segment is confirmed now.
 */
function confirmLastSegment(at: number) {
  const last = hunt.log.at(-1);
  if (!last || last.confirmed || hunt.clock?.breakEndAt == null) return;
  if (Math.abs(at - last.at) > REPORT_MS + BREAK_MS + 30_000) return;
  last.confirmed = true;
  saveHunt();
  maybeAutoPay(last.segment);
  renderHunt();
}

function huntTick() {
  if (settings.mode !== "smh") return;
  // Off the ship: the clock waits (no segments end, nothing is paid); away long enough, the hunt is over.
  if (hunt.leftAt) {
    if (Date.now() - hunt.leftAt >= LEFT_SHIP_ENDS_HUNT_MS) finishHunt("You left the ship 30 minutes ago");
    else renderHuntClock();
    return;
  }
  if (!hunt.clock) return;
  let r = tick(hunt.clock, Date.now());
  while (true) {
    hunt.clock = r.clock;
    if (r.ended) segmentEnded(r.ended, false); // by the clock alone: not confirmed by the game
    const next = tick(hunt.clock, Date.now());
    if (next.clock === hunt.clock && !next.ended) break;
    r = next;
  }
  renderHuntClock();
}

function dropSeenGunner(pirate: string) {
  if (!hunt.seenGunners.includes(pirate)) return;
  hunt.seenGunners = hunt.seenGunners.filter((g) => g !== pirate);
  saveHunt();
  renderHunt();
}

/** Suggestions for "Add a pirate": names seen in the log that aren't in the gunner list yet, newest first. */
function renderGunnerNames(listedNames?: string[]) {
  const listed = new Set((listedNames ?? [...hunt.gunners, ...hunt.seenGunners, ...aboardNow(crew).map((m) => m.pirate)]).map((n) => n.toLowerCase()));
  for (const m of gone(crew)) listed.add(m.pirate.toLowerCase()); // left or planked: not aboard
  $("gunner-names").replaceChildren(...[...namesSeen.keys()].reverse().filter((n) => !listed.has(n.toLowerCase()))
    .map((n) => el("option", { value: n })));
}

const payableGunners = () => hunt.gunners.filter((g) => g.toLowerCase() !== client?.pirate.toLowerCase());

function segmentEnded(segment: number, confirmed: boolean) {
  const known = hunt.log.find((l) => l.segment === segment);
  if (known) { // counted already (snap and tick both saw it)
    if (confirmed && !known.confirmed) { known.confirmed = true; saveHunt(); maybeAutoPay(segment); }
    return;
  }
  hunt.log.push({ segment, at: Date.now(), amount: currentAmount(), results: [], confirmed, gunners: payableGunners(), me: !!hunt.meGunning });
  if (!fixedPay()) hunt.pending = segment; // fixed pay: nothing to pay until the hunt ends
  saveHunt();
  noteAway("hunt", `Segment ${segment} ended`);
  maybeAutoPay(segment);
  renderHunt();
}

/** Automatic gunner pay: only for a segment the game itself said had ended. */
function maybeAutoPay(segment: number) {
  const entry = hunt.log.find((l) => l.segment === segment);
  if (fixedPay() || !hunt.auto || !entry?.confirmed || entry.results.length || entry.skipped || !payableGunners().length) return;
  whenFree("gunner pay", () => void payGunners(segment, false));
}

function currentAmount(): number {
  return Math.min(hunt.amount > 0 ? hunt.amount : GUNNER_DEFAULTS.segment, gunnerLimits(allowHigherPay).segment);
}

/** Fixed gunner pay, once the hunt is over: one /pay each, checked against the game's "Success" lines. */
async function payBonus(manual: boolean) {
  const b = huntBonus;
  if (!b || b.done || paying || payingGunners) return;
  const who = b.pirates.map((p) => p.pirate).filter((p) => !b.results.some((r) => r.ok && r.pirate === p));
  if (!who.length) return;
  if (!manual && (await isIdle())) { $("paycard-status").textContent = "Not paid automatically: you've been away from the keyboard. Use Pay when you're back."; return; }
  const amount = Math.min(b.amount, gunnerLimits(allowHigherPay).fixed);
  const okBefore = b.results.filter((r) => r.ok).length;
  payingGunners = true;
  paying = true;
  $("paycard-status").textContent = "Paying…";
  renderHunt();
  let stopped = false;
  for (const pirate of who) {
    if (huntBonus !== b) break; // Undo or Don't pay meanwhile
    let result: PayResult;
    try {
      // The same safe typing as per-segment pay: waits while you type, skips anyone paid by hand since the hunt ended
      result = await payOne(pirate, amount, b.endedAt, manual);
    } catch (e) {
      result = { ok: false, note: String(e) === "not_in_front" ? "Another program was in front of the game" : String(e), stop: true };
      noteError("gunner pay", String(e));
    }
    b.results = [...b.results.filter((r) => r.pirate !== pirate), { pirate, ok: result.ok, note: result.note }];
    saveHuntBonus();
    renderHunt();
    if (result.stop) { stopped = true; break; }
  }
  payingGunners = false;
  paying = false;
  const ok = b.results.filter((r) => r.ok);
  // History: add what was paid to that hunt's gunner pay
  const entry = historyEntries.find((h) => h.kind === "hunt" && h.endedAt === b.endedAt);
  if (entry && entry.kind === "hunt" && ok.length > okBefore) { entry.gunnerPay = (entry.gunnerPay ?? 0) + (ok.length - okBefore) * amount; save(keyed("ivt_history"), historyEntries); renderHistory(); }
  if (ok.length === b.pirates.length) b.done = true;
  const stopNote = stopped ? b.results.filter((r) => !r.ok).at(-1)?.note : null;
  $("paycard-status").textContent = b.done ? "" : stopNote ? `Stopped: ${stopNote} The rest wait for Pay.` : "Not everyone was paid. Pay tries the rest again.";
  noteAway("hunt", `Hunt pay: paid ${ok.length} ${ok.length === 1 ? "gunner" : "gunners"} ${poe(amount)} each`);
  if (b.done) $("hunt-over-text").textContent += ` Gunners paid: ${ok.map((r) => r.pirate).join(", ")}, ${poe(amount)} each.`;
  saveHuntBonus();
  if (b.done) huntBonus = null;
  renderHunt();
}

/** Gunners of a segment still to pay: ticked, and not paid for it yet (Pay again never pays anyone twice). */
const unpaidGunners = (entry: SegmentLog) => payableGunners().filter((g) => !entry.results.some((r) => r.ok && r.pirate.toLowerCase() === g.toLowerCase()));

async function payGunners(segment: number, manual: boolean) {
  const entry = hunt.log.find((l) => l.segment === segment);
  if (!entry || paying || payingGunners) return;
  const who = unpaidGunners(entry);
  if (!who.length) return;
  // Like every automatic action: never while the officer is away from the keyboard
  if (!manual && (await isIdle())) { $("paycard-status").textContent = "Not paid automatically: you've been away from the keyboard. Use Pay when you're back."; return; }
  payingGunners = true;
  paying = true;
  $("paycard-status").textContent = "Paying…";
  renderHunt();
  let stopped = false;
  for (const pirate of who) {
    let result: PayResult;
    try {
      result = await payOne(pirate, entry.amount, entry.at, manual);
    } catch (e) {
      result = { ok: false, note: String(e) === "not_in_front" ? "Another program was in front of the game" : String(e), stop: true };
      noteError("gunner pay", String(e));
    }
    entry.results = [...entry.results.filter((r) => r.pirate.toLowerCase() !== pirate.toLowerCase()), { pirate, ok: result.ok, note: result.note }];
    saveHunt();
    renderHunt();
    if (result.stop) { stopped = true; $("paycard-status").textContent = `Stopped: ${result.note} The rest wait for Pay.`; break; }
  }
  payingGunners = false;
  paying = false;
  // Everyone paid: the card goes. Otherwise it stays, so Pay can finish the rest (only those not paid).
  if (hunt.pending === segment && !unpaidGunners(entry).length) hunt.pending = null;
  if (!stopped) $("paycard-status").textContent = unpaidGunners(entry).length ? "Not everyone was paid. Pay tries the rest again." : "";
  const ok = entry.results.filter((r) => r.ok).length;
  noteAway("hunt", `Segment ${segment}: paid ${ok} ${ok === 1 ? "gunner" : "gunners"} ${poe(entry.amount)} each`);
  saveHunt();
  renderHunt();
}

function skipSegment(segment: number) {
  const entry = hunt.log.find((l) => l.segment === segment);
  if (entry) entry.skipped = true;
  if (hunt.pending === segment) hunt.pending = null;
  saveHunt();
  renderHunt();
}

/** The last hunt that ended, for a few minutes: Undo puts it back (and takes it out of History). */
let huntUndo: { hunt: HuntState; entry: HistoryEntry | null; until: number } | null = null;
const HUNT_UNDO_MS = 10 * 60_000;

/**
 * The hunt is over: the booty was divided, the voyage changed, a ferry, 30 minutes off the ship, the
 * mode switched back, or "End this hunt". It goes to History, and a card says so, with Undo.
 */
function finishHunt(reason = "Hunt ended", byGame = false) {
  if (!hunt.startedAt && !hunt.log.length && !hunt.clock) return;
  const endedAt = Date.now();
  let entry: HistoryEntry | null = null;
  if (hunt.log.length) {
    entry = {
      kind: "hunt", endedAt,
      minutes: hunt.startedAt ? Math.round((Date.now() - hunt.startedAt) / 60_000) : null,
      segments: hunt.log.length, treasure: hunt.treasure,
      gunnerPay: hunt.log.reduce((s, l) => s + l.results.filter((r) => r.ok).length * l.amount, 0),
    };
    addHistory(entry);
    const { segments, gunnerPay } = entry;
    details(() => runBook.atlantis(segments, gunnerPay, endedAt, hunt.startedAt));
  }
  huntUndo = { hunt: structuredClone(hunt), entry, until: Date.now() + HUNT_UNDO_MS };
  // Fixed gunner pay: due now, to everyone with the minimum segments. Paid by itself only when the game
  // ended the hunt (the division or a voyage change), never for a hunt the officer ended or walked away from.
  if (fixedPay() && hunt.log.length && !huntBonus) {
    const r = fixedPayout(hunt.log, hunt.minSegments ?? 1);
    const amount = Math.min(hunt.fixed ?? GUNNER_DEFAULTS.fixed, gunnerLimits(allowHigherPay).fixed);
    if (r.paid.length) {
      huntBonus = { amount, pirates: r.paid, short: r.short, min: r.min, results: [], endedAt };
      saveHuntBonus();
      if (hunt.auto && byGame) whenFree("gunner pay", () => void payBonus(false));
    }
  }
  const segs = hunt.log.length;
  $("hunt-over-text").textContent = `${reason}. Hunt over: ${segs} ${segs === 1 ? "segment" : "segments"}${hunt.treasure ? `, ${poe(hunt.treasure)} PoE treasure` : ""}.${entry ? " Saved to History." : ""}`;
  $("hunt-over").hidden = false;
  noteAway("hunt", `Hunt over (${reason.toLowerCase()})`);
  hunt = newHunt(hunt);
  saveHunt();
  renderHunt();
}

/** Undo the hunt that just ended: back as it was, and out of History. */
function undoFinishHunt() {
  if (!huntUndo || Date.now() > huntUndo.until) { $("hunt-over").hidden = true; return; }
  const i = huntUndo.entry ? historyEntries.indexOf(huntUndo.entry) : -1;
  if (i >= 0) { historyEntries.splice(i, 1); save(keyed("ivt_history"), historyEntries); renderHistory(); details(() => runBook.drop("atlantis")); }
  if (huntBonus && !huntBonus.results.length) { huntBonus = null; saveHuntBonus(); } // not paid yet: it waits for the real end
  hunt = { ...huntUndo.hunt, leftAt: null, clock: aboard === NOT_ABOARD ? null : huntUndo.hunt.clock };
  huntUndo = null;
  $("hunt-over").hidden = true;
  saveHunt();
  renderHunt();
}

function renderHuntClock() {
  const box = $("hunt-clock");
  if (hunt.leftAt) {
    const left = Math.max(0, LEFT_SHIP_ENDS_HUNT_MS - (Date.now() - hunt.leftAt));
    $("hunt-seg").textContent = "Paused: you left the ship";
    $("hunt-left").textContent = "–";
    $("hunt-phase").textContent = `Nothing is paid while you're away. Back aboard, sync the counter again. The hunt ends by itself in ${Math.ceil(left / 60_000)} min.`;
    box.className = "hunt-clock paused";
    return;
  }
  if (!hunt.clock) {
    $("hunt-seg").textContent = "Not synced yet";
    $("hunt-left").textContent = "–";
    $("hunt-phase").textContent = "Type the game's counter below to start.";
    box.className = "hunt-clock";
    return;
  }
  const v = huntView(hunt.clock, Date.now());
  box.className = `hunt-clock ${v.phase}`;
  $("hunt-seg").textContent = `Segment ${v.segment}`;
  $("hunt-left").textContent = v.phase === "pete" ? "…" : mmss(v.leftMs);
  $("hunt-phase").textContent = v.phase === "segment" ? "until the break"
    : v.phase === "report" ? "duty report, then the break"
    : v.phase === "break" ? "break: next segment soon"
    : "Purser Pete is checking: the break waits for him";
}

function renderHunt() {
  renderHuntClock();
  extras.renderBooty();
  $("hunt-sync").hidden = !!hunt.clock && !resyncOpen;
  $("hunt-resync").hidden = !hunt.clock || resyncOpen;
  $("hunt-started").hidden = !hunt.clock || resyncOpen;
  $("sync-seg").classList.toggle("on", syncKind === "segment");
  $("sync-break").classList.toggle("on", syncKind === "break");
  $("sync-seg-no").textContent = String(syncSegmentNo);

  // Gunners: ticked gunners first, then pirates seen leaving a gun since the hunt started. Everyone else
  // aboard is always folded away under "Others aboard", so the open list only holds real gunners.
  const me = client?.pirate.toLowerCase();
  const byName = (a: string, b: string) => a.localeCompare(b);
  const ticked = [...new Set(hunt.gunners)].filter((n) => n.toLowerCase() !== me).sort(byName);
  const onGun = hunt.seenGunners.filter((n) => !ticked.includes(n) && n.toLowerCase() !== me).sort(byName);
  const others = aboardNow(crew).map((m) => m.pirate).filter((n) => !ticked.includes(n) && !onGun.includes(n) && n.toLowerCase() !== me).sort(byName);
  const fold = others.length > 0;
  const names = [...ticked, ...onGun, ...(fold ? [] : others)];
  const gunnerItem = (n: string): HTMLLIElement => {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = hunt.gunners.includes(n);
    box.addEventListener("change", () => {
      hunt.gunners = box.checked ? [...new Set([...hunt.gunners, n])] : hunt.gunners.filter((g) => g !== n);
      saveHunt();
      renderHunt();
    });
    return el("li", {}, labelWith("check", box, ` ${n}`));
  };
  const items: HTMLElement[] = names.map(gunnerItem);
  if (fold) {
    const wasOpen = ($("gunner-list").querySelector("details.others") as HTMLDetailsElement | null)?.open ?? false;
    const det = el("details", { className: "others" }, el("summary", { textContent: `Others aboard (${others.length})` }),
      el("ul", { className: "gunners" }, ...others.map(gunnerItem)));
    det.open = wasOpen;
    items.push(el("li", { className: "others-wrap" }, det));
  }
  if (!names.length && !fold) items.push(el("li", { className: "quiet", textContent: "No gunners seen yet. They show up when they leave a gun once the hunt has started; add anyone by name below." }));
  // You, always first: ticking yourself only says you're gunning, nobody is paid for it
  if (client) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!hunt.meGunning;
    box.addEventListener("change", () => { hunt.meGunning = box.checked; saveHunt(); renderHunt(); });
    items.unshift(el("li", {}, labelWith("check", box, ` ${client.pirate} (you, not paid)`)));
  }
  $("gunner-list").replaceChildren(...items);
  renderGunnerNames(names);

  renderGunnerPayRules();

  // Pay card for the segment that just ended.
  const card = $("hunt-paycard");
  const pending = hunt.pending !== null ? hunt.log.find((l) => l.segment === hunt.pending) : undefined;
  card.hidden = !pending && !huntBonus;
  $("paycard-skip").textContent = huntBonus ? "Don't pay" : "Skip this segment";
  if (huntBonus) {
    // The fixed pay of the hunt that just ended
    const b = huntBonus;
    const left = b.pirates.filter((p) => !b.results.some((r) => r.ok && r.pirate === p.pirate));
    const failed = b.results.filter((r) => !r.ok);
    $("paycard-title").textContent = "Hunt over: gunner pay";
    $("paycard-who").textContent = `Pay ${left.map((p) => `${p.pirate} (${p.segments})`).join(", ")} ${poe(b.amount)} each (${poe(b.amount * left.length)} PoE). In brackets: segments gunned.`;
    $("paycard-note").textContent = [
      b.short.length ? `Not paid, fewer than ${b.min} segments: ${b.short.map((p) => `${p.pirate} (${p.segments})`).join(", ")}.` : "",
      failed.length ? `Didn't go through: ${failed.map((r) => r.pirate).join(", ")}.` : "",
    ].filter(Boolean).join(" ");
    $<HTMLButtonElement>("paycard-pay").disabled = !left.length || payingGunners || paying;
    $("paycard-pay").textContent = payingGunners ? "Paying…" : `Pay ${left.length} ${left.length === 1 ? "gunner" : "gunners"}`;
  } else if (pending) {
    const who = unpaidGunners(pending);
    $("paycard-title").textContent = `Segment ${pending.segment} ended`;
    $("paycard-who").textContent = who.length
      ? `Pay ${who.join(", ")} ${poe(pending.amount)} each (${poe(pending.amount * who.length)} PoE).`
      : hunt.meGunning && !payableGunners().length ? "Only you are ticked, so there's nobody to pay."
      : "No gunners ticked yet. Tick them below, then pay.";
    $<HTMLButtonElement>("paycard-pay").disabled = !who.length || payingGunners || paying;
    $("paycard-pay").textContent = payingGunners ? "Paying…" : `Pay ${who.length || ""} ${who.length === 1 ? "gunner" : "gunners"}`.replace("  ", " ");
    $("paycard-note").textContent = hunt.auto && !pending.confirmed && !pending.results.length
      ? "Not paid automatically: the game hasn't confirmed this segment ended yet. Pay by hand if it did." : "";
  }

  $("hunt-log").replaceChildren(...[...hunt.log].reverse().map((l) => {
    const ok = l.results.filter((r) => r.ok);
    const bad = l.results.filter((r) => !r.ok);
    const text = l.skipped ? `Segment ${l.segment}: not paid` : l.results.length
      ? `Segment ${l.segment}: paid ${ok.map((r) => r.pirate).join(", ") || "nobody"} ${poe(l.amount)} each${bad.length ? `; not paid: ${bad.map((r) => r.pirate).join(", ")}` : ""}${l.me ? "; you gunned too" : ""}`
      : hunt.pending === l.segment ? `Segment ${l.segment}: waiting to pay`
      : `Segment ${l.segment}: ${l.me || l.gunners?.length ? `gunned by ${[...(l.me ? ["you"] : []), ...(l.gunners ?? [])].join(", ")}` : "no gunners ticked"}`;
    return el("li", { className: l.skipped ? "skipped" : bad.length ? "failed" : l.results.length ? "paid" : "", textContent: text });
  }));
  $("hunt-empty").hidden = hunt.log.length > 0;
  renderPayCommands();
}

// 1.6.0: pay by hand. One /pay per gunner still owed, to copy and paste in the game's chat. A payment made
// by hand is counted as soon as the game says "Success" (onPaymentEvent), and auto-pay never pays anyone twice.
function renderPayCommands() {
  const pending = hunt.pending !== null ? hunt.log.find((l) => l.segment === hunt.pending) : undefined;
  const b = huntBonus;
  const who = b ? b.pirates.map((p) => p.pirate).filter((p) => !b.results.some((r) => r.ok && r.pirate === p)) : pending ? unpaidGunners(pending) : [];
  const amount = b ? b.amount : pending?.amount ?? 0;
  $("paycard-cmds-box").hidden = !who.length;
  const key = `${amount}|${who.join(",")}`;
  if (key === payCmdsKey) return; // keep "Copied" showing while nothing changed
  payCmdsKey = key;
  $("paycard-cmds").replaceChildren(...who.map((pirate) => {
    const cmd = payCommand(pirate, amount);
    const copy = el("button", { className: "secondary small-btn", type: "button", textContent: "Copy" });
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(cmd); copy.textContent = "Copied"; $("paycard-status").textContent = `Copied ${cmd}. Paste it in the game's chat.`; }
      catch { $("paycard-status").textContent = "Couldn't copy."; }
    });
    return el("li", {}, el("code", { textContent: cmd }), copy);
  }));
}

/** A gunner paid by hand ("Success" in the log, not typed by the app): counts for the segment or the hunt's pay. */
function noteHandPaidGunner(pirate: string, amount: number): boolean {
  if (settings.mode !== "smh" || payingGunners) return false;
  const k = pirate.toLowerCase();
  const b = huntBonus;
  if (b && !b.done && amount === b.amount && b.pirates.some((p) => p.pirate.toLowerCase() === k) && !b.results.some((r) => r.ok && r.pirate.toLowerCase() === k)) {
    b.results = [...b.results.filter((r) => r.pirate.toLowerCase() !== k), { pirate: b.pirates.find((p) => p.pirate.toLowerCase() === k)!.pirate, ok: true, note: "by hand" }];
    saveHuntBonus();
    return true;
  }
  const pending = hunt.pending !== null ? hunt.log.find((l) => l.segment === hunt.pending) : undefined;
  const g = pending && amount === pending.amount ? unpaidGunners(pending).find((x) => x.toLowerCase() === k) : undefined;
  if (!pending || !g) return false;
  pending.results = [...pending.results.filter((r) => r.pirate.toLowerCase() !== k), { pirate: g, ok: true, note: "by hand" }];
  if (!unpaidGunners(pending).length) hunt.pending = null;
  saveHunt();
  return true;
}

function huntReport() { return huntReportLines(huntPaid(hunt.log, huntBonus), !hunt.clock); }
onPostClick("hunt-report-post", async () => {
  const lines = huntReport();
  $("hunt-report-status").textContent = "Posting…";
  $("hunt-report-status").textContent = await postLines(lines, true);
});
$("hunt-report-copy").addEventListener("click", () => void copyLines("hunt-lines", $("hunt-report-status"), huntReport(), "Pay report"));
$("hunt-lines-hide").addEventListener("click", () => { $("hunt-lines").hidden = true; $("hunt-report-status").textContent = ""; });
let resyncOpen = false;

function syncHunt() {
  const ms = parseCounter($<HTMLInputElement>("sync-time").value);
  if (ms === null || (syncKind === "break" && ms > 60_000)) {
    $("sync-error").textContent = syncKind === "break" ? "Type the break counter, 1:00 or less (e.g. 0:40)." : "Type the counter as minutes:seconds, 10:30 or less (e.g. 5:12).";
    return;
  }
  $("sync-error").textContent = "";
  const now = Date.now();
  // Keep segment numbers going when resyncing mid-hunt.
  const seg = hunt.clock && resyncOpen ? huntView(hunt.clock, now).segment : syncSegmentNo;
  hunt.clock = syncKind === "segment" ? syncSegment(now, ms, seg) : syncBreak(now, ms, seg);
  hunt.startedAt ??= now;
  resyncOpen = false;
  $<HTMLInputElement>("sync-time").value = "";
  saveHunt();
  renderHunt();
}

// ---------- History ----------

let historyEntries: HistoryEntry[] = [];
const loadHistory = () => { historyEntries = load<HistoryEntry[]>(keyed("ivt_history"), []); };
function addHistory(e: HistoryEntry) {
  historyEntries.unshift(e);
  historyEntries.splice(200);
  save(keyed("ivt_history"), historyEntries);
  renderHistory();
}

/**
 * The details of each run (1.8), for the full history page to come: small writes to a database on this PC, nothing is
 * read back. If one fails, only the details are missing: the pillage itself carries on.
 */
const loadRunNotes = () => load<RunNotes | null>(keyed("ivt_run_notes"), null);
const runBook = new RunBook({
  who: profileKey,
  me: () => client?.pirate ?? null,
  vessel: () => currentVessel,
  ship: () => (clientState.vessel && clientState.vessel.name === currentVessel ? clientState.vessel.ship : currentVessel ? vesselTypes[currentVessel] : null) ?? null,
  crew: () => { const here = aboardNow(crew); return { aboard: here.map((m) => m.pirate), jobbers: here.filter((m) => m.role === "jobber").map((m) => m.pirate) }; }, // who left during a pillage is in the pillage itself
  put: (run) => void putRun(run).then(historyChanged).catch((e) => noteError("run details", String(e))),
  remove: (id) => void removeRun(id).then(historyChanged).catch((e) => noteError("run details", String(e))),
  keep: (notes) => save(keyed("ivt_run_notes"), notes),
}, loadRunNotes());
/** Whatever goes wrong with the details, reading the chat log and paying carry on. */
function details<T>(work: () => T): T | undefined {
  try { return work(); } catch (e) { noteError("run details", String(e)); return undefined; }
}
const extras = setupExtras({
  who: profileKey, pillage: () => tracker.pillage, pillageId: () => runBook.notes.pillageId, atlantisId: () => runBook.atlantisId(), isAtlantis: () => void details(() => runBook.isAtlantis()), counted: () => void bugle.counted(),
  logPath: () => settings.logPath || null, readLog: (path, offset) => invoke("read_log", { path, offset }), ships: () => vesselTypes,
  openWindow: () => invoke("open_history_window"), fresh: () => { renderHistory(); renderCrew(); }, error: noteError,
});
const businessTab = SHOPPES ? setupBusinessTab({ who: clientKey, openWindow: () => invoke("open_business_window"), error: noteError }) : null;
const pages = setupPages({ who: clientKey, error: noteError, signIn: async () => {
  const r = await signIn(); // without joining the Discord server: that's only offered on the Warnings tab
  renderStatus();
  if (r.ok) { localStorage.removeItem("ivt_banned"); listsError = null; void syncLists(); return null; }
  return r.error === "timeout" ? "Sign-in took too long. Try again." : r.error === "banned" ? BANNED_TEXT : "Sign-in didn't finish. Try again.";
} });
if (SHOPPES) { setupPhone({ error: noteError }); setupSharing({ error: noteError }); }
const badges = setupBadges({ who: clientKey, busy: () => battleInProgress(), sendPage: pages.send, openPage: () => document.querySelector<HTMLElement>("#you-page")!.click(), error: noteError });
const newIn20 = setupNew({ shoppes: () => showShoppes(), kraken: () => { setMode("smh"); showTab("kraken"); }, bugle: () => { showTab(settings.mode === "smh" ? "hunt" : "pillage"); bugle.show(); }, closed: () => renderCoffee() });
const greediesPaid = () => summarize(tracker.pillage, paid, rules.battles).paid;

/** When the booty is divided, the pillage goes into History (once). */
function recordPillage() {
  const p = tracker.pillage;
  if (!p.battles.length) return;
  const key = `${p.startedAt ?? p.battles[0].startedAt}|${p.endedAt}`;
  if (localStorage.getItem(keyed("ivt_history_last")) === key) return;
  localStorage.setItem(keyed("ivt_history_last"), key);
  const sum = summarize(p, paid, rules.battles);
  addHistory({ kind: "pillage", endedAt: Date.now(), minutes: sum.minutes, battles: sum.battles, won: sum.won, lost: sum.lost,
    plunder: sum.plunder, greedies: sum.greedies, top: sum.top?.pirate ?? null, topGreedies: sum.top?.greedies ?? 0, paid: sum.paid,
    counted: rules.battles, run: runBook.notes.pillageId });
}

let historyView = false;
function renderHistory() {
  $("view-now").classList.toggle("on", !historyView);
  $("view-history").classList.toggle("on", historyView);
  $("history").hidden = !historyView;
  $("pillage-now").hidden = historyView;
  if (!historyView) return;
  const st = weekStats(historyEntries, Date.now());
  const fmtMin = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  const big = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${Math.round(n / 1000)}k` : poe(n));
  const stat = (b: string, t: string) => el("div", {}, el("b", { textContent: b }), el("span", { textContent: t }));
  $("history-stats").replaceChildren(
    stat(String(st.pillages), `pillages this week${st.hunts ? ` (+${st.hunts} ${st.hunts === 1 ? "hunt" : "hunts"})` : ""}`),
    stat(`${st.won} / ${st.battles}`, "battles won"),
    stat(big(st.plunder), "PoE plunder and treasure"),
    stat(st.avgMinutes === null ? "–" : fmtMin(st.avgMinutes), "average length"),
  );
  // From the saved runs, once there are any this week: your own cut instead of the plunder, and Kraken's blood
  const saved = extras.summary(), week = saved?.week;
  if (week?.pillages) $("history-stats").replaceChildren(
    stat(week.typical === null ? "–" : poe(Math.round(week.typical)), "PoE per pirate, typical battle"),
    stat(`${Math.round((100 * week.won) / Math.max(1, week.battles))}%`, "battles won"),
    stat(String(week.kb), week.kbOf ? `Kraken's blood, ${week.kbOf} ${week.kbOf === 1 ? "battle" : "battles"} recorded` : "Kraken's blood, none recorded yet"),
    stat(String(week.pillages), week.pillages === 1 ? "pillage this week" : "pillages this week"),
  );
  // Each entry's saved run. What was deleted in the full history, or was somebody else's, isn't listed here either.
  const detail = (e: HistoryEntry) => {
    if (e.kind === "sink") return undefined; // sink runs aren't in the full history
    const kind = e.kind === "hunt" ? "atlantis" : e.kind;
    return saved?.runs.find((r) => (e.kind === "pillage" && e.run ? r.id === e.run : r.kind === kind && Math.abs(r.endedAt - e.endedAt) < 10 * 60_000));
  };
  const listed = historyEntries.filter((e) => !detail(e)?.hidden);
  $("history-best").textContent = st.best ? `Best this week: ${new Date(st.best.endedAt).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${poe(st.best.plunder)} PoE.` : "";
  const when = (t: number) => new Date(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const own = (e: HistoryEntry) => { const d = detail(e); return d && d.own ? el("li", {}, el("div", {}, el("b", { textContent: when(e.endedAt) }), el("span", { className: "quiet small",
    textContent: `${d.about ? `${d.about}. ` : ""}${e.kind === "pillage" ? `${e.won} of ${e.battles} won` : ""}` })), el("div", { className: "num" }, poe(d.own), el("span", { className: "quiet small", textContent: "your PoE" }))) : null; };
  $("history-list").replaceChildren(...listed.slice(0, 50).map((e) => e.kind === "pillage" && own(e) ? own(e)!
    : e.kind === "pillage"
    ? el("li", {}, el("div", {}, el("b", { textContent: when(e.endedAt) }), el("span", { className: "quiet small", textContent: `${e.battles} battles, ${e.won} won${e.minutes !== null ? `. ${fmtMin(e.minutes)}` : ""}` })),
        el("div", { className: "num" }, poe(e.plunder), el("span", { className: "quiet small", textContent: topText(e) })))
    : e.kind === "kraken"
    ? el("li", {}, el("div", {}, el("b", {}, el("span", { className: "tag", textContent: "Kraken" }), when(e.endedAt)), el("span", { className: "quiet small", textContent: `${e.entries} ${e.entries === 1 ? "entry" : "entries"}${e.minutes !== null ? `. ${fmtMin(e.minutes)} in lairs` : ""}` })),
        el("div", { className: "num" }, `${e.eggs} ${e.eggs === 1 ? "egg" : "eggs"}`, el("span", { className: "quiet small", textContent: `${e.pods} ${e.pods === 1 ? "pod" : "pods"}, ${e.ink} ink, ${e.other} other` })))
    : e.kind === "sink"
    ? el("li", {}, el("div", {}, el("b", {}, el("span", { className: "tag", textContent: "Sink run" }), when(e.endedAt)), el("span", { className: "quiet small", textContent: `${e.ships.length} ${e.ships.length === 1 ? "ship" : "ships"} sunk, ${e.pirates} ${e.pirates === 1 ? "pirate" : "pirates"}` })),
        el("div", { className: "num" }, poe(e.kept), el("span", { className: "quiet small", textContent: `${poe(e.price)} a sink` })))
    : el("li", {}, el("div", {}, el("b", {}, el("span", { className: "tag", textContent: "SMH" }), when(e.endedAt)), el("span", { className: "quiet small", textContent: `${e.segments} segments${e.minutes !== null ? `. ${fmtMin(e.minutes)}` : ""}` })),
        el("div", { className: "num" }, poe(e.treasure), el("span", { className: "quiet small", textContent: `gunner pay ${poe(e.gunnerPay)}` })))));
  $("history-empty").hidden = listed.length > 0;
}

// ---------- While you were away ----------

const AWAY_AFTER_S = 180;
type AwayKind = "tell" | "job" | "warn" | "won" | "lost" | "hunt" | "blockade";
let away: { since: number | null; items: { kind: AwayKind; text: string }[] } = { since: null, items: [] };
const AWAY_LABEL: Record<AwayKind, string> = { tell: "Tell", job: "Applied", warn: "Blocklist", won: "Battle", lost: "Battle", hunt: "Hunt", blockade: "Blockade" };

/** What Barney's waiting game says when it stops for the real one (waiting.ts). A finished battle can wait. */
const NEEDS_YOU: Partial<Record<AwayKind, string>> = { tell: "A tell came in", job: "Somebody wants to job", warn: "Blocklist warning", hunt: "News from the hunt", blockade: "A blockade is coming up" };
function noteAway(kind: AwayKind, text: string) {
  const needs = NEEDS_YOU[kind];
  if (needs && !catchingUp) waiting.needsYou(needs, text, (kind === "warn" || kind === "blockade") && settings.sound); // those two sound by themselves
  if (away.since === null || catchingUp) return;
  away.items.push({ kind, text });
  away.items.splice(0, Math.max(0, away.items.length - 40));
}

async function checkAway() {
  const idle = await invoke<number>("idle_seconds").catch(() => 0);
  if (away.since === null && idle >= AWAY_AFTER_S) {
    away = { since: Date.now() - idle * 1000, items: [] };
  } else if (away.since !== null && idle < 15) {
    if (away.items.length) { lastAwayItems = away.items; renderAway(Math.round((Date.now() - away.since) / 60_000)); }
    away = { since: null, items: [] };
  }
}

function renderAway(minutes: number) {
  $("away-for").textContent = `${minutes} min`;
  $("away-list").replaceChildren(...lastAwayItems.splice(0).map((i) => el("li", {}, el("span", { className: `k ${i.kind}`, textContent: AWAY_LABEL[i.kind] }), el("span", { textContent: i.text }))));
  $("away").hidden = false;
}
let lastAwayItems: { kind: AwayKind; text: string }[] = [];

// ---------- Crew skills (public Yoweb pages) ----------

type SkillCacheEntry = { at: number; skills?: Partial<Record<DutySkill, SkillRating>>; error?: string };
const skillCache: Record<string, SkillCacheEntry> = load("ivt_skills", {});
const SKILL_FRESH_MS = 24 * 3_600_000;
const SKILL_RETRY_MS = 3_600_000;
const SHORT: Record<DutySkill, string> = { Sailing: "Sail", Rigging: "Rig", Carpentry: "Carp", Patching: "Patch", Bilging: "Bilge",
  "Duty Navigation": "DNav", Gunning: "Gun", Swordfighting: "SF", Rumble: "Rumble" };
const skillKey = (ocean: string, pirate: string) => `${ocean}:${pirate}`.toLowerCase();
let skillQueue: string[] = [];
let lookingUp = false;

function wantSkills(pirate: string) {
  const ocean = currentOcean();
  if (!ocean || !settings.skills.length) return;
  const k = skillKey(ocean, pirate);
  const c = skillCache[k];
  if (c && Date.now() - c.at < (c.error ? SKILL_RETRY_MS : SKILL_FRESH_MS)) return;
  if (!skillQueue.includes(k)) skillQueue.push(k);
}

/** One Yoweb page at a time, 6 seconds apart, whether it's skills or trophies: no faster than someone clicking through
 *  the pages. A pirate typed into the trophy lookup goes first. */
const YOWEB_GAP_MS = 6000;
let lookedUpAt = 0;
async function lookupNext() {
  if (lookingUp || Date.now() - lookedUpAt < YOWEB_GAP_MS) return;
  const job = trophies.next(true) ?? (skillQueue.length ? null : trophies.next(false));
  if (!job && !skillQueue.length) return;
  lookingUp = true;
  lookedUpAt = Date.now();
  if (job) await trophies.lookup(job).finally(() => { lookingUp = false; });
  else await lookupNextSkill();
}

async function lookupNextSkill() {
  const k = skillQueue.shift()!;
  const [ocean, pirate] = k.split(":");
  const name = pirate.charAt(0).toUpperCase() + pirate.slice(1);
  try {
    const html = await invoke<string>("fetch_pirate_page", { ocean, pirate: name });
    skillCache[k] = { at: Date.now(), skills: parseSkills(html) };
  } catch (e) {
    skillCache[k] = { at: Date.now(), error: String(e) };
    noteError("yoweb", String(e));
  }
  save("ivt_skills", skillCache);
  lookingUp = false;
  renderCrew();
}

/** Kraken trophies on the Crew tab (SMH mode, 1.8): trophytab.ts */
const CHAT_NAMES: Partial<Record<ChatChannel, string>> = { say: "local", shout: "local", flagofficer: "flag officer", flagbroadcast: "flag" };
const trophies = setupTrophies({
  active: () => settings.mode === "smh",
  ocean: () => currentOcean() ?? null,
  applicants: () => applicantsNow(crew),
  jobbers: () => aboardNow(crew).filter((m) => m.role === "jobber").map((m) => m.pirate),
  aboard: (pirate) => aboardNow(crew).some((m) => m.pirate.toLowerCase() === pirate.toLowerCase()),
  listed: (pirate) => { const ocean = currentOcean(); return ocean ? blocklist.find(ocean, pirate)?.reason ?? null : null; },
  skills: (pirate) => ratesFor(pirate),
  shortcut: () => (settings.shortcutsOn && shortcutMap.lookUp && !shortcutErrors.lookUp ? prettyKeys(shortcutMap.lookUp) : null),
  changed: () => renderCrew(),
  hurry: () => void lookupNext(),
  error: (text) => noteError("yoweb", text),
});

function ratesFor(pirate: string): HTMLElement | null {
  const picked = settings.skills;
  const ocean = currentOcean();
  if (!picked.length || !ocean) return null;
  wantSkills(pirate);
  const c = skillCache[skillKey(ocean, pirate)];
  const box = el("div", { className: "rates" });
  for (const sk of picked) {
    const r = c?.skills?.[sk];
    const chip = el("span", { className: `rate ${r ? `r${r.rank}` : "unknown"}` }, el("span", { className: "sk", textContent: SHORT[sk] }),
      r ? r.standing : c?.error ? "?" : c ? "–" : "…");
    chip.title = r ? `${sk}: ${r.experience ? `${r.experience}/` : ""}${r.standing}${r.archipelago ? ` (archipelago: ${r.archipelago})` : ""}`
      : c?.error ? `${sk}: couldn't read their Yoweb page` : c ? `${sk}: not on their Yoweb page` : `${sk}: looking up…`;
    box.append(chip);
  }
  return box;
}

function renderSkillPicker() {
  const picked = settings.skills;
  $("skill-summary").textContent = picked.length ? picked.join(", ") : "none";
  $("skill-chips").replaceChildren(...DUTY_SKILLS.map((sk): HTMLLabelElement => {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = picked.includes(sk);
    box.addEventListener("change", () => {
      settings.skills = box.checked ? [...settings.skills, sk] : settings.skills.filter((x) => x !== sk);
      renderSkillPicker();
      renderCrew();
    });
    return labelWith(`chip${picked.includes(sk) ? " on" : ""}`, box, ` ${sk}`);
  }));
}

// ---------- Getting started checklist ----------

function renderChecklist() {
  const items = [
    { done: lastLineReadAt !== null || logHasLines, text: "Turn on chat logging in the game", page: "chat-log",
      how: "Ye → Options → Chat → Chat logging. This ticks itself once new lines appear in your log." },
    { done: !!getToken(), text: "Join us on Discord (optional)", how: "Barnacle works without it. Signing in is for sharing blocklists and getting your tells as Discord DMs.",
      action: "Join", run: () => openGuide(GUIDE_STEPS.indexOf("community")), page: "sign-in" },
    { done: !!settings.logPath, text: client ? `Find ${client.pirate}'s chat log` : "Find your chat log",
      how: client ? "Found by itself once chat logging is on. Saved somewhere unusual? Choose it." : "Found by itself once the game is open and chat logging is on.",
      action: "Choose", run: () => void chooseLog(), page: "chat-log" },
    { done: !!client, text: "Open Puzzle Pirates", how: "The app finds the game window by itself." },
    { done: settings.dock !== "off", text: "Dock the app beside the game (optional)", how: "", action: "Settings", run: () => showTab("settings"), page: "setup" },
  ] as { done: boolean; text: string; how: string; action?: string; run?: () => void; page?: string }[];
  const hidden = localStorage.getItem("ivt_checklist_hidden") === "1";
  // The dock step is optional: the list goes away once the required steps are done
  $("checklist").hidden = hidden || items.filter((i) => !i.text.includes("(optional)")).every((i) => i.done);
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
    const url = i.page ? help(i.page) : null;
    if (!i.done && url) {
      const b = el("button", { className: "link small", textContent: "How?" });
      b.addEventListener("click", () => void openUrl(url));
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
    const entry = a.id !== 0 ? blocklist.find(a.ocean, a.pirate) : null;
    const close = el("button", { className: "close", textContent: "✕", title: "Close this warning" });
    close.setAttribute("aria-label", `Close the warning about ${a.pirate}`);
    close.addEventListener("click", () => closeAlerts((x) => x === a));
    const until = untilText(entry?.expiresAt == null ? null : entry.expiresAt * 1000);
    const li = el("li", { className: i === 0 && Date.now() - a.at < 10_000 ? "fresh" : "" },
      close,
      el("div", { className: "pirate", textContent: a.pirate }),
      el("div", { className: `what ${a.kind}`, textContent: a.kind === "boarded" ? "Came aboard" : "Applied for the job" }),
      el("div", { className: "reason", textContent: a.reason || "The list's owner shares names only." }),
      el("div", { className: "meta", title: `${a.time} in game` }, `${hm(a.time)} in game. On ${a.list ?? "a blocklist"}${a.addedBy ? `, listed by ${a.addedBy}` : ""}.`,
        ...(until ? [" ", el("span", { className: "temp", textContent: `Temporary, ${until}.` })] : [])),
    );
    if (a.kind === "boarded" && a.id !== 0) li.append(plankLine(a)); // no plank button on the test warning
    const target = entry ? editableListFor(entry.pirate, entry.ocean) : null;
    if (entry && target) {
      const edit = el("button", { className: "secondary small-btn", textContent: "Edit reason" });
      edit.addEventListener("click", () => openBlockForm({ mode: "reason", pirate: entry.pirate, ocean: entry.ocean, reason: entry.reason, list: target }));
      const remove = el("button", { className: "secondary small-btn", textContent: `Remove from ${listName(target)}` });
      remove.addEventListener("click", () => void removeFromBlocklist(target, entry.pirate, entry.ocean));
      li.append(el("div", { className: "card-actions" }, edit, remove));
    }
    return li;
  }));
  $("no-alerts").hidden = alerts.length > 0;
  $("alerts-head").hidden = alerts.length < 2;
  $("alerts-count").textContent = `${alerts.length} warnings`;
  renderCoffee();
}

// 1.6.0: Barney's coffee notes (coffee.ts). The dates are kept with the settings (not per pirate), so they
// survive updates. The card shows only with no warnings and no battle under way, and never as a pop-up.
function renderCoffee() {
  const card = document.getElementById("coffee-card");
  if (!card || !coffeeReady) return;
  const busy = alerts.length > 0 || clientState.inBattle || tracker.pillage.battles.at(-1)?.result === "ongoing";
  newIn20.busy(busy);
  badges.tab();
  const show = coffeeDue(coffee, Date.now()) && !busy && $("new20").hidden;
  if (show) {
    const note = coffeeNote(coffee);
    const key = `${coffee.shown}:${note.key}`;
    if (key !== coffeeShownKey) { // a new note: draw it and play its little move once
      coffeeShownKey = key;
      $("coffee-face").innerHTML = note.face; // our own fixed drawing, no outside text
      $("coffee-text").textContent = note.text;
      card.classList.remove("bn-play"); void card.offsetWidth; card.classList.add("bn-play");
    }
  }
  card.hidden = !show;
  $<HTMLInputElement>("coffee-notes").checked = !coffee.off;
}
function setCoffee(next: typeof coffee) { coffee = next; save(COFFEE_KEY, coffee); coffeeShownKey = ""; renderCoffee(); }
$("coffee-later").addEventListener("click", () => setCoffee(coffeeLater(coffee, Date.now())));
$("coffee-buy").addEventListener("click", () => { void openUrl(COFFEE_URL); setCoffee(coffeeThanks(coffee, Date.now())); });
$("support-btn").addEventListener("click", () => void openUrl(COFFEE_URL));
$("coffee-notes").addEventListener("change", (e) => setCoffee({ ...coffee, off: !(e.target as HTMLInputElement).checked }));
setInterval(renderCoffee, 60_000);
window.addEventListener("storage", (e) => { if (e.key === COFFEE_KEY) { coffee = coffeeState(load<unknown>(COFFEE_KEY, null), Date.now()); coffeeShownKey = ""; renderCoffee(); } }); // answered in another window

/** Closes the warnings that match (the ✕ on a card, Clear all, or by themselves). */
function closeAlerts(which: (a: Alert) => boolean) {
  let closed = false;
  for (let i = alerts.length - 1; i >= 0; i--) {
    const a = alerts[i];
    if (!which(a)) continue;
    // An automatic plank still waiting for the end of a puzzle goes with it
    for (let j = held.length - 1; j >= 0; j--) if (held[j].key === `plank:${a.id}`) held.splice(j, 1);
    alerts.splice(i, 1);
    closed = true;
  }
  if (!closed) return;
  if (!alerts.length && unseenAlerts) { unseenAlerts = 0; renderBadge(); }
  renderAlerts();
}

const tidyAlerts = () => closeAlerts((a) => alertExpired(a, Date.now(), settings.alertClearMinutes));

/** True while reading lines written while this pirate wasn't followed (or the app was closed). */
let catchingUp = false;

function raise(alert: Alert) {
  if (!catchingUp && fw.what === "alerts") {
    queueForward(`🚫 Blocklisted **${alert.pirate}** ${alert.kind === "boarded" ? "came aboard" : "applied for the job"} (listed: ${alert.reason})`, alert.time);
  }
  noteAway("warn", `${alert.pirate} ${alert.kind === "boarded" ? "came aboard" : "applied for the job"} (on the blocklist)`);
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
  barneyAlarm();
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

/** Barney's eyes pop for a few seconds when a blocklisted pirate shows up. */
let barneyTimer: ReturnType<typeof setTimeout> | undefined;
function barneyAlarm() {
  const b = document.body;
  b.classList.remove("barney-alarm");
  void b.offsetWidth; // restart the animation if a second warning comes in
  b.classList.add("barney-alarm");
  clearTimeout(barneyTimer);
  barneyTimer = setTimeout(() => b.classList.remove("barney-alarm"), 4000);
}

// ---------- Planking ----------

/** Someone being planked: a warning, or a pirate without one, planked from the Crew tab or the Add form. */
type PlankTarget = Pick<Alert, "id" | "pirate" | "plank"> & { tell?: boolean };
const HAND_PLANK = -1; // the id of those without a warning
const handPlanks = new Map<string, PlankTarget>();

/** Their open warning if they have one (its card then shows the plank too), else the plank asked for by hand. */
function plankTargetFor(pirate: string): PlankTarget | undefined {
  const p = pirate.toLowerCase();
  return alerts.find((a) => a.kind === "boarded" && a.id !== 0 && a.pirate.toLowerCase() === p && a.plank?.state !== "done") ?? handPlanks.get(p);
}

/** Planks someone at a click. `tell`: say how it went in a message, for when no Crew row or warning shows it. */
async function plankByHand(pirate: string, tell = false) {
  let t = plankTargetFor(pirate);
  if (t?.plank?.state === "sending" || t?.plank?.state === "sent") return; // already on its way
  if (!t) handPlanks.set(pirate.toLowerCase(), t = { id: HAND_PLANK, pirate });
  t.tell = tell;
  await plank(t, true);
}

function setPlank(a: PlankTarget, state: PlankState, note = "") {
  if (a.plank?.state === "done" && state !== "done") return; // the game already confirmed it
  a.plank = { state, note, at: Date.now() };
  if (a.tell && (state === "done" || state === "failed" || state === "skipped")) {
    a.tell = false;
    toast(`${a.pirate}: ${note}`, state !== "done");
  }
  renderAlerts();
  renderCrew();
}

async function plank(a: PlankTarget, manual: boolean) {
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
  const hand = handPlanks.get(pirate.toLowerCase());
  if (hand) { setPlank(hand, "done", `Walked the plank (by ${by})`); handPlanks.delete(pirate.toLowerCase()); renderCrew(); }
}

function checkUnconfirmedPlanks() {
  for (const [key, t] of handPlanks) { // a note about a plank that didn't work goes after a minute
    if ((t.plank?.state === "failed" || t.plank?.state === "skipped") && Date.now() - t.plank.at > 60_000) { handPlanks.delete(key); renderCrew(); }
  }
  for (const a of [...alerts, ...handPlanks.values()]) {
    if (a.plank?.state === "sent" && Date.now() - a.plank.at > PLANK_CONFIRM_MS) {
      setPlank(a, "failed", "The game didn't confirm the plank. Check you can plank on this ship, and that the chat box was empty.");
    }
  }
}

// ---------- Pillage and greedy pay ----------

const RESULT_TEXT: Record<Battle["result"], string> = {
  ongoing: "In progress", checking: "Counting greedies…", won: "Won", lost: "Lost", disengaged: "Disengaged", sunk: "Sunk",
};

type PayStatus = { state: "sending" | "waiting" | "failed" | "offline"; note?: string };
/** "Try again" for a pirate who was offline: back in the next payment. */
function tryAgain(pirate: string) {
  const b = el("button", { className: "secondary small-btn", textContent: "Try again" });
  b.addEventListener("click", () => { delete payStatus[pirate]; renderPillage(); });
  return b;
}
/** The game said "That user is not online": left out of paying until "Try again". */
const isOffline = (pirate: string) => payStatus[pirate]?.state === "offline";
const payStatus: Record<string, PayStatus> = {};
let paying = false;
let stopPaying = false;
let awaitingPay: { pirate: string; amount: number; resolve: (ok: boolean, note?: string) => void } | null = null;

// ---------- Typing a payment safely (1.5.10) ----------
// Watched live (Dec 14 2026): auto-pay typed over the officer's own typing ("Unknown command
// '/shout/pay'"), typed a /pay for someone the officer had just paid by hand (only cancelling the
// game's "Are ye sure?" box stopped a double payment), and a lost command held everyone after it
// for a full minute.

type PayResult = { ok: boolean; note?: string; stop?: boolean };
/** Payments the game confirmed ("Success" lines), so a pirate paid by hand isn't paid again. */
const recentPays: { pirate: string; amount: number; at: number; used?: boolean }[] = [];
const LOST = "lost";
const QUIET_SECONDS = 2;
const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A "Success" for this pirate and amount since `since` that nothing has claimed yet: claims it. */
function claimPaid(pirate: string, amount: number, since: number): boolean {
  const p = recentPays.find((r) => !r.used && r.pirate === pirate.toLowerCase() && r.amount === amount && r.at >= since);
  if (p) p.used = true;
  return !!p;
}

/** Waits until nobody has touched the keyboard or mouse for 2 s (the officer may be typing in the game). */
async function waitQuiet(maxMs = 45_000): Promise<boolean> {
  const until = Date.now() + maxMs;
  while (Date.now() < until) {
    if ((await invoke<number>("idle_seconds").catch(() => QUIET_SECONDS)) >= QUIET_SECONDS) return true;
    await sleepMs(400);
  }
  return false;
}

/**
 * One gunner payment: skipped if the game already confirmed it (paid by hand since `since`); typed only
 * once the officer has stopped typing; typed again once if the game says the command was garbled.
 * `stop` asks the caller to leave the rest for the Pay button.
 */
async function payOne(pirate: string, amount: number, since: number, manual: boolean): Promise<PayResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (claimPaid(pirate, amount, since)) return { ok: true, note: "paid by hand" };
    if (!manual && !(await waitQuiet())) return { ok: false, note: "you kept typing or clicking in the game, so nothing was typed.", stop: true };
    if (claimPaid(pirate, amount, since)) return { ok: true, note: "paid by hand" };
    await gameCommand({ kind: "pay", pirate, amount }, false);
    const r = await waitForPayment(pirate, amount, true);
    if (r.ok) { claimPaid(pirate, amount, since); return r; }
    if (r.note === LOST) continue; // garbled: nothing was paid, so typing it again is safe
    // No answer and no keyboard or mouse use: nobody answered the game's "Are ye sure?" box (or the
    // command went nowhere). Typing more now would be lost the same way: stop.
    return { ...r, stop: r.note === NO_ANSWER };
  }
  return { ok: false, note: "the game couldn't read the command twice (something else was being typed)", stop: true };
}

function battleTotals(b: Battle) {
  return Object.values(b.greedies).reduce((s, n) => s + n, 0);
}

/** The battle list shows the latest few; the button above it brings the earlier ones back. */
const BATTLES_SHOWN = 5;
let allBattles = false;
$("battles-more").addEventListener("click", () => { allBattles = !allBattles; renderPillage(); });

function renderPillage() {
  { const p = tracker.pillage; const btn = document.getElementById("end-pillage-btn") as HTMLButtonElement | null;
    if (btn) { btn.disabled = p.ended || !p.battles.length; btn.title = p.ended ? "This pillage has ended (it's in History)." : p.battles.length ? "" : "No battles yet."; } }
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
    summary = `Pillage since ${hm(p.startedAt ?? battles[0].startedAt)}: ${parts.join(", ")}.${p.ended ? " The booty has been divided." : ""}`;
  }
  $("pillage-summary").textContent = summary;
  extras.render();

  const card = $("summary-card");
  card.hidden = !p.ended || battles.length === 0;
  if (!card.hidden) {
    const sum = summarize(p, paid, rules.battles);
    const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
    const rows: [string, string][] = [
      ["Battles", `${sum.battles} (${sum.won} won, ${sum.lost} lost)`],
      ["Plunder", `${poe(sum.plunder)} PoE`],
      [sum.greedyBattles === "won" && sum.lost > 0 ? "Greedies (won battles)" : "Greedies", sum.top ? `${sum.greedies} (top: ${sum.top.pirate}, ${sum.top.greedies})` : String(sum.greedies)],
      ...(sum.minutes !== null ? [["Time", fmtMin(sum.minutes)] as [string, string]] : []),
      ["Greedy pay sent", `${poe(sum.paid)} PoE`],
    ];
    $("summary-list").replaceChildren(...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })]));
  }

  const older = Math.max(0, battles.length - BATTLES_SHOWN);
  if (!older) allBattles = false; // the next long pillage starts short again
  const more = $("battles-more");
  more.hidden = !older;
  more.setAttribute("aria-expanded", String(allBattles));
  more.textContent = allBattles ? `Show only the last ${BATTLES_SHOWN}` : `Show ${older} earlier ${older === 1 ? "battle" : "battles"}`;
  $("battles").replaceChildren(...(allBattles ? battles : battles.slice(-BATTLES_SHOWN)).map((b) => {
    const unfinished = b === battles.at(-1) ? false : b.result === "ongoing" || b.result === "checking";
    const cls = unfinished ? "unfinished" : b.result;
    const label = unfinished ? "Unfinished" : RESULT_TEXT[b.result];
    const g = battleTotals(b);
    return el("li", {}, el("span", { textContent: `${b.enemy}${g ? ` · ${g} ${g === 1 ? "greedy" : "greedies"}` : ""}` }), el("span", { className: `res ${cls}`, textContent: label }));
  }));

  const rows = computePayouts(p, rules, client?.pirate ?? null);
  const view = settings.greedyView;
  $("gv-battle").classList.toggle("on", view === "battle");
  $("gv-pillage").classList.toggle("on", view === "pillage");
  $("greedy-table").classList.toggle("battle-view", view === "battle");
  const now = currentBattle(p);
  if (view === "battle") {
    // The battle being fought (or the last one): greedies update live as they happen
    const b = now ?? battles.at(-1) ?? null;
    const list = battleGreedies(b);
    $("gv-caption").textContent = !b ? "No battle yet." : now ? `Battle vs ${b.enemy}, in progress: counting live.` : `Last battle, vs ${b.enemy} (${RESULT_TEXT[b.result].toLowerCase()}).`;
    $("greedy-rows").replaceChildren(...list.map((r) => el("tr", {},
      el("td", {}, r.pirate), el("td", { className: "num", textContent: String(r.greedies) }))));
    $("no-greedies").hidden = list.length > 0;
  } else {
    const liveTotal = rows.reduce((s2, r) => s2 + (r.live ?? 0), 0);
    $("gv-caption").textContent = now
      ? `Battle vs ${now.enemy} in progress: its greedies show as "+N now" and count for pay once ${rules.battles === "won" ? "it's won" : "it's over"}.`
      : "";
    $("gv-caption").hidden = !now || liveTotal === 0;
    $("greedy-rows").replaceChildren(...rows.map((r) => {
      const owed = owedOf(r, paid);
      const ps = payStatus[r.pirate];
      const st = ps
        ? { cls: ps.state, text: ps.state === "failed" || ps.state === "offline" ? ps.note ?? "Failed" : ps.state === "sending" ? "Sending…" : "Waiting for game" }
        : paid[r.pirate] !== undefined
          ? (owed === 0 ? { cls: "paid", text: "Paid" } : { cls: "owed", text: `${poe(owed)} more owed` })
          : { cls: "", text: "" };
      const notes = [
        ...(r.note ? [el("div", { className: "note", textContent: r.note })] : []),
        ...(r.bonus ? [el("div", { className: "bonus-note", textContent: `Includes ${poe(r.bonus)} bonus: ${r.bonusFor}` })] : []),
      ];
      return el("tr", {},
        el("td", {}, r.pirate, ...notes),
        el("td", { className: "num" }, String(r.greedies), ...(r.live ? [el("span", { className: "live", textContent: `+${r.live} now` })] : [])),
        el("td", { className: "num gv-pay", textContent: r.pay ? poe(r.pay) : "–" }),
        el("td", { className: `st gv-pay ${st.cls}` }, st.text, ...(ps?.state === "offline" ? [" · ", tryAgain(r.pirate)] : [])),
      );
    }));
    $("no-greedies").hidden = rows.length > 0;
  }
  $("gv-caption").hidden = $("gv-caption").textContent === "";

  const toPay = rows.filter((r) => owedOf(r, paid) > 0 && !isOffline(r.pirate));
  const total = toPay.reduce((s, r) => s + owedOf(r, paid), 0);
  const payBtn = $<HTMLButtonElement>("pay-btn");
  payBtn.textContent = toPay.length ? `Pay ${toPay.length} ${toPay.length === 1 ? "pirate" : "pirates"} (${poe(total)} PoE)` : "Nobody left to pay";
  payBtn.disabled = paying || toPay.length === 0;
  payBtn.hidden = paying;
  $("stop-btn").hidden = !paying;
  $("r-bonus-rows").hidden = !rules.bonusOn;
}

const NO_ANSWER = "no answer from the game, and nobody clicked in it (the \"Are ye sure?\" box may be waiting).";
/**
 * Waits for the game's answer to a /pay. With `giveUpWhenIdle`, stops after 15 s with no answer and no
 * keyboard or mouse use at all (rather than holding everyone after it for the full minute).
 */
function waitForPayment(pirate: string, amount: number, giveUpWhenIdle = false): Promise<{ ok: boolean; note?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    let watch: ReturnType<typeof setInterval> | null = null;
    const finish = (r: { ok: boolean; note?: string }) => { clearTimeout(timer); if (watch) clearInterval(watch); awaitingPay = null; resolve(r); };
    const timer = setTimeout(() => finish({ ok: false, note: "No answer from the game" }), PAY_CONFIRM_MS);
    if (giveUpWhenIdle) watch = setInterval(async () => {
      const idle = await invoke<number>("idle_seconds").catch(() => 0);
      const waited = Date.now() - start;
      if (waited >= 15_000 && idle * 1000 >= waited - 1000 && awaitingPay?.pirate === pirate) finish({ ok: false, note: NO_ANSWER });
    }, 1000);
    awaitingPay = { pirate, amount, resolve: (ok, note) => finish({ ok, note }) };
  });
}

/** `from`: a phone's tap (1.9), which pays only those, never brings the game to the front, and stops at a question the game asks. */
async function payAll(from?: { only: { pirate: string; amount: number }[] }) {
  // Each pirate is paid what they're still owed (pirates paid after an earlier battle get the difference)
  const rows = from?.only ?? owedNow();
  paying = true;
  stopPaying = false;
  $("pay-status").textContent = "";
  renderPillage();
  let done = 0;
  for (const r of rows) {
    if (stopPaying) break;
    if (from && (await isIdle())) break;
    payStatus[r.pirate] = { state: "sending" };
    renderPillage();
    try {
      await gameCommand({ kind: "pay", pirate: r.pirate, amount: r.amount }, !from);
    } catch (e) {
      payStatus[r.pirate] = { state: "failed", note: String(e) === "not_in_front" ? "Not paid: another program was in front of the game." : `Couldn't type: ${String(e)}` };
      noteError("pay", String(e));
      renderPillage();
      break; // typing failed, so later ones would too
    }
    payStatus[r.pirate] = { state: "waiting" };
    renderPillage();
    const result = await waitForPayment(r.pirate, r.amount, !!from);
    if (from && result.note === NO_ANSWER) stopPaying = true; // more typing would go to the game's question
    if (result.ok) { delete payStatus[r.pirate]; done++; }
    else if (/not online/i.test(result.note ?? "")) payStatus[r.pirate] = { state: "offline", note: "Offline: not paid" };
    else payStatus[r.pirate] = { state: "failed", note: result.note };
    renderPillage();
  }
  paying = false;
  const failed = Object.values(payStatus).filter((s) => s.state === "failed").length;
  const offline = Object.values(payStatus).filter((s) => s.state === "offline").length;
  $("pay-status").textContent = `${done} paid${offline ? `, ${offline} offline (not paid)` : ""}${failed ? `, ${failed} not paid (see the list)` : ""}${stopPaying ? ". Stopped." : "."}`;
  renderPillage();
  const text = $("pay-status").textContent!;
  if (done > 0 && !stopPaying && $("pay-btn").textContent === "Nobody left to pay") barneyPaid($("pay-btn"));
  return { ok: done === rows.length, text };
}
const owedNow = () => computePayouts(tracker.pillage, rules, client?.pirate ?? null)
  .map((r) => ({ pirate: r.pirate, amount: owedOf(r, paid) }))
  .filter((r) => r.amount > 0 && !isOffline(r.pirate));

function onPaymentEvent(e: Extract<LogEvent, { kind: "paid" | "payFailed" | "unknownCommand" }>, sinkMoney = false) {
  if (e.kind === "unknownCommand") {
    // Our /pay got mixed with something typed by hand ("Unknown command '/shout/pay'"): nothing was paid
    if (awaitingPay && /\/pay\b/i.test(e.text)) awaitingPay.resolve(false, LOST);
    listPanel?.unknownCommand(e.text);
    return;
  }
  if (e.kind === "paid") {
    if (!catchingUp) { recentPays.push({ pirate: e.pirate.toLowerCase(), amount: e.amount, at: Date.now() }); if (recentPays.length > 100) recentPays.shift(); }
    // Gunner pay in a monster hunt isn't greedy pay.
    if (settings.mode === "pillage" && !payingGunners && !sinkMoney) { paid[e.pirate] = (paid[e.pirate] ?? 0) + e.amount; savePillage(); details(() => runBook.paid(greediesPaid())); }
    // A gunner paid by hand: counted right away, and that Success is used up so auto-pay won't pay them again
    if (!catchingUp && noteHandPaidGunner(e.pirate, e.amount)) { const r = recentPays[recentPays.length - 1]; if (r) r.used = true; renderHunt(); }
    if (awaitingPay && awaitingPay.pirate.toLowerCase() === e.pirate.toLowerCase()) awaitingPay.resolve(true);
  } else if (awaitingPay) {
    awaitingPay.resolve(false, e.reason);
  }
  renderPillage();
}

const RULE_FIELDS: [string, keyof PayRules, "num" | "poe" | "sel" | "box"][] = [
  ["r-rate", "rate", "poe"], ["r-min", "minGreedies", "num"], ["r-cap", "cap", "poe"],
  ["r-battles", "battles", "sel"], ["r-planked", "excludePlanked", "box"], ["r-left", "excludeLeft", "box"],
  ["r-bonus", "bonusOn", "box"], ["r-bonus-amount", "bonusAmount", "poe"], ["r-bonus-when", "bonusWhen", "sel"], ["r-bonus-ties", "bonusTies", "sel"],
];

const poeText = (n: number) => n.toLocaleString("en-US");
/** The limit line under the pay rules, and the inputs' maximums. */
function showPayLimits(clamped = false) {
  const lim = limitsFor(allowHigherPay);
  $<HTMLInputElement>("r-rate").max = String(lim.rate);
  $<HTMLInputElement>("r-bonus-amount").max = String(lim.bonus);
  $<HTMLInputElement>("r-allow-higher").checked = allowHigherPay;
  $("r-limit-note").textContent = (clamped ? "Lowered to the limit. " : "") + (allowHigherPay
    ? `Higher pay is on: up to ${poeText(lim.rate)} per greedy and a ${poeText(lim.bonus)} bonus. That's the most the app ever pays.`
    : `Up to ${poeText(lim.rate)} per greedy and a ${poeText(lim.bonus)} bonus. Need more? Tick "Allow higher pay".`);
  $("r-limit-note").classList.toggle("warn", clamped);
}

/**
 * "Allow higher pay": one switch for greedies and gunners, in the Pillage pay rules and the Hunt tab.
 * Turning it on asks first; turning it off lowers anything above the normal limits.
 */
async function setAllowHigherPay(box: HTMLInputElement) {
  if (box.checked) {
    const h = PAY_LIMITS.higher, g = GUNNER_LIMITS.higher;
    const ok = await confirm(`Allow pay up to ${poeText(h.rate)} per greedy and a ${poeText(h.bonus)} top basher bonus, and gunner pay up to ${poeText(g.segment)} per segment or ${poeText(g.fixed)} for a hunt? That's far above usual, so only turn it on if you mean it. It's for this PC only: a hand-off code never turns it on for someone else.`, { title: "Allow higher pay", kind: "warning" });
    if (!ok) { box.checked = false; return; }
  }
  allowHigherPay = box.checked;
  save("ivt_allow_higher_pay", allowHigherPay);
  const clamped = overLimits(rules, allowHigherPay).length > 0;
  rules = withinLimits(rules, allowHigherPay);
  save("ivt_rules", rules);
  fillRules();
  showPayLimits(clamped);
  renderPillage();
  const lim = gunnerLimits(allowHigherPay);
  const huntClamped = hunt.amount > lim.segment || (hunt.fixed ?? 0) > lim.fixed;
  hunt.amount = Math.min(hunt.amount, lim.segment);
  hunt.fixed = Math.min(hunt.fixed ?? GUNNER_DEFAULTS.fixed, lim.fixed);
  saveHunt();
  renderGunnerPayRules(huntClamped);
}

/** The Hunt tab's gunner pay rules: the switch, the typed amounts, the limit line. */
function renderGunnerPayRules(clamped = false, invalid = false) {
  const fixed = fixedPay();
  $("gmode-segment").classList.toggle("on", !fixed);
  $("gmode-fixed").classList.toggle("on", fixed);
  $("gunner-amount-row").hidden = fixed;
  $("gunner-fixed-row").hidden = !fixed;
  $("gunner-min-row").hidden = !fixed;
  const amount = $<HTMLInputElement>("gunner-amount"), fixedBox = $<HTMLInputElement>("gunner-fixed"), min = $<HTMLInputElement>("gunner-min");
  if (document.activeElement !== amount) amount.value = poe(currentAmount());
  if (document.activeElement !== fixedBox) fixedBox.value = poe(Math.min(hunt.fixed ?? GUNNER_DEFAULTS.fixed, gunnerLimits(allowHigherPay).fixed));
  if (document.activeElement !== min) min.value = String(hunt.minSegments ?? GUNNER_DEFAULTS.minSegments);
  $<HTMLInputElement>("g-allow-higher").checked = allowHigherPay;
  $<HTMLInputElement>("gunner-auto").checked = hunt.auto;
  $("gunner-auto-text").textContent = fixed ? "Pay automatically when the hunt ends" : "Pay automatically at every break";
  const lim = gunnerLimits(allowHigherPay);
  const note = $("gunner-limit-note");
  note.textContent = (invalid ? "Type an amount in PoE, like 5,000. " : clamped ? "Lowered to the limit. " : "") + (fixed
    ? `Up to ${poe(lim.fixed)} per gunner.${allowHigherPay ? "" : ` Need more? Tick "Allow higher pay".`} Paid when the booty is divided or the ship changes voyage.`
    : `Up to ${poe(lim.segment)} per gunner each segment.${allowHigherPay ? "" : ` Need more? Tick "Allow higher pay".`}`);
  note.classList.toggle("warn", clamped || invalid);
}

/** Shows the current pay rules in the form. */
function fillRules() {
  for (const [id, key, kind] of RULE_FIELDS) {
    const input = $<HTMLInputElement>(id);
    if (kind === "box") input.checked = Boolean(rules[key]);
    else input.value = kind === "poe" ? poe(Number(rules[key]) || 0) : String(rules[key]); // "5,000", like gunner pay
  }
}

/** Fills the pay rules form and listens for changes (once, at start). */
function bindRules() {
  fillRules();
  showPayLimits();
  $<HTMLInputElement>("r-allow-higher").addEventListener("change", (ev) => void setAllowHigherPay(ev.currentTarget as HTMLInputElement));
  for (const [id, key, kind] of RULE_FIELDS) {
    const input = $<HTMLInputElement>(id);
    input.addEventListener("change", () => {
      if (kind === "num" || kind === "poe") (rules as any)[key] = Math.max(0, Math.floor(Number(input.value.replace(/[,\s]/g, "")) || 0));
      else if (kind === "box") (rules as any)[key] = input.checked;
      else (rules as any)[key] = input.value;
      const clamped = overLimits(rules, allowHigherPay).length > 0;
      rules = withinLimits(rules, allowHigherPay);
      if (kind === "num") input.value = String(rules[key]);
      else if (kind === "poe") input.value = poe(Number(rules[key]) || 0);
      save("ivt_rules", rules);
      showPayLimits(clamped);
      renderPillage();
    });
  }
}

// ---------- Switching tabs automatically during battles ----------

let autoTabTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Battle starts: Damage. Grapple: Pillage, after a delay. Only in Pillage mode, only to tabs that are
 * shown, and never away from Settings (someone may be in the middle of changing something).
 */
function autoTab(tab: "damage" | "pillage", delayMs = 0) {
  if (!settings.autoTabs || settings.mode !== "pillage" || settings.shoppesView) return;
  if (autoTabTimer) clearTimeout(autoTabTimer);
  const go = () => {
    autoTabTimer = null;
    if (activeTab === "settings" || activeTab === tab) return;
    if (tab === "pillage" && activeTab !== "damage") return; // only move on from the damage counter
    if (document.querySelector<HTMLButtonElement>(`.tabs [data-tab="${tab}"]`)?.hidden) return;
    showTab(tab);
  };
  if (delayMs) autoTabTimer = setTimeout(go, delayMs); else go();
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
  if (a.type === "hit" && a.kind === "shot") barneyReact(a.side, a.count);
  if (a.type === "pick" && a.side === "us" && currentVessel) { vesselTypes[currentVessel] = a.ship; save("ivt_vessels", vesselTypes); }
  // Picked by hand when the game log didn't name the type (a cutter's code isn't confirmed yet): remember it by id too.
  if (a.type === "pick" && a.side === "us" && !clientState.vessel && clientState.vesselId !== null) {
    vesselTypesById[clientState.vesselId] = a.ship; save("ivt_vessel_ids", vesselTypesById);
  }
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

let lastBroadcast = "";
/** Hands the damage state to the native side, which keeps it for the enemy window and passes it on. */
function broadcast() {
  if (settings.layout !== "split") return;
  const json = JSON.stringify({ damage, currentVessel, currentCrew, statsHidden, enemySide: enemySide(), pirate: client?.pirate ?? null, score: score() });
  if (json === lastBroadcast) return;
  lastBroadcast = json;
  void invoke("set_damage_state", { json }).catch(() => {});
}

const battleInProgress = () => {
  const last = tracker.pillage.battles.at(-1);
  return !!last && (last.result === "ongoing" || last.result === "checking");
};

/** Opens or closes the enemy window to match the layout, the open tab and the battle. */
let enemyHelloTimer: ReturnType<typeof setTimeout> | null = null;

async function updateEnemyWindow() {
  const want = settings.mode === "pillage" && settings.showTabs.damage && damageMode() === "split" && !enemyClosedByUser && (activeTab === "damage" || battleInProgress());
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

  const sc = score();
  $("wins").textContent = String(sc.wins);
  $("losses").textContent = String(sc.losses);
  broadcast(); // the enemy window shows the score too (sent only when something changed)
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
  const seq = ++damagePostSeq;
  const say = (text: string) => { if (seq === damagePostSeq) status.textContent = text; }; // a newer post has the last word
  try {
    const turn = clientLogPath && clientState.inBattle && clientState.turn ? `Turn ${clientState.turn} ` : "";
    const text = settings.postStyle === "score" ? damageMessage(damage, "score") : `${turn}${damageMessage(damage)}`;
    const version = damageVersion; // a hit added while typing isn't in this post
    say("Posting…");
    const check = await typePost({ kind: "vessel", text }, text, manual);
    lastPostAt = Date.now();
    lastPostedVersion = version;
    say(postResult(await check.shown, check.at));
  } catch (e) {
    say(notPosted(e));
  }
}

let damagePostSeq = 0;

// ---------- Checking that a post reached the chat ----------

/** Lines just typed that the chat log hasn't shown yet. */
const awaitedPosts: { pirate: string; text: string; seen: () => void }[] = [];

type Shown = "yes" | "no" | "no log";

/** Types a line into the game. Resolves once it's typed; `shown` then says whether the chat log showed it. */
async function typePost(command: GameCommand, text: string, bringToFront: boolean): Promise<{ at: string; shown: Promise<Shown> }> {
  const pirate = client?.pirate ?? null;
  let seen = () => {};
  const inLog = new Promise<"yes">((r) => { seen = () => r("yes"); });
  const entry = { pirate: pirate ?? "", text, seen };
  const forget = () => { const i = awaitedPosts.indexOf(entry); if (i >= 0) awaitedPosts.splice(i, 1); };
  awaitedPosts.push(entry); // before typing: the log can be read before the typing reports back
  try { await gameCommand(command, bringToFront); }
  catch (e) { forget(); throw e; }
  const at = new Date().toTimeString().slice(0, 8);
  if (!pirate || !settings.logPath || logError) { forget(); return { at, shown: Promise.resolve("no log") }; }
  const tooLate = new Promise<"no">((r) => setTimeout(() => r("no"), POST_CHECK_MS));
  return { at, shown: Promise.race([inLog, tooLate]).finally(forget) };
}

/** A new chat log line: is it one of the posts just typed? */
function checkPosted(line: string) {
  const i = awaitedPosts.findIndex((p) => chatShows(line, p.pirate, p.text));
  if (i >= 0) awaitedPosts.splice(i, 1)[0].seen();
}

const postResult = (shown: Shown, at: string) =>
  shown === "yes" ? `Posted at ${at}.`
    : shown === "no" ? `Typed at ${at}, but it didn't show in the chat log. Check the game's chat.`
      : `Typed at ${at}. Barnacle can't read the chat log, so check the game's chat.`;
const notPosted = (e: unknown) =>
  String(e) === "not_in_front" ? "Not posted: another program was in front of the game." : `Not posted: ${String(e)}`;

/** A Post button ignores more clicks until its post is done (a double click used to post twice). */
function onPostClick(id: string, post: () => Promise<void>) {
  const btn = $<HTMLButtonElement>(id);
  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    try { await post(); } finally { btn.disabled = false; }
  });
}

/** Types several vessel chat lines one after another, a moment apart. */
async function postLines(lines: string[], manual: boolean, kind: "vessel" | "say" = "vessel"): Promise<string> {
  if (!manual && (await isIdle())) return "Not posted: you've been away from the keyboard.";
  try {
    const checks: Awaited<ReturnType<typeof typePost>>[] = [];
    for (const [i, line] of lines.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, 1500));
      checks.push(await typePost({ kind, text: line }, line, manual && i === 0));
    }
    const shown = await Promise.all(checks.map((c) => c.shown));
    return postResult(shown.find((s) => s !== "yes") ?? "yes", checks.at(-1)?.at ?? "");
  } catch (e) {
    if (String(e) !== "not_in_front") noteError("vessel post", String(e));
    return notPosted(e);
  }
}

/** After a battle: that battle's greedies only (the total is on the button, when the officer wants it). */
async function postGreedyCount(battle: Battle, manual: boolean) {
  $("greedy-post-status").textContent = "Posting…";
  $("greedy-post-status").textContent = await postLines(greedyBattleLines(battle), manual);
}

/** The pillage's running greedy total, on demand. */
async function postGreedyTotal(manual = true): Promise<string> {
  const lines = greedyTotalLines(tracker.pillage, rules.battles), say = (text: string) => ($("greedy-post-status").textContent = text);
  if (lines.length === 0) return say("No greedies to post yet.");
  say("Posting…");
  return say(await postLines(lines, manual));
}

/** Who the log last said "is dividing the booty": only that pirate's app posts the thank-you. */
let divider: string | null = null;

/**
 * Types one line for the crew by itself, when you're out of your puzzle and not typing. `say` gets how it went. Resolves to
 * whether it was typed.
 */
function tellCrew(o: { label: string; command: GameCommand; text: string; key: string; wanted: () => boolean; waiting: string; quiet?: number; say: (status: string) => void }): Promise<boolean> {
  const pirate = clientKey();
  const vessel = aboard.vessel;
  return new Promise((done) => {
    const post = async () => {
      if (!o.wanted()) { o.say(""); return false; } // switched off while it waited
      const why = async () => {
        if (await isIdle()) return "you've been away from the keyboard.";
        if (!(await waitQuiet(o.quiet))) return "you kept typing or clicking in the game.";
        // Another pirate or another ship by now: this isn't the crew to tell
        return clientKey() !== pirate || aboard.vessel !== vessel ? "you had left the ship." : null;
      };
      const no = await why();
      if (no) { o.say(`${o.label} not posted: ${no}`); return false; }
      try {
        const check = await typePost(o.command, o.text, false);
        void check.shown.then((shown) => o.say(shown === "yes" ? `${o.label} posted at ${check.at.slice(0, 5)}.` : `${o.label}: ${postResult(shown, check.at).replace(/^T/, "t")}`));
        return true;
      } catch (e) {
        if (String(e) !== "not_in_front") noteError(o.label.toLowerCase(), String(e));
        o.say(`${o.label} not posted: ${String(e) === "not_in_front" ? "another program was in front of the game." : String(e)}`);
        return false;
      }
    };
    if (whenFree(o.label.toLowerCase(), () => void post().then(done, () => done(false)), o.key)) o.say(o.waiting);
  });
}

/** The booty was divided: thank the crew once the booty lines settle, after any puzzle. */
function thankCrew() {
  setTimeout(() => void tellCrew({
    label: "Thank-you", command: { kind: "thanks" }, text: THANKS_LINE.replace(/^(?:\/[a-z]+ )+/, ""), key: "thanks", wanted: () => settings.thanks,
    waiting: "Waiting until you finish your puzzle to thank the crew.", say: (t) => { $("thanks-status").textContent = t; },
  }), 3000);
}

// ---------- The Barnacle Bugle (1.8): bugle.ts, bugletab.ts ----------

/** Whether the Bugle's line took the thank-you's place at the division going on. Null: the Bugle is off. */
let bugleSaid: Promise<boolean> | null = null;
const bugle = setupBugle({
  issue: async () => {
    const me = client;
    if (!me) return null;
    const from = { me: me.pirate, ocean: me.ocean.charAt(0).toUpperCase() + me.ocean.slice(1).toLowerCase(), vessel: currentVessel, aboard: aboardNow(crew).map((m) => m.pirate), notes: structuredClone(runBook.notes), now: Date.now() };
    const pillage = structuredClone(tracker.pillage), hunting = settings.mode === "smh", lair = structuredClone(kraken.current());
    const full = { ...from, runs: await runsOf(profileKey()).catch(() => []) };
    if (!hunting) return pillageFacts(full, pillage);
    if (runBook.atlantisId() && from.notes.hunt === "atlantis") {
      const saved = load<{ id?: string; booty?: Booty }>(keyed("ivt_booty"), {});
      return atlantisFacts(full, saved.id === `${from.notes.id}:atlantis` ? saved.booty ?? null : null);
    }
    return lair.run.over && Date.now() - lair.run.over.at > 30 * 60_000 ? null : krakenFacts(full, lair.run, lair.own);
  },
  post: (channel, text, code, say) => tellCrew({
    label: "The Bugle", command: { kind: "bugle", channel, text, code }, text: bugleLine(channel, text, code).replace(/^(?:\/[a-z]+ )+/, ""), key: "bugle", wanted: () => true,
    waiting: "The Bugle goes out when you finish your puzzle.", quiet: 120_000, say, // dividing takes a lot of clicks
  }),
  ready: (copy) => toast("Today's Bugle is out.", false, undefined, { text: "Copy the message", run: copy }),
  signIn: async () => {
    const r = await signIn(); // without joining the Discord server: that's only offered on the Warnings tab
    renderStatus();
    if (r.ok) { localStorage.removeItem("ivt_banned"); listsError = null; void syncLists(); return null; }
    return r.error === "timeout" ? "Sign-in took too long. Try again." : r.error === "banned" ? BANNED_TEXT : "Sign-in didn't finish. Try again.";
  },
  error: noteError,
});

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
  if (next.vessel !== aboard.vessel) namesSeen.clear(); // another ship (or none): its people aren't here
  aboard = next;
  // Back on a ship after leaving mid-hunt: carry on, but the clock needs the game's counter again.
  if (hunt.leftAt && next !== NOT_ABOARD && (next.vessel || next.crew)) { hunt.leftAt = null; hunt.clock = null; saveHunt(); renderHunt(); }
  currentVessel = next.vessel;
  currentCrew = next.crew;
  // The game log's type wins over one remembered by name (a pick by hand there could be out of date).
  const fromLog = clientState.vessel && clientState.vessel.name === currentVessel ? clientState.vessel.ship : undefined;
  const known = fromLog ?? (currentVessel ? vesselTypes[currentVessel] : undefined);
  if (known && known !== damage.ourShip) { damage.ourShip = known; damageChanged(false); }
  else renderDamage();
}

/**
 * 1.7: "Our ship" fills itself in from the game log, which names the ship and its type once per boarding
 * ("Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]"). Done once per boarding,
 * so a pick by hand after that stands until you board again. Without that line (Barnacle opened long after you
 * boarded), the type last seen for that vessel id is used.
 */
let logShipFor: number | null = null; // the vessel id whose type was last filled in
function shipFromGameLog() {
  const v = clientState.vessel;
  const id = v?.id ?? clientState.vesselId;
  if (id === null || id === logShipFor) return;
  const type = v ? v.ship : vesselTypesById[id];
  if (!type) return;
  logShipFor = id;
  if (v && (vesselTypesById[v.id] !== v.ship || vesselTypes[v.name] !== v.ship)) {
    vesselTypesById[v.id] = v.ship; save("ivt_vessel_ids", vesselTypesById);
    vesselTypes[v.name] = v.ship; save("ivt_vessels", vesselTypes);
  }
  if (type !== damage.ourShip) { damage.ourShip = type; damageChanged(false); }
}

/** Counts a battle's result once, when the log settles it, and posts the greedy count if wanted. */
function battleEnded(battle: Battle) {
  countResult(battle.result);
  if (!catchingUp && (battle.result === "won" || battle.result === "lost")) barneyBattle(battle.result);
  if (battle.result === "won" || battle.result === "lost") noteAway(battle.result, `${battle.result === "won" ? "Won" : "Lost"} vs ${battle.enemy}${battle.plunder ? `: ${poe(battle.plunder)} PoE` : ""}`);
  void updateEnemyWindow();
  // Swordfights and rumbles both log "A melee breaks out", and both can have greedies.
  const fought = battle.melee || Object.keys(battle.greedies).length > 0;
  if (settings.mode === "pillage" && settings.greedyPost && !catchingUp && fought && (battle.result === "won" || battle.result === "lost")) {
    setTimeout(() => {
      if (whenFree("greedy count", () => void postGreedyCount(battle, false))) $("greedy-post-status").textContent = "Waiting until you finish your puzzle to post.";
    }, 3000); // after the booty lines settle
  }
}

/** Set when a win or loss is counted, so the log position is saved right after. */
let countedSinceSave = false;

function countResult(result: string) {
  if (result !== "won" && result !== "lost" && result !== "sunk") return;
  countedSinceSave = true; // save the log position right after a result
  renderDamage(); // the score itself comes from the pillage's battles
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

/** How long another game window must be in front before the app follows that pirate. */
const SWITCH_AFTER_MS = 10_000;
let frontCandidate: { key: string; since: number } | null = null;

/**
 * Which pirate to follow. "Follow the game I'm playing" (default): once another game window has been
 * in front for 10 seconds, follow that pirate (quick alt-tabs don't switch). "Stay with this pirate":
 * only switch when their window is gone, or when picked in Settings. Either way, a closed game's
 * pirate is replaced by an open one.
 */
async function detectClient() {
  try {
    const [titles, frontTitle] = await Promise.all([
      invoke<string[]>("find_client_windows"),
      invoke<string | null>("front_client").catch(() => null),
    ]);
    openClients = titles.map(parseClientTitle).filter((c): c is { pirate: string; ocean: string } => c !== null);
    let next = client;
    if (!client || !openClients.some((c) => sameClient(c, client))) {
      const wanted = localStorage.getItem("ivt_follow");
      const front = frontTitle ? parseClientTitle(frontTitle) : null;
      next = (front && openClients.some((c) => sameClient(c, front)) ? front : null)
        ?? openClients.find((c) => keyOf(c) === wanted) ?? openClients[0] ?? client; // keep the last pirate if no game is open
      frontCandidate = null;
    } else if (settings.followMode === "playing") {
      const front = frontTitle ? parseClientTitle(frontTitle) : null;
      if (!front || sameClient(front, client)) frontCandidate = null;
      else if (frontCandidate?.key !== keyOf(front)) frontCandidate = { key: keyOf(front), since: Date.now() };
      else if (Date.now() - frontCandidate.since >= SWITCH_AFTER_MS) { next = front; frontCandidate = null; }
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
  // Now we know the pirate: owners still shown without a name may get one
  void tellPirate().then((sent) => { if (sent && joined.some((j) => !j.owner)) void syncLists(); });
  loadProfile();
  loadHunt();
  loadHistory();
  sink.load();
  badges.pirate();
  void businessTab?.refresh();
  runBook.load(loadRunNotes());
  extras.switched();
  for (const k of Object.keys(payStatus)) delete payStatus[k];
  if (!settings.logPath) {
    // A pirate we haven't seen: look for their log beside the last one used.
    const near = localStorage.getItem("ivt_log_path");
    const guess = near ? await invoke<string | null>("find_chat_log", { near, pirate: next.pirate, ocean: next.ocean }).catch(() => null) : null;
    if (guess) settings.logPath = guess;
  }
  chatLogSearch = { state: "idle" };
  if (!settings.logPath) void findChatLog(); // not chosen yet: look in the usual places
  logError = null;
  restartLog(); // carry on from where this pirate's log was last read
  resetClientLog();
  aboard = NOT_ABOARD; currentVessel = null; currentCrew = null;
  renderStatus();
  renderPillage();
  renderDamage();
  renderCrew();
  kraken.render();
}

function renderFollowing() {
  const row = $("follow-row");
  row.hidden = openClients.length < 2 && sameClient(openClients[0] ?? null, client);
  $<HTMLSelectElement>("follow-mode").value = settings.followMode;
  $("follow-hint").textContent = settings.followMode === "playing"
    ? "With more than one game open, the app follows the pirate you're playing: their chat log, pillage, damage counter and docking. It switches once another game window has been in front for 10 to 15 seconds, so quick alt-tabs don't count."
    : "The app sticks to the pirate picked here (their chat log, pillage, damage counter and docking), even when another game window is in front. Useful when your main runs the pillage while you puzzle on an alt.";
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
/** Docked: not always on top, but just above the game, minimising and coming back with it (the native side does it). */
let followingGame = false;
/** Not docked: whether the window was last put on top of everything (the way it opens) or among the other windows. */
let onTop = true;
/** Docking to a pirate no game window has takes the window off the top and does nothing else. No real pirate has this name. */
const NOBODY = "Nobodyplaysapiratecalledthis";
/** Not docked: a normal window, or in front of everything if you want that. */
function letGo() {
  if (!followingGame && onTop === settings.onTop) return;
  const was = followingGame;
  followingGame = false; onTop = settings.onTop;
  void (async () => {
    if (was || onTop) await invoke("undock");
    if (!onTop) await invoke("dock_to_client", { side: "right", pirate: NOBODY });
  })().catch(() => { onTop = !settings.onTop; }); // again at the next look
}
/** When the window last sat beside the game (0: not docked). A click plays when it snaps into place,
 *  not each time it follows the game, and not again after a hiccup shorter than 2 seconds. */
let dockedAt = 0;
let undockedSince = 0; // the first dock after the app starts clicks too
async function dock() {
  const side = mainDockSide(), free = side === "right" ? "left" : "right";
  if (SHOPPES && localStorage.getItem(BUSINESS_SIDE) !== free) localStorage.setItem(BUSINESS_SIDE, free);
  if (side === "off") {
    if (!docking) letGo();
    if (dockedAt) { dockedAt = 0; undockedSince = Date.now(); }
    return;
  }
  if (docking) return;
  docking = true;
  followingGame = true;
  let placed = false;
  try {
    const status = await invoke<string>("dock_to_client", { side, pirate: client?.pirate ?? null });
    placed = /^(docked|flipped|overlap)/.test(status);
  } catch { /* try again next time */ } finally { docking = false; }
  if (placed && !dockedAt) {
    dockedAt = Date.now();
    if (Date.now() - undockedSince >= 2000) {
      if (settings.dockClick) playDock();
      barneyDock();
    }
  } else if (!placed && dockedAt) { dockedAt = 0; undockedSince = Date.now(); }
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
const restartLog = () => { logGeneration++; divider = null; logOffset = null; needsResume = true; };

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
      const hadLines = logHasLines;
      logHasLines = tail.some((l) => parseLine(l) !== null || /^\[\d\d:\d\d:\d\d\] /.test(l));
      if (logHasLines !== hadLines) renderStatus();
      setAboard(aboardFromLines(tail));
      crew = keepEarly(crewFromLines(tail), crew, tail);
      // a crew list taken over with a pillage is added again, if we're still on that ship
      if (crewImport && crew.vessel && crewImport.vessel?.toLowerCase() === crew.vessel.toLowerCase()) crew = mergeCrew(crew, crewImport);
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
    let pillageFinished = false;
    let runChanged = false;
    let sinkChanged = false;
    for (const line of splitLines(chunk.text)) {
      const event = parseLine(line);
      if (awaitedPosts.length && !catchingUp) checkPosted(line);
      const before = tracker.pillage;
      const last = before.battles.at(-1);
      const lastResult = last?.result;
      const endedBefore = before.ended;
      if (tracker.line(event)) pillageChanged = true;
      if (last && last.result !== lastResult) battleEnded(last);
      if (tracker.pillage !== before) { paid = {}; for (const k of Object.keys(payStatus)) delete payStatus[k]; } // a new pillage began
      if (!event) continue;
      if (!catchingUp && event.kind === "chat" && event.channel === "say") pages.heard(event.pirate, event.text, event.time); // the phrase for a pirate page
      if (!catchingUp && SHIP_NEWS.has(event.kind)) shipActiveAt = Date.now();
      if (!catchingUp && event.kind === "goingAboard") checkListsNow();
      if (event.kind === "boarded" || event.kind === "greedy" || (event.kind === "chat" && event.channel === "say" && aboard !== NOT_ABOARD)) sawName(event.pirate);
      if (event.kind === "applied") trophies.saw(event.pirate, "applied", event.time);
      else if (event.kind === "boarded") trophies.saw(event.pirate, "came aboard", event.time);
      else if (event.kind === "tell") trophies.saw(event.pirate, "sent a tell", event.time);
      else if (event.kind === "chat") trophies.saw(event.pirate, `${CHAT_NAMES[event.channel] ?? event.channel} chat`, event.time);
      if (event.kind === "left" || event.kind === "planked") namesSeen.delete([...namesSeen.keys()].find((n) => n.toLowerCase() === event.pirate.toLowerCase()) ?? "");
      const forSink = sink.line(event, pastTime(event.time, Date.now())); // before the ship is left: a sinking needs its name
      if (forSink) sinkChanged = true;
      switch (event.kind) {
        case "applied":
        case "boarded": {
          const alert = alertMaker.check(event, blocklist, currentOcean(), client?.pirate ?? null);
          if (alert) raise(alert);
          else if (event.kind === "applied") noteAway("job", `${event.pirate} applied for the job`);
          if (!catchingUp) checkListsNow(event); // and again against a fresh copy of the shared lists
          break;
        }
        case "melee":
          // Grappled: after a moment, show the Pillage tab to watch the greedies come in
          if (!catchingUp) autoTab("pillage", 10_000);
          break;
        case "planked":
          dropSeenGunner(event.pirate);
          confirmPlank(event.pirate, event.by);
          alertMaker.forget(event.pirate);
          pillageChanged = true;
          break;
        case "left":
          alertMaker.forget(event.pirate);
          handPlanks.delete(event.pirate.toLowerCase());
          dropSeenGunner(event.pirate);
          break;
        case "battleStart":
          startBattleDamage(event.shipType, event.enemy);
          if (!catchingUp) { autoTab("damage"); waiting.needsYou("Battle stations!", `${event.enemy} is alongside.`); }
          break;
        case "session":
        case "ferry":
          // Logged in again, or took a ferry: no battle in progress.
          if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
          if (event.kind === "ferry" && !catchingUp) finishHunt("You took a ferry"); // a new log-in alone doesn't end a hunt (e.g. after a crash)
          break;
        case "huntStart":
          krakenVoyage = lairName(/Exploring (.+)\.\s*$/.exec(line)?.[1] ?? "") !== null;
          if (!catchingUp && settings.mode === "pillage") offerMode("smh");
          if (!catchingUp) waiting.needsYou("It's starting!", event.place ? `Your ship is now exploring ${event.place}.` : "Your ship is now exploring."); // Atlantis, a lair...
          break;
        case "pillageStart":
          krakenVoyage = false;
          if (!catchingUp && settings.mode === "smh" && huntActive()) finishHunt("The ship is now Pillaging", true);
          if (!catchingUp && settings.mode === "smh") offerMode("pillage");
          break;
        case "voyageChange":
          krakenVoyage = false;
          // Leaving a hunt sets the ship to Pillaging for a few seconds first: no longer worth asking about
          if ($("mode-banner-yes").dataset.mode === "pillage" && !$("mode-banner").hidden) { $("mode-banner").hidden = true; offeredFor = null; }
          // "This vessel is now Evading." and the like: the hunt is over (it used to keep counting segments).
          if (!catchingUp && settings.mode === "smh" && huntActive()) finishHunt(`The ship is now ${event.voyage}`, true);
          break;
        // Hunt clock: timed by the time written on the line, not when we read it.
        case "treasure":
          if (settings.mode === "smh") onSegmentEndLine(lineTime(event.time, Date.now()), event.amount);
          break;
        case "segmentEnd":
          if (settings.mode === "smh") onSegmentEndLine(lineTime(event.time, Date.now()));
          break;
        case "peteStart":
          // Only the Pete that comes with a segment end holds the clock; one in the middle of a break
          // doesn't change the game's timing (it used to push the clock 20 to 50 s late).
          if (settings.mode === "smh" && hunt.clock && !catchingUp && peteAtSegmentEnd(hunt.clock, lineTime(event.time, Date.now()))) {
            const at = lineTime(event.time, Date.now());
            const r = snapToEnd(hunt.clock, at); // Pete appears right at the segment end
            hunt.clock = peteStart(r.clock, at);
            if (r.ended) segmentEnded(r.ended, true); else { confirmLastSegment(at); saveHunt(); }
          }
          break;
        case "peteEnd":
          if (settings.mode === "smh" && hunt.clock && !catchingUp) { hunt.clock = peteEnd(hunt.clock, lineTime(event.time, Date.now())); saveHunt(); }
          break;
        case "stationLeft":
          sawName(event.pirate);
          // Only once the hunt has started: a station swap on the sail out doesn't make a gunner
          if (settings.mode === "smh" && !catchingUp && huntActive() && event.station === "Gunning" && !hunt.seenGunners.includes(event.pirate)
            && event.pirate.toLowerCase() !== client?.pirate.toLowerCase()) {
            hunt.seenGunners = [...hunt.seenGunners, event.pirate];
            saveHunt();
            renderHunt();
          }
          break;
        case "tell":
          noteAway("tell", `${event.pirate}: ${event.text}`);
          break;

        case "bootyDividing":
          divider = event.pirate;
          // Now, not after the division: by then four in ten have left. Only the pirate who divides, so the crew reads it once
          bugleSaid = !catchingUp && client && event.pirate.toLowerCase() === client.pirate.toLowerCase() ? bugle.dividing() : null;
          break;
        case "bootyDivided":
          if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
          pillageFinished = true;
          if (!catchingUp && settings.mode === "pillage" && settings.thanks) {
            const say = thanksAfterDivision(before, endedBefore, divider, client?.pirate ?? null);
            if (say === "post") { if (bugleSaid) void bugleSaid.then((said) => { if (!said) thankCrew(); }); else thankCrew(); } else if (say) $("thanks-status").textContent = say;
          }
          divider = null;
          bugleSaid = null;
          if (!catchingUp && settings.mode === "smh" && huntActive()) finishHunt("The booty was divided", true);
          break;
        case "paid":
        case "payFailed":
        case "unknownCommand":
          onPaymentEvent(event, forSink);
          break;
      }
      if (event.kind === "bootyDivided" && !endedBefore && tracker.pillage.battles.length) details(() => runBook.pillage(tracker.pillage, greediesPaid(), pastTime(event.time, Date.now()), true));
      if (details(() => runBook.line(event, before, tracker.pillage))) { runChanged = true; if (settings.mode === "smh") extras.renderBooty(); }
      // Boarding, jobbing, ferries, log-ins, and our ship's name from the first grapple.
      setAboard(nextAboard(aboard, event, damage.enemyName));
      if (!catchingUp) forwardEvent(event);
      // Back aboard the same ship after more than 30 minutes away: the old list is stale, start over
      const stale = event.kind === "goingAboard" && !catchingUp && crew.leftAt && Date.now() - crew.leftAt > 30 * 60_000;
      const nc = nextCrew(stale ? { ...crew, vessel: undefined } : crew, event);
      if (nc !== crew) { crew = nc; crewChanged = true; }
    }
    if (chunk.offset >= chunk.size) catchingUp = false; // caught up
    // Save where we got to. Straight away if a battle, greedy or result was recorded, so a restart
    // (e.g. to install an update) can never read those lines again and count them twice.
    rememberOffset(pillageChanged || countedSinceSave || runChanged || sinkChanged);
    countedSinceSave = false;
    if (pillageChanged) { savePillage(); renderPillage(); renderDamage(); }
    if (pillageFinished) recordPillage();
    if (crewChanged || pillageChanged) { save(keyed("ivt_crew"), crew); renderCrew(); }
    if (sinkChanged || crewChanged) sink.render();
    if (crewChanged && settings.mode === "smh") renderHunt(); // "Others aboard" on the Hunt tab
  } catch (e) {
    const message = typeof e === "string" ? e : "Can't read the chat log";
    if (logError !== message) { logError = message; noteError("chat log", message); renderStatus(); }
  } finally {
    reading = false;
  }
}

/** Why a file can't be the chat log, or null if it looks like one. */
async function notAChatLog(path: string): Promise<string | null> {
  const name = path.split(/[\\/]/).pop() ?? path;
  if (/\.(exe|msi|lnk|dll|bat|cmd|zip|7z|rar|jar|png|jpe?g|gif|bmp|pdf|docx?|xlsx?|html?|ini|url)$/i.test(name)) {
    return `"${name}" isn't a chat log. That's the file Puzzle Pirates writes your chat to, which you named when you turned on chat logging in the game.`;
  }
  let sample = "";
  try {
    sample = await invoke<string>("read_log_tail", { path, maxBytes: 64 * 1024 });
  } catch (e) {
    return `That file can't be read: ${String(e)}`;
  }
  if (!sample.trim()) return null; // a brand-new chat log can be empty: it fills as you play
  const lines = splitLines(sample).slice(-400);
  const binary = sample.includes("\u0000") || (sample.match(/\uFFFD/g)?.length ?? 0) > 20;
  const logLike = lines.filter((l) => /^\[\d\d:\d\d:\d\d\] |^={4,} \d{4}\/\d{1,2}\/\d{1,2} ={4,}/.test(l)).length;
  if (binary || logLike === 0) {
    return `"${name}" doesn't look like a Puzzle Pirates chat log (its lines should start with a time, like [21:04:12]).`;
  }
  return null;
}

async function chooseLog() {
  const picked = await open({ multiple: false, directory: false, title: "Choose your Puzzle Pirates chat log (not the game itself)" });
  if (typeof picked !== "string") return;
  const problem = await notAChatLog(picked);
  const box = $("log-error");
  if (problem) {
    box.textContent = `${problem} Not changed. `;
    const url = help("chat-log");
    if (url) {
      const b = el("button", { className: "link small", textContent: "How to find your chat log" });
      b.addEventListener("click", () => void openUrl(url));
      box.append(b);
    }
    box.hidden = false;
    noteError("chat log", problem);
    return;
  }
  useChatLog(picked);
  chatLogSearch = { state: "idle" }; // chosen by hand, not found by the app
}

/** Starts reading this chat log (picked by hand or found by the app). */
function useChatLog(path: string) {
  $("log-error").hidden = true;
  rememberOffset(true);
  settings.logPath = path;
  restartLog();
  logError = null;
  renderStatus();
}

// ---------- Finding the chat log by itself ----------
// The game names chat logs "<Pirate>_<ocean>_<anything>", saved where the player chose. Once the game
// is open (so the pirate and ocean are known), the app looks in the usual places and uses the newest
// real chat log it finds. Choosing the file by hand stays as the fallback.

type ChatLogSearch = { state: "idle" | "searching" | "found" | "none"; pirate?: string; place?: string };
let chatLogSearch: ChatLogSearch = { state: "idle" };

/** Looks for the followed pirate's chat log, and uses it if found. True if one was found. */
async function findChatLog(): Promise<boolean> {
  if (!client || chatLogSearch.state === "searching") return false;
  const pirate = client.pirate;
  chatLogSearch = { state: "searching", pirate };
  renderGuide();
  const found = await invoke<{ path: string; place: string }[]>("search_chat_logs",
    { pirate, ocean: client.ocean, near: localStorage.getItem("ivt_log_path") }).catch(() => []);
  for (const f of found) {
    if (await notAChatLog(f.path)) continue; // named like one, but isn't
    if (client?.pirate !== pirate) break; // switched pirates meanwhile
    useChatLog(f.path);
    chatLogSearch = { state: "found", pirate, place: f.place };
    renderGuide();
    toast(`Found ${pirate}'s chat log: ${f.path.split(/[\\/]/).pop()} (in ${f.place}).`);
    return true;
  }
  chatLogSearch = { state: "none", pirate };
  renderGuide();
  return false;
}

// Before the game is open there's no pirate to look for, so the setup guide lists every pirate's chat log in the same
// places and asks "Is this you?" (1.8).
let whoAreYou: { state: "idle" | "searching" | "done"; found: Candidate[]; at: number; refused: boolean } = { state: "idle", found: [], at: 0, refused: false };

async function findAnyChatLogs() {
  if (whoAreYou.state === "searching") return;
  whoAreYou = { ...whoAreYou, state: "searching" };
  const found: Candidate[] = [];
  for (const c of candidates(await invoke<FoundLog[] | null>("list_chat_logs").catch(() => null) ?? [])) {
    if (found.length === 6) break;
    if (!(await notAChatLog(c.path))) found.push(c);
  }
  whoAreYou = { ...whoAreYou, state: "done", found, at: Date.now() };
  renderGuide();
}

/** "Yes, that's me": follows this pirate with the log that was found, as if their game had been open and is closed now. */
async function thatsMe(c: Candidate) {
  if (client) return; // the game was opened meanwhile, and says who's playing
  logPaths[keyOf(c)] = c.path;
  save("ivt_log_paths", logPaths);
  localStorage.setItem("ivt_log_path", c.path);
  await followClient({ pirate: c.pirate, ocean: c.ocean });
  chatLogSearch = { state: "found", pirate: c.pirate, place: c.place };
  renderGuide();
}

/** Their last pillage, read from the log once it's found. */
let look: { path: string; seen: FirstLook | null } | null = null;
function firstLookAt(path: string): FirstLook | null {
  if (look?.path !== path) {
    look = { path, seen: null };
    void invoke<string>("read_log_tail", { path, maxBytes: FIRST_LOOK_BYTES }).catch(() => "").then((text) => {
      if (look?.path !== path) return;
      look.seen = firstLook(text ?? "");
      renderGuide();
    });
  }
  return look.seen;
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
let clientLogWaiting = ""; // why it isn't linked yet, for the status line
let clientLogPlace = ""; // where the linked log was found: standard, older install, Steam, chosen folder
/** A folder the officer chose by hand (picking a log file): searched too, and preferred. */
const chosenLogFolder = () => localStorage.getItem("ivt_client_log_dir");

/**
 * Finds the followed pirate's client log. Each game session writes a new "yohoho_<start time>.log":
 * - a log whose duty puzzles name this pirate is theirs (newest first);
 * - with one game open, the newest session's log is the one;
 * - with two or more games open, it waits until a duty puzzle names the pirate.
 * Also re-checks every minute after linking, to follow a restarted game to its new log.
 */
async function findClientLog(force = false) {
  if (clientLogChecking || (!force && Date.now() - lastClientLogSearch < (clientLogPath ? 60_000 : 15_000))) return;
  clientLogChecking = true;
  lastClientLogSearch = Date.now();
  const gen = clientLogGen;
  try {
    const all = (await invoke<{ path: string; modified_ms: number; size: number; started_ms: number | null; place: string }[]>(
      "find_client_logs", { extra: chosenLogFolder() })).filter((f) => !isPreviousLog(f.path));
    // A folder chosen by hand wins, if it has logs (so a restart there is still followed)
    const chosen = all.filter((f) => f.place === "chosen folder");
    const files = chosen.length ? chosen : all;
    const candidates = files.slice(0, Math.max(2, openClients.length + 1));
    let pick: string | null = null;
    for (const f of candidates) {
      const tail = splitLines(await invoke<string>("read_log_tail", { path: f.path, maxBytes: 2 * 1024 * 1024 }).catch(() => ""));
      if (linkedPirate() && ownerFromLines(tail) === linkedPirate()) { pick = f.path; break; }
    }
    if (!pick && openClients.length <= 1 && candidates.length) pick = candidates[0].path;
    clientLogWaiting = pick ? "" : !files.length ? "no game log found" : "do a duty puzzle so the app can tell your games apart";
    if (gen !== clientLogGen) return;
    clientLogPlace = files.find((f) => f.path === (pick ?? clientLogPath))?.place ?? clientLogPlace;
    if (!pick || pick === clientLogPath) { renderStatus(); return; }
    // Read the last stretch of the file from a known position and carry on from exactly where
    // that read ended, so no line written meanwhile is skipped.
    const { size } = await invoke<{ size: number }>("read_log", { path: pick, offset: null });
    const chunk = await invoke<{ text: string; offset: number }>("read_log", { path: pick, offset: Math.max(0, size - 512 * 1024) });
    if (gen !== clientLogGen) return;
    clientLogPath = pick;
    clientState = clientStateFromLines(splitLines(chunk.text));
    clientLogOffset = chunk.offset;
    logShipFor = null;
    shipFromGameLog();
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
  logShipFor = null;
  lastClientLogSearch = 0;
  releaseHeld("pirate changed");
}

let readingClientLog = false;
async function readClientLog() {
  void findClientLog(); // finds it, or (every minute) notices a restarted game's new log
  if (!clientLogPath) return;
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
      if (clientState.aboardVessel !== false) shipActiveAt = Date.now();
      renderStatus();
      break;
    case "puzzleEnd":
      if (before.puzzle) releaseHeld("puzzle finished");
      renderStatus();
      break;
    case "vesselObject":
      shipFromGameLog();
      break;
    case "vesselChange":
      if (e.to < 0) logShipFor = null; // boarding the same ship again fills it in again
      else shipFromGameLog();
      if (e.to < 0) {
        // You left the ship (the chat log never says so). The hunt waits rather than ending: stepping off to
        // restock, or a crash, used to wipe it. The division, a voyage change or 30 minutes away end it.
        setAboard(NOT_ABOARD);
        if (huntActive() && !hunt.leftAt) { hunt.leftAt = Date.now(); saveHunt(); renderHunt(); }
        // The crew list is kept too: going back aboard the same ship carries on (it used to be wiped)
        if (!crew.leftAt) { crew = { ...crew, leftAt: Date.now() }; save(keyed("ivt_crew"), crew); renderCrew(); }
        if (damage.enemyName) { damage.enemyName = null; damageChanged(false); }
      }
      if (e.to >= 0) { shipActiveAt = Date.now(); checkListsNow(); } // aboard a ship: lists fresh right away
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

// ---------- Blockade warnings (1.6.5) ----------
// The game's public blockade list for your ocean (read a few times a day by the native side; nothing about the
// player is sent; read every minute or so while a blockade on your ocean is being played). A card 35 minutes before
// each blockade starts, 5 minutes before jobbing opens; blockades that start together share one card. Once they start,
// the card stays with the round, breaks and score until they're over. Times are the computer's own clock.
// No buttons: ▾/▸ collapses (remembered), ✕ closes. Design: docs/design/blockade-card.md.

let blockadeList: Blockade[] = [];
let blockadeOcean: string | null = null;
let blockadeNextAt = 0;
let blockadeBusy = false;
let blockadeShown: string | null = null; // the group on the card now
let blockadeShownKeys: string[] = [];     // the groups it covers (several blockades being played at once share it)
const blockadeClosed = new Set<string>(load<string[]>("ivt_blockade_closed", []));
let blockadeSmall = load<boolean>("ivt_blockade_small", false);
// Each blockade's first-round start, by id, seen before it began (during a blockade the list gives the next round's)
const blockadeStarts = new Map<number, number>(load<[number, number][]>("ivt_blockade_starts", []));

async function refreshBlockades(force = false) {
  const ocean = currentOcean();
  if (!settings.blockadeWarnings || !hasBlockades(ocean) || blockadeBusy) { if (!hasBlockades(ocean)) blockadeList = []; return; }
  if (!force && ocean === blockadeOcean && Date.now() < blockadeNextAt) return;
  blockadeBusy = true;
  try {
    const body = await invoke<string>("fetch_blockades", { ocean });
    blockadeList = parseBlockades(body, blockadeStarts);
    rememberStarts(blockadeList, blockadeStarts);
    save("ivt_blockade_starts", [...blockadeStarts].slice(-60));
    blockadeOcean = ocean;
    blockadeNextAt = Date.now() + nextCheckIn(Date.now(), blockadeList);
  } catch (e) {
    noteError("blockades", String(e).slice(0, 80));
    // try again soon (sooner while a blockade is on); the last list stays
    blockadeNextAt = Date.now() + Math.max(2 * 60_000, Math.min(15 * 60_000, nextCheckIn(Date.now(), blockadeList)));
  } finally {
    blockadeBusy = false;
  }
  renderBlockades();
}

function sideBox(name: string, attacker: boolean, king: boolean, won = false) {
  return el("span", { className: `bk-side ${attacker ? "bk-att" : "bk-def"}${king ? " king" : ""}${won ? " won" : ""}`, textContent: name });
}

/** The expanded card's detail at the right of the flags: this round's points, the next round's time, or who won. */
function blockadeDetail(b: Blockade) {
  if (b.phase === "round") return el("span", { className: "bk-pts" }, "pts ", el("b", { textContent: `${b.attackerPoints}–${b.defenderPoints}` }));
  if (b.phase === "break" && b.next > Date.now()) return el("span", { className: "bk-pts" }, "next ", el("b", { textContent: localClock(b.next) }));
  if (b.phase === "over") return el("span", { className: "bk-pts", textContent: winnerOf(b) ? "won" : "over" });
  return el("span", { className: "bk-pts" });
}

/** Barney fires his cannon once (2.4 s). "Barney still" stops it in the CSS. */
let barneyFireTimer: ReturnType<typeof setTimeout> | null = null;
function fireBarney() {
  const card = document.getElementById("blockade-card");
  if (!card || card.hidden) return;
  card.classList.remove("bk-play");
  void card.offsetWidth; // restart the shot
  card.classList.add("bk-play");
  if (barneyFireTimer) clearTimeout(barneyFireTimer);
  barneyFireTimer = setTimeout(() => card.classList.remove("bk-play"), 2600);
}
// …and again every 45 seconds while the card is up and the Warnings tab is open, so he never looks stuck
setInterval(() => { if (activeTab === "warnings" && !document.hidden) fireBarney(); }, 45_000);

function renderBlockades() {
  const card = document.getElementById("blockade-card");
  if (!card) return;
  const ocean = blockadeOcean ?? "";
  const now = Date.now();
  const g = settings.blockadeWarnings && blockadeOcean === currentOcean() ? cardGroup(dueGroups(blockadeList, ocean, now, blockadeClosed)) : undefined;
  if (!g) {
    card.hidden = true; blockadeShown = null; blockadeShownKeys = [];
    if (blockadeUnseen) { blockadeUnseen = false; renderBadge(); }
    return;
  }
  // A new warning, or the first look at blockades already on; not a live card gaining or losing a blockade
  const fresh = blockadeShown !== g.key && !(isLive(g) && blockadeShownKeys.some((k) => g.keys.includes(k)));
  blockadeShown = g.key;
  blockadeShownKeys = g.keys;
  card.hidden = false;
  card.classList.toggle("small", blockadeSmall);
  $("bk-size").textContent = blockadeSmall ? "▸" : "▾";
  $("bk-size").title = blockadeSmall ? "Show more" : "Show less";
  $("bk-size").setAttribute("aria-label", $("bk-size").title);
  $("bk-title").textContent = headline(g, now);
  // One block per island: name and round score on top; "attacker vs defender" (plain text, no side is good or bad) and
  // this round's points under it. Collapsed hides the points; the flags stay.
  card.classList.toggle("live", isLive(g));
  const item = (b: Blockade) => {
    const won = b.phase === "over" ? winnerOf(b) : null;
    return el("div", { className: `bk-item bk-${b.phase}` },
      el("span", { className: "bk-isle", textContent: b.island.replace(/ Island$/, "") }),
      el("span", { className: "bk-short", textContent: shortStatus(b) }),
      el("span", { className: "bk-flags" }, sideBox(b.attacker, true, b.attackerKing, won === b.attacker),
        el("span", { className: "bk-vs", textContent: b.attackerKing ? " attacks " : " vs " }),
        sideBox(b.defender, false, b.defenderKing, won === b.defender)),
      blockadeDetail(b));
  };
  // Blockades about to start take the card's headline; any still being played stay listed under "Under way"
  $("bk-list").replaceChildren(...g.blockades.map(item),
    ...(g.alsoLive?.length ? [el("p", { className: "bk-sub", textContent: "Under way" }), ...g.alsoLive.map(item)] : []));
  $("bk-meta").replaceChildren(...(isLive(g)
    ? ["Updated every minute."]
    : ["Jobbing opens at ", el("b", { textContent: localClock(g.start - JOBBING_LEAD_MS) }),
      `, the first round starts at `, el("b", { textContent: localClock(g.start) }), " (your time)."]));
  // A card first seen once the blockades are already on (the app opened mid-blockade) appears quietly
  if (fresh) {
    $("bk-art").innerHTML = BARNEY_WAR_CANNON;
    fireBarney();
    // Like other warnings: the sound, the "while you were away" list and, if chosen, a Discord DM
    const list = g.blockades.map(dmLine);
    if (!isLive(g) && now < g.start) {
      if (activeTab !== "warnings") { blockadeUnseen = true; renderBadge(); } // the Warnings tab shows "1"
      if (settings.sound) playWarning();
      // Docked, the app can be minimised with the game or behind another program: flash in the taskbar too
      void getCurrentWindow().requestUserAttention(UserAttentionType.Critical).catch(() => {});
      for (const line of list) noteAway("blockade", `${line}, jobbing opens at ${localClock(g.start - JOBBING_LEAD_MS)}`);
      if (fw.what === "alerts") queueForward(`⚔️ **${headline(g, now)}** (${ocean})\n${list.map((l) => `• ${l}`).join("\n")}\nJobbing opens at ${localClock(g.start - JOBBING_LEAD_MS)}, first round at ${localClock(g.start)} (your time).`);
    }
  }
}

$("bk-size").addEventListener("click", () => { blockadeSmall = !blockadeSmall; save("ivt_blockade_small", blockadeSmall); renderBlockades(); });
$("bk-close").addEventListener("click", () => {
  for (const k of blockadeShownKeys) blockadeClosed.add(k);
  // keep only the last few closed keys
  save("ivt_blockade_closed", [...blockadeClosed].slice(-30));
  renderBlockades();
});
$<HTMLInputElement>("blockade-warn").checked = settings.blockadeWarnings;
$("blockade-warn").addEventListener("change", (e) => {
  settings.blockadeWarnings = (e.target as HTMLInputElement).checked;
  if (settings.blockadeWarnings) void refreshBlockades(true); else renderBlockades();
});
setInterval(() => { void refreshBlockades(); renderBlockades(); }, 20_000);
setTimeout(() => void refreshBlockades(), 4_000); // once the game window (and so the ocean) is known

// ---------- Barnacle on your Discord profile (1.7) ----------
// What it says is decided in presence.ts; the native side passes it to the Discord app on this PC, if it's open.

let presenceSent = "";
let presenceNext: number | undefined;
let shoppesSince: number | null = null;
function updatePresence() {
  const now = Date.now();
  const ocean = currentOcean();
  const p = tracker.pillage;
  const smh = settings.mode === "smh";
  shoppesSince = settings.shoppesView ? shoppesSince ?? now : null;
  const { wins, losses } = score();
  // Only blockades being played (not ones about to start), and not on a card you closed
  const live = settings.blockadeWarnings && ocean && blockadeOcean === ocean ? dueGroups(blockadeList, ocean, now, blockadeClosed).filter(isLive) : [];
  const playing = live.flatMap((g) => g.blockades).filter((b) => b.phase === "round" || b.phase === "break");
  const activity = presenceFor(settings.presence, {
    ocean,
    kraken: smh ? kraken.going() : null,
    shoppes: shoppesSince === null ? null : { since: shoppesSince, count: businessTab?.count() ?? 0 },
    hunt: smh && hunt.clock && !hunt.leftAt ? { startedAt: hunt.startedAt, ...huntPart(hunt.clock, now) } : null,
    pillage: !smh && aboard !== NOT_ABOARD && !p.ended && (p.startedAt || p.battles.length)
      ? { startedAt: p.startedAt ?? p.battles[0].startedAt, won: wins, lost: losses } : null,
    blockade: playing.length ? { start: Math.min(...playing.map((b) => b.start)), count: playing.length } : null,
  }, now);
  const text = JSON.stringify(activity);
  if (text === presenceSent) return;
  presenceSent = text;
  // At the end of a countdown the next part begins: no waiting for the next look, or Discord stands at 0:00
  clearTimeout(presenceNext);
  if (activity.end) presenceNext = window.setTimeout(updatePresence, activity.end * 1000 + 1_000 - now);
  invoke("set_discord_activity", { activity }).catch((e) => noteError("discord profile", String(e).slice(0, 80)));
}
for (const r of document.querySelectorAll<HTMLInputElement>("input[name=presence]")) {
  r.checked = r.value === settings.presence;
  r.addEventListener("change", () => { settings.presence = presenceLevel(r.value); updatePresence(); });
}
setInterval(updatePresence, 5_000);
setTimeout(updatePresence, 3_000); // once the game window and the logs have been looked at

// ---------- Sending chat to Discord DMs (opt-in) ----------
// Nothing is stored: lines wait here for a few seconds, then go to the Worker, which DMs them to
// this officer and keeps nothing. Only sent while idle or in a puzzle, as the officer chose.

let fw: ForwardSettings = migrateForward(load("ivt_forward", DEFAULT_FORWARD));
const fwQueue: string[] = [];
let idleNow = false;
let fwStatus = "";
let fwSending = false;
const saveFw = () => save("ivt_forward", fw);
const fwActive = () => fw.consent !== null && forwardingOn(fw) && !!getToken();
const fwNow = () => (fw.whenIdle && idleNow) || (fw.whenPuzzle && inPuzzle());

function queueForward(text: string, time?: string) {
  if (!fwActive() || !fwNow()) return;
  fwQueue.push(`${time ? `\`${time.slice(0, 5)}\` ` : ""}${text}`);
}

function forwardEvent(e: LogEvent) {
  if (!fwActive()) return;
  const line = forwardLine(e, fw, client?.pirate ?? null);
  if (line) queueForward(line, e.time);
}

async function sendLines(lines: string[]): Promise<boolean> {
  const token = getToken();
  if (!token) { fwStatus = "Sign in first (Warnings tab), so the bot knows who to DM."; renderForward(); return false; }
  try {
    const res = await invoke<{ status: number; body: string }>("discord_notify", { url: `${WORKER_URL}/api/notify`, token, json: JSON.stringify({ lines }) });
    let data: { ok?: boolean; reason?: string } = {};
    try { data = JSON.parse(res.body); } catch { /* not JSON */ }
    const t = new Date().toTimeString().slice(0, 5);
    if (res.status === 200 && data.ok) { fwStatus = `Last sent at ${t} (${lines.length} ${lines.length === 1 ? "line" : "lines"}).`; renderForward(); return true; }
    fwStatus = data.reason === "dm_closed"
      ? "Discord didn't deliver it. Sign out and in again with \"Join the Barnacle Discord server\" ticked, so you share a server with the bot, and allow direct messages from that server's members (the server › Privacy Settings)."
      : data.reason === "too_fast" ? "That was a lot of messages at once, so the last ones weren't sent. It carries on in a minute."
      : data.reason === "signin" ? "Your sign-in expired. Sign in again on the Warnings tab." : `Couldn't send (the server answered ${res.status}).`;
    noteError("discord dms", `status ${res.status} ${data.reason ?? ""}`); // never the lines themselves
  } catch (e) {
    fwStatus = "Couldn't reach the server. It tries again with the next lines.";
    noteError("discord dms", String(e).slice(0, 80));
  }
  renderForward();
  return false;
}

async function flushForward() {
  if (fwSending || !fwQueue.length) return;
  if (!fwActive()) { fwQueue.length = 0; return; }
  fwSending = true;
  try { await sendLines(takeBatch(fwQueue, 20)); } finally { fwSending = false; }
}

// The game's own idle time: how long since it was in front and being used. Puzzle Pirates logs you
// off after 15 minutes of that, even if you're busy in another program.
let lastGameUse = Date.now();
let logoffWarned = false;
async function checkIdle() {
  const [idle, gameInFront] = await Promise.all([
    invoke<number>("idle_seconds").catch(() => 0),
    invoke<boolean>("client_in_front").catch(() => false),
  ]);
  idleNow = idle >= IDLE_SECONDS;
  if (gameInFront && idle < 15) lastGameUse = Date.now() - idle * 1000;
  const gameIdle = (Date.now() - lastGameUse) / 1000;
  if (gameIdle < LOGOFF_WARN_SECONDS || !client) { logoffWarned = false; return; }
  if (!logoffWarned && fw.logoffWarning && fwActive()) {
    logoffWarned = true; // once per idle stretch
    void sendLines([`⏰ **${client.pirate}**: Puzzle Pirates will log you off in about 3 minutes (no activity in the game for ${Math.floor(gameIdle / 60)} minutes).`]);
  }
}

function renderForward() {
  $<HTMLSelectElement>("fw-what").value = fw.what;
  $("fw-channels").replaceChildren(...CHANNEL_LABELS.map((c) => {
    const on = fw.channels.includes(c.key);
    // Channels not yet checked against a real chat log get a dashed outline (and say so on hover), not a "?" that reads as part of the name
    const b = el("button", { type: "button", className: c.unconfirmed ? "unconfirmed" : "", title: c.unconfirmed ? "Not checked against a real chat log yet" : "" }, c.label);
    b.setAttribute("aria-pressed", String(on));
    if (c.unconfirmed) b.title = "Not checked against a real chat log yet";
    if (c.busy) b.title = "Busy: often hundreds of lines an hour";
    b.addEventListener("click", () => void changeForward({ channels: on ? fw.channels.filter((k) => k !== c.key) : [...fw.channels, c.key] }));
    return b;
  }));
  $<HTMLInputElement>("fw-logoff").checked = fw.logoffWarning;
  if (document.activeElement !== $("fw-words")) $<HTMLInputElement>("fw-words").value = fw.words.join(", ");
  $<HTMLInputElement>("fw-idle").checked = fw.whenIdle;
  $<HTMLInputElement>("fw-puzzle").checked = fw.whenPuzzle;
  const status = !getToken() ? "Sign in with Discord (Warnings tab) to use this."
    : !forwardingOn(fw) ? "Off." : !fw.whenIdle && !fw.whenPuzzle ? "On, but nothing is sent until you tick when to send." : fwStatus || "On. Lines are sent while you're " + [fw.whenIdle ? "idle" : "", fw.whenPuzzle ? "in a puzzle" : ""].filter(Boolean).join(" or ") + ".";
  $("fw-status").textContent = status;
  $("fw-status").classList.toggle("warn", /didn't|Couldn't|expired|Sign in|nothing is sent/.test(status));
}

/** Changing a setting: picking anything new asks for agreement first, once per app version. */
async function changeForward(update: Partial<ForwardSettings>) {
  const next = { ...fw, ...update };
  const version = await getVersion().catch(() => "?");
  if (picksSomethingNew(fw, next) && (fw.consent === null || fw.consentVersion !== version)) {
    const agreed = await askConsent();
    if (!agreed) { renderForward(); return; } // back to how it was
    next.consent = Date.now();
    next.consentVersion = version;
  }
  fw = next;
  saveFw();
  fwStatus = "";
  renderForward();
}

function askConsent(): Promise<boolean> {
  return new Promise((resolve) => {
    const box = $("consent");
    box.hidden = false;
    $("consent-yes").focus();
    const done = (ok: boolean) => { box.hidden = true; $("consent-yes").onclick = null; $("consent-no").onclick = null; resolve(ok); };
    $("consent-yes").onclick = () => done(true);
    $("consent-no").onclick = () => done(false);
  });
}

// ---------- Blocklist ----------

// ---------- Blocklists panel (Warnings tab) and Manage lists ----------

function renderLists() {
  const rows: HTMLElement[] = [];
  const mine = myList.entries.length;
  // Your own list always warns: a ticked box that can't be changed, so its name lines up with the lists below
  const always = checkbox(true);
  always.disabled = true;
  always.title = "Your own list always warns you";
  rows.push(el("li", {}, always,
    el("span", { className: "lname" }, el("b", { textContent: MY_LIST }),
      el("small", { textContent: `${mine} ${mine === 1 ? "pirate" : "pirates"} · ${myList.sharedId ? "shared by invitation" : "only on this PC"}` }))));
  for (const l of joined) {
    const box = checkbox(l.enabled);
    box.title = "Warn me about pirates on this list";
    box.addEventListener("change", () => { l.enabled = box.checked; saveLists(); rebuildBlocklist(); });
    rows.push(el("li", {}, box,
      el("span", { className: "lname" }, el("b", { textContent: l.name }),
        el("small", { textContent: `${l.entries.length} ${l.entries.length === 1 ? "pirate" : "pirates"} · ${l.role === "owner" ? "yours" : l.owner ? `by ${l.owner}` : "shared with you"}${l.role === "editor" ? " · you can edit" : ""}${l.enabled ? "" : " · off"}` }))));
  }
  $("lists-rows").replaceChildren(...rows);
  if (!$("lists-manage").hidden) renderManage();
  listPanel?.refresh();
}

function textInput(value: string, maxLength: number, readOnly = false): HTMLInputElement {
  const i = document.createElement("input");
  i.type = "text"; i.value = value; i.maxLength = maxLength; i.readOnly = readOnly; i.spellcheck = false;
  return i;
}
function checkbox(checked: boolean): HTMLInputElement {
  const i = document.createElement("input");
  i.type = "checkbox"; i.checked = checked;
  return i;
}

let manageId = "my";
let membersCache: { id: string; name: string | null; role: string }[] | null = null; // by pirate name

function renderManage() {
  const sel = $<HTMLSelectElement>("lm-list");
  const choices = [{ id: "my", name: MY_LIST }, ...joined.map((j) => ({ id: j.id, name: j.name }))];
  if (!choices.some((c) => c.id === manageId)) manageId = "my";
  sel.replaceChildren(...choices.map((c) => el("option", { value: c.id, textContent: c.name })));
  sel.value = manageId;
  const list = manageId === "my" ? null : joined.find((j) => j.id === manageId)!;
  const entries = list ? list.entries : myList.entries;
  const canEdit = !list || list.role !== "member";
  const signedIn = !!getToken();

  // About this list, and its sharing controls
  const box = $("lm-share");
  const btn = (label: string, run: () => void, cls = "secondary small-btn") => { const b = el("button", { className: cls, textContent: label }); b.addEventListener("click", run); return b; };
  if (!list && !myList.sharedId) {
    $("lm-about").textContent = "Your own list, kept only on this PC. Share it to let people you invite be warned about the same pirates.";
    const name = textInput(myList.name === MY_LIST && client ? `${client.pirate}'s list` : myList.name, 40);
    const reasons = checkbox(true);
    box.replaceChildren(
      el("label", {}, "Name", name),
      labelWith("check", reasons, " Show the reasons to people who join"),
      el("div", { className: "row" }, signedIn
        ? btn("Share this list", () => void shareMyList(name.value, reasons.checked), "primary")
        : el("span", { className: "hint", textContent: "Sign in with Discord (Warnings tab) to share it." })),
      fairUse(),
      el("p", { className: "hint", textContent: "Only people you give the link to can join. You can stop sharing at any time, which deletes the online copy (your list stays on this PC)." }));
    box.hidden = false;
  } else if (!list) {
    $("lm-about").textContent = `Your list, shared as "${myList.name}". Changes reach everyone using it within about a minute.`;
    const link = textInput(myListInvite ?? "", 200, true);
    const reasons = checkbox(myList.showReasons !== false);
    reasons.addEventListener("change", () => void listSettings({ showReasons: reasons.checked }));
    const members = el("ul", { className: "lists-rows" });
    const removedRows = el("ul", { className: "lists-rows" });
    const removedHead = el("b", { textContent: "Removed (can't rejoin with the link)" });
    const paintMembers = () => {
      const removed = (membersCache ?? []).filter((m) => m.role === "removed");
      removedHead.hidden = removedRows.hidden = removed.length === 0;
      removedRows.replaceChildren(...removed.map((m) => el("li", {},
        el("span", { className: `lname${m.name ? "" : " quiet"}`, textContent: m.name ?? "Pirate not known" }),
        btn("Let back in", () => void setMember(m.id, "allow", m.name)))));
      members.replaceChildren(...(membersCache ?? []).filter((m) => m.role !== "removed").map((m) => {
      const role = document.createElement("select");
      for (const [value, text] of [["member", "Member"], ["editor", "Can edit"]]) { const o = document.createElement("option"); o.value = value; o.textContent = text; role.append(o); }
      role.value = m.role;
      role.addEventListener("change", () => void setMember(m.id, role.value));
      return el("li", {}, el("span", { className: `lname${m.name ? "" : " quiet"}`, textContent: m.name ?? "Pirate not known yet" }), role, btn("Remove", () => void setMember(m.id, "remove", m.name)));
    }));
    };
    if (membersCache === null) void loadMembers().then(paintMembers);
    paintMembers();
    box.replaceChildren(
      el("label", {}, "Invitation link", link),
      el("div", { className: "row" },
        btn("Copy the link", async () => { try { await navigator.clipboard.writeText(link.value); listsMsg("Link copied."); } catch { link.select(); } }, "secondary"),
        btn("Make a new link", () => void listSettings({ newInvite: true }))),
      labelWith("check", reasons, " Show the reasons to people who joined"),
      el("b", { textContent: "People in this list" }),
      members,
      removedHead, removedRows,
      el("p", { className: "hint", textContent: "Pirate names are what each person's app says: Barnacle can't check them. Someone you remove can't rejoin with the link until you let them back in. People who can edit add and remove pirates too. A new link stops the old one working for anyone who hasn't joined yet." }),
      el("div", { className: "row" }, btn("Stop sharing", () => void stopSharing())));
    box.hidden = false;
  } else {
    $("lm-about").textContent = list.role === "owner"
      ? (list.members ? `A shared list you own. Shared with ${list.members} ${list.members === 1 ? "person" : "people"} (not counting you).` : "A shared list you own. Nobody has joined it yet: send them the invitation link.")
      : `${list.owner ? `Shared by someone who says they're ${list.owner}.` : "Shared with you."}${list.role === "editor" ? " You can add and remove pirates." : ""}${!list.showReasons && list.role === "member" ? " The owner shows names only, without reasons." : ""}`;
    const on = checkbox(list.enabled);
    on.addEventListener("change", () => { list.enabled = on.checked; saveLists(); rebuildBlocklist(); });
    box.replaceChildren(
      labelWith("check", on, " Warn me about pirates on this list"),
      // The link with its own Copy button (it's usually wider than the box, so it showed cut off)
      ...(list.invite ? [el("label", { className: "stack" }, "Invitation link", el("span", { className: "copy-field" }, textInput(list.invite, 200, true),
        btn("Copy", () => { void navigator.clipboard.writeText(list.invite!).then(() => { $("lm-about").textContent = "Invitation link copied."; }).catch(() => {}); })))] : []),
      el("div", { className: "row" }, ...(list.role === "owner"
        ? [btn("Delete this list", () => void leaveOrDelete(list), "secondary small-btn danger")]
        : [btn("Leave this list", () => void leaveOrDelete(list)), btn("Report this list", () => openReport(list))])),
      ...(list.role === "owner" ? [fairUse()] : [reportBox(list)]));
    box.hidden = false;
  }

  // Its pirates
  $("lm-rows").replaceChildren(...entries.map((e) => {
    const actions = el("td", {});
    if (canEdit) {
      actions.append(el("span", { className: "btn-row tight" }, btn("Edit", () => openBlockForm({ mode: "reason", pirate: e.pirate, ocean: e.ocean, reason: e.reason ?? "", list: manageId })),
        btn("Remove", () => void removeFromBlocklist(manageId, e.pirate, e.ocean))));
    }
    const until = untilText(e.expiresAt);
    return el("tr", {},
      el("td", {}, e.pirate, el("div", { className: "quiet small", textContent: until ? `${e.ocean} · ${until}` : e.ocean })),
      el("td", { className: "reason", textContent: e.reason ?? "(hidden by the owner)" }),
      actions);
  }));
  $("lm-empty").hidden = entries.length > 0;
}

const listsMsg = (text: string, bad = false) => { $("lists-msg").textContent = text; $("lists-msg").classList.toggle("warn", bad); };

async function shareMyList(name: string, showReasons: boolean) {
  const r = await listsApi("POST", "/api/lists", {
    name: name.trim() || MY_LIST, showReasons, ...(client ? { ownerPirate: client.pirate } : {}),
    entries: withoutEnded(myList.entries).map((e) => ({ pirate: e.pirate, ocean: e.ocean, reason: e.reason || "No reason given",
      ...(e.by ? { by: e.by } : {}), expiresAt: e.expiresAt ?? null })),
  }).catch(() => null);
  if (!r || r.status !== 200) { listsMsg(r ? errorOf(r) : "Couldn't reach the server.", true); return; }
  myList = { ...myList, sharedId: r.data.id, name: name.trim() || MY_LIST, showReasons };
  myListInvite = r.data.invite;
  membersCache = [];
  saveLists();
  await refreshList(r.data.id);
  listsMsg("Shared. Copy the invitation link and send it to the people you want in.");
}

async function stopSharing() {
  if (!myList.sharedId) return;
  if (!(await confirm("Stop sharing your list? The online copy is deleted, and everyone in it stops being warned about these pirates. Your list stays on this PC.", { title: "Stop sharing", kind: "warning" }))) return;
  const r = await listsApi("DELETE", `/api/lists/${myList.sharedId}`).catch(() => null);
  if (r && r.status !== 200 && r.status !== 404) { listsMsg(errorOf(r), true); return; }
  myList = { ...myList, sharedId: null, etag: null };
  myListInvite = null;
  membersCache = null;
  saveLists();
  rebuildBlocklist();
  listsMsg("Your list is only on this PC now.");
}

async function listSettings(change: { showReasons?: boolean; newInvite?: boolean }) {
  if (!myList.sharedId) return;
  const r = await listsApi("POST", `/api/lists/${myList.sharedId}/settings`, change).catch(() => null);
  if (!r || r.status !== 200) { listsMsg(r ? errorOf(r) : "Couldn't reach the server.", true); return; }
  if (change.newInvite) { myListInvite = r.data.invite; listsMsg("New link made. The old one no longer works for new people."); }
  if (change.showReasons !== undefined) myList = { ...myList, showReasons: change.showReasons };
  saveLists();
  renderManage();
}

async function loadMembers() {
  if (!myList.sharedId) return;
  const r = await listsApi("GET", `/api/lists/${myList.sharedId}/members`).catch(() => null);
  membersCache = r && r.status === 200 ? r.data.members : [];
}

async function setMember(userId: string, role: string, name: string | null = null) {
  if (!myList.sharedId) return;
  const who = name ?? "this person";
  if (role === "remove" && !(await confirm(`Remove ${who} from your list? They stop seeing it and can't rejoin with the invitation link unless you let them back in.`, { title: "Remove from list", kind: "warning" }))) return;
  const r = await listsApi("POST", `/api/lists/${myList.sharedId}/members`, { userId, role }).catch(() => null);
  if (!r || r.status !== 200) { listsMsg(r ? errorOf(r) : "Couldn't reach the server.", true); return; }
  if (role === "remove") listsMsg(`Removed ${who}. They can't rejoin with the link.`);
  if (role === "allow") listsMsg(`${who === "this person" ? "They" : who} can join again with the invitation link.`);
  await loadMembers();
  renderManage();
}

async function leaveOrDelete(list: JoinedList) {
  const owner = list.role === "owner";
  if (!(await confirm(owner ? `Delete "${list.name}" for everyone in it?` : `Leave "${list.name}"? You'll stop being warned about its pirates.`, { title: owner ? "Delete a list" : "Leave a list", kind: "warning" }))) return;
  const r = await (owner ? listsApi("DELETE", `/api/lists/${list.id}`) : listsApi("POST", `/api/lists/${list.id}/leave`)).catch(() => null);
  if (r && r.status !== 200 && r.status !== 404) { listsMsg(errorOf(r), true); return; }
  joined = joined.filter((j) => j.id !== list.id);
  manageId = "my";
  saveLists();
  rebuildBlocklist();
  listsMsg(owner ? `"${list.name}" was deleted.` : `You left "${list.name}".`);
}

async function joinByLink() {
  const link = $<HTMLInputElement>("join-link").value.trim();
  if (!link) return;
  if (!getToken()) { listsMsg("Sign in with Discord first (below).", true); return; }
  const r = await listsApi("POST", "/api/lists/join", { invite: link, ...(client ? { pirate: client.pirate } : {}) }).catch(() => null);
  if (!r || r.status !== 200) { listsMsg(r ? errorOf(r) : "Couldn't reach the server.", true); return; }
  $<HTMLInputElement>("join-link").value = "";
  $("join-row").hidden = true;
  await syncLists();
  listsMsg(`You joined "${r.data.name}". You'll be warned about its pirates too.`);
}

// ---------- Wiring ----------

for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
  btn.addEventListener("click", () => showTab(btn.dataset.tab!));
}
const tabRow = setupTabOrder(document.querySelector<HTMLElement>(".tabs")!, () => { $("tab-order-msg").textContent = ""; });
$("tab-order-reset").addEventListener("click", () => { tabRow.reset(); $("tab-order-msg").textContent = "Tabs are back in their usual order."; });

let signInNote = ""; // how the last sign-in went, for the setup guide
$("signin-btn").addEventListener("click", async () => {
  signInNote = "";
  const btn = $<HTMLButtonElement>("signin-btn");
  btn.disabled = true;
  btn.textContent = "Waiting for Discord…";
  barneyWaiting(true);
  try {
    const join = $<HTMLInputElement>("signin-join").checked;
    const result = await signIn(join);
    if (result.ok) {
      localStorage.removeItem("ivt_banned"); listsError = null; await syncLists();
      signInNote = result.joined === "failed" ? "Discord didn't let us add you to the server: use the button below." : "";
      if (result.joined === "joined") listsMsg("Signed in, and you've joined the Barnacle Discord server: Discord DMs can reach you now.");
      else if (result.joined === "failed") listsMsg("Signed in. Discord didn't let us add you to the Barnacle server, so Discord DMs may not reach you: join it from the help site instead.", true);
    }
    else {
      $("signin-text").textContent = {
        no_access: "Sign-in didn't finish. Try again.",
        login_failed: "Sign-in didn't finish. Try again.",
        timeout: "Sign-in took too long. Try again.",
        banned: BANNED_TEXT,
      }[result.error];
      signInNote = $("signin-text").textContent ?? "";
    }
  } catch {
    $("signin-text").textContent = signInNote = "Couldn't open the browser for sign-in. Try again.";
  } finally {
    barneyWaiting(false);
    btn.disabled = false;
    btn.textContent = "Sign in with Discord";
    renderStatus();
    renderGuide();
  }
});

function signOut() {
  clearToken();
  // Lists joined with this account are forgotten on this PC; your own list stays
  joined = []; viewerName = null; myListInvite = null; membersCache = null; pirateSent = null;
  saveLists();
  rebuildBlocklist();
  $("signin-text").textContent = "You don't need this: Barnacle works without an account. Sign in with Discord only to share your list, join other people's, or get Discord DMs.";
  renderStatus();
  showTab("warnings");
}
$("signout-btn").addEventListener("click", signOut);
// Every PC, this one included (security audit L3). If the server can't be told, nothing changes and it says so.
$("signout-all-btn").addEventListener("click", async () => {
  if (!(await confirm("Sign out on every PC, this one included? Use it if someone else may have got into your PC or your sign-in. You can sign in again right away.", { title: "Sign out everywhere", kind: "warning" }))) return;
  const btn = $<HTMLButtonElement>("signout-all-btn");
  btn.disabled = true;
  const r = await listsApi("POST", "/api/signout-everywhere").catch(() => null);
  btn.disabled = false;
  if (r?.status === 200 || r?.status === 401) return signOut(); // 401: this sign-in had already ended
  $("signout-msg").textContent = `You're still signed in everywhere. ${r ? errorOf(r) : "Couldn't reach the server. Try again."}`;
  $("signout-msg").hidden = false;
});

$("log-btn").addEventListener("click", () => void chooseLog());
$("log-find").addEventListener("click", async () => {
  const msg = $("log-find-msg");
  msg.hidden = false;
  if (!client) { msg.textContent = "Open Puzzle Pirates and log in first: the app looks for that pirate's chat log."; return; }
  msg.textContent = `Looking for ${client.pirate}'s chat log…`;
  msg.textContent = (await findChatLog())
    ? `Found it in ${chatLogSearch.place}.`
    : `No chat log for ${chatLogSearch.pirate} in your user folder, Documents, Desktop, Downloads or the game's folders. Turn on chat logging in the game (Ye › Options › Chat), or use Choose.`;
});
// No chat log yet while the game is open: keep looking, so it's picked up as soon as logging is turned on
setInterval(() => { if (client && !settings.logPath && chatLogSearch.state !== "searching") void findChatLog(); }, 10_000);
$<HTMLSelectElement>("ocean-select").addEventListener("change", (e) => { settings.manualOcean = (e.target as HTMLSelectElement).value; renderStatus(); });

const dockSelect = $<HTMLSelectElement>("dock");
dockSelect.value = settings.dock;
dockSelect.addEventListener("change", () => { settings.dock = dockSelect.value as typeof settings.dock; drawOnTop(); void dock(); });
const onTopBox = $<HTMLInputElement>("on-top");
/** Docked, it's always just above the game, so there's nothing to choose. */
function drawOnTop() { $("on-top-row").hidden = settings.dock !== "off"; }
onTopBox.checked = settings.onTop;
drawOnTop();
onTopBox.addEventListener("change", () => { settings.onTop = onTopBox.checked; void dock(); });

const plankBox = $<HTMLInputElement>("autoplank");
const renderPlankToggle = () => { $("autoplank-label").textContent = plankBox.checked ? "On" : "Off"; };
plankBox.checked = settings.autoPlank;
renderPlankToggle();
plankBox.addEventListener("change", () => { settings.autoPlank = plankBox.checked; renderPlankToggle(); });

const holdBox = $<HTMLInputElement>("hold-puzzle");
holdBox.checked = settings.holdInPuzzle;
holdBox.addEventListener("change", () => { settings.holdInPuzzle = holdBox.checked; if (!holdBox.checked) releaseHeld("setting off"); });

const clearSelect = $<HTMLSelectElement>("alert-clear");
clearSelect.value = String(settings.alertClearMinutes);
clearSelect.addEventListener("change", () => { settings.alertClearMinutes = Number(clearSelect.value); tidyAlerts(); });
$("alerts-clear").addEventListener("click", () => closeAlerts(() => true));
// Every 15 s: close old warnings, and drop temporary blocklist entries that have just ended
setInterval(() => {
  tidyAlerts();
  if (myList.entries.some((e) => ended(e)) || joined.some((j) => j.entries.some((e) => ended(e)))) rebuildBlocklist();
}, 15_000);

const soundBox = $<HTMLInputElement>("sound");
soundBox.checked = settings.sound;
soundBox.addEventListener("change", () => { settings.sound = soundBox.checked; });
const dockClickBox = $<HTMLInputElement>("dock-click");
dockClickBox.checked = settings.dockClick;
dockClickBox.addEventListener("change", () => { settings.dockClick = dockClickBox.checked; if (dockClickBox.checked) playDock(); });
const barneyBox = $<HTMLInputElement>("animate-barney");
barneyBox.checked = settings.animateBarney;
document.body.classList.toggle("barney-still", !settings.animateBarney);
startSantaHat();
barneyDozeIn(["no-alerts", "history-empty", "no-greedies", "hunt-empty", "crew-empty"]);
barneyBox.addEventListener("change", () => {
  settings.animateBarney = barneyBox.checked;
  document.body.classList.toggle("barney-still", !barneyBox.checked);
});

// Barney's waiting game (1.9), and the little boat that leads to it
let warnedAt = 0;
onWarning(() => { warnedAt = Date.now(); });
const waiting = startWaiting({
  quiet: () => !clientState.inBattle && !inPuzzle() && !kraken.inLair() && !hunt.clock && Date.now() - warnedAt > 5 * 60_000 && !document.querySelector(".modal:not([hidden])"),
  here: async () => (await invoke<number>("idle_seconds").catch(() => 999)) < 60,
  sound: () => settings.sound,
  left: () => badges.played(),
});

$("test-btn").addEventListener("click", () => {
  raise({ id: 0, kind: "boarded", pirate: "Testpirate", ocean: currentOcean() ?? "Emerald", reason: "This is a test warning.",
    addedBy: "nobody", time: new Date().toTimeString().slice(0, 8), at: Date.now() });
});

// Following: the game being played, or one pirate
$("follow-mode").addEventListener("change", (e) => {
  settings.followMode = (e.target as HTMLSelectElement).value as "playing" | "stay";
  frontCandidate = null;
  renderFollowing();
});

// Pillage
bindRules();
$("gv-battle").addEventListener("click", () => { settings.greedyView = "battle"; renderPillage(); });
$("gv-pillage").addEventListener("click", () => { settings.greedyView = "pillage"; renderPillage(); });
const autoTabsBox = $<HTMLInputElement>("auto-tabs");
autoTabsBox.checked = settings.autoTabs;
autoTabsBox.addEventListener("change", () => { settings.autoTabs = autoTabsBox.checked; });
const postStyleSelect = $<HTMLSelectElement>("post-style");
postStyleSelect.value = settings.postStyle;
postStyleSelect.addEventListener("change", () => { settings.postStyle = postStyleSelect.value as PostStyle; });
const greedyPostBox = $<HTMLInputElement>("greedy-post");
greedyPostBox.checked = settings.greedyPost;
greedyPostBox.addEventListener("change", () => { settings.greedyPost = greedyPostBox.checked; });
const thanksBox = $<HTMLInputElement>("thanks-on");
thanksBox.checked = settings.thanks;
thanksBox.addEventListener("change", () => { settings.thanks = thanksBox.checked; $("thanks-status").textContent = ""; });
$("thanks-copy").title = THANKS_LINE;
$("thanks-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(THANKS_LINE); $("thanks-status").textContent = "Thank-you copied. Paste it in the game's chat."; }
  catch { $("thanks-status").textContent = "Couldn't copy."; }
});
onPostClick("greedy-post-btn", async () => void (await postGreedyTotal()));
/** The latest battle that had a melee or greedies: the one "this battle" means on the buttons. */
const lastGreedyBattle = () => [...tracker.pillage.battles].reverse().find((b) => b.melee || Object.keys(b.greedies).length > 0) ?? null;
onPostClick("greedy-battle-btn", async () => {
  const b = lastGreedyBattle();
  if (!b) { $("greedy-post-status").textContent = "No battle with greedies yet."; return; }
  await postGreedyCount(b, true);
});
/** The game's chat takes one short line at a time, so a long list is copied line by line: Copy takes the first
 *  line and shows them all, each with its own Copy button. The lines stay as they were when Copy was clicked. */
async function copyLines(box: "greedy-lines" | "hunt-lines" | "kr-lines" | "sr-lines", status: HTMLElement, lines: string[], what: string) {
  $(box).hidden = true;
  if (lines.length === 1) {
    try { await navigator.clipboard.writeText(lines[0]); status.textContent = `${what} copied.`; }
    catch { status.textContent = "Couldn't copy."; }
    return;
  }
  const copied = new Set<number>();
  const buttons = lines.map((_, i) => el("button", { className: "secondary small-btn", type: "button", textContent: "Copy", ariaLabel: `Copy line ${i + 1}` }));
  const copyLine = async (i: number) => {
    try { await navigator.clipboard.writeText(lines[i]); } catch { status.textContent = "Couldn't copy."; return; }
    copied.add(i);
    buttons[i].textContent = "Copied";
    buttons[i].ariaLabel = `Line ${i + 1} copied, copy it again`;
    const next = lines.findIndex((_, n) => !copied.has(n));
    status.textContent = `Line ${i + 1} of ${lines.length} copied. ${next < 0 ? "That's all of them." : `Paste it in the game's chat, then copy line ${next + 1}.`}`;
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => void copyLine(i)));
  $(`${box}-title`).textContent = `${what}: ${lines.length} chat lines`;
  $(`${box}-list`).replaceChildren(...lines.map((line, i) => el("li", {}, el("span", { textContent: line }), buttons[i])));
  $(box).hidden = false;
  await copyLine(0);
}
const copyGreedies = async (lines: string[], what: string) => {
  if (lines.length) { await copyLines("greedy-lines", $("greedy-post-status"), lines, what); return; }
  $("greedy-lines").hidden = true;
  $("greedy-post-status").textContent = "No greedies to copy yet.";
};
$("greedy-lines-hide").addEventListener("click", () => { $("greedy-lines").hidden = true; $("greedy-post-status").textContent = ""; });
$("greedy-battle-copy").addEventListener("click", () => { const b = lastGreedyBattle(); void copyGreedies(b ? greedyBattleLines(b) : [], "This battle's greedies"); });
$("greedy-total-copy").addEventListener("click", () => void copyGreedies(greedyTotalLines(tracker.pillage, rules.battles), "Greedy total"));
/** Shows a panel and scrolls just enough to see all of it: on a short window it could open off screen. */
const openPanel = (id: string) => { $(id).hidden = false; $(id).scrollIntoView({ block: "nearest" }); };
$("pay-btn").addEventListener("click", () => openPanel("pay-confirm")); // above the button, so nobody misses it
$("pay-cancel").addEventListener("click", () => { $("pay-confirm").hidden = true; });
$("pay-go").addEventListener("click", () => { $("pay-confirm").hidden = true; void payAll(); });
$("stop-btn").addEventListener("click", () => { stopPaying = true; awaitingPay?.resolve(false, "Stopped"); });
/** 1.6.5: ends the pillage by hand, as if the booty had been divided: it goes into History, the counts stay for
 *  paying, and the next pillage starts fresh. */
function endPillageByHand(): boolean {
  const p = tracker.pillage;
  if (p.ended || !p.battles.length) return false;
  p.ended = true;
  p.endedAt = new Date().toTimeString().slice(0, 8); // the chat log's clock is this PC's
  savePillage();
  details(() => runBook.pillage(p, greediesPaid(), Date.now(), false));
  recordPillage();
  renderPillage();
  return true;
}

$("end-pillage-btn").addEventListener("click", () => {
  if (endPillageByHand()) $("pay-status").textContent = "Pillage ended and saved to History. You can still pay from here.";
});

$("new-pillage-btn").addEventListener("click", async () => {
  // Always ask when there's anything to lose: this wipes the current pillage (it used to ask only about unpaid greedies).
  const p = tracker.pillage;
  if (p.battles.length || Object.keys(paid).length) {
    const unpaid = computePayouts(p, rules, client?.pirate ?? null).some((r) => owedOf(r, paid) > 0);
    const n = p.battles.length;
    // 1.6.5: a pillage that hasn't ended is saved to History first, so nothing is lost
    const msg = `This clears the current pillage: ${n} ${n === 1 ? "battle" : "battles"}, the greedy counts and who's been paid.`
      + (unpaid ? "\n\nSome greedies haven't been paid yet." : "")
      + (p.ended || !n ? "\n\nIt's already saved in History." : "\n\nIt hasn't ended yet, so it's saved to History first.");
    if (!(await confirm(msg, { title: "Start a new pillage?", kind: "warning", okLabel: "Clear and start new", cancelLabel: "Keep this pillage" }))) return;
    endPillageByHand();
  }
  tracker.reset(); runBook.restart(); paid = {}; for (const k of Object.keys(payStatus)) delete payStatus[k];
  savePillage(); renderPillage();
  $("pay-status").textContent = "";
  // The Damage tab starts over too: no hits and no enemy (our ship stays), and its score is the new pillage's 0-0
  if (postTimer) { clearTimeout(postTimer); postTimer = null; } // nothing from the old battle gets posted
  damage = newDamage({ ourShip: damage.ourShip });
  damageChanged(false); // saves and redraws the Damage tab and the enemy window
});

// Hand-off: give this pillage to another pirate as a code, or take one over.
// The code given is always the short one (BRN-XXXX-XXXX), kept by the Worker for 24 hours. Making one needs a
// Discord sign-in; when it can't be made, the panel says why and what to do. (Long IVT1- codes from older apps
// can still be pasted under "Take over a pillage".)
let handoffShort: string | null = null;
let handoffBusy = false;
function showHandoffGive(state: { code?: string; busy?: string; problem?: string; action?: "signin" | "retry" }) {
  handoffShort = state.code ?? null;
  $("handoff-short").textContent = state.code ?? state.busy ?? "";
  $("handoff-short").hidden = !(state.code || state.busy);
  $("handoff-give-problem").textContent = state.problem ?? "";
  $("handoff-give-problem").hidden = !state.problem;
  $("handoff-copy").hidden = !state.code;
  $("handoff-signin").hidden = state.action !== "signin";
  $("handoff-retry").hidden = state.action !== "retry";
  openPanel("handoff-give-panel");
}
async function giveHandoff() {
  if (handoffBusy) return; // one click, one code
  $("handoff-take-panel").hidden = true;
  // 9.18: with no battles there's nothing to hand over, so only that message shows (no code, no Copy)
  const empty = !tracker.pillage.battles.length;
  for (const id of ["handoff-give-intro", "handoff-give-note"]) $(id).hidden = empty;
  if (empty) {
    $("handoff-give-status").textContent = "There are no battles yet, so there's nothing to hand over.";
    return showHandoffGive({});
  }
  const handoff = { from: client?.pirate ?? "an unnamed pirate", at: Date.now(), pillage: tracker.pillage, paid, rules, crew: crewSnapshot(crew) };
  $("handoff-give-status").textContent = describeHandoff({ v: 1, ...handoff, from: client?.pirate ?? "Your" });
  if (!getToken()) return showHandoffGive({ problem: "Sign in with Discord to get your code. Your browser opens; the code shows here once you're done.", action: "signin" });
  handoffBusy = true;
  showHandoffGive({ busy: "Getting your code…" });
  try {
    const r = await listsApi("POST", "/api/handoff", { code: await makeHandoffCode(handoff) });
    if (r.status === 200 && typeof r.data?.id === "string") showHandoffGive({ code: r.data.id });
    else if (r.status === 401 && localStorage.getItem("ivt_banned")) showHandoffGive({ problem: errorOf(r) });
    else if (r.status === 401) { // the sign-in ran out (it lasts 30 days)
      clearToken();
      renderStatus();
      showHandoffGive({ problem: "Your Discord sign-in has run out. Sign in again to get your code.", action: "signin" });
    } else showHandoffGive({ problem: `${errorOf(r)} Your pillage is still here.`, action: "retry" });
  } catch {
    showHandoffGive({ problem: "Couldn't reach Barnacle's server. Check your internet and try again. Your pillage is still here.", action: "retry" });
  } finally { handoffBusy = false; }
}
$("handoff-give").addEventListener("click", () => void giveHandoff());
$("handoff-retry").addEventListener("click", () => void giveHandoff());
$("handoff-signin").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("handoff-signin");
  btn.disabled = true;
  btn.textContent = "Waiting for Discord…";
  try {
    const result = await signIn(); // without joining the Discord server: that's only offered on the Warnings tab
    if (result.ok) {
      localStorage.removeItem("ivt_banned");
      listsError = null;
      renderStatus();
      void syncLists().catch(() => { /* the lists try again by themselves */ });
      if (!$("handoff-give-panel").hidden) await giveHandoff();
    } else {
      $("handoff-give-problem").textContent = result.error === "banned" ? BANNED_TEXT
        : result.error === "timeout" ? "Sign-in took too long. Try again." : "Sign-in didn't finish. Try again.";
    }
  } catch {
    $("handoff-give-problem").textContent = "Couldn't open the browser for sign-in. Try again.";
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign in with Discord";
  }
});
$("handoff-copy").addEventListener("click", async () => {
  if (!handoffShort) return;
  try { await navigator.clipboard.writeText(handoffShort); $("handoff-give-status").textContent = "Copied. Paste it to whoever is taking over."; }
  catch { $("handoff-give-status").textContent = "Couldn't copy. Select the code and press Ctrl+C, or type it out."; }
});
$("handoff-give-close").addEventListener("click", () => { $("handoff-give-panel").hidden = true; });

let handoffIn: Handoff | null = null;
let handoffSeq = 0; // the latest paste wins, if an earlier short code is still being fetched
const rulesText = (r: PayRules) => `${poeText(r.rate)} per greedy${r.bonusOn ? `, ${poeText(r.bonusAmount ?? 0)} top basher bonus` : ""}${r.cap ? `, at most ${poeText(r.cap)} each` : ""}`;
/** Whether the code's pay rules can be used here: sensible, and within this PC's limits. */
const handoffRulesProblem = (h: Handoff): string => {
  if (!h.rules) return "Their pay rules can't be used (they're damaged or from an old version), so yours stay.";
  const over = overLimits(h.rules, allowHigherPay);
  return over.length ? `Their pay rules go over your limits (${over.join(", ")}), so yours stay. Turn on "Allow higher pay" first if you really want them.` : "";
};
/** Before "Take over": their rules beside yours, and who the code says is already paid. */
function showHandoffDetails(h: Handoff) {
  const problem = handoffRulesProblem(h);
  const box = $<HTMLInputElement>("handoff-rules");
  box.disabled = Boolean(problem);
  if (problem) box.checked = false;
  const paidList = Object.entries(h.paid).filter(([, n]) => n > 0);
  const same = h.rules && rulesText(h.rules) === rulesText(rules);
  $("handoff-details").textContent = [
    h.rules ? `Their pay rules: ${rulesText(h.rules)}.${same ? " Same as yours." : ` Yours: ${rulesText(rules)}.`}` : "",
    problem,
    paidList.length ? `Marked as already paid: ${paidList.map(([p, n]) => `${p} ${poeText(n)}`).join(", ")}. These pirates won't be paid again up to that amount.` : "Nobody is marked as already paid.",
  ].filter(Boolean).join(" ");
  $("handoff-details").classList.toggle("warn", Boolean(problem) || (!!h.rules && !same));
  $("handoff-details").hidden = false;
}
$("handoff-take").addEventListener("click", () => {
  $("handoff-give-panel").hidden = true;
  openPanel("handoff-take-panel");
  $<HTMLTextAreaElement>("handoff-paste").focus();
});
$("handoff-paste").addEventListener("input", async () => {
  const text = $<HTMLTextAreaElement>("handoff-paste").value;
  handoffIn = null;
  $<HTMLButtonElement>("handoff-go").disabled = true;
  if (!text.trim()) { $("handoff-preview").textContent = ""; return; }
  const seq = ++handoffSeq;
  try {
    const short = /^\s*(BRN)?[-\s]*[2-9A-HJ-NP-Z]{4}[-\s]*[2-9A-HJ-NP-Z]{4}\s*$/i.test(text) && !/^\s*IVT1-/.test(text);
    let code = text;
    if (short) {
      $("handoff-preview").textContent = "Fetching the hand-off…";
      $("handoff-preview").classList.remove("warn");
      const id = text.trim().toUpperCase().replace(/^BRN/, "").replace(/[\s-]/g, "");
      const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/handoff/${id}`, method: "GET", token: getToken() ?? "", json: null, etag: null });
      if (seq !== handoffSeq) return;
      let data: any = null;
      try { data = JSON.parse(res.body); } catch { /* not JSON */ }
      if (res.status !== 200 || typeof data?.code !== "string") throw new Error(data?.error ?? "Couldn't fetch that hand-off. Try again.");
      code = data.code;
    }
    handoffIn = await readHandoffCode(code);
    if (seq !== handoffSeq) return;
    // The name in a code is whatever its maker typed: say so (security audit M2)
    $("handoff-preview").textContent = `Says it's from ${handoffIn.from}. ${describeHandoff(handoffIn)}`;
    $("handoff-preview").classList.remove("warn");
    showHandoffDetails(handoffIn);
    $<HTMLButtonElement>("handoff-go").disabled = false;
  } catch (e) {
    $("handoff-preview").textContent = (e as Error).message;
    $("handoff-preview").classList.add("warn");
    $("handoff-details").hidden = true;
  }
});
$("handoff-go").addEventListener("click", async () => {
  if (!handoffIn) return;
  const mine = tracker.pillage.battles.length;
  if (mine && !(await confirm(`Replace your current pillage (${mine} ${mine === 1 ? "battle" : "battles"}) with ${handoffIn.from}'s?`, { title: "Take over a pillage", kind: "warning" }))) return;
  tracker.loadPillage(handoffIn.pillage);
  runBook.restart();
  paid = mergePaid(paid, handoffIn.paid);
  // Their rules only if they're sensible and within this PC's limits; otherwise yours stay (security audit M2)
  const rulesProblem = handoffRulesProblem(handoffIn);
  const tookRules = $<HTMLInputElement>("handoff-rules").checked && !rulesProblem && handoffIn.rules;
  if (tookRules) { rules = { ...handoffIn.rules! }; save("ivt_rules", rules); fillRules(); showPayLimits(); }
  for (const k of Object.keys(payStatus)) delete payStatus[k];
  // Their crew list fills in pirates who came aboard before we did (our own log wins); kept for this ship,
  // so it's added again if the app re-reads the log
  if (handoffIn.crew) {
    crew = mergeCrew(crew, handoffIn.crew);
    crewImport = handoffIn.crew.vessel ? handoffIn.crew : null;
    save(keyed("ivt_crew"), crew);
    save(keyed("ivt_crew_import"), crewImport);
    renderCrew();
  }
  savePillage();
  renderPillage();
  renderDamage(); // the Damage tab shows the taken-over pillage's score
  $("handoff-take-panel").hidden = true;
  $<HTMLTextAreaElement>("handoff-paste").value = "";
  $("pay-status").textContent = `Took over ${handoffIn.from}'s pillage. Pirates they paid show as Paid.${rulesProblem ? ` ${rulesProblem}` : ""}`;
  $<HTMLInputElement>("handoff-rules").disabled = false;
  $("handoff-details").hidden = true;
  handoffIn = null;
});
$("handoff-take-close").addEventListener("click", () => { $("handoff-take-panel").hidden = true; });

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
    fixScore(tracker.pillage, key, Number(btn.dataset.delta));
    savePillage();
    renderDamage();
  });
}
window.addEventListener("resize", () => { if (settings.layout === "auto") renderDamage(); });

// Clicks from the enemy window (Split layout), passed on by the native side.
void listen<string>("damage-action-json", (e) => {
  let msg: DamageAction | { type: "hello" } | { type: "toggleStats"; side: Side } | { type: "noRoom"; detail?: unknown };
  try { msg = JSON.parse(e.payload); } catch { return; }
  if (msg.type === "noRoom") {
    noteError("enemy window", `no room beside the game: ${typeof msg.detail === "string" ? msg.detail.slice(0, 160) : "?"}`);
    splitNoRoom = true;
    renderDamage();
    return;
  }
  if (msg.type === "hello") {
    lastBroadcast = ""; // a new enemy window: send everything again, changed or not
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
// Reset can't be undone, so it asks first when there's something to lose (one click in the ⋯ menu
// used to wipe a whole battle).
$("reset-btn").addEventListener("click", async () => {
  if (damage.events.length && !(await confirm(`Reset the damage counter? This clears ${damage.events.length} ${damage.events.length === 1 ? "hit" : "hits"} and can't be undone.`, { title: "Reset damage", kind: "warning" }))) return;
  damage = newDamage(damage); damageChanged(false);
});
$("reset-score-btn").addEventListener("click", async () => {
  const sc = score();
  if ((sc.wins || sc.losses) && !(await confirm(`Reset the score (${sc.wins} won, ${sc.losses} lost) to 0 – 0? This can't be undone.`, { title: "Reset score", kind: "warning" }))) return;
  fixScore(tracker.pillage, "wins", -sc.wins);
  fixScore(tracker.pillage, "losses", -sc.losses);
  savePillage();
  renderDamage();
});
$("copy-btn").addEventListener("click", async () => {
  const sc = score();
  // Follows the Message choice, like Post to vessel.
  const text = settings.postStyle === "score" ? damageMessage(damage, "score")
    : `${damageMessage(damage)}. Wins ${sc.wins}, losses ${sc.losses}.`;
  try { await navigator.clipboard.writeText(text); $("post-status").textContent = "Score copied."; }
  catch { $("post-status").textContent = text; }
});
const postSelect = $<HTMLSelectElement>("post-mode");
postSelect.value = settings.postMode;
postSelect.addEventListener("change", () => { settings.postMode = postSelect.value as typeof settings.postMode; renderDamage(); });
onPostClick("post-btn", () => postDamage(true));

// Blocklist form
$("add-block-btn").addEventListener("click", () => openBlockForm({ mode: "add" }));
$("lists-manage-btn").addEventListener("click", () => {
  const panel = $("lists-manage");
  panel.hidden = !panel.hidden;
  if (!panel.hidden) { membersCache = null; renderManage(); void runListSync().then(renderManage); } // current member counts
});
$("lm-close").addEventListener("click", () => { $("lists-manage").hidden = true; });
$("lm-list").addEventListener("change", (e) => { manageId = (e.target as HTMLSelectElement).value; renderManage(); });
$("lists-join-btn").addEventListener("click", () => { $("join-row").hidden = !$("join-row").hidden; if (!$("join-row").hidden) $<HTMLInputElement>("join-link").focus(); });
$("join-go").addEventListener("click", () => void joinByLink());
$("join-link").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") void joinByLink(); });
$("bf-cancel").addEventListener("click", closeBlockForm);
$("bf-save").addEventListener("click", () => void saveBlockForm());
$("bf-plank").addEventListener("click", () => void saveBlockForm(true));
$("block-form").addEventListener("input", stopAsking); // a different name or reason: ask again
for (const id of ["bf-pirate", "bf-reason"]) {
  $(id).addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") void saveBlockForm(); });
}

// Modes, hunt, history, away, skills, tabs
modeMenu.setup();
for (const b of document.querySelectorAll<HTMLButtonElement>("#mode-menu button[data-mode]")) {
  b.addEventListener("click", () => setMode(b.dataset.mode as "pillage" | "smh"));
}
if (SHOPPES) $("mode-shoppes").addEventListener("click", showShoppes);
else setupSoon({ error: noteError, signIn: async (join) => {
  const r = await signIn(join);
  renderStatus();
  if (r.ok) { localStorage.removeItem("ivt_banned"); listsError = null; void syncLists(); return null; }
  return r.error === "timeout" ? "Sign-in took too long. Try again." : r.error === "banned" ? BANNED_TEXT : "Sign-in didn't finish. Try again.";
} });
$("roadmap-btn").addEventListener("click", () => void openUrl(help("roadmap")));
$("mode-banner-yes").addEventListener("click", () => setMode($("mode-banner-yes").dataset.mode as "pillage" | "smh"));
$("mode-banner-no").addEventListener("click", () => { $("mode-banner").hidden = true; });
$("sync-seg").addEventListener("click", () => { syncKind = "segment"; renderHunt(); });
$("sync-break").addEventListener("click", () => { syncKind = "break"; renderHunt(); });
$("sync-seg-minus").addEventListener("click", () => { syncSegmentNo = Math.max(1, syncSegmentNo - 1); renderHunt(); });
$("sync-seg-plus").addEventListener("click", () => { syncSegmentNo++; renderHunt(); });
$("sync-go").addEventListener("click", syncHunt);
$("sync-time").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") syncHunt(); });
$("hunt-resync").addEventListener("click", () => { resyncOpen = true; renderHunt(); $("sync-time").focus(); });
$("hunt-started").addEventListener("click", () => {
  if (!hunt.clock) return;
  hunt.clock = startedNow(hunt.clock, Date.now());
  saveHunt();
  renderHunt();
});
$("paycard-pay").addEventListener("click", () => { if (huntBonus) void payBonus(true); else if (hunt.pending !== null) void payGunners(hunt.pending, true); });
$("paycard-skip").addEventListener("click", () => {
  if (huntBonus) { if (payingGunners) return; huntBonus = null; saveHuntBonus(); $("paycard-status").textContent = ""; renderHunt(); return; }
  if (hunt.pending !== null) skipSegment(hunt.pending);
});
const addGunner = () => {
  const n = $<HTMLInputElement>("gunner-add").value.trim();
  if (!/^[A-Za-z]+(?:-(?:East|West))?$/.test(n)) return;
  const name = n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
  if (name.toLowerCase() === client?.pirate.toLowerCase()) hunt.meGunning = true;
  else hunt.gunners = [...new Set([...hunt.gunners, name])];
  $<HTMLInputElement>("gunner-add").value = "";
  saveHunt();
  renderHunt();
};
$("gunner-add-btn").addEventListener("click", addGunner);
$("gunner-add").addEventListener("focus", () => renderGunnerNames()); // names seen since the list was drawn
$("gunner-add").addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") addGunner(); });
// Gunner pay rules: per segment or fixed, typed amounts within the limits
for (const mode of ["segment", "fixed"] as const) {
  $(`gmode-${mode}`).addEventListener("click", () => { hunt.payMode = mode; saveHunt(); renderHunt(); });
}
for (const [id, mode] of [["gunner-amount", "segment"], ["gunner-fixed", "fixed"]] as const) {
  const input = $<HTMLInputElement>(id);
  input.addEventListener("change", () => {
    const r = gunnerAmount(input.value, mode, allowHigherPay);
    if (r) { if (mode === "segment") hunt.amount = r.value; else hunt.fixed = r.value; saveHunt(); }
    renderGunnerPayRules(r?.clamped ?? false, !r);
  });
  input.addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Enter") input.blur(); });
}
$<HTMLInputElement>("gunner-min").addEventListener("change", (e) => {
  const v = Math.floor(Number((e.target as HTMLInputElement).value));
  if (v >= 1 && v <= 99) { hunt.minSegments = v; saveHunt(); }
  renderGunnerPayRules();
});
$<HTMLInputElement>("g-allow-higher").addEventListener("change", (ev) => void setAllowHigherPay(ev.currentTarget as HTMLInputElement));
$<HTMLInputElement>("gunner-auto").addEventListener("change", (e) => { hunt.auto = (e.target as HTMLInputElement).checked; saveHunt(); });
$("hunt-end").addEventListener("click", async () => {
  if (!(await confirm("End this hunt? It's added to History and the segment clock stops.", { title: "End hunt", kind: "info" }))) return;
  finishHunt("You ended it");
});
$("hunt-over-undo").addEventListener("click", undoFinishHunt);
$("hunt-over-close").addEventListener("click", () => { $("hunt-over").hidden = true; });
$("view-now").addEventListener("click", () => { historyView = false; renderHistory(); });
$("view-history").addEventListener("click", () => { historyView = true; renderHistory(); });
$("history-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(historyTable(historyEntries)); $("history-status").textContent = "Copied. Paste it into a spreadsheet."; }
  catch { $("history-status").textContent = "Couldn't copy."; }
});
$("history-clear").addEventListener("click", async () => {
  if (!(await confirm("Clear all pillage and hunt history on this PC?", { title: "Clear history", kind: "warning" }))) return;
  historyEntries = [];
  save(keyed("ivt_history"), historyEntries);
  runBook.forget();
  void clearRuns(profileKey()).then(historyChanged).catch((e) => noteError("run details", String(e)));
  renderHistory();
});
$("away-ok").addEventListener("click", () => { $("away").hidden = true; });
for (const box of document.querySelectorAll<HTMLInputElement>("[data-showtab]")) {
  const key = box.dataset.showtab as "pillage" | "damage" | "crew";
  box.checked = settings.showTabs[key];
  box.addEventListener("change", () => { settings.showTabs = { ...settings.showTabs, [key]: box.checked }; applyMode(); });
}
setInterval(huntTick, 1000);
setInterval(() => void lookupNext(), 1000);
setInterval(() => void checkAway(), 20_000);

// Game log: find again, choose by hand, or back to automatic
$("game-log-find").addEventListener("click", async () => {
  $("game-log-msg").textContent = "Searching…";
  await findClientLog(true);
  $("game-log-msg").textContent = clientLogPath ? "Found." : "Not found yet. Is the game open? You can also choose the file yourself.";
  renderStatus();
});
$("game-log-choose").addEventListener("click", async () => {
  const picked = await open({ multiple: false, directory: false, title: "Choose the game's own log (yohoho.log)",
    filters: [{ name: "Puzzle Pirates game log", extensions: ["log"] }] });
  if (typeof picked !== "string") return;
  const name = picked.split(/[\\/]/).pop() ?? picked;
  const sample = await invoke<string>("read_log_tail", { path: picked, maxBytes: 64 * 1024 }).catch(() => "");
  const looksRight = /^yohoho.*\.log$/i.test(name) && splitLines(sample).some((l) => /^\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2}:\d{3} [A-Z]+ /.test(l));
  if (!looksRight) {
    $("game-log-msg").textContent = `"${name}" isn't the game's own log. It's called yohoho.log (or yohoho_ and a number), in the game's folder. For Steam: right-click Puzzle Pirates in your library › Manage › Browse local files.`;
    $("game-log-msg").classList.add("warn");
    return;
  }
  $("game-log-msg").classList.remove("warn");
  localStorage.setItem("ivt_client_log_dir", picked.slice(0, picked.length - name.length).replace(/[\\/]$/, ""));
  resetClientLog();
  await findClientLog(true);
  $("game-log-msg").textContent = isPreviousLog(name)
    ? `yohoho-o.log is from the last time you played. ${clientLogPath ? "The app uses this session's log in that folder instead." : "The app will use the new log in that folder when the game is open."}`
    : clientLogPath ? "Linked. The app keeps watching that folder, so restarting the game is fine." : "That folder is remembered; it links when the game is open.";
  renderStatus();
});
$("game-log-auto").addEventListener("click", async () => {
  localStorage.removeItem("ivt_client_log_dir");
  resetClientLog();
  await findClientLog(true);
  $("game-log-msg").textContent = "Searching automatically again.";
  renderStatus();
});

// Discord DMs
$("fw-what").addEventListener("change", (e) => void changeForward({ what: (e.target as HTMLSelectElement).value as ForwardSettings["what"] }));
$("fw-logoff").addEventListener("change", (e) => void changeForward({ logoffWarning: (e.target as HTMLInputElement).checked }));
$("fw-words").addEventListener("change", (e) => void changeForward({ words: parseWords((e.target as HTMLInputElement).value) }));
$("fw-idle").addEventListener("change", (e) => void changeForward({ whenIdle: (e.target as HTMLInputElement).checked }));
$("fw-puzzle").addEventListener("change", (e) => void changeForward({ whenPuzzle: (e.target as HTMLInputElement).checked }));
$("fw-off").addEventListener("click", () => void changeForward({ what: "off", channels: [], words: [], logoffWarning: false }));
$("fw-test").addEventListener("click", async () => {
  if (fw.consent === null && !(await askConsent())) return;
  if (fw.consent === null) { fw.consent = Date.now(); saveFw(); }
  fwStatus = "Sending a test…"; renderForward();
  if (await sendLines(["🧪 Test from Barnacle: Discord DMs work."])) { fwStatus = "Test sent: check your Discord DMs."; renderForward(); }
});
setInterval(() => void checkIdle(), 10_000);
setInterval(() => void flushForward(), 8_000);
renderForward();

// ---------- First-run setup guide ----------
// Walks a new person through the setup, doing each step with the app's own controls. 1.8: the chat log is found even
// before the game is open, their last pillage shows straight away, and the Discord invitation comes right after it.
let guideStep = 0;
const ALL_GUIDE_STEPS = ["welcome", "reads", "chatlog", "community", "dock", "done"] as const;
/** What Barnacle is for (2.0). Someone who only keeps shoppes doesn't need a chat log or lists. */
let usedFor: "pillage" | "shoppes" | "both" = "pillage";
let GUIDE_STEPS: readonly (typeof ALL_GUIDE_STEPS)[number][] = ALL_GUIDE_STEPS;
const practice = setupPractice();
$("practice-btn").addEventListener("click", () => practice.open());

function guideState(ok: boolean, text: string) {
  return el("p", { className: `state ${ok ? "ok" : "bad"}`, textContent: `${ok ? "✓" : "–"} ${text}` });
}
function guideButton(label: string, run: () => void, primary = false) {
  const b = el("button", { className: primary ? "primary" : "secondary", textContent: label });
  b.addEventListener("click", run);
  return b;
}
function helpLink(page: string, label = "How?") {
  const url = help(page);
  return url ? guideButton(label, () => void openUrl(url)) : el("span");
}
function linkTo(label: string, page: string) {
  const b = el("button", { className: "link", textContent: label });
  b.addEventListener("click", () => void openUrl(help(page)));
  return b;
}
const practiceButton = () => guideButton("Show me a pretend pillage", () => practice.open());

/** What's in the log already: their last pillage, or at least that it can be read. */
function firstLookCard(path: string): HTMLElement {
  const seen = firstLookAt(path);
  if (!seen) return el("p", { className: "hint", textContent: "Reading it…" });
  const p = seen.pillage;
  if (!p) {
    return el("p", { textContent: seen.lines
      ? `Barnacle can read it: ${seen.lines === 1 ? "1 line" : `${poe(seen.lines)} lines`}${seen.lastDay ? `, the last from ${logDayText(seen.lastDay)}` : ""}. There's no pillage in it yet, so your next one will be the first.`
      : "It's empty for now. It fills up as soon as someone talks in the game." });
  }
  const n = (count: number, one: string, many: string) => el("li", {}, el("b", { textContent: String(count) }), ` ${count === 1 ? one : many}`);
  return el("div", { className: "first-look" },
    el("h2", { textContent: "Your last pillage" }),
    el("p", { className: "quiet small", textContent: [p.day && logDayText(p.day), p.vessel && `on the ${p.vessel}`].filter(Boolean).join(", ") }),
    el("ul", { className: "look-numbers" }, n(p.battles, "battle", "battles"), n(p.won, "won", "won"), n(p.lost, "lost", "lost"), n(p.greedies, "greedy", "greedies")),
    ...(p.top.length ? [el("p", { className: "small", textContent: `Most greedies: ${p.top.map((t) => `${t.pirate} ${t.greedies}`).join(", ")}` })] : []),
    el("p", { className: "hint", textContent: "Next time, Barnacle counts all this live and helps you pay for it." }));
}

let guideDrawn = "";
/** Fills the step, but only when something in it changed: it's checked every 2 seconds, and a button being used must stay put. */
function guideFill(...nodes: HTMLElement[]) {
  const html = nodes.map((node) => node.outerHTML).join("");
  if (html === guideDrawn && $("guide-body").childElementCount) return;
  guideDrawn = html;
  $("guide-body").replaceChildren(...nodes);
}

function renderGuide() {
  if ($("guide").hidden) return;
  const step = GUIDE_STEPS[guideStep];
  $("guide-step").textContent = `Setup · step ${guideStep + 1} of ${GUIDE_STEPS.length}${step === "community" ? " · optional" : ""}`;
  $<HTMLButtonElement>("guide-back").hidden = guideStep === 0;
  $<HTMLButtonElement>("guide-next").textContent = step === "done" ? "Finish" : step === "welcome" ? "Let's start" : step === "community" && !getToken() ? "Skip this step" : "Next";
  $("guide-next").className = step === "community" && !getToken() ? "secondary" : "primary"; // joining is the main button there
  $<HTMLButtonElement>("guide-skip").hidden = step === "done" || step === "community"; // that step has its own skip: two would be a puzzle
  const fileName = (p: string) => p.split(/[\\/]/).pop() ?? p;
  switch (step) {
    case "welcome":
      $("guide-title").textContent = "Welcome aboard";
      guideFill(
        el("p", { textContent: "Barnacle helps you run pillages and sea monster hunts: blocklist warnings, greedy counts and pay, a damage counter, and more." }),
        ...(SHOPPES ? [el("p", { textContent: "It keeps your shoppes and stalls too: rent, orders, staff and what things cost to make." })] : []),
        guideState(true, "No account needed, and you can skip any step"),
        ...(SHOPPES ? [el("h2", { textContent: "What do you want to use it for?" }), el("div", { className: "choices" }, ...([["pillage", "Pillaging and hunts"], ["shoppes", "Shoppes and stalls"], ["both", "Both"]] as const).map(([use, label]) => {
          const b = guideButton(label, () => {
            usedFor = use;
            GUIDE_STEPS = use === "shoppes" ? ["welcome", "reads", "dock", "done"] : ALL_GUIDE_STEPS;
            if (use === "shoppes") showShoppes(); else if (settings.shoppesView) setMode(settings.mode);
            renderGuide();
          }, usedFor === use);
          b.setAttribute("aria-pressed", String(usedFor === use));
          return b;
        })), el("p", { className: "hint", textContent: "You can use all of it either way. The button at the top switches between them." })] : []),
        el("div", { className: "choices" }, practiceButton()));
      break;
    // Said early and plainly: players have been burned by bots that logged their keys. Only what PRIVACY.md and SECURITY.md say.
    case "reads": {
      $("guide-title").textContent = "What Barnacle reads";
      const line = (what: string, more: string) => el("li", {}, el("b", { textContent: what }), ` ${more}`);
      guideFill(
        el("ul", { className: "reads" },
          line("Reads", "the chat log and game log that Puzzle Pirates writes on your PC. They're never uploaded."),
          ...(SHOPPES ? [line("Looks at", "the game's window, and what you copy in the game, only while you have Watch the game on, for shoppes. The pictures aren't saved or sent.")] : []),
          line("Types", "four chat commands in the game, for you: /plank, /pay, /mute and /vessel.")),
        el("h2", { textContent: "What it never does" }),
        el("ul", { className: "reads never" },
          line("Never", "asks for or sees your game password."),
          line("Never", "records what you type."),
          line("Never", "tracks you. There are no ads either.")),
        el("p", { className: "hint" }, "All of its code is public. ", linkTo("Privacy page", "privacy"), " · ", linkTo("Security guide", "security")));
      break;
    }
    case "chatlog": {
      $("guide-title").textContent = "Your chat log";
      const choose = (label: string, primary = false) => guideButton(label, () => void chooseLog().then(renderGuide), primary);
      const intro = el("p", { textContent: "The app works by reading your chat log: the file Puzzle Pirates writes your chat to." });
      const errorLine = $("log-error").hidden ? [] : [el("p", { className: "state bad", textContent: $("log-error").textContent ?? "" })];
      if (settings.logPath) {
        guideFill(
          guideState(true, `${chatLogSearch.state === "found" ? "Found" : "Using"}: ${fileName(settings.logPath)}${chatLogSearch.state === "found" && chatLogSearch.place ? ` (in ${chatLogSearch.place})` : ""}`),
          firstLookCard(settings.logPath),
          ...errorLine,
          el("div", { className: "choices" }, choose("Not this one? Choose another")));
      } else if (!client) {
        if (whoAreYou.state !== "searching" && Date.now() - whoAreYou.at > 10_000) void findAnyChatLogs();
        const found = whoAreYou.refused ? [] : whoAreYou.found;
        if (found.length) {
          $("guide-title").textContent = "Is this you?";
          const one = found.length === 1;
          guideFill(
            el("p", { textContent: one ? "Barnacle found a chat log on this PC:" : "Barnacle found these pirates' chat logs on this PC. Which one do you play most?" }),
            el("ul", { className: "who-list" }, ...found.map((c) => {
              const b = el("button", { className: one ? "primary" : "secondary", textContent: one ? "Yes, that's me" : "That's me" });
              b.setAttribute("aria-label", `That's me: ${c.pirate} on ${c.ocean}`);
              b.addEventListener("click", () => void thatsMe(c));
              return el("li", { title: c.path }, el("span", {}, el("b", { textContent: c.pirate }),
                el("small", { textContent: `${c.ocean}${c.modified_ms ? `, last used ${dayText(new Date(c.modified_ms))}` : ""}` })), b);
            })),
            ...errorLine,
            el("div", { className: "choices" }, guideButton(one ? "That's not me" : "None of these", () => { whoAreYou.refused = true; renderGuide(); })),
            el("p", { className: "hint", textContent: "Got more pirates? Barnacle switches by itself to the one you're playing." }));
        } else {
          guideFill(intro,
            el("p", { textContent: "Open Puzzle Pirates and log in with your pirate: the app then looks for the chat log by itself." }),
            guideState(false, "Waiting for the game"),
            ...errorLine,
            el("div", { className: "choices" }, choose("Choose the file myself"), helpLink("chat-log"), practiceButton()));
        }
      } else if (chatLogSearch.state !== "none") {
        guideFill(intro, guideState(false, `Looking for ${client.pirate}'s chat log…`), ...errorLine);
      } else {
        const steps = el("ol", { className: "steps" },
          el("li", { textContent: "In Puzzle Pirates, open Ye › Options › Chat." }),
          el("li", { textContent: "Turn on chat logging and save the file in your user folder or Documents (the app looks there). Any name works: the game starts it with your pirate's name." }),
          el("li", { textContent: "Come back here: the app checks again every few seconds, or press Check again." }));
        guideFill(intro,
          guideState(false, `No chat log found for ${client.pirate} yet`),
          el("p", { textContent: "Chat logging is probably off. To turn it on:" }),
          steps,
          ...errorLine,
          el("div", { className: "choices" },
            guideButton("Check again", () => void findChatLog(), true),
            choose("Choose the file myself"),
            helpLink("chat-log", "Show me how")));
      }
      break;
    }
    case "community": {
      $("guide-title").textContent = "Join the crew on Discord";
      const perks = el("ul", {},
        el("li", { textContent: "Ask for help, and get it from other players." }),
        el("li", { textContent: "Hear about new versions first, and say what Barnacle should do next." }),
        el("li", { textContent: `Signed in, you can share ${SHOPPES ? "a blocklist or a shoppe" : "a blocklist"}, and get your tells as Discord DMs.` }));
      const visit = (label: string) => guideButton(label, () => void openUrl(DISCORD_INVITE));
      const note = signInNote ? [el("p", { className: "state bad", textContent: signInNote })] : [];
      const waiting = $<HTMLButtonElement>("signin-btn").disabled;
      if (getToken()) {
        guideFill(el("p", { textContent: "Barnacle is made by players, and its Discord server is where they meet." }), perks,
          guideState(true, "Signed in"), ...note, el("div", { className: "choices" }, visit("Open the Discord server")));
      } else {
        const tick = document.createElement("input");
        tick.type = "checkbox";
        tick.id = "guide-join";
        tick.toggleAttribute("checked", $<HTMLInputElement>("signin-join").checked);
        tick.addEventListener("change", () => { $<HTMLInputElement>("signin-join").checked = tick.checked; renderGuide(); });
        const go = guideButton(waiting ? "Waiting for Discord…" : tick.checked ? "Join and sign in" : "Sign in with Discord", () => { $("signin-btn").click(); renderGuide(); }, true);
        go.toggleAttribute("disabled", waiting);
        guideFill(guideState(true, `You don't need this. ${SHOPPES ? "Pillages, hunts and shoppes" : "Pillages and hunts"} all work without signing in.`),
          el("p", { textContent: "Barnacle is made by players, and its Discord server is where they meet." }), perks, ...note,
          labelWith("check", tick, " Join the Barnacle Discord server"),
          el("div", { className: "choices" }, go, visit("Just look around")),
          el("p", { className: "hint", textContent: "Your browser opens Discord; come back here afterwards. Barnacle only learns your Discord name and ID, not your email. With the tick, it adds you to its server, once." }));
      }
      break;
    }
    case "dock": {
      $("guide-title").textContent = "Keep it beside the game?";
      const pick = (v: string) => { const sel = $<HTMLSelectElement>("dock"); sel.value = v; sel.dispatchEvent(new Event("change")); renderGuide(); };
      const current = settings.dock;
      guideFill(
        el("p", { textContent: "The app can sit against the edge of the game window and move with it." }),
        el("div", { className: "choices" },
          guideButton("Left of the game", () => pick("left"), current === "left"),
          guideButton("Right of the game", () => pick("right"), current === "right"),
          guideButton("Don't dock", () => pick("off"), current === "off")),
        el("p", { className: "hint", textContent: "You can change this any time in Settings." }));
      break;
    }
    case "done": {
      $("guide-title").textContent = "You're set";
      if (usedFor === "shoppes") {
        guideFill(el("p", { textContent: "Press Open Barnacle for Business and add your first shoppe. What needs you, like rent or a badge about to dust, shows here too." }),
          el("p", { textContent: "Pillage and SMH, at the top, are there whenever you sail." }),
          el("p", { className: "hint", textContent: "No account needed. Signing in with Discord is only for extras, like sharing a shoppe with your managers." }), el("div", { className: "choices" }, helpLink("shoppes", "How shoppes work")));
        break;
      }
      const coffeeLink = el("button", { className: "link", textContent: "buy Barney a coffee" });
      coffeeLink.addEventListener("click", () => void openUrl(COFFEE_URL));
      guideFill(
        el("ul", { className: "done" },
          el("li", { textContent: `${settings.logPath ? "✓" : "–"} Chat log ${settings.logPath ? "chosen" : "not chosen yet (Settings › Chat log)"}` }),
          el("li", { textContent: `${clientLogPath ? "✓" : "–"} Game log ${clientLogPath ? "found" : "not found yet (found when the game is open)"}` }),
          el("li", { textContent: `${getToken() ? "✓" : "–"} ${getToken() ? "Signed in" : "Not signed in. That's fine: it's only for sharing and Discord DMs"}` }),
          el("li", { textContent: `${settings.dock !== "off" ? "✓ Docked beside the game" : "– Not docked"}` })),
        el("p", { textContent: "The tabs fill in as you play. Every ? explains what's next to it." }),
        el("p", { textContent: SHOPPES ? "Your runs are saved under Pillage, in History. Shoppes, at the top, looks after shoppes and stalls." : "Your runs are saved under Pillage, in History. SMH, at the top, is for Atlantis and the Kraken Hunt." }),
        el("div", { className: "choices" }, practiceButton(), helpLink("README", "Open the help pages")),
        el("p", { className: "hint" }, "Barnacle is free. If it saves your pillages one day, you can ", coffeeLink, "."));
      break;
    }
  }
}

function openGuide(start = 0) {
  $("guide-body").scrollTop = 0;
  guideStep = Math.max(0, start);
  whoAreYou.refused = false;
  look = null; // read again: there may be a newer pillage
  $("guide").hidden = false;
  renderGuide();
  $<HTMLButtonElement>("guide-next").focus();
}
function closeGuide() {
  $("guide").hidden = true;
  localStorage.setItem("ivt_guide_done", "1");
  renderStatus();
}
$("guide-next").addEventListener("click", () => { if (GUIDE_STEPS[guideStep] === "done") closeGuide(); else { guideStep++; renderGuide(); $("guide-body").scrollTop = 0; } });
$("guide-back").addEventListener("click", () => { guideStep = Math.max(0, guideStep - 1); renderGuide(); $("guide-body").scrollTop = 0; });
$("guide-skip").addEventListener("click", closeGuide);
$("guide-btn").addEventListener("click", () => openGuide());
$("status-dot").addEventListener("click", () => showTab("settings"));
// Settings: a row of jump links, one per group, so the long tab is one click from any group.
$("settings-jump").replaceChildren(...Array.from(document.querySelectorAll<HTMLElement>("#tab-settings h2.group-title")).map((h) => {
  const b = el("button", { className: "jump", textContent: (h.firstChild?.textContent ?? "").trim() });
  b.addEventListener("click", () => h.scrollIntoView({ block: "start", behavior: "smooth" }));
  return b;
}));
// Settings tips: hidden by default to keep the cards short (safety notes and status messages always show).
{
  const tips = $<HTMLInputElement>("show-tips");
  const apply = () => document.body.classList.toggle("show-tips", tips.checked);
  tips.checked = localStorage.getItem("ivt_show_tips") === "1";
  apply();
  tips.addEventListener("change", () => { localStorage.setItem("ivt_show_tips", tips.checked ? "1" : "0"); apply(); });
}
setInterval(() => { if (!$("guide").hidden) renderGuide(); }, 2000); // shows things working as they happen
// New users only: never set up, and the guide not seen before
if (!localStorage.getItem("ivt_guide_done") && !settings.logPath && !Object.keys(load<Record<string, string>>("ivt_log_paths", {})).length) openGuide();

// Help pages (hidden in a local build, where the repository isn't known)
$("help-btn").addEventListener("click", () => void openUrl(help()));
$("top-help").addEventListener("click", () => void openUrl(help()));
// The little ? next to a feature: opens its help page, at the right section
for (const b of document.querySelectorAll<HTMLElement>("[data-help]")) {
  b.addEventListener("click", (e) => {
    e.preventDefault(); // inside a <summary>, don't open or close it
    e.stopPropagation();
    void openUrl(help(b.dataset.help));
  });
}

// Pillage summary, checklist, diagnostics
$("summary-copy").addEventListener("click", async () => {
  const text = summaryLines(summarize(tracker.pillage, paid, rules.battles)).join(" ");
  try { await navigator.clipboard.writeText(text); $("summary-status").textContent = "Copied."; }
  catch { $("summary-status").textContent = text; }
});
onPostClick("summary-post", async () => {
  $("summary-status").textContent = "Posting…";
  $("summary-status").textContent = await postLines(summaryLines(summarize(tracker.pillage, paid, rules.battles)), true);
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
    `Barnacle ${await getVersion().catch(() => "?")}${await invoke<{ using: number }>("fix_info").then((i) => (i.using ? `, fix ${i.using}` : ""), () => "")}`,
    `System: ${navigator.userAgent.match(/Windows NT [\d.]+/)?.[0] ?? navigator.platform}`,
    `Window: ${window.innerWidth}x${window.innerHeight}, layout ${settings.layout} (showing ${damageMode()}), dock ${settings.dock}${splitSwapped() ? " (swapped)" : ""}, enemy window ${enemyOpen ? "open" : "closed"}${splitNoRoom ? " (no room)" : ""}${splitFailed ? " (failed to start)" : ""}`,
    `Game windows open: ${openClients.length}; following: ${client ? `${client.ocean} pirate${clientOpen ? "" : " (window closed)"}` : "none"}`,
    `Aboard: ${currentVessel ? "named vessel" : currentCrew ? "jobbing, name not known yet" : "no"}; catching up: ${catchingUp ? "yes" : "no"}`,
    `Chat log: ${settings.logPath ? "chosen" : "not chosen"}, last new line ${ago(lastLineReadAt)}${logError ? `, error: ${logError}` : ""}`,
    `Signed in: ${getToken() ? "yes" : "no"}; blocklists: my list ${myList.entries.length} (${myList.sharedId ? "shared" : "on this PC"}), ${joined.length} joined (${joined.filter((j) => j.enabled).length} on), ${blocklist.size} pirates in all${listsSyncedAt ? `, synced ${ago(listsSyncedAt)}` : ""}${listsError ? `, ${listsError}` : ""}`,
    `Auto-plank ${settings.autoPlank ? "on" : "off"}, damage posts ${settings.postMode}, greedy posts ${settings.greedyPost ? "on" : "off"}, thank-you ${settings.thanks ? "on" : "off"}, shortcuts ${settings.shortcutsOn ? "on" : "off"}, sound ${settings.sound ? "on" : "off"}`,
    `Pillage: ${tracker.pillage.battles.length} battles${tracker.pillage.ended ? ", ended" : ""}`,
    `Discord DMs: ${forwardingOn(fw) ? `${fw.what}${fw.channels.length ? ` + ${fw.channels.join("/")}` : ""}${fw.words.length ? ` + ${fw.words.length} words` : ""}${fw.logoffWarning ? " + logoff warning" : ""}; when ${[fw.whenIdle ? "idle" : "", fw.whenPuzzle ? "puzzling" : ""].filter(Boolean).join("/") || "never"}${fw.consent ? "" : "; not agreed"}` : "off"}`,
    `Game client log: ${clientLogPath ? `linked; ${clientState.inBattle ? `battle turn ${clientState.turn}` : "no battle"}; ${clientState.puzzle ? `in ${clientState.puzzle} puzzle` : "no puzzle"}; ${held.length} held` : "not linked"}`,
    ...(lastUpdateError ? [`Last update check error: ${lastUpdateError}`] : []),
    `Recent errors:${recentErrors.length ? "" : " none"}`,
    ...recentErrors.map((e) => `  ${e}`),
  ];
  try { await navigator.clipboard.writeText(lines.join("\n")); $("diag-status").textContent = "Copied. Paste it into your bug report."; }
  catch { $("diag-status").textContent = lines.join(" | "); }
});

// ---------- Keyboard shortcuts ----------

let shortcutMap: Record<string, string> = load("ivt_shortcuts", defaultShortcutMap()); // shortcuts added later start with their usual keys
const shortcutErrors: Record<string, string> = {};
let recording: string | null = null;

/** "Ctrl+Alt+Shift+Digit1" → "Ctrl Alt ⇧1", shown on the hit buttons while shortcuts are on. */
const shortKeys = (keys: string) => keys.split("+").map((k) => k === "Shift" ? "⇧" : k.replace(/^Digit|^Key|^Numpad/, "")).join(" ").replace("⇧ ", "⇧");
/** Show each hit button's keyboard shortcut on it, so officers learn them by using the app. */
function markShortcutKeys() {
  for (const b of Array.from(document.querySelectorAll<HTMLElement>("[data-key]"))) b.removeAttribute("data-key");
  if (!settings.shortcutsOn) return;
  for (const def of SHORTCUTS) {
    const keys = shortcutMap[def.id];
    const a = def.action as { type: string; side?: string; kind?: string; count?: number };
    if (!keys || a.type !== "hit" || shortcutErrors[def.id]) continue;
    const icon = a.kind === "shot" ? `shot${a.count}` : a.kind!;
    const sel = a.kind === "ram" ? `.cmp-btn.ram${a.side === "us" ? "" : ".none"}, #card-${a.side} .act[data-icon="ram"]`
      : `.cmp-btn.${a.side}[data-icon="${icon}"], #card-${a.side} .act[data-icon="${icon}"]`;
    for (const b of Array.from(document.querySelectorAll<HTMLElement>(sel))) b.dataset.key = shortKeys(keys);
  }
}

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
        if (def.action.type === "lookUp") {
          if (settings.mode !== "smh" || !settings.showTabs.crew) return;
          if (settings.shoppesView) setMode("smh"); // Shoppes has no Crew tab
          showTab("crew");
          void invoke("show_app").catch(() => {}).then(trophies.focus);
        } else if (def.action.type === "krakenDown") { if (settings.mode !== "smh") return; kraken.down(); }
        else if (def.action.type === "krakenSay") { if (settings.mode !== "smh") return; kraken.say(def.action.what); }
        else dispatch(structuredClone(def.action));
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
    const own = def.action.type === "krakenSay" ? kraken.wordsOf(def.action.what) : null;
    const keys = shortcutMap[def.id];
    const btn = el("button", { className: `key-btn${recording === def.id ? " recording" : ""}`,
      textContent: recording === def.id ? "Press the keys… (Esc cancels)" : keys ? prettyKeys(keys) : "Not set" });
    btn.addEventListener("click", () => startRecording(def.id));
    const clear = el("button", { className: "link small", textContent: "Clear" });
    clear.addEventListener("click", () => { shortcutMap[def.id] = ""; save("ivt_shortcuts", shortcutMap); void registerShortcuts(); });
    return el("div", { className: "sc-row" },
      el("span", { className: "sc-label", textContent: own ? `Kraken: say “${own}”` : def.label }),
      el("span", { className: "sc-keys" }, btn, keys ? clear : ""),
      ...(shortcutErrors[def.id] ? [el("span", { className: "sc-error warn", textContent: shortcutErrors[def.id] })] : []));
  }));
  markShortcutKeys();
  trophies.render();
  kraken.renderKeys();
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

loadHunt();
loadHistory();
badges.pirate();
void businessTab?.refresh();
extras.refresh(4000);

// ---------- Blocklist files, and /mute for a list (1.8): listpanel.ts ----------

listPanel = setupListPanel({
  followed: () => client,
  gameOpen: () => clientOpen,
  inPuzzle,
  autoPlank: () => settings.autoPlank,
  lists: () => editableLists(joined).map((l) => ({
    ...l,
    shared: l.id !== "my" || !!myList.sharedId,
    entries: l.id === "my" ? myList.entries : joined.find((j) => j.id === l.id)?.entries ?? [],
  })),
  add: addManyToList,
  typeMute: (pirate) => gameCommand({ kind: "mute", pirate }, false),
  noteError,
});

// ---------- Kraken (1.8): krakentab.ts ----------

// ---------- Sink runs (1.9): sinktab.ts ----------

const sink = setupSink({
  me: () => client?.pirate ?? null,
  key: keyed,
  crew: () => aboardNow(crew).map((m) => m.pirate),
  ship: () => {
    const v = clientState.vessel;
    return { name: currentVessel ?? v?.name ?? null, type: shipById((v && (!currentVessel || v.name === currentVessel) ? v.ship : currentVessel ? vesselTypes[currentVessel] : null) ?? null)?.name ?? null };
  },
  readTail: async () => (settings.logPath ? await invoke<string>("read_log_tail", { path: settings.logPath, maxBytes: 1024 * 1024 }) : ""),
  post: (lines) => postLines(lines, true),
  copy: (lines, what) => copyLines("sr-lines", $("sr-status"), lines, what),
  pay: async (pirate, amount, since) => {
    try { return await payOne(pirate, amount, since, true); }
    catch (e) {
      noteError("sink run pay", String(e));
      return { ok: false, note: String(e) === "not_in_front" ? "another program was in front of the game." : String(e), stop: true };
    }
  },
  paying: () => paying || payingGunners,
  setPaying: (on) => { paying = on; payingGunners = on; }, // both: a pirate's own money isn't greedy pay either
  stopPay: () => awaitingPay?.resolve(false, "Stopped"),
  history: () => historyEntries,
  setHistory: (entry, startedAt) => {
    const others = historyEntries.filter((h) => !(h.kind === "sink" && h.startedAt === startedAt));
    historyEntries = entry ? [entry, ...others].sort((a, b) => b.endedAt - a.endedAt).slice(0, 200) : others;
    save(keyed("ivt_history"), historyEntries);
    renderHistory();
  },
  note: (text) => noteAway("hunt", text),
  coffee: { on: () => !coffee.off && coffee.nextAt - Date.now() <= 61 * 86_400_000, /* not for a while after a coffee */ buy: () => { void openUrl(COFFEE_URL); setCoffee(coffeeThanks(coffee, Date.now())); sink.render(); } },
  confirm: (text, title) => confirm(text, { title, kind: "info" }),
});
sink.load();

/** This voyage is to a kraken lair, going by its name in the chat log: SMH mode opens on that tab. */
let krakenVoyage = false;
const krakenAhead = () => krakenVoyage || kraken.inLair();
const kraken = setupKraken({
  active: () => settings.mode === "smh",
  followed: () => client,
  open: () => openClients,
  vessel: () => currentVessel,
  crew: () => aboardNow(crew).map((m) => m.pirate),
  gameLogFolder: chosenLogFolder,
  chatLog: async (who) => {
    const known = logPaths[keyOf(who)];
    if (known) return known;
    const near = localStorage.getItem("ivt_log_path");
    return near ? await invoke<string | null>("find_chat_log", { near, pirate: who.pirate, ocean: who.ocean }) : null;
  },
  post: async (lines, manual) => !manual && settings.holdInPuzzle && inPuzzle() ? "Not posted: you're in a puzzle." : await postLines(lines, manual),
  copy: (lines, what) => copyLines("kr-lines", $("kr-status"), lines, what),
  history: () => historyEntries,
  addHistory,
  runOver: (run, own, at) => void details(() => runBook.kraken(run, own, at)),
  fixHistory: (endedAt, counts, run, own) => {
    historyEntries = historyEntries.map((h) => (h.kind === "kraken" && h.endedAt === endedAt ? { ...h, ...counts } : h));
    save(keyed("ivt_history"), historyEntries);
    renderHistory();
    void details(() => runBook.krakenFixed(run, own));
  },
  removeHistory: (e) => {
    if (e.kind === "kraken") details(() => runBook.drop("kraken"));
    historyEntries = historyEntries.filter((h) => !(h.kind === e.kind && h.endedAt === e.endedAt));
    save(keyed("ivt_history"), historyEntries);
    renderHistory();
  },
  // From the Atlantis tab only: a warning or the crew list isn't taken away when the entry starts
  show: (why) => { if (settings.mode === "smh" && !settings.shoppesView && (why === "bomb" || (settings.autoTabs && activeTab === "hunt"))) showTab("kraken"); },
  confirm: (text) => confirm(text, { title: "End kraken run", kind: "info" }),
  wordsChanged: () => renderShortcuts(),
  shortcut: (id) => (settings.shortcutsOn && shortcutMap[id] && !shortcutErrors[id] ? prettyKeys(shortcutMap[id]) : null),
});

// ---------- On a phone or tablet (1.9): live.ts ----------

/** What a post's own words say, as an answer for the phone. */
const forPhone = (what: string, said: string) => ({ ok: /^(Posted|Typed) at/.test(said), text: said.startsWith("Posted at") ? what : `${what}: ${said}` });
setupLive({
  view: () => {
    const p = tracker.pillage, now = currentBattle(p), sc = score();
    return {
      pirate: client?.pirate ?? "", ship: p.vessel ?? currentVessel ?? "", aboard: aboardNow(crew).length, mode: settings.mode === "smh" ? "smh" : "pillage",
      pillage: {
        since: p.startedAt ? lastTimeAt(p.startedAt, Date.now()) : null, ended: p.ended, won: sc.wins, lost: sc.losses, now: now?.enemy ?? null,
        battles: p.battles.slice(-6).map((b) => {
          const open = b.result === "ongoing" || b.result === "checking", old = open && b !== p.battles.at(-1);
          return { enemy: b.enemy, result: old ? "Unfinished" : RESULT_TEXT[b.result], kind: old ? "unfinished" : b.result, greedies: battleTotals(b) };
        }),
      },
      rows: computePayouts(p, rules, client?.pirate ?? null).map((r) => {
        const owed = owedOf(r, paid), ps = payStatus[r.pirate];
        return { pirate: r.pirate, greedies: r.greedies, live: r.live ?? 0, owed, note: ps?.note ?? r.note, state: ps ? (ps.state === "waiting" ? "sending" : ps.state) : owed === 0 && paid[r.pirate] !== undefined ? "paid" : "" };
      }),
      paying,
      warnings: alerts.slice(0, 6).map((a) => ({
        id: a.id, pirate: a.pirate, reason: a.reason, aboard: a.kind === "boarded", time: a.time, plank: a.plank ? a.plank.note || (a.plank.state === "sending" || a.plank.state === "sent" ? "Planking…" : "") : "",
        canPlank: a.kind === "boarded" && a.id !== 0 && !["done", "sending", "sent"].includes(a.plank?.state ?? ""),
      })),
    };
  },
  away: isIdle,
  pay: async (who) => {
    if (settings.mode === "smh") return { ok: false, text: "Barnacle is in SMH mode, so nobody was paid." };
    if (paying) return { ok: false, text: "Barnacle is already paying." };
    const only = stillOwed(who, owedNow());
    if (!only) return { ok: false, text: "What's owed just changed, so nobody was paid. Look again." };
    return payAll({ only });
  },
  stop: () => { if (paying) $("stop-btn").click(); },
  greedies: async () => forPhone("Greedies posted", await postGreedyTotal(false)),
  score: async () => damage.events.length === 0 ? { ok: false, text: "No damage counted yet." } : forPhone("Damage posted", await postLines([damageMessage(damage, "score")], false)),
  say: async (text) => forPhone(`Said "${text}"`, await postLines([text], false, "say")),
  plank: async (id) => {
    const a = alerts.find((x) => x.id === id && x.id !== 0 && x.kind === "boarded");
    if (!a || ["done", "sending", "sent"].includes(a.plank?.state ?? "")) return { ok: false, text: "That pirate can't be planked now." };
    for (let i = held.length - 1; i >= 0; i--) if (held[i].key === `plank:${a.id}`) held.splice(i, 1); // or it's typed twice
    await plank(a, false);
    return { ok: a.plank?.state === "sent" || a.plank?.state === "done", text: a.plank?.note ? `${a.pirate}: ${a.plank.note}` : `Planking ${a.pirate}` };
  },
  noteError,
});

renderStatus();
renderAlerts();
renderSkillPicker();
applyMode();
if (settings.shoppesView) showTab("shoppes");
renderCrew();
renderHunt();
renderHistory();
renderPillage();
renderDamage();
void detectClient();
void syncLists();
rebuildBlocklist();
setInterval(() => void readLog(), 1000);
setInterval(() => void readClientLog(), 1000);
// Barnacle for Business takes no pictures of the game while you're in a puzzle (biz-watch.ts)
localStorage.removeItem(PUZZLE_NOW);
if (SHOPPES) setInterval(() => { const now = inPuzzle() ? "1" : null; if (now !== localStorage.getItem(PUZZLE_NOW)) { if (now) localStorage.setItem(PUZZLE_NOW, now); else localStorage.removeItem(PUZZLE_NOW); } }, 500);
setInterval(() => void detectClient(), 3000);
setInterval(() => void dock(), 400);
setInterval(() => void runListSync(), LIST_SLOW_MS); // shared lists, full sync: every 15 minutes
setInterval(() => void pollLists(), 15_000);         // and each list's changes: about every minute while playing
window.addEventListener("focus", () => { if (Date.now() - (listPollAt - LIST_POLL_MS) > 30_000) void pollLists(true); });
setInterval(renderStatus, 30_000);
setInterval(checkUnconfirmedPlanks, 3000);
void registerShortcuts();
void setupUpdates();

/** First run, and again whenever TERMS_VERSION goes up. Saying no closes Barnacle. */
function showTerms() {
  if (termsAccepted()) return;
  const box = $("terms");
  box.hidden = false;
  $("terms-yes").focus();
  $("terms-read").onclick = () => void openUrl(help("terms"));
  $("terms-privacy").onclick = () => void openUrl(help("privacy"));
  $("terms-yes").onclick = () => { localStorage.setItem("ivt_terms_version", TERMS_VERSION); box.hidden = true; };
  $("terms-no").onclick = () => void exit(0);
}
showTerms();

// Start-up is done: Barney's coffee note may show now (if one is due)
coffeeReady = true;
renderCoffee();
// A small fix that got this far works. Without this, Barnacle goes back to the pages from before (src-tauri/src/fix.rs)
void invoke("fix_ready").catch(() => {});
