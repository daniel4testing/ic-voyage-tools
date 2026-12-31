// With two games open, the app sticks to one pirate, catches up on missed lines when you come
// back, and types commands only into that pirate's window.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, append, calls, fakeNative } from "./fake-native";

const T = "C:\\logs\\Tangbarrel_emerald_x";
const P = "C:\\logs\\Pengybr_emerald_x";

test("follows one pirate through window switches and catches up", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await fakeNative(page, {
    windows: [TANGBARREL, PENGYBR],
    files: {
      [T]: "====== 2026/12/9 ======\n[22:30:00] Ye accepted the offer to job with 'Midnight Aurora'.\n",
      [P]: "====== 2026/12/9 ======\n[22:00:00] Going aboard the Hot Carp...\n",
    },
    settings: { ivt_log_path: T },
  });
  await page.goto("/");
  await page.click("[data-tab=damage]");
  await expect(page.locator("#card-us .vessel")).toContainText("Jobbing for Midnight Aurora");

  // Pengybr's window comes to the front while Tangbarrel is attacked.
  await page.evaluate(([a, b]) => { (window as any).__windows = [a, b]; }, [PENGYBR, TANGBARREL]);
  await append(page, T, "[22:35:00] You have been intercepted by the Grand Frigate 'Tall Mullet'!\n" +
    "[22:38:23] Tall Mullet has grappled Felonious Bream. A melee breaks out between the crews!\n" +
    "[22:39:00] Marrowind swings a devious blow against Wild Dagger, jarring some treasure loose!\n");
  await expect(page.locator("#who")).toHaveText("Tangbarrel");
  await expect(page.locator("#card-us .vessel")).toContainText("Felonious Bream");
  await expect(page.locator("#card-them .vessel")).toContainText("Tall Mullet");

  // Switch to Pengybr by hand; Tangbarrel's battle ends meanwhile; come back.
  await page.click("[data-tab=settings]");
  await page.selectOption("#follow", "pengybr@emerald");
  await expect(page.locator("#who")).toHaveText("Pengybr");
  await append(page, T, "[22:40:00] Seaspray swings a devious blow against Wild Dagger, jarring some treasure loose!\n" +
    "[22:41:00] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n" +
    "[22:41:00] Ye received 1200 pieces of eight as your initial cut of the booty!\n");
  await page.selectOption("#follow", "tangbarrel@emerald");
  await page.click("[data-tab=pillage]");
  await expect(page.locator("#pillage-summary")).toContainText("1 battle, 1 won");
  await expect(page.locator("#greedy-rows")).toContainText("Marrowind");
  await expect(page.locator("#greedy-rows")).toContainText("Seaspray");

  // Commands go to Tangbarrel's window only.
  await page.click("[data-tab=damage]");
  await page.click("#post-btn");
  await expect.poll(async () => (await calls(page, "game_command")).at(-1)?.pirate).toBe("Tangbarrel");
});

test("switching pirates mid-read never replays old lines from the other log", async ({ page }) => {
  const filler = Array.from({ length: 400 }, (_, i) => `[10:${String(i % 60).padStart(2, "0")}:00] Someone says, "filler ${i}"`).join("\n");
  await fakeNative(page, {
    windows: [PENGYBR, TANGBARREL],
    signedIn: true,
    slowReads: 900,
    blocklist: [{ pirate: "Soggykeel", ocean: "Emerald", reason: "test" }],
    files: { [T]: `${filler}\n[11:00:00] Soggykeel has come aboard.\n${filler}\n`, [P]: "[22:00:00] Going aboard the Hot Carp...\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P, "tangbarrel@emerald": T }) },
  });
  await page.goto("/");
  await page.waitForTimeout(2000);
  await page.click("[data-tab=settings]");
  for (const who of ["tangbarrel@emerald", "pengybr@emerald", "tangbarrel@emerald", "pengybr@emerald", "tangbarrel@emerald"]) {
    await page.selectOption("#follow", who);
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(4000);
  await expect(page.locator("#alerts li")).toHaveCount(0);
});
