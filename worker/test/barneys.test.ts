// 1.7: the Barneys on Discord profiles: which one shows, the picture's address, and the admin page's buttons.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILT_IN, choose, covers, gifProblem } from "../src/barneys";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { signSession } from "../src/session";

const ADMIN = "100000000000000009", SECRET = "session-secret";
const secs = () => Math.floor(Date.now() / 1000);
const builtIn = (id: string) => readFileSync(new URL(`../help-site/img/discord-barney-${id}.gif`, import.meta.url));

function setup(migrated = true) {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) {
    if (migrated || !f.startsWith("0011")) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  }
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...v) => statement(sql, v),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { raw.prepare(sql).run(...params); return { meta: {} }; },
  });
  const ASSETS = { fetch: async (r: Request) => {
    const m = new URL(r.url).pathname.match(/^\/img\/discord-barney-(\w+)\.gif$/);
    return m ? new Response(builtIn(m[1])) : new Response("nope", { status: 404 });
  } };
  const env = { DB: { prepare: (sql: string) => statement(sql), batch: async (all: DbStatement[]) => { for (const s of all) await s.run(); } } as Db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS };
  const cookie = (uid: string) => signSession({ uid, name: "Primer", exp: secs() + 3600, checked: secs(), kind: "admin" }, SECRET);
  let signed: Promise<string> | undefined;
  const admin = async (path: string, form?: Record<string, string | File>, uid = ADMIN) => {
    const c = uid === ADMIN ? await (signed ??= cookie(uid)) : await cookie(uid);
    let body: FormData | undefined;
    if (form) { body = new FormData(); for (const [k, v] of Object.entries(form)) body.set(k, v); }
    return worker.fetch(new Request(`https://lists.example${path}`, { method: form ? "POST" : "GET", headers: { Cookie: `ivt_session=${encodeURIComponent(c)}` }, body, redirect: "manual" }), env as never);
  };
  const token = async () => (await (await admin("/admin")).text()).match(/name="t" value="([0-9a-f]+)"/)![1];
  const act = async (form: Record<string, string | File>) => admin("/admin/do", { t: await token(), ...form });
  const shown = async (channel = "all", slot = "usual") => {
    const r = await worker.fetch(new Request(`https://barnacle.here/barney/${channel}/${slot}/${new Date().toISOString().slice(0, 10)}-14.gif`), env as never);
    return { type: r.headers.get("content-type"), bytes: Buffer.from(await r.arrayBuffer()), status: r.status };
  };
  return { raw, env, admin, act, shown };
}
/** A 512 × 512 GIF header with something to tell it apart; enough for the checks. */
const gif = (mark: number, w = 512, h = 512, size = 64) => {
  const b = new Uint8Array(size).fill(mark);
  b.set([...new TextEncoder().encode("GIF89a"), w & 255, w >> 8, h & 255, h >> 8]);
  return b;
};
const file = (b: Uint8Array) => new File([b as Uint8Array<ArrayBuffer>], "b.gif", { type: "image/gif" });
const is = (a: Buffer, b: Uint8Array) => a.equals(Buffer.from(b));

describe("which Barney shows", () => {
  const santa = { id: 1, barney: "santa", slot: "usual" as const, from_day: "12-15", to_day: "01-06", yearly: 1 };
  it("Santa runs over New Year, first and last day included", () => {
    expect(["2026-12-14", "2026-12-15", "2026-12-31", "2027-01-01", "2027-01-06", "2027-01-07", "2027-07-01"].map((d) => covers(santa, d)))
      .toEqual([false, true, true, true, true, false, false]);
    expect(covers({ from_day: "2026-10-25", to_day: "2026-10-31", yearly: 0 }, "2027-10-28")).toBe(false);
  });
  it("New Year goes over Santa on its two days only", () => {
    const newyear = { id: 2, barney: "newyear", slot: "usual" as const, from_day: "2026-12-31", to_day: "2027-01-01", yearly: 0 };
    expect(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-07", "2027-12-31"].map((d) => choose("usual", "all", d, 100, [], [santa, newyear])))
      .toEqual(["santa", "newyear", "newyear", "santa", "calm", "santa"]);
  });
  it("shown now beats the schedule, the beta's own beats everyone's, and the newest schedule wins", () => {
    const later = { ...santa, id: 2, barney: "ux" };
    expect(choose("usual", "all", "2026-12-20", 100, [], [santa, later])).toBe("ux");
    expect(choose("blockade", "all", "2026-12-20", 100, [], [santa])).toBe("cannon");
    expect(choose("usual", "all", "2026-07-01", 100, [], [santa])).toBe("calm");
    expect([choose("kraken", "all", "2026-12-20", 100, [], [santa]), choose("shoppe", "all", "2026-12-20", 100, [], [santa])]).toEqual(["tentacles", "coins"]);
    const forced = [{ channel: "beta" as const, barney: "b", until: 200 }, { channel: "all" as const, barney: "a", until: null }];
    expect(choose("blockade", "all", "2026-12-20", 100, forced, [santa])).toBe("a");
    expect(choose("usual", "beta", "2026-12-20", 100, forced, [santa])).toBe("b");
    expect(choose("usual", "beta", "2026-12-20", 200, forced, [santa])).toBe("a"); // the 24 hours are over
  });
  it("only square GIFs of a sensible size", () => {
    expect(gifProblem(gif(1))).toBeNull();
    for (const id of Object.keys(BUILT_IN)) expect(gifProblem(builtIn(id)), id).toBeNull();
    expect(gifProblem(gif(1, 512, 300))).toMatch(/square/);
    expect(gifProblem(gif(1, 64, 64))).toMatch(/64/);
    expect(gifProblem(gif(1, 512, 512, 1_000_001))).toMatch(/1 MB/);
    expect(gifProblem(new TextEncoder().encode("<svg onload=alert(1)></svg>"))).toMatch(/isn't a GIF/);
  });
});

describe("the picture's address", () => {
  it("gives a GIF, also before the tables are there, and nothing for other addresses", async () => {
    const { shown, env } = setup(false);
    const r = await shown("all", "blockade");
    expect(r.type).toBe("image/gif");
    expect(is(r.bytes, builtIn("cannon"))).toBe(true);
    expect(is((await shown("beta", "kraken")).bytes, builtIn("tentacles"))).toBe(true);
    expect(is((await shown("all", "shoppe")).bytes, builtIn("coins"))).toBe(true);
    for (const p of ["/barney/all/usual/x.gif", "/barney/me/usual/2026-12-25-14.gif", "/barney/all/usual/2026-12-25-14.svg"]) {
      expect((await worker.fetch(new Request(`https://barnacle.here${p}`), env as never)).status, p).toBe(404);
    }
  });
});

describe("the admin page's Barneys", () => {
  it("upload, try in the beta, show to everyone, stop, delete", async () => {
    const { act, admin, shown, raw } = setup();
    raw.exec("DELETE FROM barney_schedule"); // whatever today's date is
    expect((await act({ action: "barney-upload", name: "Pumpkin", gif: file(gif(7)) })).status).toBe(303);
    const { id } = raw.prepare("SELECT id FROM barney_art").get() as { id: string };
    expect(is((await shown()).bytes, builtIn("calm"))).toBe(true); // uploading shows it to nobody
    expect(is(Buffer.from(await (await admin(`/admin/barney/${id}.gif`)).arrayBuffer()), gif(7))).toBe(true);

    await act({ action: "barney-beta", id });
    expect(is((await shown("beta")).bytes, gif(7))).toBe(true);
    expect(is((await shown("all")).bytes, builtIn("calm"))).toBe(true);

    const asked = await act({ action: "barney-all", id, name: "Pumpkin" });
    expect(asked.status).toBe(200);
    expect(await asked.text()).toContain("Show Pumpkin on every player's Discord profile");
    expect(is((await shown("all")).bytes, builtIn("calm"))).toBe(true); // not before "Yes"
    await act({ action: "barney-all", id, sure: "1" });
    expect(is((await shown("all", "blockade")).bytes, gif(7))).toBe(true);
    expect(await (await admin("/admin")).text()).toContain("is showing to <b>everyone</b>");
    await act({ action: "barney-stop", id: "all" });
    expect(is((await shown("all")).bytes, builtIn("calm"))).toBe(true);

    await act({ action: "barney-delete", id, sure: "1" });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM barney_art").get()).toEqual({ n: 0 });
    expect(is((await shown("beta")).bytes, builtIn("calm"))).toBe(true);
  });

  it("the schedule: added, shown, removed; bad dates are refused", async () => {
    const { act, admin, shown, raw } = setup();
    expect(raw.prepare("SELECT barney, from_day, to_day FROM barney_schedule").all()).toEqual([{ barney: "santa", from_day: "12-15", to_day: "01-06" }]);
    raw.exec("DELETE FROM barney_schedule");
    const today = new Date().toISOString().slice(0, 10);
    expect((await act({ action: "barney-schedule", id: "cannon", slot: "usual", from: today, to: today, yearly: "1" })).status).toBe(303);
    expect(is((await shown()).bytes, builtIn("cannon"))).toBe(true);
    const row = raw.prepare("SELECT id, from_day FROM barney_schedule").get() as { id: number; from_day: string };
    expect(row.from_day).toBe(today.slice(5));
    await act({ action: "barney-unschedule", id: String(row.id) });
    expect(is((await shown()).bytes, builtIn("calm"))).toBe(true);
    for (const bad of [{ from: "2026-02-31", to: "2026-03-01" }, { from: "2026-03-02", to: "2026-03-01" }, { from: "", to: "" }]) {
      expect((await act({ action: "barney-schedule", id: "calm", slot: "usual", ...bad })).status).toBe(400);
    }
    expect((await act({ action: "barney-schedule", id: "nope", slot: "usual", from: today, to: today })).status).toBe(400);
    expect(await (await admin("/admin")).text()).toContain("Nothing scheduled");
  });

  it("only the admin, only with the page's own form, and names are escaped", async () => {
    const { admin, act, raw } = setup();
    expect((await admin("/admin/barney/calm.gif", undefined, "100000000000000001")).status).toBe(403);
    expect((await admin("/admin/do", { t: "0".repeat(32), action: "barney-beta", id: "calm" })).status).toBe(400);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM barney_now").get()).toEqual({ n: 0 });
    await act({ action: "barney-upload", name: "<b>x</b>", gif: file(gif(1)) });
    expect(await (await admin("/admin")).text()).not.toContain("<b><b>x</b>");
    expect((await act({ action: "barney-delete", id: "calm", sure: "1" })).status).toBe(400);
  });

  it("before the tables are there, the admin page still opens and says what's missing", async () => {
    const { admin } = setup(false);
    const r = await admin("/admin");
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("0011_barneys.sql");
  });
});
