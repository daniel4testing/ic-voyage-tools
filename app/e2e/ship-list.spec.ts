// 1.9: Fill crew list. The game's Ahoy panel is drawn here the way the game draws it, and scrolls like it; the names are
// read off the picture by the real reader. Every pirate is made up.
import { expect, test, type Page } from "@playwright/test";
import { calls, fakeNative, PENGYBR } from "./fake-native";

const LOG = "C:\\logs\\Pengybr_emerald_peng", GAME = "C:\\game\\yohoho_1.log";
const heads = ["Ab", "Bril", "Cor", "Dun", "Ell", "Fig", "Gal", "Hop", "Il", "Jib", "Kel", "Lil", "Mar", "Nod", "Ol", "Quil", "Rig", "Sal"], tails = ["lowmere", "wagger", "quibble"];
const MADE_UP = heads.flatMap((h) => tails.map((t) => h + t)).slice(0, 49);
const ABOARD = [...MADE_UP, "Pengybr"].sort();

interface Drawn { names: string[]; ship?: string; total?: number; /** What moves the list. */ by?: "wheel" | "bar" | "hand"; high?: number; /** Another ship of that name, under this one. */ after?: string[] }
const drawAhoy = (page: Page, d: Drawn) => page.evaluate((d) => {
  const W = 1262, H = d.high ?? 900, X0 = 1003, X1 = 1248, Y0 = 417, Y1 = H - 38, ROW = 28, view = Y1 - Y0;
  const whole = 236 + (d.names.length + (d.after ? d.after.length + 1 : 0)) * ROW, g = window as any;
  g.__ahoy = {
    offset: 0, moves: [] as string[], away: false,
    to(y: number) { this.offset = Math.max(0, Math.min(whole - view, y)); },
    scroll(a: { x: number; y: number; up: boolean; bar: boolean }) {
      this.moves.push(a.bar ? "bar" : "wheel");
      if (d.by !== (a.bar ? "bar" : "wheel")) return true;
      this.to(this.offset + (a.up ? -1 : 1) * (a.bar ? view - 20 : 90));
      return true;
    },
    picture() {
      if (this.away) return new ArrayBuffer(0);
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const p = c.getContext("2d")!, box = (x: number, y: number, w: number, h: number, f: string) => { p.fillStyle = f; p.fillRect(x, y, w, h); };
      const say = (t: string, x: number, y: number, line = false, bold = false) => { p.font = `${bold ? "bold " : ""}16px Arial, Liberation Sans, sans-serif`; p.fillStyle = "#022158"; p.fillText(t, x, y); if (line) box(x, y + 1, Math.round(p.measureText(t).width), 1, "#022158"); };
      box(0, 0, W, H, "#2c5f7a"); box(3, 50, 980, H - 90, "#c5c7ae"); box(1001, 400, 261, H - 400, "#000000");
      p.save(); p.beginPath(); p.rect(X0, Y0, X1 - X0, view); p.clip();
      const o = Y0 - this.offset;
      box(X0, Y0, X1 - X0, view, "#c5c7ae"); box(X0, o, X1 - X0, 26, "#b5b686");
      say(`${(d.ship ?? "Hot Carp").toLowerCase()} Info`, 1060, o + 19, false, true);
      say(d.ship ?? "Hot Carp", 1005, o + 50); say("The Made Up Crew", 1052, o + 87, true); say("No Such Flag", 1052, o + 131, true);
      say("Last seen near Turtle", 1008, o + 170); say("Island.", 1008, o + 193);
      say(`Pirates on board (${d.total ?? d.names.length}/75):`, 1008, o + 227);
      d.names.forEach((n, i) => say(n, 1015, o + 258 + i * ROW, true));
      if (d.after) { const y = o + 258 + d.names.length * ROW; box(X0 + 4, y - 14, X1 - X0 - 8, 1, "#022158"); d.after.forEach((t, i) => say(t, i ? 1052 : 1005, y + 6 + i * ROW, i > 0)); }
      p.restore();
      if (whole > view) {
        box(1249, 416, 1, view, "#475a5e"); box(1250, 416, 9, view, "#7d9094"); box(1259, 416, 1, view, "#475a5e"); box(1250, 417, 9, 9, "#2c5f7a"); box(1250, Y1 - 10, 9, 10, "#2c5f7a");
        const track = view - 21, a = 427 + Math.round(track * this.offset / whole), b = 427 + Math.round(track * (this.offset + view) / whole);
        box(1250, a, 9, b - a, "#7d9094"); box(1250, a, 1, b - a, "#b1c3c7"); box(1250, a - 1, 9, 1, "#475a5e"); box(1250, b, 9, 1, "#475a5e");
      }
      const out = new Uint8Array(8 + W * H * 4);
      new DataView(out.buffer).setUint32(0, W, true); new DataView(out.buffer).setUint32(4, H, true);
      out.set(p.getImageData(0, 0, W, H).data, 8);
      return out.buffer;
    },
  };
}, d);

async function aboard(page: Page, d: Drawn, more: { blocklist?: { pirate: string; ocean: string; reason: string }[]; game?: string; smh?: boolean } = {}) {
  await fakeNative(page, {
    windows: [PENGYBR], settings: { ...(more.smh ? { ivt_mode: "smh" } : {}), ivt_log_path: JSON.stringify(LOG), ivt_settings: JSON.stringify({ logPath: LOG }) }, blocklist: more.blocklist,
    files: { [LOG]: `====== 2026/12/11 ======\n[15:00:00] Going aboard the Hot Carp...\n[15:01:00] ${MADE_UP[4]} has taken a job with 'The Made Up Crew'.\n[15:01:01] ${MADE_UP[4]} has come aboard.\n`, [GAME]: more.game ?? "" },
    clientLogs: [GAME],
  });
  await page.goto("/");
  await page.click("[data-tab=crew]");
  await expect(page.locator("#crew-summary")).toContainText("1 aboard on the Hot Carp");
  await drawAhoy(page, d);
}
const shown = (page: Page) => page.locator("#crew-rows tr td:first-child").evaluateAll((t) => t.map((x) => x.firstChild!.textContent));

for (const by of ["wheel", "bar"] as const) {
  test(`50 aboard: types /vwho, scrolls with the ${by} and adds everyone`, async ({ page }) => {
    await aboard(page, { names: ABOARD, by }, { blocklist: [{ pirate: MADE_UP[7], ocean: "Emerald", reason: "Left mid-battle" }] });
    await page.click("#fill-crew");
    await expect(page.locator("#fill-crew-msg")).toHaveText("48 pirates added. The game counts 50 aboard, you included. 1 is on the blocklist.", { timeout: 60_000 });
    expect(await calls(page, "game_command")).toEqual([{ command: { kind: "vwho", ship: "Hot Carp" }, bringToFront: true, pirate: "Pengybr" }]);
    expect((await shown(page)).sort()).toEqual([...MADE_UP].sort());
    await expect(page.locator("#crew-summary")).toContainText("49 aboard on the Hot Carp: 0 crew, 1 jobber, 48 already aboard.");
    await expect(page.locator("#crew-rows tr", { hasText: MADE_UP[7] })).toContainText("On the blocklist: Left mid-battle");
    await expect(page.locator("#fill-crew")).toHaveText("Fill crew list");
    // Nobody is warned about or planked for a name read off a picture
    expect((await calls(page, "game_command")).length).toBe(1);
    // Still there after a restart
    await page.reload();
    await page.click("[data-tab=crew]");
    await expect(page.locator("#crew-summary")).toContainText("48 already aboard");
  });
}

test("the game won't scroll: the player does, and it reads along", async ({ page }) => {
  await aboard(page, { names: ABOARD, by: "hand" });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("Scroll down the list in the game", { timeout: 30_000 });
  const moves = await page.evaluate(() => (window as any).__ahoy.moves);
  expect(new Set(moves)).toEqual(new Set(["wheel", "bar"]));
  for (const y of [300, 600, 900, 1200, 1500]) { await page.evaluate((y) => (window as any).__ahoy.to(y), y); await page.waitForTimeout(1500); }
  await expect(page.locator("#fill-crew-msg")).toContainText("The game counts 50 aboard", { timeout: 20_000 });
});

test("a short list without a scroll bar", async ({ page }) => {
  await aboard(page, { names: ABOARD.slice(-7) });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("The game counts 7 aboard", { timeout: 20_000 });
  expect(await page.evaluate(() => (window as any).__ahoy.moves)).toEqual([]);
});

test("another ship's list, or one you're not on, adds nobody", async ({ page }) => {
  await aboard(page, { names: ABOARD.slice(0, 6), ship: "Merciless Sawfish" });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("The game is showing another ship", { timeout: 20_000 });
  await drawAhoy(page, { names: MADE_UP.slice(0, 6) }); // the same name, without you
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("another ship called Hot Carp", { timeout: 20_000 });
  expect((await shown(page)).length).toBe(1);
});

test("never in a puzzle, and Stop stops", async ({ page }) => {
  await aboard(page, { names: ABOARD, by: "hand" });
  await page.evaluate((f) => (window as any).__append(f, "2026/12/11 15:02:00:000 INFO a.doLog: Entering game com.threerings.yohoho.bilge.BilgeObject:12(Pengybr):1.\n"), GAME);
  await expect(page.locator("#status-line")).toContainText("in a puzzle");
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("Leave the puzzle first");
  expect(await calls(page, "game_command")).toEqual([]);
  expect(await calls(page, "ship_list_picture")).toEqual([]);
  await page.evaluate((f) => (window as any).__append(f, "2026/12/11 15:03:00:000 INFO a.doLog: Popped top of stack into view [x=1, replaced=class com.threerings.piracy.puzzle.a].\n"), GAME);
  await expect(page.locator("#status-line")).not.toContainText("in a puzzle");
  await page.evaluate(() => { (window as any).__ahoy.away = true; });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew")).toHaveText("Stop");
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toHaveText("Stopped.");
  await expect(page.locator("#fill-crew")).toHaveText("Fill crew list");
});

const FEW = ["Ablowmere", "Corquibble", MADE_UP[4], "Pengybr"].sort();
const vwhos = async (page: Page) => (await calls(page, "game_command")).map((c: any) => c.command ?? c[1]?.command).filter((c: any) => c.kind === "vwho");

test("the same button in the Atlantis tab, in a sink run and in the Kraken tab", async ({ page }) => {
  test.setTimeout(120_000);
  await aboard(page, { names: FEW }, { smh: true });
  await page.click("[data-tab=hunt]");
  const hunt = page.locator("#hunt-view .fill-crew");
  await expect(hunt).toContainText("Adds who was aboard before you");
  if (process.env.SHOTS) await hunt.scrollIntoViewIfNeeded(), await page.screenshot({ path: `${process.env.SHOTS}/atlantis.png` });
  await hunt.locator(".fill-crew-btn").click();
  await expect(hunt).toContainText("2 pirates added. The game counts 4 aboard", { timeout: 30_000 });
  await expect(page.locator("#gunner-list summary")).toHaveText("Others aboard (3)");
  // The sink run asks them for their share too
  await page.click("#hk-sink");
  await page.fill("#sr-sinks", "2"); await page.fill("#sr-price", "15,000"); await page.click("#sr-go");
  await expect(page.locator("#sr-owe")).toHaveText("3 owe");
  const sink = page.locator("#sr-fill");
  await sink.locator(".fill-crew-btn").click();
  await expect(sink).toContainText("Nobody was missing. The game counts 4 aboard", { timeout: 30_000 });
  if (process.env.SHOTS) await sink.scrollIntoViewIfNeeded(), await page.screenshot({ path: `${process.env.SHOTS}/sink.png` });
  await page.click("[data-tab=kraken]");
  const kraken = page.locator("#tab-kraken .fill-crew");
  await kraken.locator(".fill-crew-btn").click();
  await expect(kraken.locator(".fill-crew-btn")).toHaveText("Stop");
  await expect(kraken).toContainText("Nobody was missing", { timeout: 30_000 });
  expect(await vwhos(page)).toEqual([1, 2, 3].map(() => ({ kind: "vwho", ship: "Hot Carp" })));
  // Another ship: the old answer goes
  await page.evaluate((f) => (window as any).__append(f, "[15:30:00] Going aboard the Grumpy Halibut...\n"), LOG);
  await expect(kraken).toContainText("Adds who was aboard before you to the Crew tab");
  if (process.env.SHOTS) await kraken.scrollIntoViewIfNeeded(), await page.screenshot({ path: `${process.env.SHOTS}/kraken.png` });
});

test("out in a kraken boat it waits, and back on the ship it asks about the ship", async ({ page }) => {
  const game = (text: string) => page.evaluate(([f, t]) => (window as any).__append(f, `2026/12/11 15:02:00:000 INFO a.doLog: ${t}\n`), [GAME, text]);
  await aboard(page, { names: FEW }, { smh: true, game: "2026/12/11 15:00:00:000 INFO a.doLog: Vessel change [ovid=-1, nvid=500]\n2026/12/11 15:00:00:001 INFO a.doLog: Got vessel object [vobj=Hot Carp (500, The Made Up Crew, smsloop)]\n" });
  await page.click("[data-tab=kraken]");
  const kraken = page.locator("#tab-kraken .fill-crew");
  await game("Vessel change [ovid=500, nvid=900]"); await game("Got vessel object [vobj=Pengybr (900, The Made Up Crew, rowboat)]");
  await page.waitForTimeout(2500);
  await kraken.locator(".fill-crew-btn").click();
  await expect(kraken).toContainText("You're out in a boat");
  expect(await vwhos(page)).toEqual([]);
  await game("Vessel change [ovid=900, nvid=500]");
  await page.waitForTimeout(2500);
  await kraken.locator(".fill-crew-btn").click();
  await expect(kraken).toContainText("2 pirates added", { timeout: 30_000 });
  expect(await vwhos(page)).toEqual([{ kind: "vwho", ship: "Hot Carp" }]);
});

test("the officer in charge, in brackets, a name that's hard to read, and another ship of that name under it", async ({ page }) => {
  await aboard(page, { names: ["Brilwagger", "Querrygirlix", "Tillowellie", "Pengybr", "(Corquibble)"], total: 5, after: ["Hot Carp", "Herrings", "Gullible"] });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toHaveText("3 pirates added. The game counts 5 aboard, you included.", { timeout: 30_000 });
  for (const n of ["Corquibble", "Querrygirlix", "Tillowellie"]) await expect(page.locator("#crew-rows")).toContainText(n);
  for (const n of ["Herrings", "Gullible", "("]) await expect(page.locator("#crew-rows")).not.toContainText(n);
  // One of them left without a line in the log: a whole list takes them off again
  await drawAhoy(page, { names: ["Brilwagger", "Tillowellie", "Pengybr", "(Corquibble)"] });
  await page.click("#fill-crew");
  await expect(page.locator("#fill-crew-msg")).toContainText("Nobody was missing. The game counts 4 aboard", { timeout: 30_000 });
  await expect(page.locator("#crew-rows")).not.toContainText("Querrygirlix");
});
