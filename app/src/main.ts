import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { clearToken, getToken, setToken, signIn } from "./auth";
import { WORKER_URL } from "./config";
import { parseClientTitle, parseLine } from "./logparse";
import { AlertMaker, Blocklist, splitLines, type Alert, type BlockEntry } from "./matcher";
import { playWarning } from "./sound";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const settings = {
  get logPath() { return localStorage.getItem("ivt_log_path"); },
  set logPath(v: string | null) { v ? localStorage.setItem("ivt_log_path", v) : localStorage.removeItem("ivt_log_path"); },
  get manualOcean() { return localStorage.getItem("ivt_ocean") ?? ""; },
  set manualOcean(v: string) { localStorage.setItem("ivt_ocean", v); },
  get sound() { return localStorage.getItem("ivt_sound") !== "off"; },
  set sound(v: boolean) { localStorage.setItem("ivt_sound", v ? "on" : "off"); },
};

let client: { pirate: string; ocean: string } | null = null;
let blocklist = new Blocklist();
let listEtag: string | null = null;
let listLoadedAt: number | null = null;
let listError: string | null = null;
let logOffset: number | null = null; // null = start at the end of the file
let logError: string | null = null;
const alertMaker = new AlertMaker();
const alerts: Alert[] = [];

const currentOcean = () => client?.ocean ?? (settings.manualOcean || null);

// ---------- Rendering ----------

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function renderStatus() {
  const signedIn = !!getToken();
  $("signin").hidden = signedIn;
  $("signout-btn").hidden = !signedIn;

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
  if (!signedIn) {
    listEl.textContent = "Sign in to load it";
  } else if (listError) {
    listEl.textContent = listError;
  } else if (listLoadedAt === null) {
    listEl.textContent = "Loading…";
  } else {
    const ocean = currentOcean();
    const n = blocklist.countForOcean(ocean);
    const mins = Math.round((Date.now() - listLoadedAt) / 60_000);
    const when = mins < 1 ? "just now" : `${mins} min ago`;
    listEl.textContent = `${n} ${n === 1 ? "pirate" : "pirates"}${ocean ? ` on ${ocean}` : ""}, updated ${when}`;
  }
  listEl.classList.toggle("warn", !!listError || (signedIn && !currentOcean()));
  if (signedIn && !currentOcean() && listLoadedAt !== null) listEl.textContent = "Choose your ocean to match names";
}

function renderAlerts() {
  const list = $("alerts");
  list.replaceChildren(...alerts.map((a, i) => {
    const li = document.createElement("li");
    if (i === 0 && Date.now() - a.at < 10_000) li.className = "fresh";
    const name = Object.assign(document.createElement("div"), { className: "pirate", textContent: a.pirate });
    const what = Object.assign(document.createElement("div"), {
      className: `what ${a.kind}`,
      textContent: a.kind === "boarded" ? "Came aboard" : "Applied for the job",
    });
    const reason = Object.assign(document.createElement("div"), { className: "reason", textContent: a.reason });
    const meta = Object.assign(document.createElement("div"), {
      className: "meta",
      textContent: `${a.time} in game. Listed by ${a.addedBy}.`,
    });
    li.append(name, what, reason, meta);
    return li;
  }));
  $("no-alerts").hidden = alerts.length > 0;
}

function raise(alert: Alert) {
  alerts.unshift(alert);
  alerts.splice(30); // keep the latest 30
  renderAlerts();
  if (settings.sound) playWarning();
  void getCurrentWindow().requestUserAttention(UserAttentionType.Critical).catch(() => {});
}

// ---------- Client window ----------

async function detectClient() {
  try {
    const titles = await invoke<string[]>("find_client_windows");
    const found = titles.map(parseClientTitle).find((c) => c !== null) ?? null;
    if (found?.pirate !== client?.pirate || found?.ocean !== client?.ocean) {
      client = found;
      $("who").textContent = client ? client.pirate : "";
      renderStatus();
    }
  } catch {
    // Not fatal: the ocean can be picked by hand.
  }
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
    for (const line of splitLines(chunk.text)) {
      const event = parseLine(line);
      if (!event) continue;
      const alert = alertMaker.check(event, blocklist, currentOcean(), client?.pirate ?? null);
      if (alert) raise(alert);
    }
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
  logOffset = null; // start from the end of the new file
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
      listEtag = null;
      blocklist = new Blocklist();
      listLoadedAt = null;
      listError = null;
      $("signin-text").textContent = res.status === 403
        ? "This Discord account can no longer see the blocklist channel. Ask an officer, or sign in with another account."
        : "Your sign-in expired. Sign in again to keep the blocklist up to date.";
      return;
    }
    if (res.status === 304) {
      listLoadedAt = Date.now();
      listError = null;
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { viewer: string; entries: BlockEntry[] };
    blocklist = new Blocklist(data.entries);
    listEtag = res.headers.get("ETag");
    listLoadedAt = Date.now();
    listError = null;
    $("who").textContent = client?.pirate ?? data.viewer;
  } catch {
    // Keep using the last list we had.
    listError = listLoadedAt ? "Offline, using the last copy" : "Can't reach the server";
  } finally {
    renderStatus();
  }
}

// ---------- Wiring ----------

$("signin-btn").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("signin-btn");
  btn.disabled = true;
  btn.textContent = "Waiting for Discord…";
  try {
    const result = await signIn();
    if (result.ok) {
      listEtag = null;
      await syncBlocklist();
    } else {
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
  blocklist = new Blocklist();
  listEtag = null;
  listLoadedAt = null;
  $("signin-text").textContent = "Sign in with the Discord account that can see the blocklist channel.";
  renderStatus();
});

$("log-btn").addEventListener("click", () => void chooseLog());

$<HTMLSelectElement>("ocean-select").addEventListener("change", (e) => {
  settings.manualOcean = (e.target as HTMLSelectElement).value;
  renderStatus();
});

const soundBox = $<HTMLInputElement>("sound");
soundBox.checked = settings.sound;
soundBox.addEventListener("change", () => { settings.sound = soundBox.checked; });

$("test-btn").addEventListener("click", () => {
  raise({
    id: 0, kind: "boarded", pirate: "Testpirate", ocean: currentOcean() ?? "Emerald",
    reason: "This is a test warning.", addedBy: "nobody", time: new Date().toTimeString().slice(0, 8), at: Date.now(),
  });
});

renderStatus();
renderAlerts();
void detectClient();
void syncBlocklist();
setInterval(() => void readLog(), 1000);
setInterval(() => void detectClient(), 3000);
setInterval(() => void syncBlocklist(), 60_000);
setInterval(renderStatus, 30_000); // keeps "updated N min ago" current
