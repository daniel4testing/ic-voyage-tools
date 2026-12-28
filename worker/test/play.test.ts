// barnacle.here/play, the kids' game: safe to hand to a small child.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import worker from "../src/index";

const file = (n: string) => readFileSync(new URL(`../../docs/site/play/${n}`, import.meta.url), "utf8");
const env = { ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) } } as never;
const get = (path: string, host = "barnacle.here") => worker.fetch(new Request(`https://${host}${path}`), env);

it("opens at /play with its own script, which can't connect to anything", async () => {
  for (const [path, from] of [["/play", "/play/page"], ["/play/", "/play/page"], ["/play/game.js", "/play/game.js"], ["/play/game.css", "/play/game.css"], ["/play/share.png", "/play/share.png"]]) {
    const res = await get(path), policy = res.headers.get("Content-Security-Policy")!;
    expect(await res.text()).toBe(from);
    expect(policy).toContain("default-src 'none'; script-src 'self'");
    expect(policy).toContain("connect-src 'none'");
  }
  expect((await get("/play", "helpme.barnacle.here")).headers.get("Content-Security-Policy")).not.toContain("script-src");
});

it("has no links, no inline code the page policy would block, and nothing from other sites", () => {
  const page = file("page.html"), js = file("game.js");
  expect(page).not.toMatch(/<a\b|<iframe|<form|<script(?! src)|<style| style="| on\w+="/);
  expect(js).not.toMatch(/ style="|fetch\(|XMLHttpRequest|WebSocket|window\.open|location\s*=|<a\b/);
  expect((page + js + file("game.css")).match(/https?:\/\/(?!barnacle\.here\/play|www\.w3\.org)/g)).toBeNull();
});

it("draws Barney exactly as the locked drawing does", () => {
  const master = readFileSync(new URL("../../docs/barney/barney-master.svg", import.meta.url), "utf8"), js = file("game.js");
  for (const shape of master.replace(/^[\s\S]*?-->/, "").match(/<(ellipse|polygon|line|circle|path)[^>]*>/g)!) expect(js).toContain(shape);
});
