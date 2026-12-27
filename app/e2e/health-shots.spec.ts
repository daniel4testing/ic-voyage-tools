// Pictures of the Barnacle Health score, with made-up shoppes. SHOTS=<folder>.
import { test, type Page } from "@playwright/test";
import { MARKET } from "./business-seed";
import { fakeNative } from "./fake-native";
import { seedGoals, seedShoppes } from "./shoppe-world";
test.skip(!process.env.SHOTS);
test.use({ deviceScaleFactor: 2 });
const change = (page: Page, how: string) => page.evaluate(async (how) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
  const get = <T,>(n: string, id: string) => new Promise<T>((ok) => { const r = db.transaction(n).objectStore(n).get(id); r.onsuccess = () => ok(r.result); }), put = (n: string, v: object) => new Promise((ok) => { const t = db.transaction(n, "readwrite"); t.objectStore(n).put(v); t.oncomplete = ok; });
  type S = { stock: { item: string; have: number; sell: number | null }[]; orders: { last: string }[] } & Record<string, unknown>;
  const s = await get<S>("shoppes", "1"), l = await get<{ lines: { at: number; poe: number; text: string }[]; spans: number[][] }>("ledger", "1"), now = Date.now(), day = 86_400_000;
  s.coffersAt = now - 1000;
  if (how === "middle") { s.coffers = 7000; s.stock[1].have = 280; const h = await get<{ crafts: Record<string, { renewBy: number }> }>("staff", "h1"); h.crafts["Iron monger"].renewBy = now - 2 * day; await put("staff", h); }
  if (how === "good") { s.stock[0].have = 1900; s.stock[3].have = 2400; s.stock[0].sell = 41; s.orders[4].last = "Worked on today"; }
  if (how === "trouble") { s.coffers = 3800; s.stock[1].have = 200; }
  if (how === "loss") { s.coffers = 21_000; for (const x of l.lines) if (/^Sold/.test(x.text) && x.at > now - 40 * day) { const n = Number(/Sold (\d+)/.exec(x.text)![1]), less = Math.ceil(n * 0.35); x.poe = Math.round((x.poe / n) * less); x.text = x.text.replace(/\d+/, String(less)); } }
  if (how === "stale") { l.lines = l.lines.filter((x) => x.at < now - 20 * day); l.spans = [[l.lines[0].at, now - 20 * day]]; }
  await put("shoppes", s); await put("ledger", l); db.close();
}, how);
for (const how of ["middle", "good", "trouble", "loss", "stale"]) test(how, async ({ page }) => {
  await fakeNative(page, { market: { emerald: MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.goto("/business.html"); await page.evaluate(seedShoppes); await page.evaluate(seedGoals); await change(page, how); await page.reload();
  await page.locator('[data-k="open:1"]').click(); await page.waitForTimeout(700);
  console.log(how, (await page.locator(".health").innerText()).replace(/\n+/g, " | "), "##", await page.locator(".hero .bubble").innerText());
  if (how === "middle") { await page.screenshot({ path: `${process.env.SHOTS}/overview.png`, fullPage: true }); await page.locator('[data-k^="health:"]').first().waitFor(); await page.setViewportSize({ width: 420, height: 900 }); await page.locator(".health").screenshot({ path: `${process.env.SHOTS}/narrow.png` }); await page.setViewportSize({ width: 1180, height: 900 }); await page.getByText("‹ All shoppes").click(); await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOTS}/all.png`, fullPage: true }); }
  else await page.locator(".health").screenshot({ path: `${process.env.SHOTS}/${how}.png` });
});
