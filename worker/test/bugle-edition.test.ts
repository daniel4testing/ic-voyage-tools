// 1.8: the Bugle's ocean edition: made on the admin page, a draft until it's published, and only with what players put on
// their own pages. Every pirate and shoppe here is made up.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finished } from "../src/bugle-blockades";
import { pressEdition, withSections, type OpenPage, type SectionId } from "../src/bugle-edition";
import { issuePage } from "../src/bugle-view";
import { DEFAULT_LOOK, type Content, type Look } from "../src/page-view";
import { ADMIN, now, setup } from "./bugle-admin";

const list = readFileSync(new URL("../../app/test/fixtures/blockades-emerald-2026-12-20-pukru-live.json", import.meta.url), "utf8");
const look = (...on: Look["on"]): Look => ({ ...DEFAULT_LOOK, on });
const content = (more: Partial<Content>): Content => ({ pc: "pc", runs: 3, ...more });
const latest = [{ at: Date.now() - 86_400_000, route: null, from: null, to: null, ship: "Soggy Biscuit", won: 7, battles: 8, poe: 12_345, kb: null, edited: null }];
const shoppes: Content["shoppes"] = [{ name: "Pretend Planks", trade: "Shipyard", island: "Admiral Island", role: "owner", about: "come on in", hiring: true }, { name: "Quiet Quills", trade: "Tailor", island: null, role: "owner", about: "" }];

beforeEach(() => { vi.stubGlobal("fetch", async () => new Response(list)); });
afterEach(() => vi.unstubAllGlobals());

describe("the admin's ocean edition", () => {
  it("is a draft with its own link until it's published, and then anybody can read it", async () => {
    const o = setup();
    o.page("Pretendpolly", look("latest", "shoppes"), content({ latest, shoppes }));
    await o.admin({ action: "bugle-edition", ocean: "Emerald", head: "Barney for mayor", note: "Hello <b>ocean</b>" });
    const row = () => o.raw.prepare("SELECT * FROM bugles").get() as { code: string; issue: string; owner: string };
    const draft = JSON.parse(row().issue).edition.draft as string, at = `/bugle/${row().code}`;
    expect(row().owner).toBe(ADMIN);
    expect((await o.open(at)).status).toBe(404); expect((await o.open(`${at}?draft=no`)).status).toBe(404); expect((await o.open(`${at}/names?draft=${draft}`)).status).toBe(404);
    const seen = await o.open(`${at}?draft=${draft}`);
    expect(seen.status).toBe(200); expect(seen.text).toContain("Barney for mayor"); expect(seen.text).toContain("Hello &lt;b&gt;ocean&lt;/b&gt;");
    expect(seen.text).toContain("Pretendpolly"); expect(seen.text).toContain("Pretend Planks"); expect(seen.text).toContain("Get Barnacle free");
    expect(seen.text).not.toContain("Quiet Quills"); expect(seen.text).not.toContain("Secretdiscord"); expect(seen.text).not.toContain(ADMIN);
    await o.admin({ action: "bugle-again", id: row().code });
    expect((await o.open(`${at}?draft=${draft}`)).status).toBe(404); expect(JSON.parse(row().issue).head).toBe("Barney for mayor");
    expect(await o.admin()).not.toContain("/global Extra");
    await o.admin({ action: "bugle-publish", id: row().code });
    expect((await o.open(at)).status).toBe(200);
    expect(await o.admin()).toContain(`/global Extra, extra! Barney for mayor. The Barnacle Bugle is out: https://barnacle.here${at}`);
    await o.open(`${at}/names`, { name: "pretendpolly" });
    const after = (await o.open(at)).text;
    expect(after).not.toContain("Pretendpolly"); expect(after).not.toContain("Pretend Planks");
  });
  it("leaves out what the admin unticks, also in a paper that's already out, and can bring it back", async () => {
    const o = setup(), row = () => o.raw.prepare("SELECT * FROM bugles").get() as { code: string; issue: string };
    o.page("Pretendpolly", look("latest", "shoppes"), content({ latest, shoppes }));
    const only = (...show: string[]): [string, string][] => [["sections", "1"], ...show.map((s): [string, string] => ["show", s])];
    await o.admin([["action", "bugle-edition"], ["ocean", "Emerald"], ["note", "Ahoy"], ...only("story", "blockades", "world", "jobs", "ads", "notices")]);
    const draft = JSON.parse(row().issue).edition.draft as string, at = `/bugle/${row().code}`;
    const first = (await o.open(`${at}?draft=${draft}`)).text;
    expect(first).not.toContain("Captains in the news"); expect(first).toContain("Help wanted"); expect(JSON.parse(row().issue).head).not.toContain("[[");
    expect(await o.admin()).toMatch(/value="captains">/); // the next one starts with the same choice
    await o.admin({ action: "bugle-publish", id: row().code });
    await o.admin([["action", "bugle-sections"], ["id", row().code], ...only("captains")]);
    const second = (await o.open(at)).text;
    expect(second).toContain("Captains in the news"); expect(second).toContain("From the editor"); expect(second).toContain("Get Barnacle free");
    expect(second).not.toMatch(/Help wanted|News from everywhere|Paid for with coffee|Notices from the galley|blockades/);
    await o.admin([["action", "bugle-sections"], ["id", row().code], ...only("story", "world")]);
    expect((await o.open(at)).text).not.toMatch(/Pretendpolly|Pretend Planks/);
  });
  it("doesn't tell the price news of a paper that's out again, but a draft that nobody read doesn't count", async () => {
    const o = setup(), day = (back: number) => new Date(now() * 1000 - back * 86_400_000).toISOString().slice(0, 10);
    const keep = (ocean: string, back: number, iron: number) => o.raw.prepare("INSERT INTO market_days (ocean, day, goods, places) VALUES (?, ?, ?, '{}')").run(ocean, day(back), JSON.stringify({ Iron: [iron, 50], Wood: [40, 50], Swill: [20, 300] }));
    for (const ocean of ["Emerald", "Cerulean"]) { keep(ocean, 0, 45); keep(ocean, 7, 30); }
    const print = async (ocean: string) => { await o.admin({ action: "bugle-edition", ocean }); const row = o.raw.prepare("SELECT code, issue FROM bugles ORDER BY rowid DESC LIMIT 1").get() as { code: string; issue: string }; return { code: row.code, iron: row.issue.includes("30 to 45 PoE") }; };
    expect((await print("Emerald")).iron).toBe(true);
    const second = await print("Emerald"); expect(second.iron).toBe(true);
    await o.admin({ action: "bugle-publish", id: second.code });
    expect((await print("Emerald")).iron).toBe(false); expect((await print("Cerulean")).iron).toBe(true);
  });
  it("changes a headline about a section that's gone, but never the admin's own", () => {
    const pages: OpenPage[] = [{ pirate: "Pretendpolly", address: "emerald/pretendpolly", look: look("latest"), content: content({ latest }) }], seen = new Set<string>();
    const make = (seed: number, skip: SectionId[] = [], head = "") => pressEdition({ ocean: "Emerald", day: "2026-12-21", now: Date.now(), head, note: "", news: { results: seed % 2 ? finished(list)! : [], seen: true }, pages, skip }, seed).issue;
    for (let seed = 1; seed < 400; seed++) {
      const o = make(seed), about = o.edition!.about;
      expect(make(seed, ["captains", "blockades", "market"]).edition!.about).toBeUndefined();
      if (!about) { expect(withSections(o, ["captains", "blockades"], seed).head).toBe(o.head); continue; }
      seen.add(about);
      const cut = withSections(o, [about], seed);
      expect(cut.head).not.toBe(o.head); expect(cut.head).not.toMatch(/\[\[|\{/); expect(cut.edition!.about).toBeUndefined(); expect(withSections(o, ["ads"], seed).head).toBe(o.head);
    }
    expect([...seen].sort()).toEqual(["blockades", "captains"]);
    const own = make(1, [], "Mine"); own.edition!.ownHead = true; expect(withSections(own, ["blockades"], 1).head).toBe("Mine");
  });
  it("is only for the admin", async () => {
    const o = setup();
    await o.admin({ action: "bugle-edition", ocean: "Emerald" }, "100000000000000002");
    expect(o.raw.prepare("SELECT COUNT(*) AS n FROM bugles").get()).toEqual({ n: 0 });
  });
  it("leaves out pages that are off, taken down, on another ocean, or whose pirate doesn't want to be named", async () => {
    const o = setup(), c = content({ latest, shoppes });
    o.page("Offolly", look("latest", "shoppes"), c, { on: 0 }); o.page("Downdaisy", look("latest", "shoppes"), c, { down: 1 }); o.page("Farawayfred", look("latest", "shoppes"), c, { ocean: "Meridian" });
    o.page("Shysheila", look("latest", "shoppes"), c); o.raw.prepare("INSERT INTO pirate_page_unnamed VALUES ('emerald/shysheila', 1)").run();
    o.page("Hiddenharry", look("fav"), c); // his numbers and shoppes aren't among the parts he shows
    await o.admin({ action: "bugle-edition", ocean: "Emerald" });
    const issue = (o.raw.prepare("SELECT issue FROM bugles").get() as { issue: string }).issue;
    expect(issue).not.toMatch(/Offolly|Downdaisy|Farawayfred|Shysheila|Hiddenharry|Pretend Planks/);
  });
  it("is complete on every ocean, with and without news and pages", () => {
    const pages: OpenPage[] = [
      { pirate: "Pretendpolly", address: "emerald/pretendpolly", look: look("latest", "shoppes"), content: content({ latest, shoppes, mates: [{ pirate: "Matemartha", n: 9 }] }) },
      { pirate: "Bogusbea", address: "emerald/bogusbea", look: look("proud", "monsters", "month", "mates"), content: content({ mates: [{ pirate: "Matemartha", n: 9 }], proud: { haul: { value: 40_123, at: 1, ship: null }, kb: null, hour: null }, month: { perHour: null, won: 31, battles: 40, kb: 0, pillages: 4 }, monsters: { atlantis: { runs: 2, citadels: 3, chests: 40 }, kraken: null } }) }];
    const heads = new Set<string>();
    for (let seed = 1; seed < 1500; seed++) {
      const { issue } = pressEdition({ ocean: ["Emerald", "Obsidian"][seed % 2], day: "2026-12-21", now: Date.now(), head: "", note: "", news: { results: seed % 3 ? finished(list)! : [], seen: true }, pages: seed % 5 ? pages : [] }, seed);
      const html = issuePage(issue, "abc234", new Set(), null);
      heads.add(issue.head);
      expect(html).not.toMatch(/\{\w+\}|\[\[|undefined|NaN|Matemartha|<p><\/p>/);
      expect(issue.head).toBeTruthy(); expect(issue.edition!.ads).toHaveLength(3); expect(new Set(issue.edition!.ads.map(([h]) => h)).size).toBe(3);
      expect(!!issue.blockades).toBe(seed % 3 !== 0);
    }
    expect(heads.size).toBeGreaterThan(20);
  });
});
