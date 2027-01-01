// Pictures for the guides on barnacle.here/guides: the real app with made-up pirates, one PNG per picture in docs/guides/img/.
// Off by default; run with GUIDE_SHOTS=<folder> npx playwright test e2e/guide-shots.spec.ts
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const OUT = process.env.GUIDE_SHOTS;
test.skip(!OUT, "only when making guide pictures");
test.use({ deviceScaleFactor: 2, viewport: { width: 380, height: 900 } });

const CHAT = "C:\\logs\\Pengybr_emerald_x", GAME = "C:\\pp\\yohoho_1000.log";

test("kraken-bombing", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 19, 20, 0, 5) });
  await fakeNative(page, {
    windows: [PENGYBR], clientLogs: [GAME],
    files: { [CHAT]: "[19:59:00] Going aboard the Hot Carp...\n", [GAME]: "2026/12/19 20:00:00:001 INFO hn.doLog: Got vessel object [vobj=Pengybr (900, Tidewell Traders, powderboat)]\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_log_path: CHAT, ivt_checklist_hidden: "1", ivt_mode: "smh" },
  });
  const log = async (...lines: string[]) => {
    const t = await page.evaluate(() => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${d.toTimeString().slice(0, 8)}:500`; });
    await append(page, GAME, lines.map((l) => `${t} INFO hn.doLog: ${l}\n`).join(""));
  };
  await page.goto("/");
  await page.clock.runFor(4_000);
  await page.click('.tabs [data-tab="kraken"]');
  await log("Skirmish did start.", "Enabling environment mod for skirmish [mod=kraken]");
  await page.clock.runFor(2_000);
  const turn = () => log("Executing skirmish hands...");
  await turn(); await page.clock.runFor(7_000);
  await log("Kraken head sinking."); await page.clock.runFor(13_000);
  await turn(); await page.clock.runFor(20_000);
  await turn(); await page.clock.runFor(6_000);
  await expect(page.locator("#kr-turns .now")).toContainText("Turn 3");
  // The top of the card: the countdown and the first four turns
  const card = (await page.locator("#kr-bomb").boundingBox())!, row = (await page.locator("#kr-turns li").nth(3).boundingBox())!;
  await page.screenshot({ path: `${OUT}/kraken-bombing.png`, clip: { x: card.x, y: card.y, width: card.width, height: row.y + row.height - card.y } });
});
