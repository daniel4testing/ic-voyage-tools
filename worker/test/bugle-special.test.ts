// 1.8: the Bugle's special edition: a paper about a chat, brought in on the admin page. Everybody here is made up.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanSpecial, ICONS, madeUp, PICTURES, pressSpecial, type Special } from "../src/bugle-special";
import { issuePage } from "../src/bugle-view";
import { setup } from "./bugle-admin";

const chat = "Pretendpolly — 9:03 AM\nHow dare you assume I can’t bake!\nBogusbea: never trust a crab with a ladder";
const paper = (more: Record<string, unknown> = {}) => ({
  bugle: 1, name: "Baking", where: "a chat in #galley", picture: "yeti", names: ["Pretendpolly", "Bogusbea", "Bogus"], head: "Pretendpolly bakes, island evacuated", sub: "The bread is fine. The oven isn't.", tag: "Fresh every week.", price: "one bun", caption: "The yeti, asking for seconds.",
  storyhead: "The great bake", quote: "I ate the \"door\"", nums: [["1", "oven lost"], ["0", "regrets"]], story: ['It began when Pretendpolly said "How dare you assume I can\'t bake!" and lit a match.', "Bogusbea's advice was short. <b>Run</b>.", "Then Bogus ran too."],
  file: ["The bun that talks", "It says little."], list: [["coin", "Small bun", "For Pretendpolly."], ["nonsense", "Big bun", "For the yeti."]], world: [["Science", "Bogusbea has measured a crab."]], notices: [["Lost", "One eyebrow."]], ...more,
});

describe("a special edition", () => {
  it("prints as a draft from the admin page, then for everybody, and names come off it", async () => {
    const o = setup(), row = () => o.raw.prepare("SELECT * FROM bugles").get() as { code: string; issue: string };
    o.raw.prepare("INSERT INTO pirate_page_unnamed VALUES ('meridian/bogusbea', 1)").run();
    await o.admin({ action: "bugle-special", paper: JSON.stringify(paper()) });
    const draft = JSON.parse(row().issue).edition.draft as string, at = `/bugle/${row().code}`;
    expect((await o.open(at)).status).toBe(404);
    const seen = (await o.open(`${at}?draft=${draft}`)).text;
    expect(seen).toContain("Pretendpolly bakes, island evacuated"); expect(seen).toContain("/bugle/yeti.svg"); expect(seen).toContain("&lt;b&gt;Run&lt;/b&gt;"); expect(seen).toContain("Baking edition"); expect(seen).toContain("a chat in #galley");
    expect(seen).not.toMatch(/Bogusbea|\[\[|undefined/); // asked never to be named, on whichever ocean
    const page = await o.admin();
    const box = /<h3>Drafts[\s\S]*?<h3 id="bugle-new">/.exec(page)![0]; expect(box).toContain("Drafts (1)"); expect(box).not.toContain("Print it again"); expect(box.match(/name="show"/g)).toHaveLength(4);
    await o.admin({ action: "bugle-again", id: row().code }); expect(JSON.parse(row().issue).head).toContain("bakes");
    await o.admin({ action: "bugle-publish", id: row().code });
    await o.open(`${at}/names`, { name: "pretendpolly" });
    expect((await o.open(at)).text).not.toContain("Pretendpolly");
    await o.admin([["action", "bugle-sections"], ["id", row().code], ["sections", "1"], ["show", "story"], ["show", "world"]]);
    const cut = (await o.open(at)).text;
    expect(cut).toContain("News from everywhere"); expect(cut).toContain("oven lost"); expect(cut).not.toContain("Notices from the galley");
  });
  it("is only for the admin, and says why it can't print something", async () => {
    const o = setup(), none = () => expect(o.raw.prepare("SELECT COUNT(*) AS n FROM bugles").get()).toEqual({ n: 0 });
    await o.admin({ action: "bugle-special", paper: JSON.stringify(paper()) }, "100000000000000002"); none();
    const said = await o.say({ action: "bugle-special", paper: "hello", back: "/admin#bugle" }); none();
    expect(said.where).toMatch(/^\/admin\?done=.*#bugle$/); expect(said.text).toMatch(/Nothing printed\. That isn(&#39;|')t a paper from the chat page/);
    expect(cleanSpecial(paper({ names: ["Noshow39"] }))).toContain("isn't a pirate's name");
    expect(cleanSpecial(paper({ story: ["Go to https://example.com", "now"] }))).toContain("web address"); expect(cleanSpecial(paper({ sub: "see example.com" }))).toContain("web address");
    expect(cleanSpecial(paper({ head: "" }))).toContain("head"); expect(cleanSpecial(paper({ story: ["one"] }))).toContain("two parts");
    for (const bad of [null, [], 3, {}, { bugle: 1, story: 4, nums: {}, names: "x" }]) expect(typeof cleanSpecial(bad)).toBe("string");
  });
  it("finds quotes that nobody said", () => {
    const s = cleanSpecial(paper()) as Special;
    expect(madeUp(s, chat)).toEqual([]);
    expect(madeUp({ ...s, sub: 'She said "never trust a crab"', head: "“never trust a cra” and “I love crabs”" }, chat)).toEqual(["never trust a cra", "I love crabs"]);
  });
  it("marks whole names only, cuts long texts, and prints the same paper twice", () => {
    const s = cleanSpecial(paper({ head: "x".repeat(500), storyhead: "Bogusbeard [[Pretendpolly]] {x}" })) as Special, o = pressSpecial(s, "2026-12-30");
    expect(s.head).toHaveLength(90); expect(o.storyhead).toBe("Bogusbeard [[Pretendpolly]] x"); expect(o.story[1]).toMatch(/^\[\[Bogusbea\]\]'s/); expect(o.story[2]).toContain("[[Bogus]] ran");
    expect(pressSpecial(s, "2026-12-30")).toEqual(o); expect(new Set(o.edition!.ads.map(([h]) => h)).size).toBe(3); expect(o.ex[1].icon).toBe("star");
    expect(issuePage(pressSpecial(cleanSpecial(paper({ file: null, list: [], world: [], notices: [] })) as Special, "2026-12-30"), "abc234", new Set(), null)).not.toMatch(/Barney Files|Off the chart|News from everywhere|Notices from/);
  });
  it("has only pictures and icons that exist", () => {
    for (const f of [...Object.keys(PICTURES).flatMap((p) => [`${p}.svg`, `${p}.png`]), ...ICONS.map((i) => `i-${i}.svg`)]) expect(readFileSync(new URL(`../help-site/bugle/${f}`, import.meta.url)).length).toBeGreaterThan(500);
  });
});
