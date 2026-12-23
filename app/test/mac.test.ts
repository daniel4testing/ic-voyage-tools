import { describe, expect, it } from "vitest";
import { pirateFromLog, piratePlayed, piratesPlaying, type MacGame } from "../src/macclient";
import { isMacAgent, macWords } from "../src/platform";

const T = 1_797_000_000_000;
const log = (name: string, modified_ms: number) => ({ path: `/Users/me/Documents/${name}`, modified_ms });
const game = (logs: MacGame["logs"], started_ms: number | null = T): MacGame => ({ open: true, in_front: true, started_ms, logs });

describe("who's playing, from the chat logs' names", () => {
  it("reads the pirate and ocean", () => {
    expect(pirateFromLog("/Users/me/Documents/Pengybr_emerald_peng")).toEqual({ pirate: "Pengybr", ocean: "Emerald" });
    expect(pirateFromLog("/Users/me/some-east_cerulean_")).toEqual({ pirate: "Some-East", ocean: "Cerulean" });
    for (const no of ["/Users/me/notes_2026_x", "/Users/me/Pengybr_emerald", "/Users/Pengybr_emerald_x/file.txt"]) expect(pirateFromLog(no)).toBeNull();
  });

  it("only counts logs written since the game was opened", () => {
    const g = game([log("Tange_emerald_a", T - 5000), log("Pengybr_emerald_a", T + 9000), log("Pengybr_emerald_b", T + 1000)]);
    expect(piratesPlaying(g).map((p) => p.pirate)).toEqual(["Pengybr"]);
    expect(piratesPlaying({ ...g, open: false })).toEqual([]);
    expect(piratesPlaying(game([log("Tange_emerald_a", T - 5000)]))).toEqual([]);
  });

  it("trusts only the newest log when the start of the game isn't known", () => {
    expect(piratesPlaying(game([log("Tange_emerald_a", 5), log("Pengybr_emerald_a", 9)], null)).map((p) => p.pirate)).toEqual(["Pengybr"]);
  });

  it("follows another pirate once the first has gone quiet, without flipping between two busy games", () => {
    const at = (peng: number, tange: number) => piratesPlaying(game([log("Pengybr_emerald_a", T + peng), log("Tange_emerald_a", T + tange)]));
    const peng = { pirate: "Pengybr", ocean: "Emerald" };
    expect(piratePlayed(at(1000, 0), null)?.pirate).toBe("Pengybr");
    expect(piratePlayed(at(1000, 30_000), peng)?.pirate).toBe("Pengybr");
    expect(piratePlayed(at(1000, 90_000), peng)?.pirate).toBe("Tange");
    expect(piratePlayed([], peng)).toBeNull();
  });
});

describe("the Mac's words", () => {
  it("knows a Mac", () => {
    expect(isMacAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)")).toBe(true);
    expect(isMacAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
    expect(isMacAgent(undefined)).toBe(false);
  });
  it("says Mac for PC", () => {
    expect(macWords("Kept on this PC.")).toBe("Kept on this Mac.");
    expect(macWords("Sign out on every PC")).toBe("Sign out on every computer");
  });
});
