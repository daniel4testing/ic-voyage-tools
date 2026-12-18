// The help site on barnacle.here (and the older helpme.ostras.net): the pages in help-site/ (built from docs/ by
// scripts/build-help.mjs), served through the ASSETS binding set in wrangler.toml.

/** Any address starting with this is the help site (helpme.ostras.net, the address before 1.6.0: old links keep working). */
export const HELP_HOST_PREFIX = "helpme.";
/** The help site's own domain from 1.6.0. Nothing else answers on it: no blocklist addresses. */
export const HELP_HOSTS = ["barnacle.here", "www.barnacle.here"];

const HELP_HEADERS: Record<string, string> = {
  // Plain pages: no scripts at all, only our own stylesheet and pictures
  "Content-Security-Policy": "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

const NOT_FOUND = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · Barnacle help</title><link rel="stylesheet" href="/help.css"></head>
<body><header class="bar"><a class="brand" href="/">Barnacle</a><a class="sub" href="/help">Help</a></header>
<main><h1>That page isn't here</h1><p>It may have moved. <a href="/help">See all help pages</a>.</p></main></body></html>`;

const NOT_SET_UP = "The help pages aren't set up on this Worker yet: add the [assets] lines to wrangler.toml (see SETUP.md).";

export const isHelpHost = (url: URL) => url.hostname.startsWith(HELP_HOST_PREFIX) || HELP_HOSTS.includes(url.hostname);

export async function handleHelp(request: Request, assets: Fetcher | undefined): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  // Old links to the Markdown files (…/chat-log.md, …/README.md) → the page
  const md = url.pathname.match(/^\/(?:docs\/help\/)?([\w-]+)\.md$/i);
  if (md) {
    const name = md[1].toLowerCase();
    return Response.redirect(`${url.origin}/${name === "readme" ? "help" : name}${url.hash}`, 301);
  }
  if (!assets) return new Response(NOT_SET_UP, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });

  // 1.6.0: barnacle.here's home is the front page; on helpme.* addresses the home is the help index
  const asset = new URL(url);
  if (url.hostname.startsWith(HELP_HOST_PREFIX) && (url.pathname === "/" || url.pathname === "/index.html")) asset.pathname = "/help";
  const res = await assets.fetch(new Request(asset.toString(), { method: request.method, headers: request.headers }));
  if (res.status === 404) {
    return new Response(request.method === "HEAD" ? null : NOT_FOUND, { status: 404, headers: { "content-type": "text/html; charset=utf-8", ...HELP_HEADERS } });
  }
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(HELP_HEADERS)) out.headers.set(k, v);
  return out;
}
