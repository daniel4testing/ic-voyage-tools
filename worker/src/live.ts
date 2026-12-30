// 1.9: Barnacle on a phone or tablet, live (barnacle.here/live). The app on the PC and the page on the phone meet in a room
// here, and what one says is handed to the other. Everything between them is locked by the app and the page (AES-GCM), and the
// keys are never sent here, so this can't read any of it. Nothing is stored or logged, and there's no sign-in: a room's name
// is 128 random bits that only the PC and its phones know.
import { tooFast, type LimitEnv } from "./gate";

export interface LiveEnv extends LimitEnv { LIVE?: DurableObjectNamespace; ASSETS?: Fetcher }

const MOST_PHONES = 6, MOST_TEXT = 60_000;
/** How much one end may say: more than this in ten seconds and it's cut off. */
const EACH = 10_000, MOST_SAID = 60;
interface Seat { as: "pc" | "phone"; id: string; since: number; said: number }

const refuse = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } });
export const isRoom = (s: string | null): s is string => /^[0-9a-f]{32}$/.test(s ?? "");
export const isPhoneId = (s: string | null): s is string => /^[0-9a-f]{16}$/.test(s ?? "");

/** One room: a PC and its phones. Cloudflare puts it to sleep between messages and keeps the connections. */
export class LiveRoom {
  constructor(private ctx: DurableObjectState) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch(request: Request): Promise<Response> {
    const q = new URL(request.url).searchParams, as = q.get("as") === "pc" ? "pc" : "phone", id = as === "pc" ? "" : q.get("id") ?? "";
    // The newest connection counts: a PC or phone that comes back takes its own place again
    for (const old of this.ctx.getWebSockets(as === "pc" ? "pc" : id)) this.shut(old, 4001, "replaced");
    if (as === "phone" && this.phones().length >= MOST_PHONES) return refuse(409, "full");
    const { 0: theirs, 1: ours } = new WebSocketPair();
    this.ctx.acceptWebSocket(ours, as === "pc" ? ["pc"] : ["phone", id]);
    ours.serializeAttachment({ as, id, since: Date.now(), said: 0 } satisfies Seat);
    if (as === "phone") say(ours, { pc: this.open("pc").length > 0 });
    this.tellWhosHere(as);
    return new Response(null, { status: 101, webSocket: theirs });
  }

  webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    const seat = ws.deserializeAttachment() as Seat | null;
    if (!seat || typeof text !== "string" || text.length > MOST_TEXT) return this.leave(ws, 1009, "too big");
    const now = Date.now(), fresh = now - seat.since > EACH;
    const next: Seat = { ...seat, since: fresh ? now : seat.since, said: fresh ? 1 : seat.said + 1 };
    ws.serializeAttachment(next);
    if (next.said > MOST_SAID) return this.leave(ws, 1008, "too fast");
    if (seat.as === "phone") { for (const pc of this.open("pc")) say(pc, { from: seat.id, m: text }); return; }
    let to: unknown, m: unknown;
    try { ({ to, m } = JSON.parse(text) as { to?: unknown; m?: unknown }); } catch { return; }
    if (typeof to !== "string" || !isPhoneId(to) || typeof m !== "string") return;
    for (const phone of this.open(to)) say(phone, { m });
  }
  webSocketClose(ws: WebSocket) { this.gone(ws); }
  webSocketError(ws: WebSocket) { this.gone(ws); }

  /** Connections that are open: one that was shut can still be in the list for a moment. */
  private open = (tag: string) => this.ctx.getWebSockets(tag).filter((w) => w.readyState === 1);
  private phones = () => [...new Set(this.open("phone").map((w) => (w.deserializeAttachment() as Seat).id))];
  private shut(ws: WebSocket, code: number, why: string) { try { ws.close(code, why); } catch { /* already closed */ } }
  private leave(ws: WebSocket, code: number, why: string) { this.shut(ws, code, why); this.gone(ws); }
  private gone(ws: WebSocket) {
    const seat = ws.deserializeAttachment() as Seat | null;
    this.shut(ws, 1000, "");
    if (seat) this.tellWhosHere(seat.as);
  }
  /** The PC sends nothing while no phone is here, and a phone says so when the PC isn't. */
  private tellWhosHere(changed: Seat["as"]) {
    const pcs = this.open("pc"), ids = this.phones();
    for (const pc of pcs) say(pc, { phones: ids });
    if (changed === "pc") for (const phone of this.open("phone")) say(phone, { pc: pcs.length > 0 });
  }
}
const say = (ws: WebSocket, what: unknown) => { try { ws.send(JSON.stringify(what)); } catch { /* gone meanwhile */ } };

/** Into a room, as the app (lists.barnacle.here/api/live) or as the page (barnacle.here/live/ws). */
async function enter(request: Request, env: LiveEnv, as: "pc" | "phone"): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return refuse(426, "This address is only for Barnacle.");
  const url = new URL(request.url), room = url.searchParams.get("room"), id = url.searchParams.get("id");
  if (!isRoom(room) || (as === "phone" && !isPhoneId(id))) return refuse(400, "That isn't a room.");
  if (!env.LIVE) return refuse(503, "off");
  // 20 connections a minute from one address. Cloudflare counts them in memory, and nothing is stored
  if (await tooFast(env, "/api/notify", `live:${request.headers.get("CF-Connecting-IP") ?? ""}`)) return refuse(429, "Too many tries. Wait a minute.");
  const inside = new URL(`https://room/?as=${as}${as === "phone" ? `&id=${id}` : ""}`);
  return env.LIVE.get(env.LIVE.idFromName(room)).fetch(new Request(inside, { headers: { Upgrade: "websocket" } }));
}
export const handleLiveApi = (request: Request, env: LiveEnv) => enter(request, env, "pc");

const FILES: Record<string, string> = { "/live": "/live/app", "/live/": "/live/app", "/live/app.js": "/live/app.js", "/live/app.css": "/live/app.css" };
/** Null: the address isn't one of the live page's. */
export async function handleLivePage(request: Request, env: LiveEnv): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname;
  if (path === "/live/ws") {
    // Only our own page: a browser always says which page is asking
    if (request.headers.get("Origin") !== url.origin) return refuse(403, "Only barnacle.here/live can use this.");
    return enter(request, env, "phone");
  }
  const file = FILES[path];
  if (!file || !env.ASSETS || (request.method !== "GET" && request.method !== "HEAD")) return null;
  const res = await env.ASSETS.fetch(new Request(`${url.origin}${file}`)), out = new Response(res.body, res);
  for (const [k, v] of Object.entries({
    "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self' ${url.origin.replace(/^http/, "ws")}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-cache",
  })) out.headers.set(k, v);
  return out;
}
