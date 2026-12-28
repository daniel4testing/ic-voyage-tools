// 2.0: Barney's surprise songs, when they come and that your music always comes back (src/surprise.ts)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Playing } from "../src/music";
import LINES from "../src/songs/lines.json";
import { CHANCE, SONGS, pick, startSurprise, type SongId } from "../src/surprise";

const song = (over: Partial<Playing> = {}): Playing => ({ title: "One", artist: "Rats", playing: true, pos: 0, len: 200, toggle: true, next: true, previous: true, ...over });
let presses: string[], shown: (Playing | null)[], said: string[], played: SongId[], free: boolean, dice: number, last: { at: number; song: string } | null, done: () => void, stopped: number, loads: boolean;
const setup = () => startSurprise({
  press: (b) => presses.push(b), show: (n, says) => { shown.push(n); if (says) said.push(says); }, free: () => free, where: () => "pillage", last: () => last, random: () => dice,
  played: (at, s) => { played.push(s); last = { at, song: s }; },
  load: async () => (loads ? { start: (e) => { done = e; }, stop: () => { stopped++; } } : null),
});
const settle = () => vi.advanceTimersByTimeAsync(0);
/** "One" is heard to its end and "Two" starts */
const nextSong = async (s: ReturnType<typeof setup>, over: Partial<Playing> = {}) => {
  s.feed(song());
  await vi.advanceTimersByTimeAsync(199_000);
  s.feed(song({ title: "Two", ...over }));
  await settle();
};
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-28T12:00:00Z")); presses = []; shown = []; said = []; played = []; free = true; dice = 0; last = null; stopped = 0; loads = true; });
afterEach(() => vi.useRealTimers());

describe("Barney's surprise songs", () => {
  it("pauses, plays Barney's song in the bar, and puts the music back on", async () => {
    const s = setup();
    await nextSong(s);
    expect(presses).toEqual(["toggle"]);
    expect(played).toEqual([]); // not before the player really paused
    s.feed(song({ title: "Two", playing: false, pos: 0.5 }));
    expect(played).toHaveLength(1);
    expect(shown.at(-1)?.title).toBe(SONGS[played[0]]);
    done();
    expect(presses).toEqual(["toggle", "toggle"]);
    s.feed(song({ title: "Two", pos: 0.5 }));
    expect(shown.at(-1)).toMatchObject({ title: "Two", playing: true });
  });
  it("shows Barney's words while he says them, and none after he's sent off", async () => {
    const s = setup();
    await nextSong(s); // the first one that fits a pillage
    s.feed(song({ title: "Two", playing: false }));
    const words = LINES[played[0]].map((l) => l.text);
    expect(words.length).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(LINES[played[0]][0].to * 1000 - 10);
    expect(said).toEqual(words.slice(0, 1));
    s.press("next");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(said).toEqual(words.slice(0, 1));
  });
  it("is rare", async () => {
    dice = CHANCE;
    await nextSong(setup());
    expect(presses).toEqual([]);
  });
  it("doesn't come when you skip a song, in a battle, or within half an hour of the last one", async () => {
    const s = setup();
    s.feed(song());
    await vi.advanceTimersByTimeAsync(60_000);
    s.feed(song({ title: "Two" }));
    await settle();
    free = false;
    await nextSong(setup());
    free = true;
    last = { at: Date.now() - 20 * 60_000, song: "theme" };
    await nextSong(setup());
    expect(presses).toEqual([]);
  });
  it("leaves films, live streams and players that can't pause alone", async () => {
    for (const over of [{ len: 5400 }, { len: 0 }, { toggle: false }, { playing: false }]) await nextSong(setup(), over);
    expect(presses).toEqual([]);
  });
  it("comes when the player says the song starts over before it says its name", async () => {
    const s = setup();
    s.feed(song());
    await vi.advanceTimersByTimeAsync(199_500);
    s.feed(song({ pos: 0 }));
    s.feed(song({ title: "Two" }));
    await settle();
    expect(presses).toEqual(["toggle"]);
  });
  it("doesn't touch the music when Barney's song can't be played", async () => {
    loads = false;
    await nextSong(setup());
    expect(presses).toEqual([]);
  });
  it("gives way when you start the music or close the player yourself", async () => {
    for (const you of [song({ title: "Two" }), null]) {
      last = null; presses = []; stopped = 0;
      const s = setup();
      await nextSong(s);
      s.feed(song({ title: "Two", playing: false }));
      s.feed(you);
      expect(stopped).toBe(1);
      expect(presses).toEqual(["toggle"]);
      expect(shown.at(-1)).toEqual(you);
    }
  });
  it("stops for a warning, and undoes a pause that was already asked for", async () => {
    let s = setup();
    await nextSong(s);
    s.feed(song({ title: "Two", playing: false }));
    s.stop();
    expect([stopped, presses.length]).toEqual([1, 2]);
    last = null; presses = []; played = [];
    s = setup();
    await nextSong(s);
    s.stop();
    s.feed(song({ title: "Two", playing: false }));
    expect(presses).toEqual(["toggle", "toggle"]);
    expect(played).toEqual([]);
  });
  it("gives up when the player doesn't pause", async () => {
    const s = setup();
    await nextSong(s);
    await vi.advanceTimersByTimeAsync(7_000);
    s.feed(song({ title: "Two", playing: false })); // you, later
    expect(played).toEqual([]);
    expect(presses).toEqual(["toggle"]);
  });
  it("can be heard from Settings with nothing playing, and doesn't start music that was paused", async () => {
    const s = setup();
    s.feed(song({ playing: false }));
    s.hear();
    await settle();
    expect(played).toHaveLength(1);
    done();
    expect(presses).toEqual([]);
  });
  it("any button on the bar sends Barney off", async () => {
    const s = setup();
    s.press("next");
    await nextSong(s);
    s.feed(song({ title: "Two", playing: false }));
    s.press("next");
    expect(presses).toEqual(["next", "toggle", "toggle"]);
    expect(stopped).toBe(1);
  });
  it("fits what you're doing half the time, and is never the same twice in a row", () => {
    const count = (where: "pillage" | "smh" | "shoppes", before: string | null) => {
      const seen = new Set<string>();
      for (let a = 0; a < 1; a += 0.1) for (let b = 0; b < 1; b += 0.1) { let n = 0; seen.add(pick(where, before, () => (n++ ? b : a))); }
      return [...seen].sort();
    };
    expect(count("pillage", null)).toEqual(["gunning", "pillage", "salsa", "secret", "theme"]);
    expect(count("smh", "salsa")).toEqual(["gunning", "kraken", "secret", "theme"]);
    expect(count("shoppes", "shoppes")).toEqual(["salsa", "secret", "theme"]);
  });
});
