// 1.7: the game log names the ship you board and its type, so the Damage counter's "Our ship" fills itself in.
import { describe, expect, it } from "vitest";
import { clientStateFromLines, parseClientLine } from "../src/clientlog";
import { SHIPS, shipFromGameCode } from "../src/ships";

const line = (time: string, text: string) => `2026/12/21 ${time}:000 INFO rp.doLog: ${text}`;

describe("ship type from the game log", () => {
  it("reads the boarding line (real lines from Dec 20 and 21)", () => {
    expect(parseClientLine(line("12:41:37", "Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]")))
      .toEqual({ kind: "vesselObject", name: "Imperial Barnacle", id: 6713577, crew: "Midnight Aurora", code: "smsloop_rogue", time: "12:41:37" });
    expect(parseClientLine(line("19:05:25", "Got vessel object [vobj=Symbiosis (6703454, - Virtute et Armis -, warfrig_dark)]")))
      .toMatchObject({ name: "Symbiosis", id: 6703454, crew: "- Virtute et Armis -", code: "warfrig_dark" });
  });

  it("knows every ship the Damage counter has, and drops the paint", () => {
    const codes = ["smsloop", "lgsloop", "dhow", "fanchuan", "longship", "baghlah", "merchbrig", "junk", "warbrig", "merchgal",
      "xebec", "wargal", "warfrig", "grandfrig"];
    expect(codes.map((c) => shipFromGameCode(c)?.id).sort()).toEqual(SHIPS.map((s) => s.id).sort());
    expect(shipFromGameCode("smsloop_rogue")?.id).toBe("sloop");
    expect(shipFromGameCode("warfrig_dark")?.id).toBe("war-frigate");
    expect(shipFromGameCode("merchbrig")?.id).toBe("merchant-brig");
    for (const other of ["rowboat", "harpoonboat", "powderboat", "cursedsloop", "ghostwarfrig", "tentacle_large", ""]) {
      expect(shipFromGameCode(other)).toBeNull();
    }
  });

  it("follows boarding, a kraken boat trip, and leaving", () => {
    const board = [
      line("12:41:37", "Vessel change [ovid=-1, nvid=6713577]"),
      line("12:41:37", "Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]"),
    ];
    expect(clientStateFromLines(board)).toMatchObject({ vesselId: 6713577, vessel: { id: 6713577, name: "Imperial Barnacle", ship: "sloop" } });
    // Out in a harpoon boat: still the sloop you came from
    const boat = [...board, line("13:00:00", "Vessel change [ovid=6713577, nvid=9000001]"),
      line("13:00:01", "Got vessel object [vobj=Pengybr (9000001, Midnight Aurora, harpoonboat)]")];
    expect(clientStateFromLines(boat)).toMatchObject({ boat: true, vesselId: 9000001, vessel: { id: 6713577, ship: "sloop" } });
    expect(clientStateFromLines([...boat, line("13:05:00", "Vessel change [ovid=9000001, nvid=6713577]")]).boat).toBeUndefined();
    // Off the ship: nothing
    expect(clientStateFromLines([...board, line("14:00:00", "Vessel change [ovid=6713577, nvid=-1]")]))
      .toMatchObject({ vesselId: null, vessel: null, aboardVessel: false });
    // Straight onto another ship
    expect(clientStateFromLines([...board, line("14:00:00", "Vessel change [ovid=6713577, nvid=5442167]"),
      line("14:00:01", "Got vessel object [vobj=Believable Blowfish (5442167, Wensleydale Navy, merchbrig)]")]))
      .toMatchObject({ vesselId: 5442167, vessel: { id: 5442167, name: "Believable Blowfish", ship: "merchant-brig" } });
  });
});
