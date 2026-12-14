// "Add a pirate" suggests only pirates seen aboard this ship. It used to offer anyone the log had ever
// named: applicants, people paid or talking in port, pirates who left, and the last ship's crew.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const suggestions = (page: any) => page.locator("#gunner-names option").evaluateAll((os: any[]) => os.map((o) => o.value));

test("suggestions: aboard this ship only, forgetting who left, starting over on another ship", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]:
    // In port, before boarding: someone talks nearby, someone is paid
    "[19:50:00] Dockhand says, \"anyone for a hunt?\"\n[19:51:00] Success: 5,000 pieces of eight sent to Oldmate.\n" +
    // The last ship
    "[19:52:00] Going aboard the Lunar Mummichog...\n[19:53:00] Lastship abandoned a Sailing station.\n" +
    // This ship
    "[20:00:00] Going aboard the Misty Roach...\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await append(page, CHAT,
    "[20:01:00] Applicant has applied for the posted job.\n" +       // applied, never came aboard
    "[20:02:00] Saltmarsh abandoned a Carpentry station.\n" +        // aboard (a station)
    "[20:02:10] Marrowind says, \"hello\"\n" +                       // aboard (talking on the ship)
    "[20:02:20] Leaver abandoned a Bilging station.\n[20:03:00] Leaver has left the vessel.\n"); // aboard, then left
  await page.waitForTimeout(1500);
  await page.focus("#gunner-add");
  const now = await suggestions(page);
  expect(now).toEqual(expect.arrayContaining(["Saltmarsh", "Marrowind"]));
  for (const no of ["Dockhand", "Oldmate", "Lastship", "Applicant", "Leaver"]) expect(now).not.toContain(no);
});
