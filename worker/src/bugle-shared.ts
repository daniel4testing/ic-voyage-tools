// What the Bugle's own pages (bugle.ts) and the ways to get it (bugle-news.ts) share.
import type { Issue } from "./bugle-press";
import { notePage } from "./bugle-view";
import type { Db } from "./db";
import { esc } from "./moderation";
import { SITE_CSS, siteBar } from "./site-frame";

/** A crew's own paper, and a draft. */
export const BUGLE_DAYS = 30;
/** An ocean or special edition that's out. */
export const EDITION_DAYS = 365;
/** What's still there at `now`, for a WHERE. Takes two values: freshSince(now). */
export const FRESH = "(created_at > ? OR (run LIKE 'edition:%' AND json_extract(issue, '$.edition.draft') IS NULL AND created_at > ?))";
export const freshSince = (now: number) => [now - BUGLE_DAYS * 86_400, now - EDITION_DAYS * 86_400] as const;
export const read = <T>(text: string | null | undefined): T | null => { try { return text ? (JSON.parse(text) as T) : null; } catch { return null; } };
export interface Row { code: string; owner: string; run: string; issue: string; keys: string; hidden: string; created_at: number }

export const hiddenOf = (r: Row) => new Set(read<string[]>(r.hidden) ?? []);

export async function unnamedOf(db: Db): Promise<Set<string>> {
  return new Set((await db.prepare("SELECT key FROM pirate_page_unnamed").all<{ key: string }>()).results.map((r) => r.key));
}
/** Names off this issue, and names that never go on a page. A special edition doesn't know its pirates' ocean, so there it's any ocean's. */
export const hiddenIn = (r: Row, o: Issue, unnamed: Set<string>) => o.edition?.special ? new Set([...hiddenOf(r), ...[...unnamed].map((k) => k.slice(k.indexOf("/") + 1))]) : new Set([...hiddenOf(r), ...[...unnamed].filter((k) => k.startsWith(`${o.ocean.toLowerCase()}/`)).map((k) => k.slice(o.ocean.length + 1))]);

/** `find`: search engines may list it. Without it they're asked not to. */
export const headers = (form: boolean, script = false, find = false) => ({
  "content-type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...(find ? {} : { "X-Robots-Tag": "noindex" }), "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": `default-src 'none';${script ? " script-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self';" : ""} style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action ${form ? "'self'" : "'none'"}; frame-ancestors 'none'`,
});
export const html = (title: string, about: string, picture: string, body: string, status = 200, form = false, card: string | null = null, script = "", find = "") => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${find ? `<link rel="canonical" href="https://barnacle.here${find}">` : '<meta name="robots" content="noindex">'}<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}"><meta property="og:type" content="article"><meta property="og:site_name" content="The Barnacle Bugle"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="https://barnacle.here${picture}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#d1b82a">
<link rel="alternate" type="application/rss+xml" title="The Barnacle Bugle" href="/bugle/feed.xml"><link rel="icon" type="image/png" href="/img/barnacle-icon.png"><link rel="stylesheet" href="/bugle/bugle.css">${SITE_CSS}${card ? `<script type="application/json" id="discord:component-embed">${card}</script>` : ""}${script}</head><body>${siteBar("tools")}${body}</body></html>`, { status, headers: headers(form, !!script, !!find) });
export const nothing = () => html("No paper here · The Barnacle Bugle", "The funny newspaper of the seas, from Barnacle.", "/img/social-card.png",
  notePage("This paper has sunk", `<p>A crew's own paper goes to the bottom of the sea after 30 days, and an ocean's after a year. Some are sunk sooner. Barney reads the old ones down there.</p><p><a class="btn" href="/bugle/papers">See the papers still afloat</a> <a class="btn" href="/download">Get yer own ship in the news</a></p>`), 404);
