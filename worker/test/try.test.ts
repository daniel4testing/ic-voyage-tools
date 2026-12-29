// Barnacle Lite at barnacle.here/try (1.8)
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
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
