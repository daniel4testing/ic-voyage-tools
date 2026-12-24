// 1.7: the saved tab order (issue #41).
import { describe, expect, it } from "vitest";
import { tabOrder } from "../src/taborder";

const usual = ["warnings", "pillage", "hunt", "damage", "crew", "settings"];

describe("tab order", () => {
  it("keeps the player's order", () => {
    const mine = ["crew", "damage", "warnings", "settings", "hunt", "pillage"];
    expect(tabOrder(mine, usual)).toEqual(mine);
  });
  it("uses the usual order when nothing usable is saved", () => {
    for (const bad of [null, undefined, {}, "crew", 7, [], [null, 3, {}], ["nope"]]) expect(tabOrder(bad, usual)).toEqual(usual);
  });
  it("drops unknown names and repeats, and keeps the rest of the order", () => {
    expect(tabOrder(["settings", "old", "crew", "crew", "warnings", "pillage", "hunt", "damage", "settings"], usual))
      .toEqual(["settings", "crew", "warnings", "pillage", "hunt", "damage"]);
  });
  it("puts a new tab after the one before it in the usual order, not at the end", () => {
    const later = ["warnings", "pillage", "hunt", "kraken", "atlantis", "damage", "crew", "settings"];
    expect(tabOrder(["crew", "hunt", "damage", "warnings", "settings", "pillage"], later))
      .toEqual(["crew", "hunt", "kraken", "atlantis", "damage", "warnings", "settings", "pillage"]);
    expect(tabOrder(["crew", "warnings"], ["news", "warnings", "crew"])).toEqual(["news", "crew", "warnings"]);
  });
});
