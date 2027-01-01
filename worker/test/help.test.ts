// The help site on helpme.ostras.net (1.5.3)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import worker from "../src/index";
// @ts-expect-error plain JavaScript build script
import { DESCRIPTIONS, OUT, TESTING, anchors, buildSite, siteLink, slug } from "../scripts/build-help.mjs";

const files: Record<string, string | Buffer> = buildSite();

// A stand-in for Cloudflare's assets: serves help-site/ the way it does (/x → x.html)
const assets = {
  async fetch(req: Request) {
    const p = new URL(req.url).pathname;
    const name = p === "/" ? "index.html" : p.slice(1).includes(".") ? p.slice(1) : `${p.slice(1)}.html`;
    const f = join(OUT, name);
    if (!existsSync(f)) return new Response("", { status: 404 });
    return new Response(readFileSync(f), { headers: { "content-type": name.endsWith(".html") ? "text/html" : "application/octet-stream" } });
  },
} as unknown as Fetcher;
const env = { DB: null as never, DISCORD_PUBLIC_KEY: "", GUILD_ID: "G", BLOCKLIST_CHANNEL_ID: "C", APP_API_KEY: "k", DISCORD_APP_ID: "A", DISCORD_CLIENT_SECRET: "s", DISCORD_BOT_TOKEN: "b", SESSION_SECRET: "x", ASSETS: assets };
const get = (url: string, e: object = env, method = "GET") => worker.fetch(new Request(url, { method }), e as never);

describe("help site build", () => {
  it("www.barnacle.here moves to barnacle.here, keeping the path", async () => {
    const r = await get("https://www.barnacle.here/contact?x=1");
    expect(r.status).toBe(301);
    expect(r.headers.get("Location")).toBe("https://barnacle.here/contact?x=1");
  });

  it("help-site/ is up to date with the help files (run `npm run help` in worker/ after editing docs)", () => {
    for (const [name, content] of Object.entries(files)) {
      const f = join(OUT, name);
      expect(existsSync(f), name).toBe(true);
      expect(Buffer.compare(readFileSync(f), Buffer.from(content as string)), name).toBe(0);
    }
  });

  it("every help page, privacy and security are there; links between them are clean", () => {
    for (const p of ["index", "install", "chat-log", "sign-in", "setup", "warnings", "pillage", "damage", "smh", "crew", "discord-dms", "discord-profile", "troubleshooting", "terms", "contact", "privacy", "security"]) expect(files[`${p}.html`], p).toBeTruthy();
    const all = Object.entries(files).filter(([n]) => n.endsWith(".html")).map(([, c]) => String(c)).join("\n");
    expect(all).not.toMatch(/href="[^"]*\.md/); // no links to the raw files
    expect(all).not.toContain("github.com/YOUR-NAME");
    for (const [, path] of all.matchAll(/href="\/([\w-]*)(?:#[\w-]+)?"/g)) expect(files[`${path || "index"}.html`] ?? files[path], path).toBeTruthy();
    for (const [, path] of all.matchAll(/src="\/([^"]+)"/g)) expect(files[path], path).toBeTruthy();
  });

  it("turns help file links into site links", () => {
    expect(siteLink("chat-log.md", "help")).toBe("/chat-log");
    expect(siteLink("README.md", "help")).toBe("/help");
    expect(siteLink("pillage.md#pay-rules", "help")).toBe("/pillage#pay-rules");
    expect(siteLink("../PRIVACY.md", "help")).toBe("/privacy");
    expect(siteLink("SECURITY.md", "root")).toBe("/security");
    expect(siteLink("help/warnings.md", "root")).toBe("/warnings");
    expect(siteLink("img/warning.png", "help")).toBe("/img/warning.png");
    expect(siteLink("../../app/src/links.ts", "help")).toContain("github.com/");
    expect(slug("Greedies: this battle or the whole pillage")).toBe("greedies-this-battle-or-the-whole-pillage");
    expect(anchors(files).pillage).toContain("paying");
  });
});

describe("guides (1.8)", () => {
  it("/guides lists every guide, and each opens at its own address with its pictures", async () => {
    const list = await (await get("https://barnacle.here/guides")).text();
    const guides = Object.keys(files).filter((n) => /^guides\/.*\.html$/.test(n)).map((n) => n.replace(/\.html$/, ""));
    expect(guides).toContain("guides/kraken-bombing");
    for (const g of guides) {
      expect(list, g).toContain(`href="/${g}"`);
      const res = await get(`https://barnacle.here/${g}`);
      expect(res.status, g).toBe(200);
      const html = await res.text();
      expect(html).toContain('<a href="/guides">← All guides</a>');
      expect(DESCRIPTIONS[g], g).toBeTruthy();
      for (const [, path] of html.matchAll(/src="\/([^"]+)"/g)) expect(files[path], path).toBeTruthy();
    }
  });

  it("turns a guide's links into site links", () => {
    expect(siteLink("README.md", "guides")).toBe("/guides");
    expect(siteLink("kraken-bombing.md#the-five-turns", "guides")).toBe("/guides/kraken-bombing#the-five-turns");
    expect(siteLink("img/kraken-zone.svg", "guides")).toBe("/img/guides/kraken-zone.svg");
    expect(siteLink("../help/smh.md#kraken-hunt", "guides")).toBe("/smh#kraken-hunt");
    expect(siteLink("../guides/kraken-bombing.md", "help")).toBe("/guides/kraken-bombing");
    expect(anchors(files).smh).toContain("kraken-hunt"); // the guide sends people there
  });
});

describe("search engines", () => {
  const pages = Object.entries(files).filter(([n]) => n.endsWith(".html") && !n.startsWith("phone/") && !n.startsWith("live/") && !n.startsWith("join/") && !n.startsWith("play/") && !n.startsWith("wait/")) // barnacle.here/phone, /live, /join, /play and /wait ask not to be listed
    .map(([n, c]) => [n.replace(/\.html$/, ""), String(c)] as const);
  const address = (name: string) => `https://barnacle.here/${name === "index" ? "" : name}`;

  it("every page has its own title and description, and names its barnacle.here address as the original", () => {
    for (const [name, html] of pages) {
      expect(html, name).toContain(`<link rel="canonical" href="${address(name)}">`);
      expect(html.match(/<meta name="description" content="([^"]+)">/)?.[1].length ?? 0, name).toBeGreaterThan(40);
      expect(html.match(/<title>(.*?)<\/title>/)?.[1], name).toContain("Puzzle Pirates");
    }
    expect(new Set(pages.map(([, h]) => h.match(/<title>(.*?)<\/title>/)?.[1])).size).toBe(pages.length);
    for (const name of Object.keys(DESCRIPTIONS)) expect(files[`${name}.html`], name).toBeTruthy(); // none left over from a removed page
  });

  it("robots.txt points to a sitemap that lists every page once, on barnacle.here only", async () => {
    for (const host of ["barnacle.here", "helpme.barnacle.here"]) {
      const robots = await get(`https://${host}/robots.txt`);
      expect(robots.status).toBe(200);
      expect(await robots.text()).toContain("Sitemap: https://barnacle.here/sitemap.xml");
    }
    const xml = await (await get("https://barnacle.here/sitemap.xml")).text();
    expect([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(pages.map(([n]) => n).filter((n) => !TESTING.has(n)).map(address).sort());
  });

  it("pages about a version still being tested say so, and only a few pages that name that version lead to them", () => {
    for (const n of TESTING) {
      expect(files[`${n}.html`], n).toContain("Still being tested");
      expect(files[`${n}.html`], n).toContain('<meta name="robots" content="noindex">');
    }
    for (const [n, html] of pages) if (!TESTING.has(n) && !["roadmap", "pirate-page", "crew"].includes(n)) for (const t of TESTING) expect(html, `${n} links to ${t}`).not.toContain(`href="/${t}`);
  });

  it("/download offers the Store and always the newest GitHub version, never one fixed file", async () => {
    const res = await get("https://barnacle.here/download");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('href="https://apps.microsoft.com/detail/9NTN6SD06B56"');
    expect(html).toContain('href="https://github.com/daniel4testing/ic-voyage-tools/releases/latest"');
    expect(html).not.toMatch(/href="[^"]*\.exe"/);
  });

  it("the share picture and icon the pages name are really there", async () => {
    expect((await get("https://barnacle.here/img/social-card.png")).status).toBe(200);
    expect((await get("https://barnacle.here/img/barnacle-icon.png")).status).toBe(200);
  });
});

describe("helpme.ostras.net", () => {
  it("serves the help home, pages, pictures and the stylesheet with a strict page policy", async () => {
    const home = await get("https://helpme.ostras.net/");
    expect(home.status).toBe(200);
    expect(await home.text()).toContain("Barnacle help");
    expect(home.headers.get("content-security-policy")).toContain("default-src 'none'");
    const page = await get("https://helpme.ostras.net/pillage");
    expect(await page.text()).toContain('id="paying"');
    expect((await get("https://helpme.ostras.net/img/warning.png")).status).toBe(200);
    expect((await get("https://helpme.ostras.net/help.css")).status).toBe(200);
  });

  it("an unknown page gets a friendly 404 that links back home", async () => {
    const res = await get("https://helpme.ostras.net/nothing-here");
    expect(res.status).toBe(404);
    expect(await res.text()).toContain("See all help pages");
  });

  it("old links to the Markdown files go to the page", async () => {
    const res = await get("https://helpme.ostras.net/chat-log.md");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://helpme.ostras.net/chat-log");
    expect((await get("https://helpme.ostras.net/README.md")).headers.get("location")).toBe("https://helpme.ostras.net/help");
  });

  it("only reading: no posting to the help site, and none of the blocklist's addresses work there", async () => {
    expect((await get("https://helpme.ostras.net/", env, "POST")).status).toBe(405);
    expect((await get("https://helpme.ostras.net/api/blocklist")).status).toBe(404);
    expect((await get("https://helpme.ostras.net/health")).status).toBe(404);
  });

  it("without the [assets] lines in wrangler.toml it says what's missing instead of failing", async () => {
    const res = await get("https://helpme.ostras.net/", { ...env, ASSETS: undefined });
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("wrangler.toml");
  });

  it("the lists address stays up; its home page now sends people to the help site (1.6.0)", async () => {
    expect((await get("https://blocklist.ostras.net/health")).status).toBe(200);
    const home = await get("https://blocklist.ostras.net/");
    expect(home.status).toBe(302);
    expect(home.headers.get("Location")).toBe("https://barnacle.here/");
    expect((await get("https://blocklist.ostras.net/pillage")).status).toBe(404);
  });
});

describe("barnacle.here (1.6.0)", () => {
  it("serves the same help pages as helpme.ostras.net, with the same strict page policy", async () => {
    for (const host of ["barnacle.here"]) {
      const home = await get(`https://${host}/help`);
      expect(home.status).toBe(200);
      expect(await home.text()).toContain("Barnacle help");
      expect(home.headers.get("content-security-policy")).toContain("default-src 'none'");
      expect((await get(`https://${host}/privacy`)).status).toBe(200);
    }
  });

  it("helpme.barnacle.here sends the contact form and Discord sign-in to barnacle.here", async () => {
    for (const path of ["/contact?topic=bug", "/auth/login?next=%2Fcontact"]) {
      const r = await get(`https://helpme.barnacle.here${path}`);
      expect(r.status).toBe(302);
      expect(r.headers.get("location")).toBe(`https://barnacle.here${path}`);
    }
  });

  it("the front page on barnacle.here; the help index at /help and on helpme.barnacle.here", async () => {
    const front = await get("https://barnacle.here/");
    expect(front.status).toBe(200);
    const html = await front.text();
    expect(html).toContain("Free voyage tools for Puzzle Pirates");
    expect(html).toContain('href="https://github.com/daniel4testing/ic-voyage-tools/releases/latest"');
    expect(html).toContain('href="https://helpme.barnacle.here"');
    expect(html).not.toContain("<script");
    expect(front.headers.get("content-security-policy")).toContain("default-src 'none'");
    for (const page of ["/warnings", "/pillage", "/damage", "/smh", "/install", "/chat-log", "/sign-in", "/setup", "/terms", "/privacy", "/security", "/help", "/front.css", "/img/app-pillage.webp"]) {
      expect((await get(`https://barnacle.here${page}`)).status, page).toBe(200);
    }
    const helpHome = await (await get("https://helpme.barnacle.here/")).text();
    expect(helpHome).toContain("Barnacle help");
    expect(helpHome).not.toContain("Free voyage tools for Puzzle Pirates");
    expect((await get("https://barnacle.here/README.md")).headers.get("location")).toBe("https://barnacle.here/help");
  });

  it("only the help pages: none of the blocklist's addresses answer there", async () => {
    expect((await get("https://barnacle.here/api/blocklist")).status).toBe(404);
    expect((await get("https://barnacle.here/health")).status).toBe(404);
    expect((await get("https://barnacle.here/", env, "POST")).status).toBe(405);
  });

  it("an address that only looks similar is not the help site", async () => {
    expect(await (await get("https://barnacle.here.evil.example/")).text()).not.toContain("Barnacle help");
  });
});
