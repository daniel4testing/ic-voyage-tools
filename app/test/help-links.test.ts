// 1.5.3: every Help button and ? in the app opens a page (and section) that's really on the help site.
// The site's pages are in worker/help-site/, built from docs/ (npm run help in worker/).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HELP_SITE, help } from "../src/links";

const site = new URL("../../worker/help-site/", import.meta.url);
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

function exists(target: string): boolean {
  const [page, section] = target.split("#");
  const file = new URL(`${page === "" || page === "README" ? "index" : page}.html`, site);
  if (!existsSync(file)) return false;
  return !section || readFileSync(file, "utf8").includes(` id="${section}"`);
}

describe("help links", () => {
  it("point at the help site, not GitHub", () => {
    expect(HELP_SITE).toBe("https://helpme.ostras.net");
    expect(help()).toBe("https://helpme.ostras.net/");
    expect(help("README")).toBe("https://helpme.ostras.net/");
    expect(help("pillage#paying")).toBe("https://helpme.ostras.net/pillage#paying");
  });

  it("every ? in the app opens a page and section that exist", () => {
    const targets = [...html.matchAll(/data-help="([^"]+)"/g)].map((m) => m[1]);
    expect(targets.length).toBeGreaterThan(20);
    for (const t of targets) expect(exists(t), t).toBe(true);
  });

  it("every other help link in the app (getting started list, setup guide) exists too", () => {
    const targets = [
      ...[...main.matchAll(/page: "([^"]+)"/g)].map((m) => m[1]),
      ...[...main.matchAll(/help(?:Link)?\("([^"]+)"/g)].map((m) => m[1]),
    ];
    expect(targets.length).toBeGreaterThan(3);
    for (const t of targets) expect(exists(t), t).toBe(true);
  });

  it("every ? says what it's about to screen readers", () => {
    for (const m of html.matchAll(/<button class="qhelp"[^>]*>/g)) expect(m[0]).toMatch(/aria-label="Help: [^"]+"/);
  });
});
