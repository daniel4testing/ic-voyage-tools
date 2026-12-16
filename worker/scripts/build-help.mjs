// Builds the help site (barnacle.here; helpme.ostras.net still serves it too) from the help files in docs/.
// The Markdown files stay the source: edit them, then run `npm run help` in worker/ and commit
// worker/help-site/ with them. The Worker serves help-site/ on the help address.
//
//   docs/help/README.md   → /            (the help home)
//   docs/help/<page>.md   → /<page>
//   docs/PRIVACY.md       → /privacy
//   docs/SECURITY.md      → /security
//   docs/help/img/*       → /img/*
import { Marked } from "marked";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DOCS = resolve(HERE, "../../docs");
export const OUT = resolve(HERE, "../help-site");
const REPO_URL = "https://github.com/daniel4testing/ic-voyage-tools";

/** "Turn it on" → "turn-it-on" (the same rule the app uses for its ? links) */
export const slug = (text) =>
  text.toLowerCase().replace(/<[^>]+>/g, "").replace(/&[a-z]+;|&#\d+;/g, "").replace(/[^a-z0-9 -]/g, "").trim().replace(/\s+/g, "-");

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Where a link in a help file should point on the site. `from` is "help" or "root" (PRIVACY/SECURITY). */
export function siteLink(href, from) {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [path, hash] = href.split("#");
  const tail = hash ? `#${hash}` : "";
  const name = path.split("/").pop();
  if (/^(\.\.\/)?PRIVACY\.md$/.test(path) || (from === "root" && path === "PRIVACY.md")) return `/privacy${tail}`;
  if (/^(\.\.\/)?SECURITY\.md$/.test(path) || (from === "root" && path === "SECURITY.md")) return `/security${tail}`;
  const helpPage = from === "help" ? /^[\w-]+\.md$/.test(path) : /^help\/[\w-]+\.md$/.test(path);
  if (helpPage) return name === "README.md" ? `/${tail}` : `/${name.replace(/\.md$/, "")}${tail}`;
  if (from === "help" && path.startsWith("img/")) return `/${path}`;
  // Anything else (code files, folders) lives in the repository
  const repoPath = from === "help" ? `docs/help/${path}` : path.startsWith("../") ? path.slice(3) : `docs/${path}`;
  return `${REPO_URL}/blob/main/${repoPath.replace(/^\.\//, "")}${tail}`;
}

function converter(from) {
  const marked = new Marked({ gfm: true });
  marked.use({
    walkTokens(token) {
      if (token.type === "link" || token.type === "image") token.href = siteLink(token.href, from);
    },
    renderer: {
      heading({ tokens, depth, text }) {
        const inner = this.parser.parseInline(tokens);
        return depth === 1 ? `<h1>${inner}</h1>\n` : `<h${depth} id="${slug(text)}">${inner}</h${depth}>\n`;
      },
      image({ href, title, text }) {
        return `<img src="${escape(href)}" alt="${escape(text)}"${title ? ` title="${escape(title)}"` : ""} loading="lazy">`;
      },
      link({ href, title, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const outside = /^https?:/.test(href);
        return `<a href="${escape(href)}"${title ? ` title="${escape(title)}"` : ""}${outside ? ' rel="noopener"' : ""}>${inner}</a>`;
      },
      table(token) {
        return `<div class="table">${this.constructor.prototype.table.call(this, token)}</div>\n`;
      },
    },
  });
  return marked;
}

function page(title, body, isHome) {
  const head = isHome ? "Barnacle help" : `${title} · Barnacle help`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(head)}</title>
<link rel="stylesheet" href="/help.css">
</head>
<body>
<header class="bar"><a class="brand" href="/">Barnacle</a><span class="sub">Help</span></header>
<main>
${isHome ? "" : '<p class="crumb"><a href="/">← All help</a></p>\n'}<article>
${body}</article>
</main>
<footer><a href="/">Help</a> · <a href="/troubleshooting">Something wrong?</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/contact">Contact</a> · <a href="/security">Security</a> · <a href="${REPO_URL}" rel="noopener">Source code</a></footer>
</body>
</html>
`;
}

const CSS = `:root { --harbor: #0f2129; --deck: #16303a; --deck-2: #1c3a46; --parchment: #eadfc4; --salt: #9db0b2;
  --brass: #c8a14b; --rule: #2a4652; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--harbor); color: var(--parchment); font: 16px/1.6 "Segoe UI", system-ui, sans-serif; }
a { color: var(--brass); }
.bar { display: flex; align-items: baseline; gap: 0.6rem; padding: 0.7rem 1.1rem; background: var(--deck); border-bottom: 2px solid var(--brass); }
.brand { font: 1.15rem Georgia, "Times New Roman", serif; color: var(--parchment); text-decoration: none; }
.sub { color: var(--salt); font-size: 0.9rem; }
main { max-width: 46rem; margin: 0 auto; padding: 1rem 1.1rem 2.5rem; }
.crumb { margin: 0 0 0.5rem; font-size: 0.9rem; }
h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: normal; line-height: 1.25; }
h1 { font-size: 1.8rem; margin: 0.4rem 0 0.8rem; }
h2 { font-size: 1.35rem; margin: 2rem 0 0.5rem; padding-top: 0.6rem; border-top: 1px solid var(--rule); }
h3 { font-size: 1.1rem; margin: 1.4rem 0 0.4rem; color: var(--brass); }
:target { scroll-margin-top: 1rem; animation: flash 2s ease-out; }
@keyframes flash { from { background: rgba(200, 161, 75, 0.25); } to { background: transparent; } }
img { display: block; max-width: 100%; height: auto; margin: 0.8rem 0; border: 1px solid var(--rule); border-radius: 6px; }
code { background: var(--deck); padding: 0.05em 0.3em; border-radius: 3px; font-size: 0.92em; }
pre { background: var(--deck); padding: 0.7rem 0.9rem; border-radius: 6px; overflow-x: auto; }
pre code { padding: 0; background: none; }
blockquote { margin: 1rem 0; padding: 0.3rem 1rem; border-left: 3px solid var(--brass); background: var(--deck); border-radius: 0 6px 6px 0; }
li { margin: 0.2rem 0; }
.table { overflow-x: auto; margin: 1rem 0; }
table { border-collapse: collapse; font-size: 0.92rem; min-width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 0.45rem 0.6rem; border-bottom: 1px solid var(--rule); }
th { color: var(--salt); font-weight: 600; }
hr { border: 0; border-top: 1px solid var(--rule); margin: 2rem 0; }
footer { max-width: 46rem; margin: 0 auto; padding: 1rem 1.1rem 2rem; border-top: 1px solid var(--rule); color: var(--salt); font-size: 0.9rem; }
/* contact form (barnacle.here/contact; filled in by the Worker) */
form.contact { display: grid; gap: 0.8rem; margin: 1rem 0; }
form.contact label { display: grid; gap: 0.3rem; color: var(--salt); font-size: 0.92rem; }
form.contact select, form.contact input, form.contact textarea { font: inherit; color: var(--parchment); background: var(--deck); border: 1px solid var(--rule); border-radius: 6px; padding: 0.45rem 0.6rem; }
form.contact textarea { resize: vertical; min-height: 9rem; }
form.contact button, a.button { justify-self: start; display: inline-block; font: 600 1rem "Segoe UI", system-ui, sans-serif; color: #1a1a1a; background: var(--brass); border: 0; border-radius: 999px; padding: 0.55rem 1.3rem; text-decoration: none; cursor: pointer; }
.who, .small { color: var(--salt); font-size: 0.9rem; }
.error { background: #4a2020; border: 1px solid #a55; padding: 0.5rem 0.8rem; border-radius: 6px; }
.sent { background: #1f4a30; border: 1px solid #3c8a5a; padding: 0.5rem 0.8rem; border-radius: 6px; }
@media (max-width: 30rem) { body { font-size: 15px; } h1 { font-size: 1.5rem; } }
`;

/** Everything the site is made of: { "index.html": "...", "img/x.png": Buffer, ... } */
export function buildSite() {
  const files = { "help.css": CSS };
  const sources = [
    ...readdirSync(join(DOCS, "help")).filter((f) => f.endsWith(".md")).map((f) => ({ file: join(DOCS, "help", f), from: "help", name: f === "README.md" ? "index" : f.replace(/\.md$/, "") })),
    { file: join(DOCS, "PRIVACY.md"), from: "root", name: "privacy" },
    { file: join(DOCS, "SECURITY.md"), from: "root", name: "security" },
  ];
  for (const s of sources) {
    const md = readFileSync(s.file, "utf8");
    const title = (md.match(/^# (.+)$/m)?.[1] ?? s.name).replace(/[*_`]/g, "");
    files[`${s.name}.html`] = page(title, converter(s.from).parse(md), s.name === "index");
  }
  for (const img of readdirSync(join(DOCS, "help", "img"))) files[`img/${img}`] = readFileSync(join(DOCS, "help", "img", img));
  return files;
}

/** Each page's section ids, for checking the app's ? links: { "pillage": ["paying", ...] } */
export function anchors(files = buildSite()) {
  const out = {};
  for (const [name, content] of Object.entries(files)) {
    if (!name.endsWith(".html")) continue;
    out[name.replace(/\.html$/, "")] = [...String(content).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = buildSite();
  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(OUT, name)), { recursive: true });
    writeFileSync(join(OUT, name), content);
  }
  console.log(`Help site: ${Object.keys(files).length} files in worker/help-site/`);
}
