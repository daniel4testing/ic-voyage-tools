// Jokes for the market column (bugle-market.ts). The number beside them is real, so a joke never gives a reason that could
// pass for one, never advises buying or selling, and never says anything about a shoppe or its owner.
export const MARKET = {
  intro: [
    "Real prices, read by a barnacle who has never owned a wallet.",
    "Barney went shopping. He came back with numbers, because numbers are free.",
    "What things cost, and how Barney feels about it.",
    "The money pages. Please don't lick them.",
  ],
  up: [
    "Barney blames the seagulls. He always does.",
    "Anyone who bought some in time is walking differently today.",
    "Economists were asked why. They threw a fish.",
    "Barney used to buy {item}. Now he just visits.",
    "Somewhere a bosun is staring at the receipt.",
    "Barney now keeps his {item} in a locked box, and sits on it.",
    "Yer grandfather remembers when it was cheaper. It was the other day.",
    "Please hold yer {item} with both hands.",
  ],
  down: [
    "Barney patted the {item} and said it happens to everyone.",
    "Barney bought some yesterday and would like to be left alone.",
    "It fell so quietly that only the parrot noticed.",
    "Now cheap enough to drop without screaming.",
    "Barney has seen {item} bounce back before. He has also seen {item} sink.",
    "Buy one, look smug, tell nobody.",
    "Somebody check on the {item}. Bring soup.",
  ],
  lowest: ["Barney checked the old papers. They were wet, but they agree.", "Barney whispered the news to the {item}, gently.", "A record! Nobody clapped."],
  highest: ["Barney framed the price. He couldn't afford the {item}.", "From now on Barney calls {item} 'sir'.", "A new record. Somebody open a window."],
  gap: [
    "Same {item}, different island. {dear} says it's the view.",
    "At {dear}, {item} must come with a song.",
    "Navigators call that a trade route. Barney calls it a long swim.",
    "Barney held both up to the light. Same {item}.",
  ],
  swap: [
    "Barney did the sum. The crew had already picked the {drink}.",
    "Choose wisely. Only one of them makes ye sing.",
    "This is why Barney isn't allowed near the treasury.",
  ],
  crowd: [
    "And still the ship runs out at the worst moment.",
    "Throw a stone and ye'll hit some. Please don't throw stones.",
    "If ye can't find any, ye may be in a barrel.",
  ],
  none: [
    "Not one, on the whole ocean. Barney looked under everything.",
    "Barney isn't saying he ate the last one.",
    "The shelf is there. The shelf is lonely.",
  ],
  /** Headlines, when a price moved a lot. */
  headUp: ["{thing} up {pct}% across {ocean}, pockets down", "{thing} up {pct}%, all of {ocean} sits down slowly", "{pct}% dearer all over {ocean}: the sad story of {item}"],
  headDown: ["{thing} down {pct}% across {ocean}, wallets peek out", "{thing} down {pct}%, nobody in all of {ocean} caught it", "{pct}% cheaper all over {ocean}: the {item} situation"],
};
