// App updates through Tauri's updater. The app asks GitHub for the newest release's latest.json,
// and only installs an update whose signature matches the public key built into the app.
// From 2.0 also small fixes: newer pages for this version of the app, used from the next start, also in the Store edition.
// They're downloaded, checked and kept by the native part (src-tauri/src/fix.rs).
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { STORE } from "./edition";
import { $ } from "./util";

const CHECK_EVERY_MS = 6 * 60 * 60_000;

const autoInstall = {
  get on() { return localStorage.getItem("ivt_auto_update") === "1"; },
  set on(v: boolean) { localStorage.setItem("ivt_auto_update", v ? "1" : "0"); },
};

const smallFixes = {
  get on() { return localStorage.getItem("ivt_small_fixes") !== "0"; },
  set on(v: boolean) { localStorage.setItem("ivt_small_fixes", v ? "1" : "0"); },
};

let pending: Update | null = null;
/** A small fix that's here and is used from the next start. */
let waitingFix: number | null = null;
/** For Settings → Copy diagnostics. */
export let lastUpdateError: string | null = null;
let installing = false;

function banner(text: string, showButtons: boolean, notes?: string) {
  $("update-banner").hidden = false;
  // The release text has the notes first, then "---" and install help that isn't needed here.
  const clean = (notes ?? "").replace(/\r/g, "").split(/\n-{3,}\s*\n/)[0].trim();
  $("update-notes-wrap").hidden = !clean;
  $("update-notes").textContent = clean.slice(0, 1500);
  $("update-text").textContent = text;
  $("update-install").hidden = !showButtons;
  $("update-install").textContent = pending ? "Install and restart" : "Restart now";
  $("update-later").hidden = !showButtons;
}

async function install(update: Update) {
  if (installing) return;
  installing = true;
  let total = 0;
  let done = 0;
  banner(`Downloading version ${update.version}…`, false);
  try {
    await update.downloadAndInstall((e) => {
      if (e.event === "Started") total = e.data.contentLength ?? 0;
      else if (e.event === "Progress") {
        done += e.data.chunkLength;
        if (total) banner(`Downloading version ${update.version}… ${Math.round((done / total) * 100)}%`, false);
      } else if (e.event === "Finished") banner(`Installing version ${update.version}. The app will reopen by itself.`, false);
    });
    await relaunch();
  } catch (e) {
    installing = false;
    banner(`The update couldn't be installed: ${String(e)}. You can try again from Settings.`, false);
  }
}

interface FixInfo { using: number; waiting: number | null; notes: string }
const named = async (fix: number) => `${await getVersion()}${fix ? `, fix ${fix}` : ""}`;
/** Looks for a small fix for this version. Returns whether one is ready to be used. */
async function checkForFix(opts: { startup?: boolean; manual?: boolean }): Promise<boolean> {
  if (!smallFixes.on && !opts.manual) return false;
  const info = await invoke<FixInfo>("fix_check"), status = $("update-status");
  if (info.waiting === null) return false;
  status.textContent = `Fix ${info.waiting} is ready. Barnacle uses it from the next start.`;
  // Said once: it's used at the next start anyway
  if (waitingFix === info.waiting && !opts.manual) return true;
  waitingFix = info.waiting;
  if (opts.startup && autoInstall.on) await relaunch();
  else banner("A small fix is ready.", true, `Barnacle uses it from the next start, or right away if you restart it now.\n${info.notes}`);
  return true;
}

/** Checks GitHub for a newer version, and for a small fix to this one. At startup with automatic installs on, installs it right away. */
export async function checkForUpdate(opts: { startup?: boolean; manual?: boolean } = {}) {
  const status = $("update-status");
  if (opts.manual) status.textContent = "Checking…";
  try {
    const update = STORE ? null : await check();
    if (!update) {
      if (!(await checkForFix(opts)) && opts.manual) status.textContent = `${STORE ? "You have the newest fixes" : "You're on the newest version"} (${await named((await invoke<FixInfo>("fix_info")).using)}).`;
      return;
    }
    pending = update;
    status.textContent = `Version ${update.version} is available.`;
    if (opts.startup && autoInstall.on) await install(update);
    else banner(`Version ${update.version} is available.`, true, update.body);
  } catch (e) {
    if (opts.manual) status.textContent = `Couldn't check for updates: ${String(e)}`;
    lastUpdateError = String(e);
  }
}

export async function setupUpdates() {
  $("app-version").textContent = await getVersion().catch(() => "");
  void invoke<FixInfo>("fix_info").then(async (i) => { if (i.using) $("app-version").textContent = await named(i.using); }).catch(() => {});
  const fixes = $<HTMLInputElement>("small-fixes");
  fixes.checked = smallFixes.on;
  fixes.addEventListener("change", () => { smallFixes.on = fixes.checked; });
  if (STORE) {
    // Installed from the Microsoft Store: the Store brings new versions
    $("update-check").textContent = "Check for small fixes";
    $<HTMLInputElement>("auto-update").closest("label")!.hidden = true;
    $("update-hint").hidden = true; // that note is about the GitHub edition's own updater
    $("update-status").textContent = "New versions come from the Microsoft Store.";
  }
  const box = $<HTMLInputElement>("auto-update");
  box.checked = autoInstall.on;
  box.addEventListener("change", () => { autoInstall.on = box.checked; });
  $("update-check").addEventListener("click", () => void checkForUpdate({ manual: true }));
  $("update-install").addEventListener("click", () => { if (pending) void install(pending); else if (waitingFix) void relaunch(); });
  $("update-later").addEventListener("click", () => { $("update-banner").hidden = true; });

  setTimeout(() => void checkForUpdate({ startup: true }), 5000);
  setInterval(() => { if (!installing) void checkForUpdate(); }, CHECK_EVERY_MS);
}
