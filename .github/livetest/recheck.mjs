// Second look at what was unclear in measure.mjs.
// Measures Barnacle without the history window (base.exe, version 1.8 as it is) and with it (test.exe), in the real app on real Windows.
// Both are built with a debugging port, so the same script drives both and neither has test code inside.
import { spawn, execFileSync, execFile } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { seedPillages } from "../../app/e2e/history-seed.ts";
const { chromium } = createRequire(new URL("../../app/package.json", import.meta.url))("@playwright/test");

const HERE = import.meta.dirname, LOG = "C:\\t\\Tester_emerald_x", WHO = "tester@emerald";
const EXE = { base: "C:\\t\\base\\app.exe", test: "C:\\t\\test\\app.exe" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = async (file, ...args) => (await promisify(execFile)("pwsh", ["-NoProfile", "-File", `${HERE}\\${file}`, ...args.map(String)], { maxBuffer: 1e7 }));
const psJson = async (...a) => JSON.parse((await ps(...a)).stdout.trim().split("\n").pop());
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const p95 = (a) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * 0.95))];
const sum = (a) => ({ n: a.length, median: Math.round(med(a)), p95: Math.round(p95(a)), max: Math.round(Math.max(...a)) });
const out = { runner: process.env.NAME ?? "", start: {}, scenes: {}, open: {}, checks: {} };
let bad = 0;
const check = (name, ok, more = "") => { if (!ok) bad++; out.checks[name] = ok; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${more}`); };

// Every blocklisted pirate boards once: each boarding must give a warning
const letters = "abcdefghijklmnopqrstuvwxyz";
const names = Array.from({ length: 400 }, (_, i) => `Grim${letters[Math.floor(i / 26)]}${letters[i % 26]}`);
let nextName = 0;
const line = (text) => appendFileSync(LOG, `[${new Date().toTimeString().slice(0, 8)}] ${text}\r\n`);

async function launch(which) {
  const t0 = Date.now();
  const proc = spawn(EXE[which], { stdio: "ignore" });
  let browser, page;
  for (let i = 0; !page && i < 600; i++) {
    try {
      browser ??= await chromium.connectOverCDP("http://127.0.0.1:9222", { timeout: 2000 });
      page = browser.contexts()[0]?.pages().find((p) => /tauri\.localhost\/?(index\.html)?$/.test(p.url()));
    } catch { browser = undefined; }
    if (!page) await sleep(100);
  }
  if (!page) throw new Error(`${which} didn't start`);
  await page.waitForLoadState("load");
  const ready = await page.evaluate(() => performance.timeOrigin + performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd);
  return { proc, browser, page, startMs: ready - t0, which };
}
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function quit(app) {
  execFileSync("taskkill", ["/PID", String(app.proc.pid)], { stdio: "ignore" }); // like clicking the X
  const t = Date.now();
  while (alive(app.proc.pid) && Date.now() - t < 10_000) await sleep(50);
  const ok = !alive(app.proc.pid);
  if (!ok) execFileSync("taskkill", ["/F", "/T", "/PID", String(app.proc.pid)], { stdio: "ignore" });
  await app.browser.close().catch(() => {});
  await sleep(1500);
  return ok;
}
const historyPage = async (app) => {
  for (let i = 0; i < 300; i++) { const p = app.browser.contexts()[0].pages().find((x) => x.url().includes("history.html")); if (p) return p; await sleep(20); }
  throw new Error("no history window");
};
async function openHistory(app) {
  const t = Date.now();
  await app.page.evaluate(() => document.getElementById("history-full").click());
  const w = await historyPage(app);
  await w.waitForFunction(() => document.body.dataset.ready !== undefined, null, { polling: 20, timeout: 60_000 });
  return { w, ms: Date.now() - t };
}

/** One situation: 24 boardings and 20 moves of the game window, while the main window's own delays are recorded. */
async function scene(name, app, during) {
  await app.page.evaluate(() => {
    const g = window;
    g.__seen = {}; g.__late = []; g.__long = [];
    g.__mo?.disconnect(); clearInterval(g.__lagTimer); g.__po?.disconnect();
    g.__mo = new MutationObserver(() => { for (const p of document.querySelectorAll("#alerts .pirate")) g.__seen[p.textContent] ??= Date.now(); });
    g.__mo.observe(document.getElementById("alerts"), { childList: true });
    let last = performance.now();
    g.__lagTimer = setInterval(() => { const n = performance.now(); g.__late.push(Math.max(0, n - last - 20)); last = n; }, 20);
    g.__po = new PerformanceObserver((l) => { for (const e of l.getEntries()) g.__long.push(e.duration); });
    g.__po.observe({ entryTypes: ["longtask"] });
  });
  let going = true;
  const extra = during ? (async () => { let i = 0; while (going) await during(i++); return i; })() : null;
  const docks = psJson("dock.ps1", 20);
  const wrote = {};
  for (let i = 0; i < 24; i++) { const n = names[nextName++]; wrote[n] = Date.now(); line(`${n} has come aboard.`); await sleep(900 + Math.random() * 500); }
  await sleep(1500);
  const dock = await docks;
  going = false;
  const rounds = extra ? await extra : undefined;
  const got = await app.page.evaluate(() => { clearInterval(window.__lagTimer); return { seen: window.__seen, late: window.__late, long: window.__long }; });
  const missed = Object.keys(wrote).filter((n) => !got.seen[n]);
  await sleep(5000);
  const a = await psJson("tree.ps1", app.proc.pid); const t = Date.now();
  await sleep(12_000);
  const b = await psJson("tree.ps1", app.proc.pid);
  out.scenes[name] = { warning: sum(Object.entries(wrote).filter(([n]) => got.seen[n]).map(([n, at]) => got.seen[n] - at)), missed: missed.length, dock: sum(dock), timerLate: sum(got.late), longTasks: got.long.length, longest: Math.round(Math.max(0, ...got.long)),
    memoryMB: b.mb, idleCpuPercentOfOneCore: +(((b.cpu - a.cpu) / ((Date.now() - t) / 1000)) * 100).toFixed(1), processes: b.processes, renderers: b.renderers, rounds };
  console.log(name, JSON.stringify(out.scenes[name]));
}

mkdirSync("C:\\t", { recursive: true });
line("Going aboard the Hot Carp...");
const win = (...a) => spawn("pwsh", ["-NoProfile", "-File", `${HERE}\\win.ps1`, ...a.map(String)], { stdio: "ignore" });
const others = [win("Some other program", 0, 0, 1020, 700, "Gray"), win("Puzzle Pirates - Tester on the Emerald ocean", 420, 40, 560, 560, "SteelBlue")];
await sleep(5000);

let app = await launch("test");
await app.page.evaluate(({ LOG, WHO, names }) => {
  const s = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  s("ivt_terms_version", "1"); s("ivt_guide_done", "1"); s("ivt_dock", "left"); s("ivt_sound", "off"); s("ivt_blockade_warn", "off"); s("ivt_checklist_hidden", "1"); s("ivt_auto_tabs", "off");
  s("ivt_log_paths", { [WHO]: LOG }); s("ivt_log_path", LOG);
  s("ivt_mylist", { name: "My list", sharedId: null, entries: names.map((pirate) => ({ pirate, ocean: "Emerald", reason: "Test", addedBy: "Tester", addedAt: 0 })) });
  s(`ivt_history:${WHO}`, Array.from({ length: 200 }, (_, i) => ({ kind: "pillage", endedAt: Date.now() - i * 9e7, minutes: 90, battles: 8, won: 6, lost: 2, plunder: 300000, greedies: 20, top: "Marrowind", topGreedies: 8, paid: 100, counted: "won" })));
}, { LOG, WHO, names });
out.seedBytes = await app.page.evaluate(seedPillages, { count: 5000, who: WHO });
await sleep(2000);
await quit(app);


const run = async (file, ...a) => { const r = await ps(file, ...a).catch((e) => e); console.log(r.stdout.trimEnd()); return r.stdout; };
// Following the game, with many more moves: is it any slower with the history window open and busy?
const docks = async (n) => psJson("dock.ps1", n);
app = await launch("test"); await sleep(6000);
const o1 = await openHistory(app);
const c = await run("switch.ps1"); if (/FAIL/.test(c) || !/PASS/.test(c)) bad++;
await ps("close.ps1"); await sleep(2000);
await app.page.evaluate(seedPillages, { count: 15000, who: WHO });
const o2 = await openHistory(app);
const all = await o2.w.evaluate(async () => { const t = performance.now(); document.querySelector('[data-days=""]').click(); while (Number(document.body.dataset.ready) < 20000) await new Promise((r) => setTimeout(r, 5)); return Math.round(performance.now() - t); });
console.log("open", JSON.stringify({ first5000: o1.ms, first20000: o2.ms, showAll20000: all, memory20000: (await psJson("tree.ps1", app.proc.pid)).mb }));
await quit(app);
for (const o of others) o.kill();
process.exit(bad ? 1 : 0);
