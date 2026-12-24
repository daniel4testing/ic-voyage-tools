// The big Barney on the front page, and the Barneys on /download (scripts/barney-scenes.mjs).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-ignore: a plain .mjs script
import { buildSite } from "../scripts/build-help.mjs";

const files: Record<string, string | Buffer> = buildSite();
const page = (name: string) => String(files[name]);

describe("Barney on the front page and /download", () => {
  it("the big Barney is there, one coffee face steams, and both pages can pause him", () => {
    expect(page("index.html")).toContain("hero-barney");
    expect(page("index.html").match(/class="cf-steam"/g)).toHaveLength(1);
    for (const p of ["index.html", "download.html"]) expect(page(p)).toContain('id="still"');
  });
  it("/download shows the app and both Barneys, and no picture comment is left unfilled", () => {
    for (const c of ["dl-flag", "dl-sign", "/img/app-pillage.webp", "/download.css"]) expect(page("download.html")).toContain(c);
    expect(page("download.html")).not.toContain("<!-- barney:");
  });
  it("nothing the site's policy blocks: no inline styles, no scripts", () => {
    for (const p of ["index.html", "download.html"]) expect(page(p)).not.toMatch(/ style=|<style|<script/);
  });
  it("his body is the master drawing, piece by piece", () => {
    const master = readFileSync(new URL("../../docs/barney/barney-master.svg", import.meta.url), "utf8");
    const pieces = master.match(/<(polygon|line|ellipse|path)[^>]*>/g)!;
    expect(pieces.length).toBeGreaterThan(12);
    for (const p of ["index.html", "download.html"]) for (const piece of pieces) expect(page(p)).toContain(piece);
  });
});
