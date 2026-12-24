// 2.0: phone notifications: the encryption against the RFC's own example, what's kept, the code, the day's notification and
// the market. All made up.
import Database from "better-sqlite3";
import { createECDH, createHmac, createDecipheriv, webcrypto } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { lookAtMarket, phoneTimer, sendDue } from "../src/phone";
import { cleanData, dayNews, marketNews, nextAt, offersOn, there, type PhoneData } from "../src/phone-news";
import { encrypt, isPushAddress } from "../src/push";
import { cleanup } from "../src/retention";
import { signSession } from "../src/session";

const SECRET = "session-secret", ADMIN = "100000000000000009", ann = { id: "100000000000000002", name: "Ann" }, bob = { id: "100000000000000003", name: "Bob" };
const now = () => Math.floor(Date.now() / 1000), at = (iso: string) => Date.parse(iso) / 1000;
const data = (more: Partial<PhoneData> = {}): PhoneData => ({ rent: [], staff: [], watch: [], sold: false, cheaper: false, ...more });

/** A phone that can read what it's sent, like a browser does (RFC 8291). */
function aPhone(id: string) {
  const ecdh = createECDH("prime256v1"), pub = ecdh.generateKeys(), auth = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16)));
  const hkdf = (ikm: Buffer, salt: Buffer, info: Buffer, n: number) => createHmac("sha256", createHmac("sha256", salt).update(ikm).digest()).update(Buffer.concat([info, Buffer.from([1])])).digest().subarray(0, n);
  return {
    sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh: pub.toString("base64url"), auth: auth.toString("base64url") },
    open(body: Uint8Array) {
      const b = Buffer.from(body), salt = b.subarray(0, 16), key = b.subarray(21, 86), text = b.subarray(86);
      const ikm = hkdf(ecdh.computeSecret(key), auth, Buffer.concat([Buffer.from("WebPush: info\0"), pub, key]), 32);
      const d = createDecipheriv("aes-128-gcm", hkdf(ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16), hkdf(ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
      d.setAuthTag(text.subarray(-16));
      const out = Buffer.concat([d.update(text.subarray(0, -16)), d.final()]);
      expect(out.at(-1)).toBe(2);
      return JSON.parse(out.subarray(0, -1).toString("utf8")) as { title: string; body: string; tag: string };
    },
  };
}

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values), first: async () => (raw.prepare(sql).get(...params) as never) ?? null, all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const pushed: { to: string; body: Uint8Array; headers: Record<string, string> }[] = [], net = { status: 201, list: "" as string | null, reads: 0 };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url).includes("puzzlepirates.com")) { net.reads++; return net.list === null ? new Response("no", { status: 503 }) : new Response(net.list); }
    pushed.push({ to: String(url), body: init!.body as Uint8Array, headers: init!.headers as Record<string, string> });
    return new Response(null, { status: net.status });
  });
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) } } as never;
  const api = async (who: typeof ann | null, path: string, body?: unknown) => {
    const token = who && await signSession({ uid: who.id, name: who.name, exp: now() + 3600, checked: now(), kind: "app" }, SECRET);
    const res = await worker.fetch(new Request(`https://lists.barnacle.here/api/phone${path}`, { method: body === undefined ? "GET" : "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    return { status: res.status, data: (await res.json()) as any };
  };
  const phone = async (what: string, body?: unknown, origin = "https://barnacle.here") => {
    const res = await worker.fetch(new Request(`https://barnacle.here/phone/api/${what}`, { method: body === undefined ? "GET" : "POST", headers: { Origin: origin, "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)" }, body: body === undefined ? undefined : JSON.stringify(body) }), env);
    return { status: res.status, data: (await res.json()) as any };
  };
  const link = async (who: typeof ann, p: ReturnType<typeof aPhone>) => { const { code } = (await api(who, "/code", {})).data; return phone("link", { code: code.toLowerCase(), ...p.sub }); };
  const on = (who: typeof ann, d: PhoneData, more: object = {}) => api(who, "/save", { start: true, data: d, hour: 9, tz: "America/Sao_Paulo", ...more });
  return { raw, db, env, api, phone, link, on, pushed, net };
}
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("encrypts as in the example of RFC 8291", async () => {
  // Appendix A of the RFC
  const pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", d = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
  const point = Buffer.from(pub, "base64url"), jwk = { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") }, alg = { name: "ECDH", namedCurve: "P-256" };
  const ours = { publicKey: await crypto.subtle.importKey("jwk", jwk, alg, true, []), privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d }, alg, true, ["deriveBits"]) } as CryptoKeyPair;
  const body = await encrypt("When I grow up, I want to be a watermelon", { endpoint: "", p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" }, ours, new Uint8Array(Buffer.from("DGv6ra1nlYgDCS1FRnbzlw", "base64url")));
  expect(Buffer.from(body).toString("base64url")).toBe("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

it("only calls the browsers' own push services", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x"]) expect(isPushAddress(ok), ok).toBe(true);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://evil.com/web.push.apple.com", "https://a@fcm.googleapis.com/x", "https://fcm.googleapis.com:8080/x", "https://127.0.0.1/", "x"]) expect(isPushAddress(bad), bad).toBe(false);
});

describe("linking a phone", () => {
  it("takes a sign-in on the PC, the code works once, and the phone gets a hello it can read", async () => {
    const o = setup(), a = aPhone("a");
    expect((await o.api(null, "")).status).toBe(401);
    expect((await o.api(ann, "/code", {})).status).toBe(409); // not switched on yet
    await o.on(ann, data());
    const { code } = (await o.api(ann, "/code", {})).data;
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    expect((await o.phone("link", { code: "AAAA-AAAA", ...a.sub })).status).toBe(400);
    expect((await o.phone("link", { code, ...a.sub, endpoint: "https://evil.example/x" })).status).toBe(400);
    expect((await o.phone("link", { code, ...a.sub }, "https://evil.example")).status).toBe(404);
    expect((await o.phone("link", { code, ...a.sub })).data).toEqual({ ok: true });
    expect(a.open(o.pushed[0].body)).toMatchObject({ title: "This phone is linked" });
    const [, t, k] = o.pushed[0].headers.Authorization.match(/^vapid t=(\S+), k=(\S+)$/)!, [h, c, s] = t.split(".");
    const key = await crypto.subtle.importKey("raw", Buffer.from(k, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(s, "base64url"), Buffer.from(`${h}.${c}`))).toBe(true);
    expect(JSON.parse(Buffer.from(c, "base64url").toString()).aud).toBe("https://fcm.googleapis.com");
    expect((await o.phone("key")).data.key).toBe(k);
    expect((await o.phone("link", { code, ...aPhone("b").sub })).status).toBe(400);
    expect((await o.api(ann, "")).data).toMatchObject({ on: true, phones: [{ label: "iPhone" }] });
    expect((await o.phone("status", a.sub)).data).toEqual({ linked: true });
    expect((await o.phone("test", a.sub)).status).toBe(429);
    await o.phone("off", a.sub);
    expect((await o.api(ann, "")).data.phones).toEqual([]);
    expect(o.raw.prepare("SELECT secret FROM phone_key").pluck().get()).not.toContain("P-256"); // encrypted
  });
  it("five phones at most, a code runs out, and nobody can remove somebody else's phone", async () => {
    const o = setup();
    await o.on(ann, data()); await o.on(bob, data());
    for (const id of "abcde") expect((await o.link(ann, aPhone(id))).status).toBe(200);
    expect((await o.link(ann, aPhone("f"))).status).toBe(409);
    const id = (await o.api(ann, "")).data.phones[0].id;
    await o.api(bob, "/remove", { id });
    expect((await o.api(ann, "")).data.phones).toHaveLength(5);
    await o.api(ann, "/remove", { id });
    expect((await o.api(ann, "")).data.phones).toHaveLength(4);
    const { code } = (await o.api(ann, "/code", {})).data;
    o.raw.prepare("UPDATE phone_codes SET expires_at = ?").run(now() - 1);
    expect((await o.phone("link", { code, ...aPhone("g").sub })).status).toBe(400);
  });
  it("switching off deletes everything, and another PC doesn't bring it back", async () => {
    const o = setup();
    await o.on(ann, data()); await o.link(ann, aPhone("a"));
    await o.api(ann, "/delete", {});
    for (const t of ["phone_people", "phones", "phone_codes"]) expect(o.raw.prepare(`SELECT * FROM ${t}`).all(), t).toEqual([]);
    expect((await o.api(ann, "/save", { data: data(), hour: 9, tz: "UTC" })).data).toEqual({ gone: true });
  });
});

it("keeps only names and dates, whatever it's sent", () => {
  const kept = cleanData({ rent: [{ shoppe: "Forge", day: "2026-12-25", coffers: 5000 }, { shoppe: "X", day: "soon" }], staff: [{ pirate: "Goodmate", what: "labor", puzzle: "Weaving", day: "2026-12-25", pay: 9 }], watch: [{ ocean: "emerald", island: "Test Island", shoppe: "Forge", items: ["Iron"], price: 3 }, { ocean: "../x", island: "A", shoppe: "B", items: ["C"] }], orders: [1], sold: true });
  expect(kept).toEqual({ rent: [{ shoppe: "Forge", day: "2026-12-25" }], staff: [{ pirate: "Goodmate", what: "labor", puzzle: "Weaving", day: "2026-12-25" }], watch: [{ ocean: "emerald", island: "Test Island", shoppe: "Forge", items: ["Iron"] }], sold: true, cheaper: false });
});

describe("guessing codes", () => {
  it("stops after too many tries, even with the right code", async () => {
    const o = setup(), { code } = await (async () => { await o.on(ann); return (await o.api(ann, "/code", {})).data; })();
    (o.env as any).NOTIFY_LIMIT = { limit: async () => ({ success: false }) };
    expect((await o.phone("link", { code, ...aPhone("a").sub })).status).toBe(429);
  });
});

describe("the day's notification", () => {
  it("says what's due, and rent comes back every week", () => {
    const d = data({ rent: [{ shoppe: "Forge", day: "2026-12-10" }, { shoppe: "Still", day: "2026-12-25" }], staff: [{ pirate: "Goodmate", what: "labor", puzzle: "Weaving", day: "2026-12-27" }, { pirate: "Oldmate", what: "badge", puzzle: "", day: "2026-12-20" }] });
    expect(dayNews(d, "2026-12-24")).toMatchObject({ title: "Rent today, and more", body: expect.stringContaining("Rent today: Forge\nRent tomorrow: Still\nLabor to renew within 3 days: Goodmate (Weaving)") });
    expect(dayNews(d, "2026-12-22")).toBeNull();
    expect(dayNews(d, "2026-12-30")).toMatchObject({ title: "Rent tomorrow", body: expect.stringMatching(/^Forge\. /) });
  });
  it("comes once, at the player's own hour, and also when the clocks change", async () => {
    expect(nextAt(at("2026-12-24T05:00:00Z"), 9, "America/Sao_Paulo")).toBe(at("2026-12-24T12:00:00Z"));
    expect(nextAt(at("2026-12-24T12:00:00Z"), 9, "America/Sao_Paulo")).toBe(at("2026-12-25T12:00:00Z"));
    const o = setup(), a = aPhone("a"), sent = () => o.pushed.length;
    await o.on(ann, data({ rent: [{ shoppe: "Forge", day: "2026-12-24" }] })); await o.link(ann, a);
    o.raw.prepare("UPDATE phone_people SET next_at = ?").run(at("2026-12-24T12:00:00Z"));
    await sendDue(o.env, at("2026-12-24T11:55:00Z"));
    expect(sent()).toBe(1); // only the hello
    await phoneTimer(o.env, "*/5 * * * *", Date.parse("2026-12-24T12:00:00Z")); await sendDue(o.env, at("2026-12-24T12:05:00Z"));
    expect(sent()).toBe(2);
    expect(a.open(o.pushed[1].body)).toMatchObject({ title: "Rent today", tag: "day" });
    // Berlin, 29 March: 9:00 comes an hour earlier. 25 October: an hour later, so the first try is too early
    o.raw.prepare("UPDATE phone_people SET tz = 'Europe/Berlin', next_at = ?, data = ?").run(at("2026-10-25T07:00:00Z"), JSON.stringify(data({ rent: [{ shoppe: "Forge", day: "2026-10-25" }] })));
    await sendDue(o.env, at("2026-10-25T07:00:00Z"));
    expect(sent()).toBe(2);
    await sendDue(o.env, at("2026-10-25T08:00:00Z"));
    expect(sent()).toBe(3);
  });
  it("a phone that's gone is forgotten, a banned account gets nothing, and without the tables nothing breaks", async () => {
    const o = setup();
    await o.on(ann, data({ rent: [{ shoppe: "Forge", day: "2026-12-24" }] })); await o.link(ann, aPhone("a"));
    const due = () => o.raw.prepare("UPDATE phone_people SET next_at = 0").run(), t = at("2026-12-24T12:00:00Z");
    o.raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, 1)").run(ann.id);
    due(); await sendDue(o.env, t);
    expect(o.pushed).toHaveLength(1);
    o.raw.prepare("DELETE FROM banned_users").run();
    o.net.status = 410;
    due(); await sendDue(o.env, t);
    expect(o.raw.prepare("SELECT * FROM phones").all()).toEqual([]);
    o.raw.exec("DROP TABLE phones; DROP TABLE phone_people");
    await phoneTimer(o.env, "*/5 * * * *", Date.now()); await phoneTimer(o.env, "7,22,37,52 * * * *", Date.now());
    expect((await o.phone("status", aPhone("a").sub)).status).toBe(503);
  });
  it("things the PC saw go to your own phones, 20 a day at most", async () => {
    const o = setup(), a = aPhone("a"), b = aPhone("b");
    await o.on(ann, data()); await o.on(bob, data()); await o.link(ann, a); await o.link(bob, b);
    expect((await o.api(ann, "/tell", { title: "3 orders ready", body: "Forge" })).data).toEqual({ ok: true, sent: 1 });
    expect(o.pushed.at(-1)!.to).toBe(a.sub.endpoint);
    expect(a.open(o.pushed.at(-1)!.body)).toEqual({ title: "3 orders ready", body: "Forge", tag: "now" });
    for (let i = 0; i < 19; i++) await o.api(ann, "/tell", { title: "x" });
    expect((await o.api(ann, "/tell", { title: "x" })).status).toBe(429);
  });
});

describe("the market", () => {
  const HEAD = "island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity", fill = Array.from({ length: 2500 }, (_, i) => `Far Island,Thing ${i},Somebody's Stall,1,1,2,3`);
  const list = (...lines: string[]) => [HEAD, ...lines.filter((_, i) => i % 2 === 0), ...fill, ...lines.filter((_, i) => i % 2)].join("\n");
  const watch = [{ ocean: "emerald", island: "Test Island", shoppe: "Forge", items: ["Iron", "Wood"] }, { ocean: "emerald", island: "Test Island", shoppe: "My Other", items: ["Iron"] }];
  const line = (item: string, store: string, price: number, qty = 100) => `Test Island,${item},${store},0,0,${price},${qty}`;
  const news = (text: string, seen = {}, day = "2026-12-24", d = data({ watch, sold: true, cheaper: true })) => marketNews(d, "emerald", offersOn(text, ["Test Island"])!, seen, day);

  it("reads the lines of the islands it needs, also in two places and with a comma in a name", () => {
    expect(offersOn(list(line("Iron", "Forge", 10), line("Wood", `"Ready, AIM"`, 5), line("Hemp", "Nobody", 5, 0)), ["Test"])).toEqual([{ island: "Test Island", item: "Iron", store: "Forge", price: 10 }, { island: "Test Island", item: "Wood", store: "Ready, AIM", price: 5 }]);
    for (const bad of ["", "<html>", HEAD]) expect(offersOn(bad, ["Test Island"])).toBeNull();
  });
  it("tells what changed, once, and not what was already so", () => {
    const first = news(list(line("Iron", "Forge", 10), line("Wood", "Forge", 5), line("Wood", "Rival", 4), line("Iron", "My Other", 9)));
    expect(first.lines).toEqual([]);
    const next = list(line("Wood", "Rival", 4), line("Iron", "Rival", 8), line("Iron", "Forge", 10), line("Iron", "My Other", 9));
    const second = news(next, first.seen);
    expect(second.lines).toEqual(["Forge doesn't sell Wood any more: sold out, or taken off sale.", "Rival sells Iron for 8, and Forge for 10.", "Rival sells Iron for 8, and My Other for 9."]); // never "My Other is cheaper"
    expect(news(next, second.seen).lines).toEqual([]);
    expect(news(next, first.seen, "2026-12-24", data({ watch })).lines).toEqual([]); // neither was asked for
  });
  it("looks once for everybody, at most once an hour, only by day, and never when nobody asked or the admin stopped it", async () => {
    const o = setup(), a = aPhone("a"), noon = at("2026-12-24T15:07:00Z"), both = data({ watch, sold: true });
    await o.on(ann, data({ watch })); await lookAtMarket(o.env, "emerald", noon);
    expect(o.net.reads).toBe(0);
    await o.on(ann, both); await o.on(bob, both); await o.link(ann, a);
    o.net.list = list(line("Iron", "Forge", 10));
    await lookAtMarket(o.env, "emerald", at("2026-12-24T05:07:00Z")); // two in the morning there
    expect(o.net.reads).toBe(0);
    await lookAtMarket(o.env, "emerald", noon); await lookAtMarket(o.env, "emerald", noon + 900); await lookAtMarket(o.env, "meridian", noon);
    expect(o.net.reads).toBe(1);
    o.net.list = list(line("Iron", "Rival", 10));
    const before = o.pushed.length;
    await lookAtMarket(o.env, "emerald", noon + 3600);
    expect(o.pushed.length).toBe(before + 1); // Bob has no phone
    expect(a.open(o.pushed.at(-1)!.body)).toMatchObject({ title: "News from the market", body: "Forge doesn't sell Iron any more: sold out, or taken off sale." });
    o.net.list = null; // the website is down: nothing looks sold out
    await lookAtMarket(o.env, "emerald", noon + 7200);
    expect(o.pushed.length).toBe(before + 1);
    expect(o.raw.prepare("SELECT note FROM phone_market").pluck().get()).toContain("503");
    o.raw.prepare("INSERT INTO phone_market VALUES ('*', 1, '')").run();
    await lookAtMarket(o.env, "emerald", noon + 10_800);
    expect(o.net.reads).toBe(3);
  });
});

it("the page has its own rules, and what's old is deleted", async () => {
  const o = setup(), res = await worker.fetch(new Request("https://barnacle.here/phone"), o.env);
  expect(await res.text()).toBe("/phone/app");
  expect(res.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
  await o.on(ann, data()); await o.link(ann, aPhone("a"));
  o.raw.prepare("UPDATE phone_people SET updated_at = ?").run(now() - 181 * 86_400);
  await cleanup(o.db, now());
  expect([o.raw.prepare("SELECT * FROM phone_people").all(), o.raw.prepare("SELECT * FROM phones").all()]).toEqual([[], []]);
  expect(there(at("2026-12-24T02:30:00Z"), "America/Sao_Paulo")).toEqual({ day: "2026-12-23", minute: 1410 });
});
