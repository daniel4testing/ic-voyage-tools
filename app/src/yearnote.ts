// "Barney has plans for your 2027", once, on the Warnings tab: a yearly look back can only show the cannons the game was told to
// log and the pillages that are still in the chat log. It only says so: nothing is read, counted or sent for it.
import { talk } from "./biz-art";
import { $ } from "./util";

export const YEAR_NOTE = "ivt_year_note_2027";
/** In the last weeks of the year it's too late to be of any use. */
export const yearNoteDue = (seen: string | null, now: number) => seen !== "1" && now < new Date(2027, 11, 1).getTime();

export function setupYearNote(o: { closed: () => void }) {
  const card = $("year-note");
  $("year-note-barney").replaceChildren(talk("cheer", "I'm counting your whole year. Cannons too, if you help me a bit. I only have so many feet."));
  $("year-note-close").addEventListener("click", () => { localStorage.setItem(YEAR_NOTE, "1"); card.hidden = true; o.closed(); });
  return {
    /** `wait`: during a battle, with warnings showing, or while somebody new is still getting started. Returns whether it shows. */
    draw(wait: boolean): boolean { card.hidden = wait || !yearNoteDue(localStorage.getItem(YEAR_NOTE), Date.now()); return !card.hidden; },
  };
}
