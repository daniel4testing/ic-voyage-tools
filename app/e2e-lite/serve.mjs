// barnacle.here/try on this computer, for the tests: the Worker's own code over the built site, with the app from dist-lite.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handleHelp } from "../../worker/src/help.ts";
import { handleTry } from "../../worker/src/try.ts";
import { countTry } from "../../worker/src/try-count.ts";

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), SITE = at("../../worker/help-site"), APP = at("../dist-lite");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const assets = { async fetch(request) {
  const path = new URL(request.url).pathname, name = path.endsWith("/") ? `${path}index.html` : extname(path) ? path : `${path}.html`;
  const file = join(path.startsWith("/try/app/") ? APP : SITE, name);
  return existsSync(file) && statSync(file).isFile() ? new Response(readFileSync(file), { headers: { "content-type": TYPES[extname(file)] ?? "application/octet-stream" } }) : new Response("", { status: 404 });
} };
globalThis.fetch = async () => new Response('{"blockades":[]}'); // never the real game's site
createServer(async (ask, answer) => {
  const request = new Request(`http://localhost:4174${ask.url}`, { method: ask.method, headers: { "sec-fetch-site": ask.headers["sec-fetch-site"] ?? "" } }), res = (ask.url.startsWith("/try/count") ? await countTry(request, {}, 0) : await handleTry(request, assets)) ?? (await handleHelp(request, assets));
  answer.writeHead(res.status, Object.fromEntries(res.headers));
  answer.end(Buffer.from(await res.arrayBuffer()));
}).listen(4174);
