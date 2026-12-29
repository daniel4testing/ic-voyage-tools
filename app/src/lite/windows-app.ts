// What only the Windows app does, and where Barnacle Lite shows its badge. `at`: the place in index.html. `where`: "after"
// it, at its "end", "in" it (instead of what's there), or "instead" of it. `does`: Barney's words when it's clicked;
// `here`: how to get by without it.
export const STORE = "https://apps.microsoft.com/detail/9NTN6SD06B56"; // the same page as on barnacle.here

interface Item { name: string; does: string; here?: string }
interface Spot { at: string; where: "after" | "end" | "in" | "instead"; items: Item[] }

const BUGLE: Item = { name: "Print The Barnacle Bugle", does: "I print a newspaper about your trip. None of it is reliable, and all of it is about you." };

export const BADGES: Spot[] = [
  // Warnings
  { at: "#signin", where: "instead", items: [
    { name: "Plank blocklisted pirates by itself", does: "They come aboard, I plank them. You don't even look up from your puzzle.", here: "Here you get the warning, and a Copy /plank button to paste in the game." },
    { name: "Share blocklists with friends", does: "I keep your list in step with your friends', and warn all of you.", here: "Here your list stays in this browser. You can save it as a file and open it in the app." },
    { name: "Tells and alerts as Discord DMs", does: "Away or puzzling? I pass your tells on to your own Discord." }] },
  { at: "#mu-mute", where: "instead", items: [{ name: "Mute everyone on a list", does: "I type /mute for each of them, one after another." }] },
  // Pillage
  { at: "#greedy-cmds-box", where: "after", items: [{ name: "Pay everyone in one go", does: "One click, and I pay them all. I wait for the game's \"Success\" after each one, so nobody's missed or paid twice.",
    here: "Here, copy each /pay and paste it in the game's chat. It's ticked off as soon as the game says it went through." }] },
  { at: ".greedy-auto", where: "after", items: [{ name: "Post each battle's greedies by itself", does: "The battle ends, and I tell the ship who hit what.", here: "Here, use the Copy buttons and paste it in vessel chat." }] },
  { at: "#summary-card", where: "end", items: [BUGLE] },
  // Atlantis
  { at: ".gunner-pay-here", where: "after", items: [{ name: "Pay gunners at every break", does: "Segment over, gunners paid. You steer, I pay.", here: "Here, copy each /pay at the break." }] },
  // Kraken
  { at: "#kr-bomb-hint", where: "after", items: [{ name: "Notice the head going down by itself", does: "I read the game's own log too, so I know the second your keg lands, and when your boat docks.", here: "A browser won't open the game's own folder. Here, press Head down when a keg sinks the head." }] },
  { at: "#kr-chat-how", where: "after", items: [{ name: "Say the warnings for me", does: "\"Tents next!\" goes to vessel chat at the right turn. You keep both hands on the keg.", here: "Here, click a warning to copy it." }] },
  { at: "#kr-over", where: "end", items: [BUGLE] },
  // Damage
  { at: "#tab-damage .score-panel", where: "after", items: [
    { name: "Count turns and know my ship", does: "I read the battle's turns and your ship's type from the game's own log.", here: "Here, pick the ships and click the hits." },
    { name: "Count hits with shortcuts", does: "Count a hit with a key, without leaving the game." },
    { name: "Post the score to vessel chat", does: "Every hit, or every battle, straight to vessel chat.", here: "Here, use Copy score." }] },
  // Crew
  { at: "#skillpick", where: "instead", items: [
    { name: "Jobbers' skills", does: "I look up how good each jobber is in the puzzles you need.", here: "Here, click their name in the game for their pirate page." },
    { name: "Kraken trophies of who applies", does: "I look up the kraken trophies of everyone who wants the job." }] },
  // History
  { at: '#history > [data-my-page]', where: "instead", items: [{ name: "My page on the web", does: "I make a web page for your pirate: your best pillages and hunts, and only what you choose to show." }] },
  // Settings
  { at: "#game-log-row > dd", where: "in", items: [{ name: "Read the game's own log", does: "Battle turns, puzzles, kraken hits, leaving the ship: the game writes those in a log of its own, and I read it.", here: "It's in the game's own folder, and browsers don't let a page in there." }] },
  { at: "#dock-row > dd", where: "in", items: [{ name: "Dock beside the game", does: "I hold on to the game's window and move along with it. It's what barnacles do.", here: "Here, use Float above the game: a small window that stays on top." }] },
  { at: "#shortcuts-row > dd", where: "in", items: [{ name: "Shortcuts that work in the game", does: "Count hits and call kraken warnings with a key, without leaving the game." }] },
  { at: "#presence-group", where: "instead", items: [{ name: "Show Barnacle on my Discord profile", does: "Your friends see what you're up to, with me in the picture." }] },
  { at: "#dms-group", where: "instead", items: [{ name: "Tells and alerts as Discord DMs", does: "Away or puzzling? I pass your tells on to your own Discord." }] },
];

/** Buttons and settings with nothing to do here, or already covered by a badge. */
export const HIDDEN = [
  "#lists-join-btn", "#join-row", "#tro-pick", "#tro-wrap", "[data-bugle]", "#mode-soon", "#log-find", "#guide-btn", "#updates-row", "#on-top-row", "#new20",
  "#dock-click-row", "#account-group", "#account-title", "#thanks-status", "#roadmap-row", "#follow-row",
];
