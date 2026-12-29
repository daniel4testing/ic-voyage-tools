// 1.8: Barnacle Lite, the app as a web page at barnacle.here/try. The page is built by scripts/try-page.mjs and the app in it
// by `npm run lite` in app/. Neither sends us anything from a chat log. The app asks for one thing, an ocean's public blockade
// list, which a browser may not read from the game's own site. The page adds to anonymous daily totals (try-count.ts).
const PAGE = "/try", APP = "/try/app/";
const OCEANS = ["emerald", "meridian", "cerulean"]; // the oceans with blockades
const FRESH = 300; // seconds one copy of the list does for everybody

const headers = (policy: string) => ({ "Content-Security-Policy": policy, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
const PAGE_HEADERS = headers("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
// Its own scripts only, and it can connect to nothing but this address: that's what keeps a chat log on the computer
const APP_HEADERS = headers("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'");

async function blockades(ocean: string): Promise<Response> {
  const no = (status: number) => new Response("", { status, headers: { "Cache-Control": "no-store" } });
  if (!OCEANS.includes(ocean)) return no(404);
  const res = await fetch(`https://${ocean}.puzzlepirates.com/yoweb/blockade/json.wm`, {
    headers: { "User-Agent": "Barnacle/1 (helper app for Puzzle Pirates; blockade list, at most once in five minutes)" }, signal: AbortSignal.timeout(8000),
    cf: { cacheTtl: FRESH, cacheEverything: true },
  } as RequestInit).catch(() => null);
  if (!res?.ok) return no(502);
  return new Response(res.body, { headers: { "content-type": "application/json; charset=utf-8", "Cache-Control": `max-age=${FRESH}`, "X-Content-Type-Options": "nosniff" } });
}

/** Null: the address isn't one of these. */
export async function handleTry(request: Request, assets: Fetcher | undefined): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname;
  if ((path !== PAGE && !path.startsWith(`${PAGE}/`)) || !assets || (request.method !== "GET" && request.method !== "HEAD")) return null;
  if (path === `${PAGE}/`) return Response.redirect(`${url.origin}${PAGE}`, 301);
  if (path === "/try/blockades") return blockades(url.searchParams.get("ocean") ?? "");
  const res = await assets.fetch(new Request(`${url.origin}${path}`, { method: request.method, headers: request.headers }));
  if (res.status === 404) return null; // the help site's own "not here"
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(path.startsWith(APP) ? APP_HEADERS : PAGE_HEADERS)) out.headers.set(k, v);
  // The files in assets/ have their contents in their names
  out.headers.set("Cache-Control", path.startsWith(`${APP}assets/`) ? "public, max-age=31536000, immutable" : "no-cache");
  return out;
}
