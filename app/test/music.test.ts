// 2.0: the music bar's own sums and words (src/music.ts)
import { describe, expect, it } from "vitest";
import { lines, progress, type Playing } from "../src/music";
const song: Playing = { title: "Leave Her, Johnny", artist: "The Bilge Rats", playing: true, pos: 60, len: 240, toggle: true, next: true, previous: true };

describe("the music bar", () => {
  it("moves the line along by itself while the song plays, and stops with it", () => {
    expect(progress(song, 0)).toBe(0.25);
    expect(progress(song, 60_000)).toBe(0.5);
    expect(progress({ ...song, playing: false }, 60_000)).toBe(0.25);
    expect(progress(song, 9_999_000)).toBe(1);
  });
  it("shows no line for a live stream or a strange answer", () => {
    expect(progress({ ...song, len: 0 }, 5000)).toBe(0);
    expect(progress({ ...song, pos: -5 }, 0)).toBe(0);
    expect(progress({ ...song, len: NaN }, 0)).toBe(0);
  });
  it("says it's paused, and copes with players that leave the artist or the title out", () => {
    expect(lines(song)).toEqual(["Leave Her, Johnny", "The Bilge Rats"]);
    expect(lines({ ...song, playing: false })).toEqual(["Leave Her, Johnny", "Paused · The Bilge Rats"]);
    expect(lines({ ...song, artist: "", playing: false })).toEqual(["Leave Her, Johnny", "Paused"]);
    expect(lines({ ...song, title: " ", artist: "" })).toEqual(["Something without a name", ""]);
  });
});
