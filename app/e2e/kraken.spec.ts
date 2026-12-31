// Kraken Hunt (1.8): the entry clock, who brought what, your own boat, two games at once, bombing, and the run summary.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const SILV = "Puzzle Pirates - Silverbilge on the Emerald ocean";
const CHAT = "C:\\logs\\Pengybr_emerald_x", CHAT2 = "C:\\logs\\Silverbilge_emerald_x";
const GAME = "C:\\pp\\yohoho_1000.log", GAME2 = "C:\\pp\\yohoho_2000.log";
const settings = { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_log_path: CHAT, ivt_checklist_hidden: "1", ivt_mode: "smh" };
const boat = (p: string, id: number, kind = "rowboat") => `2026/12/19 20:00:00:000 INFO hn.doLog: Vessel change [ovid=-1, nvid=${id}]\n2026/12/19 20:00:00:001 INFO hn.doLog: Got vessel object [vobj=${p} (${id}, Midnight Aurora, ${kind})]\n`;
const one = { windows: [PENGYBR], files: { [CHAT]: "[19:59:00] Going aboard the Imperial Barnacle...\n", [GAME]: boat("Pengybr", 900) }, clientLogs: [GAME], settings };

/** Writes lines to the logs, stamped with the page's clock. */
const say = async (page: Page, path: string, ...lines: string[]) => {
  const t = await page.evaluate(() => new Date().toTimeString().slice(0, 8));
  await append(page, path, lines.map((l) => `[${t}] ${l}\n`).join(""));
};
const log = async (page: Page, path: string, ...lines: string[]) => {
  const t = await page.evaluate(() => { const d = new Date(), p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${d.toTimeString().slice(0, 8)}:500`; });
  await append(page, path, lines.map((l) => `${t} INFO hn.doLog: ${l}\n`).join(""));
};
const OUT = ["Skirmish did start.", "Enabling environment mod for skirmish [mod=kraken]"];
const DOCK = "Skirmish should finish. [executing=true, sinkings=0]";
const START = "3 lifeboats have been removed from yer hold and provided to the crew.";
const PICK = (what: string) => `Ye've picked up 1 ${what}. Return to a safe zone to keep this treasure!`;
const row = (page: Page, name: string) => page.locator("#kr-rows tr", { hasText: name }).locator("td.num");

async function openKraken(page: Page, world: Parameters<typeof fakeNative>[1]) {
  await page.clock.install({ time: new Date(2026, 11, 19, 20, 0, 5) });
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(4_000);
  await page.click('.tabs [data-tab="kraken"]');
}

test("an entry from start to finish: the clock, the table, your own boat", async ({ page }) => {
  await openKraken(page, one);
  await expect(page.locator("#kr-title")).toHaveText("Not in a lair");
  await say(page, CHAT, "This vessel is now Exploring the Ink-spewing Fiend of the Salty Abyss.");
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await page.clock.runFor(2_000);
  await expect(page.locator("#kr-title")).toHaveText("Entry 1 · Ink-spewing Fiend of the Salty Abyss");
  await expect(page.locator("#kr-left")).toHaveText(/^29:5\d$/);

  await say(page, CHAT, "Elderbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle", PICK("unit of kraken's ink"));
  await page.clock.runFor(2_000);
  await expect(row(page, "Elderbilge")).toHaveText(["1", "0", "0", "0"]);
  await expect(page.locator("#kr-rows tr", { hasText: "Pengybr" })).toContainText("in your boat: 1 ink");
  await expect(row(page, "Pengybr")).toHaveText(["0", "0", "0", "0"]);

  // The boat docks: it counts once it's sure the whole entry hasn't ended
  await log(page, GAME, DOCK);
  await page.clock.runFor(8_000);
  await expect(row(page, "Pengybr")).toHaveText(["0", "0", "1", "0"]);
  await expect(page.locator("#kr-mine-stats")).toHaveText("1picked up1delivered0in your boat0lost");

  // Out again, sunk with an egg aboard
  await log(page, GAME, ...OUT);
  await say(page, CHAT, PICK("kraken's egg"));
  await page.clock.runFor(20_000);
  await log(page, GAME, "Player sinking.", "Skirmish should finish. [executing=true, sinkings=1]");
  await page.clock.runFor(8_000);
  await expect(page.locator("#kr-mine-stats")).toHaveText("2picked up1delivered0in your boat1lost");

  // Fix by hand, and from the ship totals
  await expect(page.locator("#kr-totals")).toBeHidden();
  await page.click("#kr-edit");
  await page.fill('#kr-rows [aria-label="Pengybr, pods"]', "1"); await page.keyboard.press("Tab");
  await expect(page.locator('#kr-rows [aria-label="Pengybr, ink"]')).toBeFocused();
  await page.click("#kr-totals summary");
  await page.fill('#kr-totals [data-total="eggs"]', "3");
  await page.click("#kr-totals-go");
  await page.click("#kr-edit-tools button:has-text('Done')");
  await expect(row(page, "Pengybr")).toHaveText(["2", "1", "1", "0"]);

  // The lair closes, then the voyage ends: summary, History, and the way back
  await say(page, CHAT, "Imperial Barnacle disengaged from the battle.", "A displeased kraken dips into the dark depths and disappears.");
  await page.clock.runFor(8_000);
  await expect(page.locator("#kr-entries li")).toContainText("3 eggs · 1 pod · 1 ink");
  await say(page, CHAT, "This vessel is now Evading.");
  await page.clock.runFor(2_000);
  await expect(page.locator("#kr-over-why")).toHaveText("The ship is now Evading. Run of 1 entry.");
  await expect(page.locator("#kr-over-list")).toContainText("Pengybr (2)");
  await expect(page.locator("#kr-over-list")).toContainText("1 egg (sunk)");
  await expect(page.locator("#kr-today")).toHaveText("Today: 1 entry, 3 eggs");
  await page.click("#kr-over-post");
  await page.clock.runFor(500);
  expect((await calls(page, "game_command")).map((c: any) => c.command.text)).toEqual(["Kraken run, 1 entry: 3 eggs, 1 pod, 1 ink, most eggs: Pengybr with 2, most pods: Pengybr with 1"]);
  const kinds = () => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_history:pengybr@emerald") ?? "[]").map((h: any) => h.kind));
  expect(await kinds()).toEqual(["kraken"]);
  await page.click("#kr-over-undo");
  await expect(page.locator("#kr-over")).toBeHidden();
  expect(await kinds()).toEqual([]);
});

test("Edit: a load the game never wrote down, a pirate it never named, and a run that's already in History", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await say(page, CHAT, "Elderbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle");
  await page.clock.runFor(2_000);
  const box = (label: string) => page.locator(`#kr-rows [aria-label="${label}"]`);
  await page.click("#kr-edit");
  await page.fill("#kr-edit-tools input[placeholder]", "moonbilge"); await page.keyboard.press("Enter");
  await expect(box("Moonbilge, eggs")).toBeFocused();
  await page.keyboard.type("4");
  // A load arrives while the number is being typed: it's kept, and the load is counted
  await say(page, CHAT, "Elderbilge loaded 1 unit of kraken's ink safely aboard the Imperial Barnacle");
  await page.clock.runFor(3_000);
  await expect(box("Moonbilge, eggs")).toBeFocused();
  await expect(box("Moonbilge, eggs")).toHaveValue("4");
  await expect(box("Elderbilge, ink")).toHaveValue("1");
  await page.keyboard.press("Tab");
  await page.fill('#kr-edit-tools [aria-label="Times the kraken was sunk"]', "3"); await page.keyboard.press("Tab");
  await page.click("#kr-edit-tools button:has-text('Done')");
  await expect(row(page, "Moonbilge")).toHaveText(["4", "0", "0", "0"]);
  await expect(page.locator("#kr-rows tr", { hasText: "Moonbilge" })).toContainText("edited");
  await expect(page.locator("#kr-sunk")).toHaveText("Kraken sunk 3 times");
  // Someone else is bombing: picked from the list
  await page.selectOption("#kr-bomber select", "Moonbilge");
  await expect(page.locator("#kr-sunk")).toHaveText("Kraken sunk 3 times by Moonbilge");
  await expect(page.locator("#kr-rows tr", { hasText: "Moonbilge" })).toContainText("bomber");
  // Later loads go on top
  await say(page, CHAT, "Moonbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle");
  await page.clock.runFor(2_000);
  await expect(row(page, "Moonbilge")).toHaveText(["5", "0", "0", "0"]);
  const copied = () => page.evaluate(() => (window as any).__clipboard);
  await page.click("#kr-loot-copy");
  expect(await copied()).toBe("Kraken entry 1: Moonbilge 5 eggs, Elderbilge 1 egg 1 ink, kraken sunk 3 times by Moonbilge");
  await page.click("#kr-view-run"); await page.click("#kr-loot-copy");
  expect(await copied()).toBe("Kraken run, 1 entry: 6 eggs, 1 ink, most eggs: Moonbilge with 5, kraken sunk 3 times by Moonbilge");

  await say(page, CHAT, "Imperial Barnacle disengaged from the battle.", "A displeased kraken dips into the dark depths and disappears.");
  await page.clock.runFor(8_000);
  await say(page, CHAT, "This vessel is now Evading.");
  await page.clock.runFor(2_000);
  await page.click("#kr-entries summary");
  await page.click('#kr-entries button[aria-label="Edit entry 1"]');
  await page.fill('#kr-entries [aria-label="Elderbilge, eggs"]', "2"); await page.keyboard.press("Tab");
  await page.click("#kr-entries button:has-text('Done')");
  await expect(page.locator("#kr-over-stats")).toContainText("7eggs");
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_history:pengybr@emerald") ?? "[]"));
  expect(history.map((h: any) => [h.kind, h.eggs])).toEqual([["kraken", 7]]);
});

test("opened in the middle of an entry, and restarted: it catches up and counts nothing twice", async ({ page }) => {
  await openKraken(page, { ...one, files: { ...one.files,
    [CHAT]: `====== 2026/12/19 ======\n[19:50:00] ${START}\n[19:52:00] Elderbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle\n[19:58:00] ${PICK("unit of kraken's ink")}\n`,
    [GAME]: `${boat("Pengybr", 900)}2026/12/19 19:50:05:000 INFO hn.doLog: Enabling environment mod for skirmish [mod=kraken]\n2026/12/19 19:59:00:000 INFO hn.doLog: ${DOCK}\n` } });
  for (const again of [false, true]) {
    if (again) { await page.reload(); await page.clock.runFor(4_000); await page.click('.tabs [data-tab="kraken"]'); }
    await expect(page.locator("#kr-left")).toHaveText(/^19:[45]\d$/);
    await expect(row(page, "Elderbilge")).toHaveText(["1", "0", "0", "0"]);
    await expect(row(page, "Pengybr")).toHaveText(["0", "0", "1", "0"]);
    await expect(page.locator("#kr-total .num")).toHaveText(["1", "0", "1", "0"]);
  }
});

test("two games open: both logs count, each load once", async ({ page }) => {
  await openKraken(page, { ...one, windows: [PENGYBR, SILV], clientLogs: [GAME, GAME2],
    files: { ...one.files, [CHAT2]: "[19:59:00] Going aboard the Imperial Barnacle...\n", [GAME2]: boat("Silverbilge", 901) } });
  await expect(page.locator("#kr-both")).toBeVisible();
  await say(page, CHAT, START); await say(page, CHAT2, START);
  await log(page, GAME, ...OUT); await log(page, GAME2, ...OUT);
  await page.clock.runFor(3_000);
  const load = (p: string) => `${p} loaded 1 unit of kraken's ink safely aboard the Imperial Barnacle`;
  await say(page, CHAT, load("Elderbilge"), PICK("unit of kraken's ink")); await say(page, CHAT2, load("Elderbilge"));
  await page.clock.runFor(20_000);
  await log(page, GAME, DOCK); await say(page, CHAT2, load("Pengybr"), load("Elmbarrel")); // Pengybr's game missed Elmbarrel's
  await page.clock.runFor(8_000);
  await expect(page.locator("#kr-title")).toHaveText("Entry 1");
  await expect(page.locator("#kr-total .num")).toHaveText(["0", "0", "3", "0"]);
  for (const p of ["Elderbilge", "Elmbarrel", "Pengybr"]) await expect(row(page, p)).toHaveText(["0", "0", "1", "0"]);
});

test("bombing: copied by hand unless you choose otherwise, then typed at its turn; sinking stops it", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await page.clock.runFor(2_000);
  const turn = () => log(page, GAME, "Executing skirmish hands...");
  const typed = async () => (await calls(page, "game_command")).map((c: any) => c.command.text);
  await turn(); await page.clock.runFor(5_000);
  await page.click("#kr-down");
  await expect(page.locator("#kr-turns .now")).toContainText("Turn 1");
  await expect(page.locator("#kr-bomb-phase")).toHaveText("left in turn 1 · in step with the game's turns");
  await page.clock.runFor(15_000); await turn(); await page.clock.runFor(20_000); await turn(); await page.clock.runFor(3_000);
  await expect(page.locator("#kr-turns .now")).toContainText("Turn 3");
  expect(await typed()).toEqual([]);
  await page.click("#kr-chat summary");
  await page.click("#kr-msgs li:nth-child(3) .small-btn");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("Head up next!");

  await page.click("#kr-post");
  await page.click("#kr-down"); // again
  await page.clock.runFor(1_500);
  expect(await typed()).toEqual(["Kraken down! Tentacles back in 3 turns."]);
  await page.clock.runFor(15_500); await turn(); await page.clock.runFor(20_000); await turn(); await page.clock.runFor(20_000); await turn();
  // Turn 4: nothing while the last moves are still playing (Dec 26 2026: said then, it sounded a turn early)
  await page.clock.runFor(7_000);
  expect((await typed()).slice(1)).toEqual([]);
  await log(page, GAME, "Hand execution finished."); await page.clock.runFor(2_000);
  expect((await typed()).slice(1)).toEqual(["OOZ next!"]);
  // Turn 5, with nothing in the log about the moves: after 12 seconds
  await page.clock.runFor(11_000); await turn(); await page.clock.runFor(8_000);
  expect((await typed()).slice(1)).toEqual(["OOZ next!"]);
  await page.clock.runFor(6_000);
  expect((await typed()).slice(1)).toEqual(["OOZ next!", "Head up next!"]);
  await log(page, GAME, "Player sinking.");
  await page.clock.runFor(3_000);
  expect((await typed()).at(-1)).toBe("Bomber sunk! No bombing for now.");
  await expect(page.locator("#kr-bomb-on")).toBeHidden();
});

test("bombing: Down 1 to Down 4 tell the ship which move the head goes down on, without starting the count", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await page.clock.runFor(2_000);
  const typed = async () => (await calls(page, "game_command")).map((c: any) => c.command.text);
  await expect(page.locator("#kr-calls button")).toHaveText(["Down 1", "Down 2", "Down 3", "Down 4"]);
  await page.click("#kr-calls button:nth-child(2)");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("Down 2! The head goes down on move 2 of this turn.");
  await page.clock.runFor(3_000);
  expect(await typed()).toEqual([]);
  await page.click("#kr-chat summary"); await page.click("#kr-post");
  await page.dblclick("#kr-calls button:nth-child(1)");
  await page.clock.runFor(1_500);
  expect(await typed()).toEqual(["Down 1! The head goes down on move 1 of this turn."]);
  await expect(page.locator("#kr-bomb-on")).toBeHidden();
});

test("the Bomber list has everyone who went out, also with no treasure and nobody else aboard", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, "Elderbilge has come aboard.", "Zenbilge has come aboard.");
  await page.clock.runFor(2_000);
  await say(page, CHAT, "Elderbilge has left the vessel.", "Zenbilge has left the vessel.");
  await log(page, GAME, ...OUT);
  await page.clock.runFor(3_000);
  await expect(page.locator("#kr-bomber option")).toHaveText(["Not picked", "Elderbilge", "Pengybr", "Zenbilge"]);
  await page.selectOption("#kr-bomber select", "Zenbilge");
  await log(page, GAME, "Kraken head sinking.");
  await page.clock.runFor(2_000);
  await expect(page.locator("#kr-sunk")).toHaveText("Kraken sunk once by Zenbilge");
  await page.reload();
  await page.clock.runFor(4_000);
  await expect(page.locator("#kr-bomber select")).toHaveValue("Zenbilge");
  await expect(page.locator("#kr-bomber option")).toHaveText(["Not picked", "Elderbilge", "Pengybr", "Zenbilge"]);
});

test("Purser Pete before an entry: the clock waits for him", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, START);
  await page.clock.runFor(4_000);
  await say(page, CHAT, "The purser is checking a manifest before we engage. Stand by.");
  await page.clock.runFor(8_000);
  await expect(page.locator("#kr-phase")).toHaveText("Purser Pete is checking: the clock waits for him");
  await expect(page.locator("#kr-left")).toHaveText("30:00");
  await say(page, CHAT, "Manifest checked. Back to it!");
  await page.clock.runFor(10_000);
  await expect(page.locator("#kr-phase")).toHaveText("left in this entry");
  await expect(page.locator("#kr-left")).toHaveText(/^29:(49|50|51)$/);
});

test("the clock can be fixed, and the tab opens by itself from Atlantis only", async ({ page }) => {
  await openKraken(page, one);
  await page.click('.tabs [data-tab="crew"]');
  await say(page, CHAT, START); await page.clock.runFor(2_000);
  await expect(page.locator('.tabs [data-tab="crew"]')).toHaveAttribute("aria-selected", "true");
  await page.click('.tabs [data-tab="kraken"]');
  await page.click("#kr-fix-open");
  await page.fill("#kr-fix-time", "18:40");
  await page.click("#kr-fix-go");
  await expect(page.locator("#kr-left")).toHaveText("18:40");
  // No end line: the entry closes by itself; the next one opens the tab from Atlantis
  await page.clock.runFor(21 * 60_000);
  await expect(page.locator("#kr-phase")).toContainText("Entry 1 ended at");
  await page.click('.tabs [data-tab="hunt"]');
  await say(page, CHAT, START); await page.clock.runFor(2_000);
  await expect(page.locator("#kr-title")).toHaveText("Entry 2");
  await expect(page.locator("#tab-kraken")).toBeVisible();
});

test("bombing starts by itself from the game log; only the bomber's warnings are typed", async ({ page }) => {
  await openKraken(page, { ...one, files: { ...one.files, [GAME]: boat("Pengybr", 900, "powderboat") } });
  const typed = async () => (await calls(page, "game_command")).map((c: any) => c.command.text);
  const turn = () => log(page, GAME, "Executing skirmish hands...");
  const fiveTurns = async () => {
    await turn(); await page.clock.runFor(7_000);
    await log(page, GAME, "Kraken head sinking."); await page.clock.runFor(2_000);
    await expect(page.locator("#kr-turns .now")).toContainText("Turn 1");
    await expect(page.locator("#kr-bomb-phase")).toHaveText("left in turn 1 · in step with the game's turns");
    await page.clock.runFor(11_000);
    for (let i = 0; i < 4; i++) { await turn(); await page.clock.runFor(20_000); }
    await turn(); await log(page, GAME, "Kraken head surfacing."); await page.clock.runFor(2_000);
    await expect(page.locator("#kr-bomb-left")).toHaveText("Head up");
  };
  await page.click("#kr-chat summary"); await page.click("#kr-post");
  await log(page, GAME, ...OUT); await page.clock.runFor(2_000); // with swabbies: no lifeboats line
  await expect(page.locator("#kr-title")).toHaveText("Entry 1");
  await expect(page.locator("#kr-left")).toHaveText(/^29:5\d$/);
  await fiveTurns();
  const said = ["Kraken down! Tentacles back in 3 turns.", "OOZ next!", "Head up next!"];
  expect(await typed()).toEqual(said);
  // Pressed as well, a moment before the log says so: still one count and one warning
  await page.clock.runFor(18_000);
  await turn(); await page.clock.runFor(5_000);
  await page.click("#kr-down"); await page.clock.runFor(1_500);
  await log(page, GAME, "Kraken head sinking."); await page.clock.runFor(3_000);
  expect(await typed()).toEqual([...said, said[0]]);
  // Sunk, and out again in a plain rowboat: the next head is someone else's, so it's counted but nothing is typed
  await log(page, GAME, "Player sinking."); await page.clock.runFor(3_000);
  await append(page, GAME, boat("Pengybr", 901)); await log(page, GAME, ...OUT); await page.clock.runFor(2_000);
  const before = await typed();
  expect(before.at(-1)).toBe("Bomber sunk! No bombing for now.");
  await fiveTurns();
  expect(await typed()).toEqual(before);
  await page.click("#kr-end"); await page.clock.runFor(1_000);
  await expect(page.locator("#kr-over-list")).toContainText("Kraken sunk3 times (2 by Pengybr)");
});

test("a keg while the head is down: the count starts over, or it says the head is still down", async ({ page }) => {
  await openKraken(page, { ...one, files: { ...one.files, [GAME]: boat("Pengybr", 900, "powderboat") } });
  const turn = () => log(page, GAME, "Executing skirmish hands...");
  await log(page, GAME, ...OUT, "Executing skirmish hands..."); await page.clock.runFor(6_000);
  await log(page, GAME, "Kraken head sinking."); await page.clock.runFor(14_000);
  for (let i = 0; i < 3; i++) { await turn(); await page.clock.runFor(20_000); }
  await turn(); await page.clock.runFor(5_000);
  await expect(page.locator("#kr-turns .now")).toContainText("Turn 5");
  await log(page, GAME, ...[1, 2, 3, 4, 5, 6].map((n) => `Starting sink animation. [vesselId=${n}, sinkings=${n}]`));
  await page.clock.runFor(2_000);
  await expect(page.locator("#kr-turns .now")).toContainText("Turn 1");
  await page.clock.runFor(13_000);
  for (let i = 0; i < 4; i++) { await turn(); await page.clock.runFor(20_000); }
  await turn(); await page.clock.runFor(2_000);
  await expect(page.locator("#kr-bomb-left")).toHaveText("Still down");
  await log(page, GAME, "Kraken head surfacing."); await page.clock.runFor(2_000);
  await expect(page.locator("#kr-bomb-left")).toHaveText("Head up");
});

test("posting by hand: a double click posts once", async ({ page }) => {
  await openKraken(page, one);
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await page.clock.runFor(2_000);
  await say(page, CHAT, "Elderbilge loaded 1 kraken's egg safely aboard the Imperial Barnacle");
  await say(page, CHAT, "Imperial Barnacle disengaged from the battle.", "A displeased kraken dips into the dark depths and disappears.");
  await page.clock.runFor(8_000);
  await page.click("#kr-entries summary");
  const post = page.getByRole("button", { name: "Post entry 1 to vessel" });
  await post.dblclick();
  await page.clock.runFor(15_000);
  await expect(page.locator("#kr-status")).toHaveText(/^(Posted|Typed) at/);
  const lines = (await calls(page, "game_command")).map((c: any) => c.command.text);
  expect(lines.length).toBeGreaterThan(0);
  expect(new Set(lines).size).toBe(lines.length);
});

test("the previous session's game log (yohoho-o.log) is never read", async ({ page }) => {
  const OLD = "C:\\pp\\yohoho-o.log";
  const mine = "2026/12/19 19:00:10:000 INFO hn.doLog: Entering game gunnery.GunneryObject:7(Pengybr):0.\n";
  await openKraken(page, { ...one, files: { ...one.files, [OLD]: mine }, clientLogs: [OLD, GAME] });
  await say(page, CHAT, START);
  await log(page, GAME, ...OUT);
  await say(page, CHAT, PICK("unit of kraken's ink"));
  await page.clock.runFor(2_000);
  await log(page, GAME, DOCK); // only this session's log says the boat docked
  await page.clock.runFor(8_000);
  await expect(row(page, "Pengybr")).toHaveText(["0", "0", "1", "0"]);
});

test("a shortcut for each line: it goes out at once, by hand too, and isn't said again by itself", async ({ page }) => {
  await openKraken(page, { ...one });
  await page.evaluate(() => { document.querySelector<HTMLInputElement>("#shortcuts-on")!.click(); });
  await page.clock.runFor(500);
  // The window's own handler for these keys, called the way the native side does
  const press = (keys: string) => page.evaluate((k) => {
    const w = window as any;
    const reg = w.__calls.filter((c: any) => c[0] === "plugin:global-shortcut|register" && c[1].shortcuts.includes(k)).at(-1);
    const id = Number(String(reg[1].handler?.id ?? reg[1].handler).replace("__CHANNEL__:", ""));
    w.__shortcutN ??= {};
    w[`_cb${id}`]({ index: (w.__shortcutN[id] = (w.__shortcutN[id] ?? -1) + 1), message: { shortcut: k, id: 1, state: "Pressed" } });
  }, keys);
  const typed = async () => (await calls(page, "game_command")).map((c: any) => c.command.text);

  // "I copy them", and no count going on
  await press("Ctrl+Alt+KeyO");
  await press("Ctrl+Alt+KeyO"); // a double press says it once
  await page.clock.runFor(300);
  expect(await typed()).toEqual(["OOZ next!"]);
  await expect(page.locator("#kr-bomb-on")).toBeHidden();
  await press("Ctrl+Shift+Digit3");
  await page.clock.runFor(300);
  expect((await typed()).at(-1)).toBe("Down 3! The head goes down on move 3 of this turn.");
  await page.click("#kr-chat summary");
  await expect(page.locator("#kr-msgs li").first()).toContainText("Ctrl + Alt + K");

  // "Post for me": said by hand in turn 4, so Barnacle leaves that one out
  await page.click("#kr-post");
  await page.clock.runFor(20_000);
  await page.click("#kr-down");
  await page.clock.runFor(61_000);
  await press("Ctrl+Alt+KeyO");
  await page.clock.runFor(36_000);
  expect((await typed()).slice(2)).toEqual(["Kraken down! Tentacles back in 3 turns.", "OOZ next!", "Head up next!"]);
});

test("a double-click changes a message: it's what's posted, copied and named in Settings, until Barney's words come back", async ({ page }) => {
  await openKraken(page, one);
  await page.click("#kr-chat summary");
  await page.click("#kr-post");
  const typed = async () => (await calls(page, "game_command")).map((c: any) => c.command.text);
  const row = (when: string) => page.locator("#kr-msgs li", { hasText: when });

  await row("Head down").locator(".kr-words").dblclick();
  await expect(page.locator("#kr-msgs input")).toBeFocused();
  await page.keyboard.type("Kraken's napping, tents in 3");
  await expect(page.locator(".kr-rewrite .warn")).toContainText("It says: Krakens napping, tents in 3");
  await page.keyboard.press("Enter");
  await expect(row("Head down")).toContainText("Krakens napping, tents in 3");
  await page.click("#kr-down");
  await page.clock.runFor(500);
  expect(await typed()).toEqual(["Krakens napping, tents in 3"]);

  // With the keyboard, and Esc keeps it as it was
  await row("Turn 4").locator(".kr-words").press("Enter");
  await page.keyboard.type("nope");
  await page.keyboard.press("Escape");
  await expect(row("Turn 4")).toContainText("OOZ next!");

  // The Down buttons' line; clicking elsewhere keeps it
  await row("Down 1 to 4").locator(".kr-words").dblclick();
  await page.keyboard.type("Lands on {move}!");
  await page.click("#kr-chat-how");
  await page.click("#kr-calls button:nth-child(2)");
  await page.clock.runFor(500);
  expect((await typed()).at(-1)).toBe("Lands on 2!");
  await expect(page.locator("#shortcut-rows")).toContainText("Kraken: say “Lands on 4!”");

  // Still there after a restart, and back to Barney's
  await page.reload();
  await page.clock.runFor(4_000);
  await page.click('.tabs [data-tab="kraken"]');
  await page.click("#kr-chat summary");
  await row("Head down").locator(".kr-words").dblclick();
  await page.click("text=Back to Barney's words");
  await expect(row("Head down")).toContainText("Kraken down! Tentacles back in 3 turns.");
  await expect(row("Down 1 to 4")).toContainText("Lands on {move}!");
});
