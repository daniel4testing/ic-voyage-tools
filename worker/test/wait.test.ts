// barnacle.here/wait, Barney's game for long waits.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import worker from "../src/index";

const file = (n: string) => readFileSync(new URL(`../../docs/site/wait/${n}`, import.meta.url), "utf8");
const env = { ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) } } as never;
const get = (path: string, host = "barnacle.here") => worker.fetch(new Request(`https://${host}${path}`), env);

it("opens at /wait with its own scripts, which can't connect to anything", async () => {
  for (const [path, from] of [["/wait", "/wait/page"], ["/wait/", "/wait/page"], ...["game.js", "site.js", "game.css", "site.css", "share.png"].map((f) => [`/wait/${f}`, `/wait/${f}`])]) {
    const res = await get(path), policy = res.headers.get("Content-Security-Policy")!;
    expect(await res.text()).toBe(from);
    expect(policy).toContain("default-src 'none'; script-src 'self'");
    expect(policy).toContain("connect-src 'none'");
  }
  expect((await get("/wait", "helpme.barnacle.here")).headers.get("Content-Security-Policy")).not.toContain("script-src");
});

it("has no inline code the page policy would block, and nothing from other sites", () => {
  const page = file("page.html"), js = file("game.js") + file("site.js");
  expect(page).not.toMatch(/<iframe|<form|<script(?! src)|<style| style="| on\w+="/);
  expect(js).not.toMatch(/ style="|fetch\(|XMLHttpRequest|WebSocket|window\.open|location\s*=/);
  expect((page + js + file("game.css") + file("site.css")).match(/https?:\/\/(?!barnacle\.here\/wait|www\.w3\.org)/g)).toBeNull();
});

it("draws Barney exactly as the locked drawing does, but for the shadow under him: he's in a boat", () => {
  const master = readFileSync(new URL("../../docs/barney/barney-master.svg", import.meta.url), "utf8"), js = file("game.js");
  for (const shape of master.replace(/^[\s\S]*?-->/, "").match(/<(ellipse|polygon|line|circle|path)[^>]*>/g)!) if (!shape.includes('cy="85"')) expect(js).toContain(shape);
});
