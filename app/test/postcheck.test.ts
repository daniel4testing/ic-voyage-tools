import { describe, expect, test } from "vitest";
import { chatShows } from "../src/postcheck";

describe("finding our own post in the chat log", () => {
  const text = "Turn 7 Damage - us: 2/18 (11%), them: MAXED (36/18)";
  const line = (who: string, how: string, what: string) => `[17:27:51] ${who} ${how}, "${what}"`;
  test("our line counts, on any channel", () => {
    expect(chatShows(line("Cindytjee", "says", text), "Cindytjee", text)).toBe(true);
    expect(chatShows(line("Cindytjee", "shouts", text) + "\r", "Cindytjee", text)).toBe(true);
  });
  test("someone else's line, another score and system lines don't", () => {
    expect(chatShows(line("Molle", "says", text), "Cindytjee", text)).toBe(false);
    expect(chatShows(line("Cindytjee", "says", text.replace("2/18", "3/18")), "Cindytjee", text)).toBe(false);
    expect(chatShows("[17:27:51] Cindytjee has come aboard.", "Cindytjee", text)).toBe(false);
    expect(chatShows(line("Cindytjee", "says", "2-10"), "Cindytjee", "21-0")).toBe(false);
  });
});
