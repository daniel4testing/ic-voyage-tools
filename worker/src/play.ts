// barnacle.here/play: the kids' game (docs/site/play). It runs its own script, sends nothing and can't connect to anything.
const PLAY_HEADERS = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
};
const FILES: Record<string, string> = { "/play": "/play/page", "/play/": "/play/page", "/play/game.js": "/play/game.js", "/play/game.css": "/play/game.css", "/play/share.png": "/play/share.png" };

/** Null: the address isn't one of the game's. */
export async function handlePlayPage(request: Request, env: { ASSETS?: Fetcher }): Promise<Response | null> {
  const url = new URL(request.url), file = FILES[url.pathname];
  if (!file || !env.ASSETS || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const res = await env.ASSETS.fetch(new Request(`${url.origin}${file}`)), out = new Response(res.body, res);
  for (const [k, v] of Object.entries(PLAY_HEADERS)) out.headers.set(k, v);
  return out;
}
