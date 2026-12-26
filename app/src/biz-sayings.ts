// What Barney says while he keeps your shoppes (2.0). He's dry, a bit smug and stuck to the counter. One or two short lines,
// never the only place where something useful is said.
import type { Trade } from "./biz-types";

export type Mood = "calm" | "cheer" | "sleepy" | "coin" | "hungry" | "sad" | "grumpy";
interface Line { mood: Mood; words: string }
const line = (mood: Mood, ...all: string[]): Line[] => all.map((words) => ({ mood, words }));

export const SAYINGS = {
  late: line("grumpy", "The rent was due. I hid behind the counter. I live on the counter.", "Somebody came about the rent. I pretended to be a rock."),
  rent: line("sad", "Rent day's close. I checked under the counter: two buttons and a fish.", "Rent's coming up. I'd chip in, but I have no pockets."),
  staff: line("grumpy", "Staff trouble. I'd fill in, but I don't do shifts. I do sticking.", "Somebody on the staff needs a nudge. I'm not tall enough to nudge."),
  restock: line("hungry", "The shelves look thin. I've started eyeing the furniture.", "We're running low. I counted twice. I had time."),
  order: line("calm", "There are orders to place. I'd do it, but the quill's taller than me.", "You said you'd order some things. I wrote it on my shell."),
  ready: line("cheer", "Orders are ready! I guarded them all night. By sitting on them.", "Fresh off the workbench! Come and get it before I stick to it."),
  fine: [...line("calm", "All good here. I'm open, I'm awake, I'm stuck to the counter.", "Nothing needs you. I've got this. I've got nowhere else to be."), ...line("sleepy", "So quiet that I had a nap. Shoppe's still here. I checked.")],
  trade: {
    "Apothecary": "The green one bubbles. I was told not to taste the green one. Again.",
    "Distillery": "Quality control went well. Is the floor moving, or is it me?",
    "Furnisher": "I've tried every chair in here. Barnacles are very thorough sitters.",
    "Iron monger": "Lovely and warm by the forge. My shell's never been so toasty.",
    "Shipyard": "A whole new hull with nobody stuck to it yet. Dibs.",
    "Tailor": "I tried on all the hats. I'm more of a shell person.",
    "Weavery": "I followed the thread like they said. I'm now part of a tablecloth.",
    "Estate agent": "Location, location, adhesion. That's the whole trade.",
  } as Record<Trade, string>,
  noPage: "Want customers? I'll hold up the sign. Holding on is what I do best.",
  history: "I write everything down. In very small letters. I have very small pens.",
  myPage: "Your own page! Pick a good picture. Mine's the triangle.",
  new20: "I've been busy. I moved a whole inch and learned three new jobs.",
  ledgerNone: "I'll keep the books. I'm good at books. They hold still.",
  ledgerQuiet: { mood: "sleepy", words: "Not a coin in, not a coin out. I counted the dust instead." } as Line,
  ledgerUp: { mood: "coin", words: "We're ahead! I bit every coin to check. I don't have teeth. It took a while." } as Line,
  ledgerDown: { mood: "sad", words: "We're a bit behind. I looked under my shell. Nothing there but me." } as Line,
  phone: "I fit in a pocket, you know. I'd like that. Pockets are warm.",
  phoneOn: "I've got one eye on the counter and one on your pocket.",
  phoneNone: "Ready to knock. I just need a door. Yours has a screen on it.",
  highNone: "Nothing to brag about yet. I've got my medals ready. They're bottle caps.",
  highNear: "So close! I'd run the last bit for you, but I've never run a first bit.",
  highGood: "I wrote down the good parts. I framed one. It's behind me, don't look.",
  goalsNone: "I have a goal too. Stay right here. Going very well so far.",
  goalsOn: "I'm keeping count. I ran out of fingers right away, so I use the wall.",
  goalsDone: "We did it! I'd jump, but you know how it is with me and floors.",
  watching: "I'm looking. I don't blink. I'm not sure I can.",
  shareNone: "Two pairs of eyes on one counter. Well, two pairs and mine.",
  shareOn: "Everybody sees the same books now. I waved at them. They didn't see that.",
  shareJoin: "Got an invite? Let me check it. I check it by sitting on it.",
  first: "Every trading empire starts with one counter. This one comes with a barnacle.",
  recipes: "Tell me what you want to make. I'll work out who has to do all the lifting.",
  staffPage: "My crew! I know them all by their boots.",
  noStaff: "It's just me so far. I do my best, but I don't have hands.",
  noOrders: "No orders. I've polished the counter by sitting on it.",
};
