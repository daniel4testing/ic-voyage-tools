// When Barney's little boat sails by (src/waiting.ts).
import { expect, it } from "vitest";
import { FIRST_MS, FOUND_MS, UNTIL_FOUND_MS, boatDue } from "../src/waiting";

const now = 1_800_000_000_000;
it("comes a few minutes after Barnacle opens, not at once", () => {
  expect(boatDue(now, now - FIRST_MS + 1000, 0, false)).toBe(false);
  expect(boatDue(now, now - FIRST_MS, 0, false)).toBe(true);
});
it("then now and then, and seldom once the game's been found", () => {
  const opened = now - 5 * FOUND_MS;
  expect(boatDue(now, opened, now - UNTIL_FOUND_MS + 1000, false)).toBe(false);
  expect(boatDue(now, opened, now - UNTIL_FOUND_MS, false)).toBe(true);
  expect(boatDue(now, opened, now - UNTIL_FOUND_MS, true)).toBe(false);
  expect(boatDue(now, opened, now - FOUND_MS, true)).toBe(true);
});
it("isn't in a hurry when the PC's clock was put back", () => expect(boatDue(now, now - 5 * FOUND_MS, now + FOUND_MS, false)).toBe(false));
