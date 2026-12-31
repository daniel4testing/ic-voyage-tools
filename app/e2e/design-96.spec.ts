// beta 9.6 design review: things that must stay inside their boxes and in line (Dec 15 review).
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative, type FakeList } from "./fake-native";

const C = "C:\\logs\\Pengybr_emerald_x";
const list: FakeList = { id: "L1", name: "IC blocklist", owner: "Primer", role: "owner", showReasons: true, invite: "https://blocklist.ostras.net/l/ICxxxxxxxxxxxxxxxxxxxx", joined: true, version: 1,
  entries: [{ pirate: "Bilgesnout", ocean: "Emerald", reason: "Left the pillage early" }], members: [] } as any;
const world = (layout: string) => ({ windows: [PENGYBR], signedIn: true, sharedLists: [list], files: { [C]: "" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": C }), ivt_checklist_hidden: "1", ivt_layout: layout } });
const inside = (outer: DOMRect, inner: DOMRect, slackRight = 0) => inner.left >= outer.left - 0.5 && inner.right <= outer.right - slackRight + 0.5;

for (const width of [280, 300, 360, 420])
  for (const layout of ["compact", "split"])
    test(`score strip and tools fit at ${width} px (${layout})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await fakeNative(page, world(layout));
      await page.goto("/");
      await page.click('.tabs [data-tab="damage"]');
      await page.waitForTimeout(300);
      const ok = await page.evaluate(() => {
        const box = (e: Element) => e.getBoundingClientRect();
        const strip = document.querySelector(".wl")!, panel = document.querySelector(".score-panel")!;
        const stripOk = [...strip.querySelectorAll("button, .lbl, b")].every((e) => { const r = box(e), s = box(strip); return r.left >= s.left - 0.5 && r.right <= s.right - 11.5; });
        const rows = [".tools", ".post-row"].every((sel) => [...document.querySelector(sel)!.children].every((e) => { const r = box(e), p = box(panel); return (e as HTMLElement).offsetParent === null || (r.left >= p.left - 0.5 && r.right <= p.right + 0.5); }));
        return { stripOk, rows };
      });
      expect(ok).toEqual({ stripOk: true, rows: true });
    });

test("Manage lists: the invitation link and its Copy button fit in the panel", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 1000 });
  await fakeNative(page, world("compact"));
  await page.goto("/");
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "L1");
  const copy = page.locator("#lm-share button", { hasText: "Copy" });
  await expect(copy).toBeVisible();
  const [c, panel] = await Promise.all([copy.boundingBox(), page.locator("#lm-share").boundingBox()]);
  expect(c!.x + c!.width).toBeLessThanOrEqual(panel!.x + panel!.width + 0.5);
});

test("Blocklists: My list and the shared lists line up", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await fakeNative(page, world("compact"));
  await page.goto("/");
  await page.waitForTimeout(800);
  const lefts = await page.locator("#lists .lname").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
});
