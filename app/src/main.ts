import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { confirm, open } from "@tauri-apps/plugin-dialog";
import { clearToken, getToken, setToken, signIn } from "./auth";
import { WORKER_URL } from "./config";
import { damageMessage, newDamage, round, shotsLeft, totals, type DamageEvent, type DamageState } from "./damage";
import { SHIPS, inShots, shipById, shipFromLogType, shipIconSvg, type ShipType } from "./ships";
import { parseClientTitle, parseLine, type LogEvent } from "./logparse";
import { AlertMaker, Blocklist, splitLines, type Alert, type BlockEntry, type PlankState } from "./matcher";
import { DEFAULT_RULES, PillageTracker, computePayouts, type Battle, type PayRules, type Pillage } from "./pillage";
import { playWarning } from "./sound";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const poe = (n: number) => n.toLocaleString("en-US");

// ---------- Saved settings and state ----------

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

const settings = {
  get logPath() { return localStorage.getItem("ivt_log_path"); },
  set logPath(v: string | null) { v ? localStorage.setItem("ivt_log_path", v) : localStorage.removeItem("ivt_log_path"); },
  get manualOcean() { return localStorage.getItem("ivt_ocean") ?? ""; },
  set manualOcean(v: string) { localStorage.setItem("ivt_ocean", v); },
  get sound() { return localStorage.getItem("ivt_sound") !== "off"; },
  set sound(v: boolean) { localStorage.setItem("ivt_sound", v ? "on" : "off"); },
  get autoPlank() { return localStorage.getItem("ivt_autoplank") === "on"; },
  set autoPlank(v: boolean) { localStorage.setItem("ivt_autoplank", v ? "on" : "off"); },
  get dock() { return (localStorage.getItem("ivt_dock") ?? "off") as "off" | "left" | "right"; },
  set dock(v: "off" | "left" | "right") { localStorage.setItem("ivt_dock", v); },
  get postMode() { return (localStorage.getItem("ivt_post") ?? "button") as "off" | "button" | "auto"; },
  set postMode(v: "off" | "button" | "auto") { localStorage.setItem("ivt_post", v); },
};

/** Auto actions pause when nobody has touched the keyboard or mouse for this long (no unattended use). */
const AWAY_AFTER_SECONDS = 5 * 60;
const PLANK_CONFIRM_MS = 15_000;
const PAY_CONFIRM_MS = 60_000;

let client: { pirate: string; ocean: string } | null = null;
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

const tracker = new PillageTracker(load<Pillage | null>("ivt_pillage", null) ?? undefined);
let paid: Record<string, number> = load("ivt_paid", {});
let rules: PayRules = load("ivt_rules", DEFAULT_RULES);
let damage: DamageState = load("ivt_damage", newDamage());
if (!Array.isArray(damage.events)) damage = newDamage(); // saved by an older version
/** Which ship type each of your vessels is, remembered when you pick "Our ship". */
const vesselTypes: Record<string, string> = load("ivt_vessels", {});
let currentVessel: string | null = localStorage.getItem("ivt_current_vessel");

const currentOcean = () => client?.ocean ?? (settings.manualOcean || null);
const savePillage = () => { save("ivt_pillage", tracker.pillage); save("ivt_paid", paid); };
const isIdle = async () => (await invoke<number>("idle_seconds").catch(() => 0)) > AWAY_AFTER_SECONDS;

type GameCommand = { kind: "plank"; pirate: string } | { kind: "pay"; pirate: string; amount: number } | { kind: "vessel"; text: string };
const gameCommand = (command: GameCommand, bringToFront: boolean) => invoke("game_command", { command, bringToFront });

// ---------- Tabs ----------

function showTab(name: string) {
  activeTab = name;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
    btn.setAttribute("aria-selected", String(btn.dataset.tab === name));
  }
  for (const tab of document.querySelectorAll<HTMLElement>(".tab")) tab.hidden = tab.id !== `tab-${name}`;
  if (name === "warnings") { unseenAlerts = 0; renderBadge(); }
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

function renderStatus() {
  const signedIn = !!getToken();
  $("signin").hidden = signedIn;
  $("signout-btn").hidden = !signedIn;
  $("account").textContent = signedIn ? `Signed in${viewerName ? ` as ${viewerName}` : ""}` : "Not signed in";
  $("who").textContent = client?.pirate ?? viewerName ?? "";

  const clientEl = $("client");
  clientEl.textContent = client ? `${client.pirate} on ${client.ocean}` : "Not found. Open Puzzle Pirates.";
  clientEl.classList.toggle("warn", !client);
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
  hint.hidden = missing.length === 0;
  hint.textContent = missing.length ? `To get warnings, ${missing.join(" and ")} in Settings.` : "";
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
    return li;
  }));
  $("no-alerts").hidden = alerts.length > 0;
}

function raise(alert: Alert) {
  alerts.unshift(alert);
  alerts.splice(30);
  if (activeTab !== "warnings") { unseenAlerts++; renderBadge(); }
  renderAlerts();
  if (settings.sound) playWarning();
  void getCurrentWindow().requestUserAttention(UserAttentionType.Critical).catch(() => {});
  if (alert.kind === "boarded" && settings.autoPlank && alert.id !== 0) void plank(alert, false);
}

// ---------- Planking ----------

function setPlank(a: Alert, state: PlankState, note = "") {
  if (a.plank?.state === "done" && state !== "done") return; // the game already confirmed it
  a.plank = { state, note, at: Date.now() };
  renderAlerts();
}

async function plank(a: Alert, manual: boolean) {
  if (!manual && (await isIdle())) return setPlank(a, "skipped", "Not planked: you've been away from the keyboard.");
  setPlank(a, "sending");
  try {
    await gameCommand({ kind: "plank", pirate: a.pirate }, manual);
    setPlank(a, "sent");
  } catch (e) {
    const message = String(e);
    if (message === "not_in_front") setPlank(a, "skipped", "Not planked: the game wasn't the window in front.");
    else setPlank(a, "failed", `Couldn't plank: ${message}`);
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
const GUN_WORD = { small: "Small", medium: "Medium", large: "Large" } as const;

/** A dropdown of ships with their icons. */
function shipPicker(host: HTMLElement, getValue: () => string | null, onPick: (id: string) => void) {
  const btn = el("button", { className: "pick-btn", type: "button" });
  btn.setAttribute("aria-haspopup", "listbox");
  const list = el("ul", { className: "pick-list", hidden: true });
  list.setAttribute("role", "listbox");
  host.replaceChildren(btn, list);
  let active = 0;

  const items = SHIPS.map((ship, i) => {
    const li = el("li");
    li.setAttribute("role", "option");
    li.innerHTML = `<span class="ship-icon">${shipIconSvg(ship, 24)}</span>`;
    li.append(el("span", { textContent: ship.name }), el("span", { className: "sub", textContent: `${GUN_WORD[ship.gun]} guns, max ${ship.maxSf}` }));
    li.addEventListener("click", () => { onPick(ship.id); close(); });
    li.addEventListener("mousemove", () => setActive(i));
    return li;
  });
  list.append(...items);

  const setActive = (i: number) => {
    active = (i + items.length) % items.length;
    items.forEach((li, j) => li.classList.toggle("active", j === active));
    items[active].scrollIntoView({ block: "nearest" });
  };
  const open = () => {
    list.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    setActive(Math.max(0, SHIPS.findIndex((s) => s.id === getValue())));
  };
  const close = () => { list.hidden = true; btn.setAttribute("aria-expanded", "false"); };

  btn.addEventListener("click", () => (list.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => {
    if (list.hidden && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); return; }
    if (list.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(SHIPS[active].id); close(); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  document.addEventListener("click", (e) => { if (!host.contains(e.target as Node)) close(); });

  return () => {
    const ship = shipById(getValue());
    btn.innerHTML = `<span class="ship-icon">${shipIconSvg(ship, 28)}</span>`;
    btn.append(el("span", { className: "name", textContent: ship?.name ?? "Choose a ship" }), el("span", { className: "caret", textContent: "▾" }));
    items.forEach((li, i) => li.setAttribute("aria-selected", String(SHIPS[i].id === ship?.id)));
  };
}

const fmt = (n: number) => String(round(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function renderSide(side: "us" | "them", ship: ShipType | null, attacker: ShipType | null, taken: number) {
  const fill = $(`fill-${side}`);
  const mark = $(`mark-${side}`);
  const read = $(`read-${side}`);
  const info = $(`info-${side}`);
  if (!ship) {
    fill.style.width = "0";
    mark.hidden = true;
    read.textContent = taken ? `${fmt(taken)} damage so far. Choose the ship to see its max.` : "Choose the ship to see its max.";
    info.textContent = "";
    return;
  }
  mark.hidden = false;
  mark.style.left = `${(ship.maxSf / ship.full) * 100}%`;
  fill.style.width = `${Math.min(100, (taken / ship.full) * 100)}%`;
  const maxed = taken >= ship.maxSf;
  fill.classList.toggle("maxed", maxed);

  read.replaceChildren(el("strong", { textContent: fmt(taken) }), ` of ${ship.maxSf} to max, ${ship.full} full.`);
  if (maxed) read.append(" ", el("span", { className: "maxed", textContent: "Maxed" }));
  else if (attacker) {
    const toMax = shotsLeft(ship, attacker, taken, "maxSf");
    const toFull = shotsLeft(ship, attacker, taken, "full");
    read.append(el("br"), `${plural(toMax, "shot", "shots")} to max, ${toFull} to full (${attacker.gun} balls).`);
  }

  const s = (n: number) => fmt(n);
  info.textContent = `${GUN_WORD[ship.gun]} cannons, ${ship.shotsPerSide} per side. ${ship.movesPerTurn} moves a turn. Crew ${ship.maxCrew}. ` +
    `Max: ${s(inShots(ship.maxSf, "small"))} small, ${s(inShots(ship.maxSf, "medium"))} medium, ${s(inShots(ship.maxSf, "large"))} large balls. ` +
    `Rams deal ${ship.ram}; rocks cost it ${ship.rock}.`;
}

let renderPickers: (() => void)[] = [];

function renderDamage() {
  const us = shipById(damage.ourShip);
  const them = shipById(damage.enemyShip);
  const t = totals(damage);
  renderPickers.forEach((r) => r());

  const battles = tracker.pillage.battles;
  const won = battles.filter((b) => b.result === "won").length;
  const lost = battles.filter((b) => b.result === "lost" || b.result === "sunk").length;
  $("record-wl").replaceChildren("This pillage: ", el("strong", { textContent: `${won} won` }), ", ", el("span", { className: "l", textContent: `${lost} lost` }));
  $("our-vessel").textContent = currentVessel ?? "";
  $("enemy-name").textContent = damage.enemyName ?? "";

  renderSide("us", us, them, t.us.damage);
  renderSide("them", them, us, t.them.damage);

  $<HTMLButtonElement>("undo-btn").disabled = damage.events.length === 0;
  $("post-btn").hidden = settings.postMode === "off";
  $("post-preview").textContent = settings.postMode === "off" ? "" : `“${damageMessage(damage)}”`;
}

function damageChanged(post = true) {
  save("ivt_damage", damage);
  renderDamage();
  if (!post || settings.postMode !== "auto" || damage.events.length === 0) return;
  // Wait for a pause in clicking, and post at most every 30 seconds.
  if (postTimer) clearTimeout(postTimer);
  const wait = Math.max(5000, lastPostAt + 30_000 - Date.now());
  postTimer = setTimeout(() => void postDamage(false), wait);
}

async function postDamage(manual: boolean) {
  const status = $("post-status");
  if (!manual && (await isIdle())) { status.textContent = "Not posted: you've been away from the keyboard."; return; }
  try {
    await gameCommand({ kind: "vessel", text: damageMessage(damage) }, manual);
    lastPostAt = Date.now();
    status.textContent = `Posted at ${new Date().toTimeString().slice(0, 8)}.`;
  } catch (e) {
    status.textContent = String(e) === "not_in_front" ? "Not posted: the game wasn't the window in front." : `Not posted: ${String(e)}`;
  }
}

/** A new battle: keep our ship, take the enemy's type from the log line, clear the counts. */
function startBattleDamage(shipType: string, enemy: string) {
  damage = newDamage({ ourShip: damage.ourShip, enemyShip: shipFromLogType(shipType)?.id ?? null, enemyName: enemy });
  damageChanged(false);
}

function onGoingAboard(vessel: string) {
  currentVessel = vessel;
  localStorage.setItem("ivt_current_vessel", vessel);
  const known = vesselTypes[vessel];
  if (known) { damage.ourShip = known; damageChanged(false); }
  else renderDamage();
}

// ---------- Client window and docking ----------

async function detectClient() {
  try {
    const titles = await invoke<string[]>("find_client_windows");
    const found = titles.map(parseClientTitle).find((c) => c !== null) ?? null;
    if (found?.pirate !== client?.pirate || found?.ocean !== client?.ocean) {
      client = found;
      renderStatus();
      renderPillage();
    }
  } catch {
    // Not fatal: the ocean can be picked by hand.
  }
}

let docking = false;
async function dock() {
  if (settings.dock === "off" || docking) return;
  docking = true;
  try { await invoke("dock_to_client", { side: settings.dock }); } catch { /* try again next time */ } finally { docking = false; }
}

// ---------- Chat log ----------

let reading = false;
async function readLog() {
  const path = settings.logPath;
  if (!path || reading) return;
  reading = true;
  try {
    const chunk = await invoke<{ text: string; offset: number; size: number }>("read_log", { path, offset: logOffset });
    logOffset = chunk.offset;
    if (logError) { logError = null; renderStatus(); }
    if (!chunk.text) return;
    let pillageChanged = false;
    for (const line of splitLines(chunk.text)) {
      const event = parseLine(line);
      const before = tracker.pillage;
      if (tracker.line(event)) pillageChanged = true;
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
          pillageChanged = true;
          break;
        case "battleStart":
          startBattleDamage(event.shipType, event.enemy);
          break;
        case "goingAboard":
          onGoingAboard(event.vessel);
          break;
        case "paid":
        case "payFailed":
          onPaymentEvent(event);
          break;
      }
    }
    if (pillageChanged) { savePillage(); renderPillage(); renderDamage(); }
  } catch (e) {
    const message = typeof e === "string" ? e : "Can't read the chat log";
    if (logError !== message) { logError = message; renderStatus(); }
  } finally {
    reading = false;
  }
}

async function chooseLog() {
  const picked = await open({ multiple: false, directory: false, title: "Choose your Puzzle Pirates chat log" });
  if (typeof picked !== "string") return;
  settings.logPath = picked;
  logOffset = null;
  logError = null;
  renderStatus();
}

// ---------- Blocklist ----------

async function syncBlocklist() {
  const token = getToken();
  if (!token) return;
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (listEtag) headers["If-None-Match"] = listEtag;
    const res = await fetch(`${WORKER_URL}/api/blocklist`, { headers });
    const refreshed = res.headers.get("X-Refreshed-Token");
    if (refreshed) setToken(refreshed);

    if (res.status === 401 || res.status === 403) {
      clearToken();
      listEtag = null; blocklist = new Blocklist(); listLoadedAt = null; listError = null; viewerName = null;
      $("signin-text").textContent = res.status === 403
        ? "This Discord account can no longer see the blocklist channel. Ask an officer, or sign in with another account."
        : "Your sign-in expired. Sign in again to keep the blocklist up to date.";
      return;
    }
    if (res.status === 304) { listLoadedAt = Date.now(); listError = null; return; }
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { viewer: string; entries: BlockEntry[] };
    blocklist = new Blocklist(data.entries);
    viewerName = data.viewer;
    listEtag = res.headers.get("ETag");
    listLoadedAt = Date.now();
    listError = null;
  } catch {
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

const soundBox = $<HTMLInputElement>("sound");
soundBox.checked = settings.sound;
soundBox.addEventListener("change", () => { settings.sound = soundBox.checked; });

$("test-btn").addEventListener("click", () => {
  raise({ id: 0, kind: "boarded", pirate: "Testpirate", ocean: currentOcean() ?? "Emerald", reason: "This is a test warning.",
    addedBy: "nobody", time: new Date().toTimeString().slice(0, 8), at: Date.now() });
});

// Pillage
bindRules();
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
renderPickers = [
  shipPicker($("pick-us"), () => damage.ourShip, (id) => {
    damage.ourShip = id;
    if (currentVessel) { vesselTypes[currentVessel] = id; save("ivt_vessels", vesselTypes); }
    damageChanged(false);
  }),
  shipPicker($("pick-them"), () => damage.enemyShip, (id) => { damage.enemyShip = id; damageChanged(false); }),
];
for (const btn of document.querySelectorAll<HTMLButtonElement>(".hit[data-event]")) {
  btn.addEventListener("click", () => { damage.events.push(btn.dataset.event as DamageEvent); damageChanged(); });
}
$("undo-btn").addEventListener("click", () => { if (damage.events.pop()) damageChanged(); });
$("reset-btn").addEventListener("click", () => { damage = newDamage(damage); damageChanged(false); });
const postSelect = $<HTMLSelectElement>("post-mode");
postSelect.value = settings.postMode;
postSelect.addEventListener("change", () => { settings.postMode = postSelect.value as typeof settings.postMode; renderDamage(); });
$("post-btn").addEventListener("click", () => void postDamage(true));

renderStatus();
renderAlerts();
renderPillage();
renderDamage();
void detectClient();
void syncBlocklist();
setInterval(() => void readLog(), 1000);
setInterval(() => void detectClient(), 3000);
setInterval(() => void dock(), 400);
setInterval(() => void syncBlocklist(), 60_000);
setInterval(renderStatus, 30_000);
setInterval(checkUnconfirmedPlanks, 3000);
