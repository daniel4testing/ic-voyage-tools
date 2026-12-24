// 1.8: adding a blocklist file's pirates, and typing /mute without ever running unattended.
import { describe, expect, it } from "vitest";
import { MUTE_AWAY_MS, MUTE_EVERY_MS, muteAll, muteTime, type MuteHost } from "../src/mutes";
import { notListed } from "../src/lists";

/** A pretend PC with its own clock. `input` is when someone last touched the keyboard or mouse, Barnacle's typing included. */
function pc(over: Partial<MuteHost> = {}, eachTick: (w: World) => void = () => {}) {
  const w: World = { t: 1_000_000, input: 1_000_000, typed: [], done: [], waits: [], stop: false };
  const host: MuteHost = {
    type: async (p) => { w.typed.push([p, w.t]); w.t += 300; w.input = w.t; },
    idleSeconds: async () => Math.floor((w.t - w.input) / 1000),
    inPuzzle: () => false,
    blocked: () => null,
    stopped: () => w.stop,
    garbled: () => false,
    done: (p) => { w.done.push(p); },
    waiting: (why) => { if (why && w.waits.at(-1) !== why) w.waits.push(why); },
    sleep: async (ms) => { w.t += ms; if (w.t > 1e9) throw new Error("ran forever"); eachTick(w); },
    now: () => w.t,
    ...over,
  };
  return { w, host };
}
interface World { t: number; input: number; typed: [string, number][]; done: string[]; waits: string[]; stop: boolean }
const names = (n: number) => Array.from({ length: n }, (_, i) => `P${i}`);

describe("notListed", () => {
  it("leaves out who's already on the list, on that ocean only", () => {
    const e = (pirate: string, ocean: string) => ({ pirate, ocean, addedAt: 0 });
    const want = [e("Abe", "Emerald"), e("Cat", "Emerald"), e("Zed", "Emerald")];
    expect(notListed(want, [e("abe", "Emerald"), e("Cat", "Cerulean")]).map((x) => x.pirate)).toEqual(["Cat", "Zed"]);
  });
});

describe("muteTime", () => {
  it("is in whole minutes", () => {
    expect(muteTime(3)).toBe("about a minute");
    expect(muteTime(100)).toBe("about 5 minutes");
  });
});

describe("muteAll", () => {
  it("types each one once, spaced out, after the click's 2 seconds", async () => {
    const { w, host } = pc();
    expect(await muteAll(["Abe", "Cat", "Zed"], host)).toBeNull();
    expect(w.typed.map(([p]) => p)).toEqual(["Abe", "Cat", "Zed"]);
    expect(w.done).toEqual(["Abe", "Cat", "Zed"]);
    expect(w.typed[0][1] - 1_000_000).toBeGreaterThanOrEqual(2000);
    for (let i = 1; i < 3; i++) expect(w.typed[i][1] - w.typed[i - 1][1]).toBeGreaterThanOrEqual(MUTE_EVERY_MS);
  });

  it("stops typing after 5 minutes without the player, though its own typing resets Windows' idle clock", async () => {
    const { w, host } = pc({}, (x) => { if (x.t > 1_000_000 + 3 * MUTE_AWAY_MS) x.stop = true; });
    expect(await muteAll(names(500), host)).toBe("Stopped.");
    expect(w.waits.at(-1)).toMatch(/are you there/);
    expect(w.typed.at(-1)![1] - 1_000_000).toBeLessThanOrEqual(MUTE_AWAY_MS + 1000);
    expect(w.typed.length).toBeGreaterThan(80);
  });

  it("carries on when the player comes back, and keeps going while they're around", async () => {
    let next = 1_000_000 + 2 * MUTE_AWAY_MS;
    const { w, host } = pc({}, (x) => { if (x.t >= next) { x.input = x.t; next = x.t + 60_000; } });
    expect(await muteAll(names(300), host)).toBeNull();
    expect(w.done).toHaveLength(300);
    expect(w.waits.filter((x) => /are you there/.test(x))).toHaveLength(1);
  });

  it("never types within 2 seconds of the player typing", async () => {
    const mine: number[] = [];
    const { w, host } = pc({}, (x) => { if (x.t < 1_060_000 && x.t % 7 === 0) { x.input = x.t; mine.push(x.t); } });
    await muteAll(names(10), host);
    for (const [, at] of w.typed) for (const m of mine) expect(at < m || at - m >= 2000).toBe(true);
  });

  it("waits for a puzzle, and for the game to be in front again", async () => {
    let refused = 0;
    const { w, host } = pc();
    const type = host.type;
    host.inPuzzle = () => w.t < 1_020_000;
    host.type = async (p) => { if (w.t < 1_040_000) { refused++; throw "not_in_front"; } return type(p); };
    expect(await muteAll(["Abe"], host)).toBeNull();
    expect(refused).toBeGreaterThan(3);
    expect(w.typed).toHaveLength(1);
    expect(w.waits.join()).toMatch(/puzzle.*front/);
  });

  it("types a garbled one again once, then stops", async () => {
    let bad = 1;
    const once = pc({ garbled: () => false });
    let asked = 0;
    once.host.garbled = () => ++asked % 2 === 0 && bad-- > 0; // the second time it's asked is after typing
    expect(await muteAll(["Abe"], once.host)).toBeNull();
    expect(once.w.typed).toHaveLength(2);
    expect(once.w.done).toEqual(["Abe"]);
    const always = pc();
    let n = 0;
    always.host.garbled = () => ++n % 2 === 0;
    expect(await muteAll(["Abe", "Cat"], always.host)).toMatch(/couldn't read/);
    expect(always.w.typed).toHaveLength(2);
    expect(always.w.done).toEqual([]);
  });

  it("stops when another pirate is being played, or when typing fails", async () => {
    const a = pc();
    a.host.blocked = () => (a.w.done.length ? "Stopped: other pirate." : null);
    expect(await muteAll(["Abe", "Cat"], a.host)).toBe("Stopped: other pirate.");
    expect(a.w.done).toEqual(["Abe"]);
    const b = pc({ type: async () => { throw "Abe's game window isn't open."; } });
    expect(await muteAll(["Abe"], b.host)).toMatch(/isn't open/);
  });
});
