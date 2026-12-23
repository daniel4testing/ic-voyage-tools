// 2.0: the Barney phrases a player says in the game to show that a pirate is theirs. "Barney" and one of each column:
// 120,000 phrases, the longest 61 characters.
const DID = ["counted", "hid", "found", "borrowed", "painted", "guarded", "lost", "juggled", "named", "saluted"];
const MANY = ["three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const KIND = ["grumpy", "sleepy", "soggy", "shiny", "wobbly", "tiny", "fancy", "salty", "bossy", "giggling"];
const THING = ["seagulls", "anchors", "doubloons", "teapots", "parrots", "biscuits", "hats", "spoons", "lanterns", "turtles", "umbrellas", "pancakes"];
const WHEN = ["before breakfast", "by moonlight", "under the dock", "during a storm", "for his birthday", "on a Tuesday", "behind the barrels", "without a map", "at high tide", "with both eyes shut"];

export const PHRASE_SECONDS = 5 * 60;
export const PHRASE_COLUMNS = [DID, MANY, KIND, THING, WHEN];
export function newPhrase(): string {
  const r = crypto.getRandomValues(new Uint32Array(PHRASE_COLUMNS.length));
  return ["Barney", ...PHRASE_COLUMNS.map((c, i) => c[r[i] % c.length])].join(" ");
}
/** The words alone: capitals, spaces and punctuation don't matter. */
export const wordsOf = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, " ").trim();
