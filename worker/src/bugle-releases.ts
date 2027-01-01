// The Bugle's papers about a new version of Barnacle. The admin prints one as a draft and puts it out on release day. Here
// what's said about Barnacle has to be true, and it only goes out once /download gives that version. The rest is Barney.
import { EDITION as E } from "./bugle-edition-jokes";
import { longDate, type Issue } from "./bugle-press";

interface Release { scene: string; tag: string; price: string; head: string; sub: string; caption: string; storyhead: string; quote: string; nums: [string, string][]; story: string[]; file: [string, string]; list: [icon: string, title: string, text: string][]; notices: [string, string][]; note: string; how: string }

export const RELEASES: Record<string, Release> = {
  "1.8": {
    scene: "launch", tag: "We interrupt the sea for some news about ourselves", price: "Free, like the app",
    head: "Barnacle 1.8 is out, kraken calls it cheating",
    sub: "Pirates can now time the kraken, get a page of their own and read about themselves in the paper. Barney hasn't slept. Barney doesn't know how.",
    caption: "The launch went well. Somebody did break a bottle on Barney.",
    storyhead: "A barnacle has shipped",
    quote: "I've been attached to this project from the start. I'm attached to everything.",
    nums: [["1.8", "the number"], ["30", "minutes on the kraken clock"], ["8", "arms objecting"], ["0", "PoE, the whole price"]],
    story: [
      "It happened at the dock this morning. A small crowd of pirates, two seagulls and a crab with nowhere to be watched as Barnacle 1.8 slid down the ramp, hit the water and, to everyone's surprise, floated.",
      "The big news is the Kraken Hunt. Barnacle now runs the clock by itself, counts who brought what out of the lair, and tells the crew when to get out after a keg. The kraken heard about it at breakfast. 'They have a clock now?' she's believed to have said, and put down four forks at once.",
      "Every pirate can also have a page on the web, with their best pillages and hunts. Ye choose what's on it, and it's off until ye switch it on. Early reports say that mothers are proud and brigands are taking notes.",
      "And then there's this newspaper. Divide the booty with Barnacle and Barney writes a paper about yer own trip: real names, real numbers, and news that is neither. He asks first. He's a journalist, not an animal. He is, in fact, an animal.",
      "Barnacle also put up a few things for the whole ocean, and ye don't even need the app to use them. The Crew League ranks the crews that won the most battles each week. The Blockade League remembers who took which island, in case the losers forget. Barney calls them a public service. The losers have other words. And the market page knows what things cost on every island, which is more than most shopkeepers do.",
      "The celebrations went on until somebody asked who was steering. Yer Barnacle updates itself. If ye got it from the Microsoft Store, it can take a little longer, because that ship stops at every port.",
    ],
    file: ["Barney's own notes from launch day", "06:00, woke up on a ship. 06:01, remembered I live on it. 07:30, asked to cut the ribbon. Have no hands. 07:31, bit the ribbon. 09:00, 1.8 is out. 09:01, somebody asked when 1.9 is coming."],
    list: [
      ["book", "Yer whole history", "Every pillage, Atlantis run and kraken run from now on, with yer PoE and where ye sailed. It can dig past pillages out of yer chat log too. Some of them were better than ye remember."],
      ["compass", "An easier first day", "Barnacle looks for yer chat log by itself, and Barney can play ye a pretend pillage. He does all the voices."],
      ["star", "Two leagues for everybody", "The Crew League and the Blockade League are on barnacle.here, free, no app needed. Look up yer own crew first. Everybody does."],
      ["coin", "What does it cost?", "The market page is on barnacle.here/market, free as well. See what a thing costs on each island, and what it cost last week. Barney looked up barnacles. Nobody's buying."],
      ["skull", "Trophies at the door", "When a pirate applies, the Crew tab shows their kraken trophies. No more asking 'so, have ye met her?'"],
      ["pirate", "Take yer grudges along", "Move yer blocklist to another PC, or mute everybody on it in the game. Barney calls it spring cleaning."],
    ],
    notices: [
      ["Wanted", "Somebody to tell the kraken. Good pay. Short job."],
      ["Lost", "One weekend, somewhere between 1.7 and 1.8. If found, please let it sleep."],
      ["Thanks", "To everybody who tried the betas and wrote 'it did a weird thing'. It was always a weird thing."],
      ["Found", "The bug. It was behind the other bug."],
    ],
    note: "What this paper says Barnacle can do, it does. Barney made up the rest, and none of it is news from the game's makers.",
    how: "Barnacle is a free helper for Puzzle Pirates, for Windows 10 and 11. It counts, warns and pays, and now it times sea monsters and writes the news.",
  },
};

export function pressRelease(version: string, day: string): Issue | null {
  const r = Object.hasOwn(RELEASES, version) ? RELEASES[version] : null;
  return r && {
    title: "The Barnacle Bugle", scene: r.scene, tag: r.tag, price: r.price, date: longDate(day), ocean: `Barnacle ${version}`, captain: "", head: r.head, sub: r.sub, caption: r.caption, storyhead: r.storyhead, quote: r.quote, closing: "",
    nums: r.nums, story: r.story, ex: r.list.map(([icon, label, story]) => ({ icon, label, story })), stops: [], haul: [], wanted: [], legend: null, stop: { rare: true, label: "The Barney Files", head: r.file[0], text: r.file[1] }, notices: r.notices,
    edition: { special: true, release: version, ownHead: true, skip: [], note: r.note, world: [], ads: E.ads18, cta: `Get Barnacle ${version}`, how: r.how, captainIntro: "", captains: [], jobIntro: "", jobs: [] },
  };
}
