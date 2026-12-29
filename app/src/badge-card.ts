// Barney's card for a new badge (1.9): on the Pillage, Atlantis and Kraken tabs, after a run. Never a pop-up, never during a battle.
// Which badges somebody has seen stays on this PC.
import { BADGES, badge, badgeLine, badgeName, inOrder, levelOf, medalFile, type Earned } from "../../worker/src/badges";
import { BARNEY_CHEER } from "./barney-faces";
import { askBadges } from "./history-ask";
import { PAGE_BADGES, badgeLink, kept } from "./page-api";
import { HISTORY_CHANNEL } from "./run-db";
import { $, el, load, save } from "./util";

const SEEN = "ivt_badges_seen", TABS = ["pillage", "hunt", "kraken"], SOON = 6000;
const PICS = import.meta.glob<string>("../../worker/help-site/img/pirate/badge-*.svg", { eager: true, query: "?url", import: "default" });
const pic = (file: string) => Object.entries(PICS).find(([p]) => p.endsWith(`/${file}`))?.[1] ?? "";
type Seen = Record<string, Record<string, number>>;
/** Where the waiting game's badges are kept as seen: they belong to the PC, so another pirate doesn't get their card again. */
const PC = "*";

/** The badges with a level that wasn't seen yet. */
export function newBadges(counts: Record<string, number>, seen: Record<string, number>): Earned[] {
  return BADGES.flatMap((b) => { const n = counts[b.id] ?? 0; return levelOf(b, n) > (seen[b.id] ?? 0) ? [{ id: b.id, n }] : []; });
}

export function setupBadges(o: { who: () => string | null; busy: () => boolean; openPage: () => void; sendPage: () => void; error: (what: string, why: string) => void }) {
  const card = $("badge-card");
  let whose: string | null = null, fresh: Earned[] = [], tab = "", timer = 0, turn = 0;

  const draw = () => { card.hidden = !fresh.length || whose !== o.who() || !TABS.includes(tab) || o.busy(); };
  function done() {
    const all = load<Seen>(SEEN, {}), mine = { ...all[whose!] }, pc = { ...all[PC] };
    for (const e of fresh) { const b = badge(e.id)!, to = b.game ? pc : mine; to[e.id] = Math.max(to[e.id] ?? 0, levelOf(b, e.n)); }
    save(SEEN, { ...all, [whose!]: mine, [PC]: pc });
    fresh = [];
    draw();
  }
  function fill(before: boolean) {
    const l = inOrder(fresh), top = l[0], more = l.length - 1;
    $("badge-face").innerHTML = BARNEY_CHEER; // our own fixed drawing
    $("badge-title").textContent = l.length === 1 ? "A new badge!" : before ? `${l.length} new badges!` : `You already have ${l.length} badges!`;
    $("badge-text").textContent = `${badgeName(top.badge, top.level)}: ${badgeLine(top.badge, top.n)}.${more ? ` And ${more} more.` : ""}`;
    $<HTMLImageElement>("badge-medal").src = pic(medalFile(top.badge, top.level));
    const k = kept(whose!), shows = !!k?.on && k.look.on.includes("badges") && !k.look.hideBadges?.includes(top.badge.id);
    const go = el("button", { type: "button", className: "primary small-btn", textContent: shows ? "Copy a link" : "Show it on my page" });
    go.addEventListener("click", () => {
      if (!shows) { localStorage.setItem(PAGE_BADGES, String(Date.now())); o.openPage(); return done(); }
      void navigator.clipboard.writeText(badgeLink(whose!, k!, top.badge.id)).then(() => { go.textContent = "Copied"; }).catch((e) => o.error("badge link", String(e)));
    });
    const close = el("button", { type: "button", className: "secondary small-btn", textContent: "Got it" });
    close.addEventListener("click", done);
    $("badge-buttons").replaceChildren(go, close);
    if (shows) o.sendPage(); // so the link has the badge by the time it's pasted
  }
  async function look() {
    const who = o.who(), now = ++turn;
    if (!who) return draw();
    try {
      const counts = await askBadges(who);
      if (now !== turn || who !== o.who()) return;
      const all = load<Seen>(SEEN, {}), seen = all[who], found = newBadges(counts, { ...seen, ...all[PC] }), same = whose === who && JSON.stringify(found) === JSON.stringify(fresh);
      whose = who; fresh = found;
      // From the first look on, a badge is news of its own
      if (!seen && !found.length) save(SEEN, { ...load<Seen>(SEEN, {}), [who]: {} });
      if (found.length && !same) fill(!!seen);
    } catch (e) { o.error("badges", String(e)); }
    draw();
  }
  /** The last lines of a run come close together, and old runs are added many at once. */
  function soon(wait = SOON) { clearTimeout(timer); timer = window.setTimeout(() => void look(), wait); }
  new BroadcastChannel(HISTORY_CHANNEL).addEventListener("message", () => soon());
  return {
    /** Another tab is open, or a battle began or ended. */
    tab(name = tab) { tab = name; draw(); },
    /** Back from Barney's waiting game. */
    played() { soon(300); },
    /** Another pirate is followed. */
    pirate() { if (whose !== o.who()) { fresh = []; draw(); soon(3000); } },
  };
}
