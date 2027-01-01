// 1.8: The Barnacle Bugle: what the app may send, the same run twice, names taken off, deleting, and thousands of issues
// from made-up runs. Every pirate here is made up.
import Database from "better-sqlite3";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JOKES } from "../src/bugle-jokes";
import { named, press, seeded, type AtlantisFacts, type ExpeditionKind, type Facts, type KrakenFacts, type PillageFacts } from "../src/bugle-press";
import { CARD_BYTES, discordCard, issuePage } from "../src/bugle-view";
import { BUGLE_DAYS } from "../src/bugle-shared";
import { cleanFacts, words } from "../src/bugle-facts";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { cleanup } from "../src/retention";
import { signSession, type Session } from "../src/session";

const SECRET = "session-secret", ADMIN = "100000000000000009", ann = { id: "100000000000000002", name: "Annondiscord" }, bob = { id: "100000000000000003", name: "Bob" };
const now = () => Math.floor(Date.now() / 1000), today = () => new Date().toISOString().slice(0, 10);

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async () => new Response("nope", { status: 404 }) } };
  const token = (p: typeof ann, kind: Session["kind"]) => signSession({ uid: p.id, name: p.name, exp: now() + 3600, checked: now(), kind }, SECRET);
  const api = async (who: typeof ann | null, body: unknown, path = "") => {
    const res = await worker.fetch(new Request(`https://lists.barnacle.here/api/bugle${path}`, { method: "POST", headers: who ? { Authorization: `Bearer ${await token(who, "app")}` } : {}, body: JSON.stringify(body) }), env as never);
    return { status: res.status, data: (await res.json()) as any };
  };
  const open = async (path: string, form?: Record<string, string>) => {
    const res = await worker.fetch(new Request(`https://barnacle.here${path}`, form ? { method: "POST", body: new URLSearchParams(form) } : {}), env as never);
    return { status: res.status, text: await res.text(), headers: res.headers };
  };
  return { raw, db, env, api, open, token };
}
const send = (more: object = {}): object => ({
  kind: "pillage", ocean: "Emerald", captain: "Captainpretend", ship: "Soggy Biscuit", day: today(), hour: 21, minutes: 112, crew: ["Captainpretend", "Pretendpolly", "Bogusbea", "Inventedivan"], stayed: ["Captainpretend", "Pretendpolly"], fresh: ["Bogusbea"],
  battles: [{ name: "Grim Haddock", type: "War Brig", win: true, poe: 1240, greedies: { Pretendpolly: 6, Bogusbea: 2 } }, { name: "Smug Trout", type: "Sloop", win: false, poe: null, greedies: {} }], ex: [], ...more,
});
beforeEach(() => { vi.stubGlobal("fetch", async () => new Response("", { status: 503 })); }); // the game's blockade list (bugle-blockades.test.ts)
afterEach(() => vi.unstubAllGlobals());

describe("printing an issue", () => {
  it("needs a sign-in and a real run", async () => {
    const o = setup();
    expect((await o.api(null, { run: "run-1", facts: send() })).status).toBe(401);
    for (const facts of [null, {}, send({ ocean: "Atlantis" }), send({ captain: "Not A Name" }), send({ battles: [] }), send({ day: "2020-01-01" }), send({ kind: "party" })]) expect((await o.api(ann, { run: "run-1", facts })).status).toBe(400);
    expect((await o.api(ann, { run: "<b>", facts: send() })).status).toBe(400);
  });
  it("gives the same issue for the same run, and shows it to everybody without the Discord name", async () => {
    const o = setup(), a = await o.api(ann, { run: "run-1", facts: send() }), again = await o.api(ann, { run: "run-1", facts: send() });
    expect(a.data.code).toMatch(/^[a-z2-9]{6}$/);
    expect(again.data).toEqual(a.data);
    expect((await o.api(bob, { run: "run-1", facts: send() })).data.code).not.toBe(a.data.code);
    const page = await o.open(`/bugle/${a.data.code}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain("Barnacle Bugle"); expect(page.text).toContain("Get Barnacle free");
    expect(page.text).not.toContain("Annondiscord"); expect(page.text).not.toContain(ann.id);
    expect(page.text).not.toMatch(/<script(?! type="application\/json" id="discord:component-embed">)| style="|\{\w+\}|\[\[|undefined|NaN/);
    expect(page.headers.get("X-Robots-Tag")).toBe("noindex");
    expect((await o.open("/bugle/zzzzzz")).status).toBe(404);
  });
  it("keeps the jokes of an Atlantis issue when its chests are counted", async () => {
    const o = setup(), run = { kind: "atlantis", place: "the Sunken Oracle", segments: 5, citadels: 1, battles: undefined }, first = await o.api(ann, { run: "hunt-1", facts: send(run) });
    const second = await o.api(ann, { run: "hunt-1", facts: send({ ...run, boxes: { sunken: 412, ancient: 90, ante: 31 } }) });
    expect(second.data).toEqual(first.data);
    if (!(await o.open(`/bugle/${first.data.code}`)).text.includes("Legendary issue")) expect((await o.open(`/bugle/${first.data.code}`)).text).toMatch(/<dd>533<\/dd>/);
  });
  it("stops at 40 a day", async () => {
    const o = setup();
    for (let i = 0; i < 40; i++) expect((await o.api(ann, { run: `run-${i}`, facts: send() })).status).toBe(200);
    expect((await o.api(ann, { run: "run-40", facts: send() })).status).toBe(429);
  });
});

describe("names", () => {
  it("anyone can take a name off an issue", async () => {
    const o = setup(), { code } = (await o.api(ann, { run: "run-1", facts: send() })).data;
    o.raw.prepare("UPDATE bugles SET issue = ? WHERE code = ?").run(JSON.stringify(press(cleanFacts(send(), new Set(), now())!, 5, [], "plain").issue), code);
    expect((await o.open(`/bugle/${code}`)).text).toContain("Pretendpolly");
    expect((await o.open(`/bugle/${code}/names`, { name: "Nobodyhere" })).text).toContain("in this issue.</b>");
    expect((await o.open(`/bugle/${code}/names`, { name: "pretendpolly" })).text).toContain("is off this issue");
    expect((await o.open(`/bugle/${code}`)).text).not.toContain("Pretendpolly");
    expect((await o.api(ann, { run: "run-1", facts: send() })).data.headline).not.toContain("Pretendpolly");
  });
  it("a pirate who never wants to be named isn't, and later issues know it too", async () => {
    const o = setup(), before = (await o.api(ann, { run: "run-0", facts: send() })).data.code;
    o.raw.prepare("INSERT INTO pirate_page_unnamed VALUES ('emerald/pretendpolly', 1)").run();
    for (let i = 1; i < 30; i++) await o.api(ann, { run: `run-${i}`, facts: send() });
    expect(JSON.stringify(o.raw.prepare("SELECT issue FROM bugles WHERE run != 'run-0'").all())).not.toContain("Pretendpolly");
    expect((await o.open(`/bugle/${before}`)).text).not.toContain("Pretendpolly");
  });
  it("a ship's name can't be a web address", () => {
    expect(words("Soggy Biscuit")).toBe("Soggy Biscuit"); expect(words("Neptune's Net-Loss & Co")).toBeTruthy();
    for (const bad of ["www.evil.example", "evil.example/x", "<b>Hi</b>", "[[Ann]]", "{top}", "a".repeat(41)]) expect(words(bad)).toBeNull();
  });
});

describe("gone", () => {
  it("the captain deletes only their own, and issues go after 30 days", async () => {
    const o = setup(), { code } = (await o.api(ann, { run: "run-1", facts: send() })).data;
    expect((await o.api(bob, { code }, "/delete")).data.deleted).toBe(false);
    expect((await o.api(ann, { code }, "/delete")).data.deleted).toBe(true);
    expect((await o.open(`/bugle/${code}`)).status).toBe(404);
    const old = (await o.api(ann, { run: "run-2", facts: send() })).data.code;
    o.raw.prepare("UPDATE bugles SET created_at = ?").run(now() - BUGLE_DAYS * 86_400 - 5);
    expect((await o.open(`/bugle/${old}`)).status).toBe(404);
    await cleanup(o.db, now());
    expect(o.raw.prepare("SELECT COUNT(*) AS n FROM bugles").get()).toEqual({ n: 0 });
  });
  it("the admin can delete one, and a banned account's issues don't show", async () => {
    const o = setup(), { code } = (await o.api(ann, { run: "run-1", facts: send() })).data, two = (await o.api(ann, { run: "run-2", facts: send() })).data.code;
    const Cookie = `ivt_session=${await o.token({ id: ADMIN, name: "Admin" }, "admin")}`;
    const page = await (await worker.fetch(new Request("https://lists.barnacle.here/admin", { headers: { Cookie } }), o.env as never)).text();
    expect(page).toContain(`/bugle/${code}`);
    const act = (more: object) => worker.fetch(new Request("https://lists.barnacle.here/admin/do", { method: "POST", headers: { Cookie }, body: new URLSearchParams({ t: page.match(/name="t" value="(\w+)"/)![1], action: "bugle-delete", id: code, ...more }) }), o.env as never);
    expect(await (await act({})).text()).toContain("Yes, delete it");
    await act({ sure: "1" });
    expect((await o.open(`/bugle/${code}`)).status).toBe(404); expect((await o.open(`/bugle/${two}`)).status).toBe(200);
    o.raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, 1)").run(ann.id);
    expect((await o.open(`/bugle/${two}`)).status).toBe(404);
  });
});

// ---------- Thousands of made-up runs ----------
const CREW = ["Imaginarybart", "Madeupmargaret", "Fictionalfinn", "Pretendpolly", "Notrealnora", "Placeholderpete", "Bogusbea", "Makebelievemo", "Exampleesther", "Barneyfan"];
function made(seed: number, kind: Facts["kind"]): Facts {
  const R = seeded(seed), r = (a: number, b: number) => a + Math.floor(R() * (b - a + 1)), some = CREW.slice(0, r(0, 10)), captain = "Captainpretend", crew = [captain, ...some, ...(R() < 0.1 ? [""] : [])];
  const base = { ocean: "Emerald", captain, ship: R() < 0.1 ? null : "Soggy Biscuit", day: ["2026-12-29", "2027-01-01", "2027-02-14", "2026-11-13"][r(0, 3)], hour: r(0, 23), minutes: R() < 0.1 ? null : r(5, 300), crew, stayed: some.slice(0, 5), fresh: some.slice(3, 5), regular: some[0] && R() < 0.1 ? { name: some[0], trips: 50 } : null, sunk: R() < 0.05 };
  const share = (n: number) => { const by: Record<string, number> = {}; for (let i = 0; i < n; i++) { const who = crew[r(0, crew.length - 1)]; by[who] = (by[who] ?? 0) + 1; } return by; };
  if (kind === "kraken") return { ...base, kind, entries: Array.from({ length: r(1, 6) }, () => ({ ink: r(0, 14), eggs: r(0, 3), pods: r(0, 1), other: r(0, 1), bombs: R() < 0.5 ? r(0, 14) : 0 })), by: share(r(0, 40)), lost: R() < 0.3 } satisfies KrakenFacts;
  if (kind === "atlantis") return { ...base, kind, place: R() < 0.2 ? null : "the Sunken Oracle of the Far Sea", segments: r(0, 9), citadels: r(0, 3), boxes: R() < 0.5 ? null : { sunken: r(0, 900), ancient: r(0, 200), ante: r(0, 90) } } satisfies AtlantisFacts;
  const known = R() < 0.9, luck = R();
  return { ...base, kind: "pillage", rumOut: R() < 0.05, battles: Array.from({ length: r(1, 14) }, (_, i) => { const win = R() < luck * 1.3; return { name: `${["Grim", "Salty", "Smug"][i % 3]} ${["Haddock", "Trout", "Turbot", "Eel"][r(0, 3)]}`, type: R() < 0.1 ? null : "war brig", win, poe: win && known ? r(100, 4000) : null, greedies: win ? share(r(0, 6)) : {} }; }),
    ex: R() < 0.4 ? [{ kind: Object.keys(JOKES.exp)[r(0, 8)] as ExpeditionKind, king: R() < 0.5 ? "Admiral Finius" : null, won: R() < 0.6, after: r(0, 14) }] : [] } satisfies PillageFacts;
}
describe("thousands of issues", () => {
  it.each(["pillage", "kraken", "atlantis"] as const)("%s: every one is complete", (kind) => {
    let rare = 0, legend = 0;
    const N = 3000;
    for (let i = 0; i < N; i++) {
      const facts = made(i * 7919, kind), { issue: o, keys } = press(facts, i * 104_729), page = issuePage(o, "abc234", new Set(), null), all = `${page} ${JSON.stringify(o)}`;
      if (o.stop?.rare) rare++;
      if (o.legend) legend++;
      const bad = /\{\w+\}|undefined|NaN|null of|\[object|<(?:h2|h3|p|li|dd|b|small)>\s*<\//.exec(all.replace(/"\w+":null/g, "").replace(/<p><\/p>/g, "")) ?? (page.includes("[[") ? ["[["] : null);
      if (bad || !o.head || !o.story.length || !o.tag || !o.price || !o.quote || !o.closing || !o.caption || !keys.length || named(o.head, new Set()).length > 100 || o.notices.some(([a, b]) => !a || !b)) throw new Error(`${kind} ${i}: ${bad?.[0]} ${JSON.stringify(o)}`);
      if (new Set(o.wanted.map((w) => w[1])).size !== o.wanted.length) throw new Error(`two posters for one pirate: ${i}`);
      if (facts.crew.includes("") && page.includes("<b></b>")) throw new Error(`an empty name: ${i}`);
    }
    expect(rare / N).toBeGreaterThan(0.08); expect(rare / N).toBeLessThan(0.12); expect(legend).toBeGreaterThan(3); expect(legend).toBeLessThan(35);
  });
  it("one captain rarely reads the same joke in ten issues", () => {
    let seen = 0, all = 0;
    for (let c = 0; c < 40; c++) {
      let recent: string[] = [];
      for (let i = 0; i < 10; i++) { const { keys } = press(made(c * 1000 + i, "pillage"), c * 77 + i, recent); all += keys.length; seen += keys.filter((k) => recent.includes(k)).length; recent = [...recent, ...keys]; }
    }
    expect(seen / all).toBeLessThan(0.15);
  });
  it("has a card for Discord that keeps to Discord's rules, whatever the run", () => {
    const allowed: Record<number, string[]> = { 1: ["type", "components"], 2: ["type", "style", "label", "url"], 9: ["type", "components", "accessory"], 10: ["type", "content"], 11: ["type", "media"], 12: ["type", "items"], 14: ["type"], 17: ["type", "accent_color", "components"] };
    const check = (c: any) => { expect(Object.keys(c).filter((k) => !allowed[c.type]?.includes(k)), JSON.stringify(c)).toEqual([]); if (c.type === 10) expect(c.content.trim()).not.toBe(""); (c.components ?? []).forEach(check); if (c.accessory) check(c.accessory); };
    for (let i = 0; i < 900; i++) {
      const { issue } = press(made(i * 7919, (["pillage", "kraken", "atlantis"] as const)[i % 3]), i * 104_729, [], i % 9 ? "real" : "legend"), text = discordCard(issue, "https://barnacle.here/bugle/abc234", new Set())!, { component, ...rest } = JSON.parse(text);
      expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(CARD_BYTES);
      expect(rest).toEqual({}); expect(component.type).toBe(17); check(component);
      expect(component.components.at(-1).components.map((b: any) => b.url)).toEqual(["https://barnacle.here/bugle/abc234", "https://barnacle.here/download"]);
      expect(text).not.toContain("[[");
    }
  });
  it("lets nothing in a headline format, mention or break out of Discord's card, and leaves out one that's too long", () => {
    const { issue } = press(made(1, "pillage"), 1, [], "plain"), card = (head: string) => discordCard({ ...issue, head }, "https://barnacle.here/bugle/abc234", new Set(["pretendpolly"]));
    const text = card("[[Pretendpolly]] </script> @everyone [free](https://x.y) **bold** <@1>")!, head = JSON.parse(text).component.components[0].components[1].content;
    expect(text).not.toContain("<");
    expect(head).toBe("## A shy pirate \\</script\\> \\@everyone \\[free\\]\\(https\\://x.y\\) \\*\\*bold\\*\\* \\<\\@1\\>");
    expect(card("é".repeat(1500))).toBeNull();
  });
  it("puts the card on the page of an issue, without a name that was taken off, and on no other page", async () => {
    const o = setup(), { data } = await o.api(ann, { run: "run-card", facts: send() }), at = `/bugle/${data.code}`;
    const cardOf = (html: string) => /<head>.*<script type="application\/json" id="discord:component-embed">(.*?)<\/script><\/head>/s.exec(html)?.[1];
    const first = JSON.parse(cardOf((await o.open(at)).text)!);
    expect(JSON.stringify(first)).toContain(`https://barnacle.here${at}`);
    expect(JSON.stringify(first)).toContain("**1 of 2** battles won");
    o.raw.prepare("UPDATE bugles SET issue = json_set(issue, '$.head', '[[Pretendpolly]] did it') WHERE code = ?").run(data.code);
    expect(cardOf((await o.open(at)).text)).toContain("Pretendpolly did it");
    await o.open(`${at}/names`, { name: "Pretendpolly" });
    expect(cardOf((await o.open(at)).text)).toContain("A shy pirate did it");
    for (const p of [`${at}/names`, "/bugle/zzzzzz"]) expect((await o.open(p)).text).not.toContain("discord:component-embed");
  });
  it("has a picture and a preview for every front page", () => {
    const need = ["battle", "bad", "sunk", "kraken", "atlantis", ...Object.keys(JOKES.exp), ...JOKES.legend.map(([k]) => `l-${k}`)];
    for (const id of need) for (const f of [`${id}.svg`, `${id}.png`]) expect(existsSync(new URL(`../help-site/bugle/${f}`, import.meta.url)), f).toBe(true);
    for (const e of Object.values(JOKES.exp)) expect(existsSync(new URL(`../help-site/bugle/i-${e.icon}.svg`, import.meta.url)), e.icon).toBe(true);
  });
  it("prints nothing about shoppes yet: job ads come with 2.0", () => expect("job" in JOKES).toBe(false));
});
