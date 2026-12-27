// "Buy Barney a coffee" notes (1.6.0). A small card at the bottom of the Warnings tab (2.0: and of the
// Barnacle for Business, History and My page windows, window-help.ts), never a pop-up:
// first 3 days after this version first runs, then 15 days after "Maybe later", then 30, then every 60,
// each time the next message with a different Barney. "Buy Barney a coffee" counts as thanks: 90 days.
// Off for good with the switch in Settings › Updates & help. Kept in the app's storage with the settings,
// so it survives updates; nothing is sent anywhere (the button only opens the page in the browser).
//
// Standing note: keep adding messages over time, including seasonal Barneys (Santa in December, Easter,
// Halloween...). Each new face needs Pengybr's okay first and is built from Barney's existing shapes
// (docs/BARNEY.md, docs/barney/coffee-faces.py).

import { BARNEY_COFFEE_CRYING, BARNEY_COFFEE_GRUMPY, BARNEY_COFFEE_HUNGRY, BARNEY_COFFEE_SAD } from "./barney-faces";

export const COFFEE_URL = "https://buymeacoffee.com/barnacledev";
const DAY = 86_400_000;
export const FIRST_AFTER_DAYS = 3;
/** Days to wait after "Maybe later": after the 1st note 15, the 2nd 30, then 60 each time. */
export const LATER_DAYS = [15, 30, 60] as const;
export const THANKS_DAYS = 90;

/** Where it's kept: every window reads the same one, so a note answered in one is gone from all. */
export const COFFEE_KEY = "ivt_coffee";

export interface CoffeeState {
  firstRun: number; // ms: when this version first ran here
  nextAt: number;   // ms: the card may show from then
  shown: number;    // how many notes have been closed or answered (picks the next message)
  off: boolean;     // the Settings switch
}

export interface CoffeeNote { key: "hungry" | "sad" | "crying" | "grumpy"; face: string; text: string }

export const COFFEE_NOTES: CoffeeNote[] = [
  { key: "hungry", face: BARNEY_COFFEE_HUNGRY,
    text: "Barney's been counting greedies for three days and hasn't had his coffee. Barnacle is free and always will be. If it saves your pillages, you can buy him one." },
  { key: "sad", face: BARNEY_COFFEE_SAD,
    text: "Barney isn't mad you closed his last note. Just a little damp. A coffee would dry him right out." },
  { key: "crying", face: BARNEY_COFFEE_CRYING,
    text: "Barney counted a thousand greedies for you and asked for nothing. Well. Almost nothing." },
  { key: "grumpy", face: BARNEY_COFFEE_GRUMPY,
    text: "Fine. Barney will filter seawater for breakfast. Again. (He's fine. Probably.)" },
];

/** The same Barneys, for shoppe keepers (2.0). */
export const SHOPPE_NOTES: CoffeeNote[] = [
  { ...COFFEE_NOTES[0], text: "Barney's been minding your counter and hasn't had his coffee. Barnacle is free and always will be. If it saves you some PoE, you can buy him one." },
  { ...COFFEE_NOTES[1], text: "Barney asked the apothecary for a coffee. They gave him green dye. He drank it. He'd still like a coffee." },
  { ...COFFEE_NOTES[2], text: "Barney remembered every rent day for you and asked for nothing. Well. Almost nothing." },
  { ...COFFEE_NOTES[3], text: "Fine. Barney will lick the inside of the rum barrel. Again. (He's fine. Probably.)" },
];

/** The saved state, or a fresh one that starts the 3-day wait now. Anything unreadable starts fresh. */
export function coffeeState(saved: unknown, now: number): CoffeeState {
  const s = saved as Partial<CoffeeState> | null;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  if (s && num(s.firstRun) && num(s.nextAt) && num(s.shown)) {
    return { firstRun: s.firstRun!, nextAt: s.nextAt!, shown: Math.max(0, Math.floor(s.shown!)), off: s.off === true };
  }
  return { firstRun: now, nextAt: now + FIRST_AFTER_DAYS * DAY, shown: 0, off: false };
}

export const coffeeDue = (s: CoffeeState, now: number) => !s.off && now >= s.nextAt;

/** The note to show now: the messages in order, then round again. */
export const coffeeNote = (s: CoffeeState, notes = COFFEE_NOTES): CoffeeNote => notes[s.shown % notes.length];

/** "Maybe later": the next note, after 15, 30, then 60 days. */
export function coffeeLater(s: CoffeeState, now: number): CoffeeState {
  const wait = LATER_DAYS[Math.min(s.shown, LATER_DAYS.length - 1)];
  return { ...s, shown: s.shown + 1, nextAt: now + wait * DAY };
}

/** "Buy Barney a coffee": thanks, and a longer rest. */
export const coffeeThanks = (s: CoffeeState, now: number): CoffeeState => ({ ...s, shown: s.shown + 1, nextAt: now + THANKS_DAYS * DAY });
