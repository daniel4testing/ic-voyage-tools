// The joke book of the Bugle's ocean edition (bugle-edition.ts): the paper the admin makes for a whole ocean. The same rules as
// bugle-jokes.ts: made-up news has to sound made up, a named pirate or shoppe is only ever praised, and nothing may sound
// like it comes from the game's makers. What an ad says about Barnacle has to be true.
type Line = string; type Pair = [string, string];

export const EDITION = {
  tag: [
    "The whole ocean, folded in half.",
    "For everybody at sea, and Tom.",
    "Free to read. Priceless to wrap fish in.",
    "One barnacle, one ocean, no editor.",
    "Delivered by seagull. Sorry about the corner.",
    "If ye heard it here first, please check it elsewhere.",
    "All of the ocean's news that would hold still.",
    "Now read on at least two islands.",
  ] as Line[],
  /** When nothing real makes a headline. */
  head: [
    "Ocean still wet, experts confirm",
    "Local barnacle starts newspaper, won't stop",
    "Seagull elected mayor of a barrel",
    "{ocean} runs out of the letter Q",
    "Shark returns borrowed boat",
    "Man overboard says he meant to",
    "Fog lifts, everyone looks awful",
    "Treasure map turns out to be a menu",
    "Nobody knows who's steering",
    "Mermaid files noise complaint",
    "Parrot repeats something it shouldn't have",
    "Crab walks forward, declared a witch",
  ] as Line[],
  headBlockade: [
    "{winner} takes {island}, seagulls unmoved",
    "{island} has a new flag and a headache",
    "New landlords at {island}: it's {winner}",
  ] as Line[],
  headHeld: [
    "{winner} still at {island}, still not leaving",
    "{island} holds, {winner} exhales",
    "Knock knock at {island}. {winner} says no",
  ] as Line[],
  headKing: [
    "King goes home without {island}",
    "Royal fleet sinks, crown floats",
    "{winner} tells a king to try next door",
  ] as Line[],
  headCaptain: [
    "{pirate} comes home heavier",
    "{pirate} asks for a bigger chest",
    "Brigands ask {pirate} to take a holiday",
  ] as Line[],
  sub: [
    "Barney looked into it. Barney fell in.",
    "Full story below, some of it true.",
    "A crab saw everything and is asking for money.",
    "The ocean had no comment. It gurgled.",
    "More on this when the ink dries, so never.",
    "Witnesses were busy bailing.",
  ] as Line[],
  caption: [
    "Our photographer, seconds before he wasn't.",
    "Barney at work. This counts as work.",
    "The ocean, as seen from a bad angle.",
    "File picture. The file is damp.",
  ] as Line[],
  storyhead: ["Around the ocean", "What everybody's saying", "This just washed up", "News, sort of"] as Line[],
  open: [
    "Good day, {ocean}. The wind is up, the rum is down, and somebody has moved the horizon again.",
    "It was a busy time on the {ocean} Ocean. Ships left, some came back, and one came back twice.",
    "Barney has read every message that washed up in a bottle. Most were asking for the bottle back.",
    "The {ocean} Ocean woke up late, looked at the brigands and asked for five more minutes.",
    "This paper was written underwater, which is why the crossword is empty.",
  ] as Line[],
  middle: [
    "The brigands have formed a union. Their first demand is that ye stop.",
    "The price of sea water went up, then down, then overboard.",
    "A whirlpool has opened a second location.",
    "The kraken is said to be 'taking some time for herself'. All eight arms agree.",
    "Navigators report that the stars are fine and would like to be left out of this.",
    "Somebody finished a bilge puzzle and nobody was there to see it. The ship knows.",
    "A chest was found on a beach with a smaller chest in it. This went on for an hour.",
    "The gunners have been asked to stop naming the cannonballs. They get attached.",
  ] as Line[],
  end: [
    "That's the news. If any of it was about ye, congratulations, or sorry.",
    "Please pass this paper on. It's drying out, and it gets sad.",
    "In other news, there is no other news.",
    "Barney would write more, but the tide's coming in and he lives there.",
  ] as Line[],
  world: [
    ["Science", "Researchers dropped a coin in the ocean. The ocean kept it. Research goes on."],
    ["Politics", "The seagulls want a seat on every ship. They mean it literally."],
    ["Business", "A shop that sells holes has gone under."],
    ["Culture", "The sea shanty 'We're Lost Again' is number one for the ninth week."],
    ["Health", "Doctors say a lime a day keeps the doctor away, and so does a cannon."],
    ["Travel", "Turtle Island is closed. It swam off."],
    ["Crime", "Someone stole an anchor. Police say he can't have gone far."],
    ["Food", "Ship's biscuit wins 'best building material' three years running."],
    ["Education", "The school of fish has been given a bad report."],
    ["Weather", "Wind from the left, then from the right, then from Tom."],
    ["Royalty", "A Brigand King has lost his crown. If ye find it, put it on and act natural."],
    ["Nature", "The oldest lobster on the {ocean} Ocean turned a hundred. He pinched the cake."],
    ["Property", "Lighthouse for sale. Very bright, one careful owner, no curtains."],
    ["Technology", "A pirate has invented the wheel. Every ship already had one. He's upset."],
    ["Finance", "Buried treasure is up four percent. Nobody can remember where."],
    ["Music", "The drummer on the rowing team has gone solo. The boat goes in circles."],
    ["Fashion", "Eye patches: one, both, or as a hat? Barney has no head and still has opinions."],
    ["History", "On this day, a very long time ago, somebody dropped an oar."],
  ] as Pair[],
  /** About a captain with a pirate page. Everything in them is a number the page shows. */
  latest: [
    "Last seen winning {won} of {battles} battles and carrying {poe} PoE home. The brigands have asked for the return address.",
    "{won} of {battles} battles won, {poe} PoE in the pocket. The pocket has asked for help.",
    "Came home with {poe} PoE after {battles} battles. Walked up the dock jingling.",
    "{battles} battles, {won} of them won, {poe} PoE richer. The ship hasn't stopped bragging.",
  ] as Line[],
  haul: [
    "Biggest cut from one pillage so far: {poe} PoE. It has its own chair at dinner.",
    "Once made {poe} PoE in a single pillage. The brigands still talk about it, quietly.",
    "Record: {poe} PoE from one pillage. Barney has framed the number.",
  ] as Line[],
  kraken: [
    "{eggs} kraken eggs brought home with the crew. The kraken would like a word.",
    "The crew has {eggs} kraken eggs to its name. Nobody has asked what happens when they hatch.",
  ] as Line[],
  citadels: [
    "{citadels} citadels won in Atlantis. The locals have started hiding the good chairs.",
    "Atlantis has lost {citadels} citadels to this crew, and is thinking about a fence.",
  ] as Line[],
  month: [
    "{won} battles won in 30 days. The brigands have marked the calendar with a skull.",
    "Won {won} battles in 30 days, and still had time to be in this paper.",
  ] as Line[],
  job: [
    "Ye'll work with yer hands, and near other people's.",
    "Benefits: a stool, a window, a view of the stool.",
    "No experience needed. Two thumbs preferred.",
    "Must be good with tools, or fast at running from them.",
    "Honest work. Barney tried it once and stuck to the counter.",
    "Apply today and be tired by evening.",
  ] as Line[],
  jobIntro: ["Looking for labor. These shoppes would like to meet yer arms.", "Honest work on dry land. Yes, it exists.", "The brigands can wait. These can't."] as Line[],
  captainIntro: ["Real captains, real numbers, from their own Barnacle pages.", "These captains let the whole ocean see their numbers. Brave.", "We asked nobody for a quote. We read their pages instead."] as Line[],
  /** True things about the Barnacle that /download gives today. */
  ads: [
    ["Still counting greedies by hand?", "Barnacle counts every one that lands, live, and works out the pay. Yer fingers can go back to being a hook."],
    ["Blockade? What blockade?", "Barnacle warns ye before jobbing opens and shows the rounds while ye puzzle. Never again 'oh, that was today'."],
    ["Who's that applicant?", "Keep yer own list of pirates to watch for, and Barnacle warns ye when one applies to come aboard."],
    ["Pay the whole crew without crying", "Barnacle works out greedy pay by yer own rules and types it for ye. All ye do is feel generous."],
    ["Free. Really.", "Barnacle costs nothing and shows no ads. Barney lives on coffee and applause."],
  ] as Pair[],
  /** The same for what comes with 1.8. Printed once BUGLE_IS_OUT (bugle-edition.ts). */
  ads18: [
    ["Get in the newspaper", "Divide the booty with Barnacle and it prints a paper about yer own trip. Yer crew gets the link. Yer brigands get the blame."],
    ["The kraken has a clock now", "Barnacle's Kraken Hunt keeps time and tells ye when to get out. The kraken thinks it's cheating. The kraken has eight arms."],
    ["Show off properly", "Make yer pirate a page on the web, with only the numbers ye choose. Mothers love it."],
  ] as Pair[],
  how: [
    "Barnacle is a free helper for Puzzle Pirates. It counts, warns and pays, so ye can puzzle.",
    "This paper was made by a barnacle with a free app about pillages. Come and see what else he does.",
    "Barney counts yer greedies, watches yer deck and pays yer crew. In his spare time, he does this.",
  ] as Line[],
  how18: [
    "Want yer own ship in here? Get Barnacle, go sink something, and divide the booty. Barney does the lying.",
    "Every pillage can have a paper of its own. This one had to cover the whole ocean and is very tired.",
    "Barnacle is a free helper for Puzzle Pirates. It counts, warns and pays, and now it's a journalist.",
  ] as Line[],
};
