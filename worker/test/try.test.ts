// Barnacle Lite at barnacle.here/try (1.8)
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { cleanTry, countTry, trySection } from "../src/try-count";
// @ts-expect-error plain JavaScript build script
import { OUT } from "../scripts/build-help.mjs";

const assets = { async fetch(req: Request) {
  const p = new URL(req.url).pathname, f = join(OUT, p.endsWith("/") ? `${p}index.html` : extname(p) ? p : `${p}.html`);
  return existsSync(f) && statSync(f).isFile() ? new Response(readFileSync(f)) : new Response("", { status: 404 });
} } as unknown as Fetcher;
const get = (path: string, method = "GET", host = "barnacle.here") => worker.fetch(new Request(`https://${host}${path}`, { method }), { DB: null as never, ASSETS: assets } as never);
const policy = (r: Response) => r.headers.get("content-security-policy") ?? "";
afterEach(() => { vi.unstubAllGlobals(); });

describe("barnacle.here/try", () => {
  it("serves the page and the app built into it, and every file they name", async () => {
    const page = await get("/try");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Try Barnacle in your browser");
    expect(html).toContain('href="https://apps.microsoft.com/detail/9NTN6SD06B56"');
    for (const p of ["/try/page.js", "/try/page.css"]) expect((await get(p)).status, p).toBe(200);
    for (const p of ["/try/app/", "/try/app/history"]) {
      const app = await (await get(p)).text(), files = [...app.matchAll(/(?:src|href)="(\/try\/app\/[^"]+)"/g)].map((m) => m[1]);
      expect(files.length).toBeGreaterThan(1);
      for (const f of files) expect((await get(f)).status, f).toBe(200);
    }
    expect((await get("/try/nothing")).status).toBe(404);
    expect((await get("/try/")).headers.get("location")).toBe("https://barnacle.here/try");
  });

  it("the app may connect to barnacle.here only, and nobody else can put it in a frame", async () => {
    const app = policy(await get("/try/app/"));
    expect(app).toContain("default-src 'none'");
    expect(app).toContain("connect-src 'self';");
    expect(app).toContain("script-src 'self';");
    expect(app).toContain("frame-ancestors 'self'");
    expect(policy(await get("/try"))).toContain("frame-ancestors 'none'");
    expect(policy(await get("/lite"))).not.toContain("script-src"); // the other pages still have no scripts at all
  });

  it("passes on an ocean's public blockade list, and nothing else", async () => {
    const asked = vi.fn(async (_url: string, _o?: { headers: object }) => new Response('{"blockades":[]}'));
    vi.stubGlobal("fetch", asked);
    const res = await get("/try/blockades?ocean=emerald");
    expect(await res.text()).toBe('{"blockades":[]}');
    expect(asked.mock.calls.map((c) => c[0])).toEqual(["https://emerald.puzzlepirates.com/yoweb/blockade/json.wm"]);
    expect(Object.keys(asked.mock.calls[0][1]!.headers)).toEqual(["User-Agent"]);
    for (const bad of ["", "obsidian", "evil.example/", "emerald.evil", "Emerald#"]) expect((await get(`/try/blockades?ocean=${encodeURIComponent(bad)}`)).status, bad).toBe(404);
    expect(asked).toHaveBeenCalledTimes(1);
    expect((await get("/try/blockades?ocean=emerald", "POST")).status).toBe(405);
    asked.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect((await get("/try/blockades?ocean=cerulean")).status).toBe(502);
  });
});

describe("the anonymous daily totals", () => {
  const NOW = Date.UTC(2026, 11, 29, 20) / 1000;
  function setup(migrated = true) {
    const raw = new Database(":memory:");
    if (migrated) raw.exec(readFileSync(new URL("../migrations/0020_try_days.sql", import.meta.url), "utf8"));
    const statement = (sql: string, params: unknown[] = []): DbStatement => ({
      bind: (...v) => statement(sql, v),
      first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
      all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
      run: async () => { raw.prepare(sql).run(...params); return { meta: {} }; },
    });
    const db = { prepare: (sql: string) => statement(sql) } as Db;
    const count = (what: string, now = NOW, from = "same-origin", more = {}) => countTry(new Request(`https://barnacle.here/try/count?what=${what}`, { method: "POST", headers: { "sec-fetch-site": from, "cf-connecting-ip": "203.0.113.9" } }), { DB: db, ...more }, now);
    return { raw, db, count, rows: () => raw.prepare("SELECT * FROM try_days ORDER BY day, what").all() };
  }

  it("adds one to the day's number, and keeps a day, a word and that number only", async () => {
    const s = setup();
    for (const w of ["visit", "visit", "m1", "log"]) expect((await s.count(w)).status).toBe(204);
    await s.count("visit", NOW + 86_400);
    expect(s.rows()).toEqual([{ day: "2026-12-29", what: "log", n: 1 }, { day: "2026-12-29", what: "m1", n: 1 }, { day: "2026-12-29", what: "visit", n: 2 }, { day: "2026-12-30", what: "visit", n: 1 }]);
  });

  it("counts nothing else: other words, other sites, too many at once", async () => {
    const s = setup();
    for (const w of ["", "Pengybr", "visit2"]) await s.count(w);
    for (const from of ["", "cross-site", "none"]) await s.count("visit", NOW, from);
    await s.count("visit", NOW, "same-origin", { API_LIMIT: { limit: async () => ({ success: false }) } });
    expect(s.rows()).toEqual([]);
    s.raw.exec("INSERT INTO try_days VALUES ('2026-12-29', 'visit', 100000)");
    await s.count("visit");
    expect(s.rows()).toEqual([{ day: "2026-12-29", what: "visit", n: 100000 }]);
  });

  it("the admin's table adds up 30 days, and old days are deleted", async () => {
    const s = setup();
    s.raw.exec("INSERT INTO try_days VALUES ('2026-12-29', 'visit', 7), ('2026-12-10', 'visit', 5), ('2026-11-01', 'visit', 90), ('2025-11-01', 'visit', 3)");
    const page = await trySection(s.db, NOW);
    expect(page).toContain("<td><b>Last 30 days</b></td><td>12</td><td>0</td>");
    expect(page).toContain("<td>2026-12-29</td><td>7</td>");
    await cleanTry(s.db, NOW).run();
    expect(s.rows()).toHaveLength(3);
  });

  it("before its table exists the page works and the admin page says what's missing", async () => {
    const s = setup(false), warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await s.count("visit")).status).toBe(204);
    expect(await trySection(s.db, NOW)).toContain("0020_try_days.sql");
    warn.mockRestore();
  });

  it("answers at barnacle.here/try/count, to a POST only", async () => {
    expect((await get("/try/count?what=visit", "POST")).status).toBe(204);
    expect((await get("/try/count?what=visit")).status).toBe(404);
  });
});
