// The ways to get the Bugle's published papers: the archive, the feeds, the bot's post, and DMs and phones of whoever asked.
import { afterEach, describe, expect, it, vi } from "vitest";
import { EACH_RUN, handleBugleButton, sendPapers, WAIT } from "../src/bugle-news";
import { cleanup } from "../src/retention";
import { ADMIN, now, setup } from "./bugle-admin";

const MATE = "100000000000000001", DAY = 86_400, GUILD = "200000000000000001", NEWS = "300000000000000001", CHAT = "300000000000000002", POST = "400000000000000001";
afterEach(() => vi.unstubAllGlobals());

/** The site with papers in it, and a stand-in for Discord and the phones' makers that writes down every call. */
function start() {
  const s = setup(), calls: { method: string; url: string; body: any }[] = [], refuse: Record<string, number> = {};
  Object.assign(s.env, { BARNACLE_GUILD_ID: GUILD, DISCORD_BOT_TOKEN: "bot" });
  vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: unknown }) => {
    calls.push({ method: init.method, url: String(url).replace("https://discord.com/api/v10", ""), body: typeof init.body === "string" ? JSON.parse(init.body) : null });
    const no = Object.entries(refuse).find(([part]) => String(url).includes(part));
    if (no) return Response.json({}, { status: no[1] });
    if (String(url).endsWith("/channels") && init.method === "GET") return Response.json([{ id: CHAT, name: "chat", type: 0 }, { id: NEWS, name: "bugle", type: 5 }, { id: "300000000000000003", name: "voice", type: 2 }]);
    if (String(url).endsWith("/users/@me/channels")) return Response.json({ id: `9${JSON.parse(init.body as string).recipient_id.slice(1)}` });
    return init.method === "DELETE" ? new Response(null, { status: 204 }) : Response.json({ id: POST });
  });
  const add = (code: string, ocean: string, head: string, ago: number, more: { draft?: string; special?: boolean } = {}, run = `edition:${code}`) =>
    s.raw.prepare("INSERT INTO bugles (code, owner, run, issue, keys, created_at) VALUES (?, ?, ?, ?, '[]', ?)").run(code, ADMIN, run, JSON.stringify({ ocean, head, sub: "A & B <again>", date: "Friday, January 1", scene: "battle", captain: "[[Saltbeard]]", title: "The Barnacle Bugle", ...(run.startsWith("edition:") ? { edition: more } : {}) }), now() - ago);
  const press = (what: string, values?: string[], uid = MATE) => handleBugleButton({ type: 3, member: { user: { id: uid, username: "x" } }, data: { custom_id: what, values } }, s.env as never);
  const readers = () => s.raw.prepare("SELECT id, kind, ocean FROM bugle_readers ORDER BY id").all() as { id: string; kind: string; ocean: string }[];
  const ask = (id: string, ocean = "", ago = 3600) => s.raw.prepare("INSERT INTO bugle_readers (id, kind, channel, ocean, told_at, asked_at) VALUES (?, 'dm', ?, ?, ?, 1)").run(id, `9${id.slice(1)}`, ocean, now() - ago);
  return { ...s, calls, refuse, add, press, readers, ask, send: () => sendPapers(s.env as never, now()) };
}
const fill = (s: ReturnType<typeof start>) => {
  s.add("aaaaa2", "Emerald", "Lime is up", 3 * DAY);
  s.add("aaaaa3", "Cerulean", "Hemp [[Saltbeard]] is down", 2 * DAY);
  s.add("aaaaa4", "Docktarting", "A chat", DAY, { special: true });
  s.add("aaaaa5", "Emerald", "Secret draft", 60, { draft: "0123456789abcdef" });
  s.add("aaaaa6", "Emerald", "A crew's own trip", 60, {}, "pillage-1");
};

describe("all the papers", () => {
  it("shows what's published, newest first, and never a draft or a crew's own paper", async () => {
    const s = start(); fill(s);
    const all = await s.open("/bugle/papers");
    expect(all.status).toBe(200);
    expect([...all.text.matchAll(/href="\/bugle\/(aaaaa\d)"/g)].map((m) => m[1])).toEqual(["aaaaa4", "aaaaa3", "aaaaa2"]);
    expect(all.text).toContain("Hemp a pirate is down"); // search engines may list this page
    expect(all.text).not.toContain("noindex"); expect((await s.open("/bugle/feed.xml")).text).toContain("Hemp Saltbeard is down");
  });
  it("has each ocean's own, with the special editions", async () => {
    const s = start(); fill(s);
    const { text } = await s.open("/bugle/papers/emerald");
    expect(text).toContain("Lime is up"); expect(text).toContain("A chat"); expect(text).not.toContain("Hemp");
    expect((await s.open("/bugle/papers/obsidian")).text).toContain("A chat");
    expect((await s.open("/bugle/papers/atlantis")).status).toBe(404);
  });
  it("turns the page when there are many, and says so when there's none", async () => {
    const s = start();
    expect((await s.open("/bugle/papers")).text).toContain("No paper yet");
    for (let i = 0; i < 35; i++) s.add(`bbbb${String(i + 10)}`, "Emerald", `Paper ${i}`, DAY + i * 100);
    const first = (await s.open("/bugle/papers")).text, more = /href="(\/bugle\/papers\?before=\d+)"/.exec(first)![1];
    expect(first.match(/<li[ >]/g)).toHaveLength(30);
    const older = (await s.open(more)).text;
    expect(older.match(/<li[ >]/g)).toHaveLength(5); expect(older).not.toContain("Older papers<");
  });
  it("leaves off a name that was taken off", async () => {
    const s = start(); fill(s);
    await s.open("/bugle/aaaaa3/names", { name: "Saltbeard" });
    for (const at of ["/bugle/papers", "/bugle/feed.xml"]) expect((await s.open(at)).text).not.toContain("Saltbeard");
  });
});

describe("the feeds", () => {
  it("have the published papers, in words that can't break them", async () => {
    const s = start(); fill(s);
    const { text } = await s.open("/bugle/feed.xml");
    expect([...text.matchAll(/<guid isPermaLink="true">https:\/\/barnacle\.here\/bugle\/(\w+)</g)].map((m) => m[1])).toEqual(["aaaaa4", "aaaaa3", "aaaaa2"]);
    expect(text).toContain("A &amp; B &lt;again&gt;");
    expect(text).not.toContain("Secret draft"); expect(text).not.toContain("own trip");
    const emerald = (await s.open("/bugle/emerald.xml")).text;
    expect(emerald).toContain("Lime is up"); expect(emerald).not.toContain("Hemp");
  });
});

describe("how long papers stay", () => {
  it("is a year for a published edition, and 30 days for the rest", async () => {
    const s = start();
    s.add("ccccc2", "Emerald", "Last autumn", 100 * DAY); s.add("ccccc3", "Emerald", "Last year", 366 * DAY);
    s.add("ccccc4", "Emerald", "Old draft", 31 * DAY, { draft: "x" }); s.add("ccccc5", "Emerald", "Old trip", 31 * DAY, {}, "pillage-2"); s.add("ccccc6", "Emerald", "New trip", 29 * DAY, {}, "pillage-3");
    expect((await s.open("/bugle/papers")).text).not.toContain("Last year");
    expect((await s.open("/bugle/ccccc5")).status).toBe(404);
    await cleanup(s.env.DB, now());
    expect((s.raw.prepare("SELECT code FROM bugles ORDER BY code").all() as { code: string }[]).map((r) => r.code)).toEqual(["ccccc2", "ccccc6"]);
  });
});

describe("the bot's post", () => {
  it("goes out when a paper is published, to the servers that follow too, and is deleted with the paper", async () => {
    const s = start(); fill(s);
    expect(/<h3>Who gets it[\s\S]*?<h3>/.exec(await s.admin(undefined, undefined, "?channels=1"))?.[0]).toContain("#bugle (announcements)");
    expect((await s.say({ action: "bugle-channel", channel: NEWS })).text).toContain("posted in <b>#bugle</b>");
    expect((await s.open("/bugle/get")).text).toContain("open <b>#bugle</b>");
    s.calls.length = 0;
    expect((await s.say({ action: "bugle-publish", id: "aaaaa5" })).text).toContain("in every server that follows it");
    expect(s.calls.map((c) => `${c.method} ${c.url}`)).toEqual([`POST /channels/${NEWS}/messages`, `POST /channels/${NEWS}/messages/${POST}/crosspost`]);
    expect(s.calls[0].body.embeds[0]).toMatchObject({ title: "Secret draft", url: "https://barnacle.here/bugle/aaaaa5" });
    expect(s.calls[0].body.allowed_mentions).toEqual({ parse: [] });
    await s.say({ action: "bugle-post", id: "aaaaa5" });
    expect(s.calls).toHaveLength(2); // never twice
    await s.say({ action: "bugle-delete", id: "aaaaa5", sure: "1" });
    expect(s.calls[2]).toMatchObject({ method: "DELETE", url: `/channels/${NEWS}/messages/${POST}` });
  });
  it("says what's wrong when Discord refuses, and the paper is out anyway", async () => {
    const s = start(); fill(s);
    await s.say({ action: "bugle-channel", channel: NEWS });
    s.refuse["/messages"] = 403;
    const { text } = await s.say({ action: "bugle-publish", id: "aaaaa5" });
    expect(text).toContain("View Channel and Send Messages"); expect(text).toContain("Post it in Discord");
    expect((await s.open("/bugle/papers")).text).toContain("Secret draft");
  });
  it("posts nothing while no channel is picked, and only takes the server's own channels", async () => {
    const s = start(); fill(s);
    await s.say({ action: "bugle-channel", channel: "300000000000000009" });
    await s.say({ action: "bugle-publish", id: "aaaaa5" });
    expect((await s.open("/bugle/get")).text).not.toContain("Follow</b>");
    expect(s.calls.every((c) => c.method === "GET")).toBe(true);
  });
});

describe("a DM with each new paper", () => {
  it("starts with the button, after one DM that shows they arrive, and stops with one", async () => {
    const s = start();
    expect((await s.press("bugle-start")).data!.content).toContain("Aye aye");
    expect(s.calls.map((c) => c.url)).toEqual(["/users/@me/channels", `/channels/9${MATE.slice(1)}/messages`]);
    await s.press("bugle-ocean", ["Emerald"]);
    expect(s.readers()).toEqual([{ id: MATE, kind: "dm", ocean: "Emerald" }]);
    await s.press("bugle-stop");
    expect(s.readers()).toEqual([]);
  });
  it("keeps nobody whose DMs are closed, and nobody who's banned", async () => {
    const s = start();
    s.refuse["/messages"] = 403;
    expect((await s.press("bugle-start")).data!.content).toContain("Privacy Settings");
    s.raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, 1)").run(MATE);
    await s.press("bugle-start");
    expect(s.readers()).toEqual([]);
  });
  it("brings a paper once, only after ten minutes, and only from the ocean they picked", async () => {
    const s = start();
    s.ask(MATE, "Emerald"); s.ask("100000000000000002", "Cerulean"); s.ask("100000000000000003");
    s.add("ddddd2", "Emerald", "Too new", WAIT - 60);
    expect(await s.send()).toBe(0);
    s.add("ddddd3", "Emerald", "Ready", WAIT + 60);
    expect(await s.send()).toBe(2);
    expect(s.calls.every((c) => c.body.embeds[0].title === "Ready" && c.body.components[0].components[1].custom_id === "bugle-stop")).toBe(true);
    expect(await s.send()).toBe(0);
  });
  it("never brings a paper from before they asked, nor an old one, and brings two one after the other", async () => {
    const s = start();
    s.ask(MATE, "", 1000); s.add("ddddd2", "Emerald", "Before", 2000);
    expect(await s.send()).toBe(0);
    s.ask("100000000000000002", "", 9 * DAY); s.add("ddddd3", "Emerald", "Old", 3 * DAY); s.add("ddddd4", "Cerulean", "Second", 900);
    await s.send(); await s.send(); await s.send();
    expect(s.calls.filter((c) => c.url.includes("900000000000000002") || c.url.includes("00000002/")).map((c) => c.body.embeds[0].title)).toEqual(["Before", "Second"]);
  });
  it("sends a few at a time, forgets who can't be reached, and waits when Discord asks", async () => {
    const s = start();
    for (let i = 0; i < EACH_RUN + 3; i++) s.ask(`1000000000000001${String(i).padStart(2, "0")}`);
    s.add("ddddd2", "Emerald", "News", WAIT + 60);
    expect(await s.send()).toBe(EACH_RUN); expect(await s.send()).toBe(3);
    s.add("ddddd3", "Emerald", "More", WAIT + 30);
    s.refuse["/messages"] = 429;
    expect(await s.send()).toBe(0); expect(s.readers()).toHaveLength(EACH_RUN + 3);
    delete s.refuse["/messages"]; s.refuse["900000000000000100"] = 403; s.refuse["000000000000100/"] = 403;
    await s.send();
    expect(s.readers()).toHaveLength(EACH_RUN + 2);
  });
});

describe("a phone", () => {
  const b64 = (n: number) => Buffer.from(n === 65 ? [4, ...Array(64).fill(1)] : Array(n).fill(1)).toString("base64url");
  const call = async (s: ReturnType<typeof start>, body: object, origin = "https://barnacle.here") => {
    const res = await s.worker.fetch(new Request("https://barnacle.here/bugle/phone", { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) }), s.env as never);
    return { status: res.status, data: (await res.json()) as any };
  };
  it("gets it without a sign-in, picks an ocean and stops, and only real browsers' addresses are taken", async () => {
    const s = start(), endpoint = "https://fcm.googleapis.com/fcm/send/abc";
    const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const p256dh = Buffer.from((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer).toString("base64url"), me = { endpoint, p256dh, auth: b64(16) };
    expect((await call(s, { what: "start", ...me }, "https://elsewhere.example")).status).toBe(404);
    expect((await call(s, { what: "start", ...me, endpoint: "https://elsewhere.example/x" })).status).toBe(400);
    expect((await call(s, { what: "start", ...me, ocean: "Emerald" })).data).toEqual({ on: true, ocean: "Emerald" });
    expect((await call(s, { what: "look", endpoint })).data).toEqual({ on: true, ocean: "Emerald" });
    s.raw.prepare("UPDATE bugle_readers SET told_at = 1").run();
    s.add("eeeee2", "Emerald", "News", WAIT + 60);
    expect(await s.send()).toBe(1);
    s.add("eeeee3", "Emerald", "More", WAIT + 30); s.refuse["fcm.googleapis.com"] = 410;
    await s.send();
    expect(s.readers()).toEqual([]);
  });
});
