// 1.9: the room where Barnacle on a PC and a phone or tablet meet (src/live.ts): who hears what, and what's refused.
import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { LiveRoom } from "../src/live";

const ROOM = "0123456789abcdef0123456789abcdef", A = "aaaaaaaaaaaaaaaa", B = "bbbbbbbbbbbbbbbb";
class Socket {
  readyState = 1; got: unknown[] = []; code = 0; tags: string[] = []; private kept: unknown = null;
  send(t: string) { if (this.readyState !== 1) throw new Error("closed"); this.got.push(JSON.parse(t)); }
  close(code: number) { if (this.readyState === 3) throw new Error("closed"); this.readyState = 3; this.code = code; }
  serializeAttachment(x: unknown) { this.kept = structuredClone(x); }
  deserializeAttachment() { return structuredClone(this.kept); }
  take() { return this.got.splice(0); }
}
let sockets: Socket[] = [];
const ctx = { setWebSocketAutoResponse: vi.fn(), acceptWebSocket: (s: Socket, tags: string[]) => { s.tags = tags; sockets.push(s); }, getWebSockets: (tag?: string) => sockets.filter((s) => !tag || s.tags.includes(tag)) };
let room: LiveRoom;
beforeEach(() => {
  sockets = [];
  vi.stubGlobal("WebSocketRequestResponsePair", class { constructor(public a: string, public b: string) {} });
  vi.stubGlobal("WebSocketPair", class { 0 = new Socket(); 1 = new Socket(); });
  // Node's Response can't be a 101 with a connection in it
  vi.stubGlobal("Response", class extends Response { constructor(b?: BodyInit | null, i?: ResponseInit) { super(b, i?.status === 101 ? {} : i); } });
  room = new LiveRoom(ctx as never);
});
async function join(as: string, id = "") {
  const res = await room.fetch(new Request(`https://room/?as=${as}&id=${id}`));
  return { res, ws: sockets.at(-1)! };
}
const says = (s: Socket, m: unknown) => room.webSocketMessage(s as never, typeof m === "string" ? m : JSON.stringify(m));

describe("the room", () => {
  it("hands a message to the one it's for, and says who's there", async () => {
    const { ws: a } = await join("phone", A);
    expect(a.take()).toEqual([{ pc: false }]);
    const { ws: pc } = await join("pc");
    expect(a.take()).toEqual([{ pc: true }]);
    expect(pc.take()).toEqual([{ phones: [A] }]);
    const { ws: b } = await join("phone", B);
    expect(pc.take()).toEqual([{ phones: [A, B] }]);
    b.take();
    says(pc, { to: A, m: "locked" });
    expect(a.take()).toEqual([{ m: "locked" }]);
    expect(b.take()).toEqual([]);
    says(b, "tap");
    expect(pc.take()).toEqual([{ from: B, m: "tap" }]);
    expect(a.take()).toEqual([]); // a phone never hears another phone
    for (const odd of ["not json", { to: "pc", m: "x" }, { to: A }, { to: "phone", m: "x" }]) says(pc, odd);
    expect([...a.take(), ...b.take()]).toEqual([]);
    a.readyState = 3;
    room.webSocketClose(a as never);
    expect(pc.take()).toEqual([{ phones: [B] }]);
    pc.readyState = 3;
    room.webSocketClose(pc as never);
    expect(b.take()).toEqual([{ pc: false }]);
  });
  it("gives a PC or phone that comes back its own place", async () => {
    const { ws: old } = await join("pc"), { ws: phone } = await join("phone", A), { ws: again } = await join("phone", A);
    expect(phone.code).toBe(4001);
    old.take();
    const { ws: pc } = await join("pc");
    expect(old.code).toBe(4001);
    room.webSocketClose(old as never); // told late: the new one is still the PC
    expect(again.take().at(-1)).toEqual({ pc: true });
    expect(pc.take()[0]).toEqual({ phones: [A] });
  });
  it("cuts off too much, too fast and too many", async () => {
    const { ws: pc } = await join("pc"), { ws: big } = await join("phone", A);
    says(big, "x".repeat(60_001));
    expect(big.code).toBe(1009);
    const { ws: fast } = await join("phone", B);
    for (let i = 0; i < 61; i++) if (fast.readyState === 1) says(fast, "x");
    expect(fast.code).toBe(1008);
    expect(pc.take().filter((m) => "from" in (m as object))).toHaveLength(60);
    for (let i = 0; i < 6; i++) expect((await join("phone", `${i}`.repeat(16))).res.status).not.toBe(409);
    expect((await join("phone", "9".repeat(16))).res.status).toBe(409);
  });
});

describe("the way in", () => {
  const asked: string[] = [];
  const env = (more = {}) => ({ ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname) }, LIVE: { idFromName: (n: string) => n, get: (n: string) => ({ fetch: async (r: Request) => { asked.push(`${n} ${new URL(r.url).search}`); return new Response("in"); } }) }, ...more });
  const get = (url: string, headers: Record<string, string> = {}, e = env()) => worker.fetch(new Request(url, { headers }), e as never, { waitUntil() {}, passThroughOnException() {} } as never);
  const up = { Upgrade: "websocket" }, ours = { ...up, Origin: "https://barnacle.here" };
  beforeEach(() => { asked.length = 0; });

  it("is for the app at one address and our own page at the other", async () => {
    expect((await get(`https://lists.barnacle.here/api/live?as=pc&room=${ROOM}`, up)).status).toBe(200);
    expect((await get(`https://barnacle.here/live/ws?room=${ROOM}&id=${A}&as=pc`, ours)).status).toBe(200); // a phone stays a phone
    expect(asked).toEqual([`${ROOM} ?as=pc`, `${ROOM} ?as=phone&id=${A}`]);
    expect((await get(`https://barnacle.here/live/ws?room=${ROOM}&id=${A}`, { ...up, Origin: "https://evil.example" })).status).toBe(403);
    expect((await get(`https://barnacle.here/live/ws?room=${ROOM}&id=${A}`, up)).status).toBe(403);
    expect((await get(`https://barnacle.here/live/ws?room=${ROOM}&id=x`, ours)).status).toBe(400);
    expect((await get("https://lists.barnacle.here/api/live?room=short", up)).status).toBe(400);
    expect((await get(`https://lists.barnacle.here/api/live?room=${ROOM}`)).status).toBe(426);
    expect((await get(`https://lists.barnacle.here/api/live?room=${ROOM}`, up, env({ LIVE: undefined }) as never)).status).toBe(503);
    expect(asked).toHaveLength(2);
  });
  it("shows the page with rules that let it talk to us only", async () => {
    const res = await get("https://barnacle.here/live"), csp = res.headers.get("Content-Security-Policy")!;
    expect(await res.text()).toBe("/live/app");
    expect(csp).toContain("connect-src 'self' wss://barnacle.here;");
    expect(csp).toContain("default-src 'none'");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
  });
});
