// 1.7: a long pillage's battle list shows the last 5, with the earlier ones behind a button.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const names = ["Proper Pickerel", "Ignorant Pike", "Dependent Marlin", "Caring Pike", "Talkative Needlefish", "Flipped-Out Hammerhead", "Cowardly Lamprey", "Hot Carp"];
const battle = (i: number) => {
  const m = String(i * 5).padStart(2, "0"), end = String(i * 5 + 3).padStart(2, "0");
  return `[20:${m}:10] You intercepted the War Frigate '${names[i]}'!\n[20:${end}:00] The victors plundered 5,000 pieces of eight and 10 units of goods from the defeated vessel.\n[20:${end}:00] Ye received 100 pieces of eight as your initial cut of the booty!\n`;
};
const battles = (from: number, to: number) => names.slice(from, to).map((_, i) => battle(from + i)).join("");

test("shows the last 5 battles, and the button brings the earlier ones back", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "[20:00:00] Going aboard the Hot Carp...\n[20:00:05] This vessel is now Pillaging, Average Brigands.\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  const rows = page.locator("#battles li"), more = page.locator("#battles-more");
  const tab = () => page.click('.tabs [data-tab="pillage"]'); // a battle opens the Damage tab

  await append(page, CHAT, battles(0, 5));
  await expect(rows).toHaveCount(5);
  await tab();
  await expect(more).toBeHidden();

  await append(page, CHAT, battles(5, 6));
  await expect(rows.last()).toContainText(names[5]);
  await tab();
  await expect(rows).toHaveCount(5);
  await expect(more).toHaveText("Show 1 earlier battle");

  await append(page, CHAT, battles(6, 8));
  await expect(rows.last()).toContainText(names[7]);
  await tab();
  await expect(rows).toHaveCount(5);
  await expect(rows.first()).toContainText(names[3]);
  await expect(more).toHaveText("Show 3 earlier battles");
  await expect(page.locator("#pillage-summary")).toContainText("8 battles, 8 won"); // the totals still count them all
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/short.png` });

  await more.click();
  await expect(rows).toHaveCount(8);
  await expect(rows.first()).toContainText(names[0]);
  await expect(more).toHaveText("Show only the last 5");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/all.png` });
  await more.click();
  await expect(rows).toHaveCount(5);
});
