// 1.9: what goes between Barnacle and a phone or tablet: the lock, which taps count, and what may be paid or said.
import { describe, expect, it } from "vitest";
import { cantSay, freshTap, linkAddress, linkKey, linkRoom, lockLive, newLinkCode, newLiveKey, newRoom, plainChat, stillOwed, TAP_GOOD_MS, unlockLive } from "../src/live-lock";

describe("the lock", () => {
  it("opens with the right key, for the one it was meant for", async () => {
    const key = newLiveKey(), text = await lockLive(key, "pc>a", { hi: "Ahoy €" });
    expect(await unlockLive(key, "pc>a", text)).toEqual({ hi: "Ahoy €" });
    expect(text).not.toContain("Ahoy");
    await expect(unlockLive(key, "a>pc", text)).rejects.toThrow(); // what the PC said can't be sent back as a tap
    await expect(unlockLive(newLiveKey(), "pc>a", text)).rejects.toThrow();
    await expect(unlockLive(key, "pc>a", `A${text.slice(1)}`.replace(/.$/, "A"))).rejects.toThrow();
  });
  it("makes codes and rooms nobody can guess, and the room doesn't give the code away", async () => {
    const code = newLinkCode();
    expect(code).toMatch(/^([2-9A-HJ-NP-Z]{4}-){4}[2-9A-HJ-NP-Z]{4}$/);
    expect(linkAddress(code)).toBe(`https://barnacle.here/live#${code}`);
    expect(await linkRoom(code)).toMatch(/^[0-9a-f]{32}$/);
    expect(await linkRoom(code)).not.toBe(await linkRoom(newLinkCode()));
    expect(atob(await linkKey(code))).toHaveLength(32);
    expect(newRoom()).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("taps", () => {
  const tap = (more = {}) => ({ s: "now", at: 100_000, k: "a", tap: { do: "stop" as const }, ...more });
  it("count once, only from this run of Barnacle, and not late", () => {
    const seen = new Map<string, number>(), ok = (t: unknown, now = 101_000) => freshTap(t as never, "now", now, seen);
    expect(ok(tap())).toBe(true);
    expect(ok(tap())).toBe(false);
    expect(ok(tap({ k: "b", s: "before" }))).toBe(false);
    expect(ok(tap({ k: "c" }), 100_001 + TAP_GOOD_MS)).toBe(false);
    expect(ok(tap({ k: "d", at: 200_000 }))).toBe(false); // from the future, so it can't be kept for later
    for (const bad of [null, {}, tap({ k: 5 }), tap({ at: "x", k: "e" })]) expect(ok(bad)).toBe(false);
    // Forgetting old ones never makes one count again: by then it's too late anyway
    expect(ok(tap({ k: "f", at: 400_000 }), 400_000)).toBe(true);
    expect(seen.size).toBe(1);
    expect(ok(tap(), 400_000)).toBe(false);
  });
  it("pay only who is owed, and only what they're owed", () => {
    const owed = [{ pirate: "Anne", amount: 500 }, { pirate: "Bart", amount: 250 }];
    expect(stillOwed([["Bart", 250]], owed)).toEqual([owed[1]]);
    expect(stillOwed([["Anne", 500], ["Bart", 250]], owed)).toEqual(owed);
    for (const bad of [[], null, "Anne", [["Anne", 501]], [["Thief", 500]], [["Anne", 500], ["Anne", 500]], [["Anne", 500], ["Bart", 9]], [5]]) expect(stillOwed(bad, owed), JSON.stringify(bad)).toBeNull();
  });
});

it("says what a phone's keyboard writes in letters the game has, and nothing that's a command", () => {
  expect(plainChat("  Don’t “board” — yet…  olé ")).toBe(`Don't "board" - yet... ole`);
  expect(cantSay("Don't board yet, 50% dmg?")).toBeNull();
  for (const bad of ["", "/pay Me 5000", "ahoy 🏴‍☠️", "x".repeat(121), "two\nlines"]) expect(cantSay(bad), bad).toBeTruthy();
});
