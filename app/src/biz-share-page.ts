// Barnacle for Business: the Sharing tab of a shoppe, and joining one with an invite.
import { getToken } from "./auth";
import { talk } from "./biz-art";
import { reloadLedgers, open, reload, render, say, state } from "./biz-state";
import { removeLink } from "./biz-db";
import { card, cardWith, field, hint, line, link, main, row, small, text, two } from "./biz-look";
import { SAYINGS } from "./biz-sayings";
import { codeIn, type Link } from "./biz-share";
import { askSync, invite, join, leave, removePerson, share, whyNot } from "./biz-share-sync";
import type { Shoppe } from "./biz-types";
import { proper } from "./biz-levels";
import { clock, day } from "./history-look";
import { PAGE_CHANNEL, type PageNote } from "./page-api";
import { go } from "./biz-shoppe-page";
import { el } from "./util";

let at = "", busy = false, wrong = "", sent: { shared: string; link: string; until: number; copied: boolean } | null = null, typed = { code: "", name: "" };
const here = () => state.tab === "sharing" || state.form === "shoppe:join";
const channel = new BroadcastChannel(PAGE_CHANNEL);
channel.onmessage = (e: MessageEvent<PageNote>) => { if (!("signedIn" in e.data) || !here()) return; busy = false; wrong = e.data.signedIn ?? ""; askSync(); render(); };
function signIn(): HTMLElement {
  const b = main(busy ? "Waiting for Discord…" : "Sign in with Discord", () => { busy = true; wrong = ""; channel.postMessage({ signIn: true } satisfies PageNote); render(); }, "share:signin");
  b.disabled = busy;
  return b;
}
/** Does something with the server, and says what went wrong. */
async function doing(work: () => Promise<void>) {
  if (busy) return;
  busy = true; wrong = "";
  render();
  try { await work(); } catch (e) { wrong = whyNot(e); }
  busy = false;
  await reload(); await reloadLedgers();
  render();
}
const trouble = () => (wrong ? [Object.assign(hint(wrong, "warn"), { role: "alert" })] : []);
/** Asks for a second click. */
function twice(words: string, sureWords: string, work: () => void, key: string) {
  let sure = false;
  const b = link(words, () => { if (sure) { work(); return; } sure = true; b.textContent = sureWords; }, key);
  b.addEventListener("blur", () => { sure = false; b.textContent = words; });
  return b;
}
const when = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? `today, ${clock(t)}` : `${day(t)}, ${clock(t)}`);
const others = (l: Link) => l.people.filter((p) => !p.you).map((p) => p.name);

/** On a shoppe's card: who else runs it here. */
export function sharedLine(s: Shoppe): HTMLElement[] {
  const l = state.links.get(s.id);
  if (!l || l.ended) return [];
  const w = others(l), who = w.length > 2 ? `${w[0]} and ${w.length - 1} others` : w.join(" and "), b = el("p", { className: "shop-shared", textContent: who ? `Shared with ${who}` : "Shared, nobody joined yet" });
  return [b];
}

const TROUBLE: Record<Exclude<Link["trouble"], "" | "signin">, string> = {
  account: "You share this shoppe with another Discord account than the one you're signed in with, so it isn't kept up to date here. Sign in with that one again.",
  offline: "Barnacle couldn't reach the server the last time it tried. It tries again by itself, and your changes are safe on this PC.",
  big: "This shoppe's records are too long to share now, so new ones stay on this PC. Everything else still goes to the others.",
  newer: "Somebody here uses a newer Barnacle. Update yours to keep seeing the same as they do.",
  key: "What the others sent couldn't be opened. Ask the one who shares it to stop, and share it again.",
};

export function sharingTab(s: Shoppe): Node[] {
  const l = state.links.get(s.id);
  if (at !== s.id) { at = s.id; wrong = ""; }
  if (!l || l.ended) {
    const gone = l?.ended ? [card("It isn't shared any more", el("p", { textContent: `Whoever shared ${s.name} stopped, or took you off the list. What's here is your own copy now, as it was the last time.` }), row(small("OK", () => void removeLink(s.id).then(reload).then(render), "share:ok")))] : [];
    const name = text(typed.name || (proper(state.me) ?? (s.role === "owner" ? s.owner : "")), "Your pirate", 30);
    name.addEventListener("input", () => { typed.name = name.value; });
    const start = main(busy ? "Sharing it…" : "Share this shoppe", () => { const me = proper(name.value); if (!me) { wrong = "Type your pirate's name, letters only."; render(); return; } typed.name = me; void doing(async () => { await share(s, me); await makeInvite(s.id); }); }, "share:start");
    start.disabled = busy;
    return [...gone, talk("cheer", SAYINGS.shareNone), card("Share this shoppe",
      el("p", { textContent: "Run it with your managers. Everybody in it sees the same orders, stock, prices, staff and ledger, and can change them, whoever is at their PC. You invite them with a link." }),
      el("p", { textContent: "They see everything about this shoppe: the coffers, your notes, and your notes about its staff. Your other shoppes stay yours. A price you typed for a material here changes for them too." }),
      el("p", { textContent: "It goes through Barnacle's server, locked on your PC first. The key is only in the invite, so nobody else can read it, and neither can we." }),
      ...(getToken() ? [row(field("Your pirate, so the others know who it is", name)), row(start)] : [hint("Sign in first, so the server knows who may open it. The others sign in too."), row(signIn())]), ...trouble())];
  }
  const many = l.people.length, told = (l.base?.told ?? []).slice(0, 12), invited = sent?.shared === l.shared && sent.until > Date.now() ? sent : null;
  const inviteBox = invited ? card("Your invite", el("p", { textContent: "Send this link to one person. It has the code in it, shows how to join, and where to get Barnacle for anyone who doesn't have it." }), el("div", { className: "sh-link", textContent: invited.link }),
    row(main(invited.copied ? "Copied" : "Copy the link", () => void navigator.clipboard.writeText(invited.link).then(() => { invited.copied = true; render(); }).catch(() => say("Couldn't copy it. Select the link and press Ctrl+C.")), "share:copy"), link("Done", () => { sent = null; render(); }, "share:done")),
    hint("It works once, until " + day(invited.until) + ". Send it in a private message: whoever opens it first can join. A new invite replaces this one.")) : null;
  const again = invited ? el("span") : small("Invite a manager", () => void doing(() => makeInvite(s.id)), "share:invite");
  if (again instanceof HTMLButtonElement) again.disabled = busy;
  const stop = l.owner
    ? card("Stop sharing", hint("The copy on the server is deleted. Everybody, you too, keeps the shoppe on their own PC as it is now."), row(twice("Stop sharing", "Click again to stop sharing it", () => void doing(async () => { await leave(l); sent = null; say(`${s.name} is only on your PC now. The others keep their own copy.`); }), "share:stop")))
    : card("Leave this shoppe", hint("You keep it on this PC as it is now, and don't see what the others change after that."), row(twice("Leave it", "Click again to leave it", () => void doing(async () => { await leave(l); say(`You left ${s.name}. What's here is your own copy.`); }), "share:leave")));
  return [talk(many > 1 ? "cheer" : "calm", SAYINGS.shareOn), ...(l.trouble === "signin" ? [card("Sign in to keep it up to date", hint("You're signed out, so this shoppe isn't kept the same as the others'."), row(signIn()))] : l.trouble ? [hint(TROUBLE[l.trouble], "warn")] : []), ...trouble(),
    el("div", { className: "two" }, el("div", { className: "stack" }, ...(inviteBox ? [inviteBox] : []),
      cardWith("Who runs it", l.owner ? again : el("span"), ...l.people.map((p) => line(two(p.name + (p.you ? " (you)" : ""), p.owner ? "Shares it" : `Joined ${day(p.joinedAt * 1000)}`),
        l.owner && !p.you ? twice("Remove", "Click again to remove them", () => void doing(async () => { await removePerson(l, p.id); askSync(); say(`${p.name} doesn't see what changes from now on.`); }), `share:off:${p.id}`) : "")),
        hint(l.owner ? "Everybody here can change everything. Only you invite and remove people. Someone you remove keeps what they had, but gets nothing new." : "Everybody here can change everything. Only the one who shares it invites and removes people.")), stop),
    el("div", { className: "stack" }, cardWith("Latest changes", small("Look now", () => { askSync(); say("Looking for the others' changes."); }, "share:look"), ...(told.length ? told.map((t) => line(two(t.who || "Somebody", t.what), when(t.at))) : [hint("Nothing yet.")]),
      hint(`Last looked ${when(l.checkedAt)}. It looks every minute while this window is in front, and sends your changes a few seconds after you make them, while Barnacle is open.`))))];
}
async function makeInvite(id: string) {
  await reload();
  const l = state.links.get(id);
  if (l) { const i = await invite(l); sent = { shared: l.shared, link: i.link, until: i.until, copied: false }; }
}

// ---------- Joining ----------

export const openJoin = () => { wrong = ""; typed = { code: "", name: typed.name }; state.page = "shoppes"; state.shoppe = null; open("shoppe:join"); };
export function joinCard(): HTMLElement {
  if (!getToken()) return card("Join a shoppe", talk("coin", SAYINGS.shareJoin), hint("Sign in with Discord first, so the server knows who may open it."), row(signIn(), link("Cancel", () => open(null))), ...trouble());
  const code = text(typed.code, "Invite code or link", 300), name = text(typed.name || (proper(state.me) ?? ""), "Your pirate", 30);
  code.placeholder = "XXXX-XXXX-XXXX-XXXX-XXXX";
  code.dataset.k = "join:code"; name.dataset.k = "join:name";
  code.addEventListener("input", () => { typed.code = code.value; }); name.addEventListener("input", () => { typed.name = name.value; });
  const start = () => {
    typed = { code: code.value, name: name.value };
    const c = codeIn(code.value), me = proper(name.value);
    if (!c) { wrong = "That isn't an invite code. It's 20 letters and numbers, or the whole link you were sent."; render(); return; }
    if (!me) { wrong = "Type your pirate's name, letters only."; render(); return; }
    void doing(async () => {
      const j = await join(c, me);
      typed.code = "";
      await reload();
      state.ocean = j.ocean;
      go(j.id);
      say(j.met ? `You're in. ${j.name} and the copy you had are one now.` : `You're in. ${j.name} is on your list.`);
    });
  };
  for (const i of [code, name]) i.addEventListener("keydown", (e) => { if (e.key === "Enter") start(); });
  const b = main(busy ? "Joining…" : "Join it", start, "join:go");
  b.disabled = busy;
  return card("Join a shoppe", talk("coin", SAYINGS.shareJoin), el("div", { className: "bz-form" }, el("p", { textContent: "Paste the invite you were sent: the code, or the whole link. If you have this shoppe here already, with the same name on the same island, the two become one, and what they shared goes first." }),
    field("Invite", code), field("Your pirate, so the others know who it is", name), ...trouble(), row(b, link("Cancel", () => { wrong = ""; open(null); }))));
}
