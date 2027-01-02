// Barnacle for Business: the Sharing tab of a shoppe, and joining one with an invite.
import { getToken } from "./auth";
import { talk } from "./biz-art";
import { reloadLedgers, open, reload, render, say, shoppes, state } from "./biz-state";
import { loadLinks, removeLink } from "./biz-db";
import { card, cardWith, check, field, hint, line, link, main, row, small, text, two } from "./biz-look";
import { SAYINGS } from "./biz-sayings";
import { inviteLink, invitesIn, whatIs, type Invite, type Link } from "./biz-share";
import { askSync, invite, join, leave, lostTouch, removePerson, share, whyNot } from "./biz-share-sync";
import type { Shoppe } from "./biz-types";
import { proper } from "./biz-levels";
import { shortIsland } from "./islands";
import { clock, day } from "./history-look";
import { PAGE_CHANNEL, type PageNote } from "./page-api";
import { go } from "./biz-shoppe-page";
import { el } from "./util";

let at = "", busy = false, wrong = "", sent: { shared: string; link: string; until: number; copied: boolean } | null = null, typed = { code: "", name: "" };
const here = () => state.tab === "sharing" || state.form === "shoppe:join" || state.form === "shoppe:invite";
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

/** "12 minutes ago". It stays right while the window is open (keepAgo). */
export function agoText(t: number, now = Date.now()): string {
  const m = Math.floor((now - t) / 60_000), of = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"} ago`;
  return m < 1 ? "just now" : m < 60 ? of(m, "minute") : m < 12 * 60 ? of(Math.floor(m / 60), "hour") : when(t);
}
export const ago = (t: number) => { const e = el("span", { textContent: agoText(t), title: `${day(t)}, ${clock(t)}` }); e.dataset.ago = String(t); return e; };
export const keepAgo = () => setInterval(() => { for (const e of document.querySelectorAll<HTMLElement>("[data-ago]")) e.textContent = agoText(Number(e.dataset.ago)); }, 30_000);
/** The last thing somebody changed in a shared shoppe: when, who and what. */
function lastChange(l: Link, whole: boolean): (Node | string)[] {
  const t = l.base?.told[0];
  if (!t) return [];
  const mine = l.people.some((p) => p.you && p.name === t.who);
  return ["Updated ", ago(t.at), ` by ${mine ? "you" : t.who || "somebody"}`, ...(whole ? [`: ${t.what}`] : [])];
}
/** At the top of a shared shoppe, on every tab. */
export function sharedTop(s: Shoppe): HTMLElement[] {
  const l = state.links.get(s.id);
  if (!l || l.ended) return [];
  const last = lastChange(l, true), stuck = l.trouble ? [el("span", { className: "kb", textContent: " Not up to date now." })] : [];
  return [el("p", { className: "shared-top" }, ...(last.length ? last : ["Shared, nothing changed yet"]), ".", ...stuck, " ", link("All changes", () => go(s.id, "sharing"), "share:all"))];
}
/** On a shoppe's card: who else runs it here, and when somebody last changed it. */
export function sharedLine(s: Shoppe): HTMLElement[] {
  const l = state.links.get(s.id);
  if (!l || l.ended) return [];
  const w = others(l), who = w.length > 2 ? `${w[0]} and ${w.length - 1} others` : w.join(" and "), b = el("p", { className: "shop-shared", textContent: who ? `Shared with ${who}` : "Shared, nobody joined yet" });
  const last = lastChange(l, false);
  return [b, ...(last.length ? [el("p", { className: "shop-shared" }, ...last)] : [])];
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
  const inviteBox = invited ? card("Your invite", el("p", { textContent: "Send this link to one person. It has the code in it, says which shoppe it is, shows how to join, and where to get Barnacle for anyone who doesn't have it." }), el("div", { className: "sh-link", textContent: invited.link }),
    row(copyLink(invited, "share:copy"), link("Done", () => { sent = null; render(); }, "share:done")),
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
    el("div", { className: "stack" }, cardWith("Latest changes", small("Look now", () => { askSync(); say("Looking for the others' changes."); }, "share:look"), ...(told.length ? told.map((t) => line(two(t.who || "Somebody", t.what), ago(t.at))) : [hint("Nothing yet.")]),
      hint(`Last looked ${when(l.checkedAt)}. It looks every minute while this window is in front, and sends your changes a few seconds after you make them, while Barnacle is open.`))))];
}
async function makeInvite(id: string) {
  await reload();
  const l = state.links.get(id);
  const s = state.all.shoppes.find((x) => x.id === id);
  if (l && s) { const i = await invite(l); sent = { shared: l.shared, link: inviteLink([{ code: i.code, name: s.name, what: whatIs(s), island: s.island }]), until: i.until, copied: false }; }
}

// ---------- Several shoppes at once ----------

/** The form that invites somebody to several: which are picked, how far it is, and the invite once it's made. */
let bulk = { picked: new Set<string>(), step: "", made: null as { link: string; until: number; names: string[]; copied: boolean } | null, failed: [] as string[] };
/** Yours to share: a shoppe somebody else shares is theirs to invite people to. */
const mineToShare = (s: Shoppe) => { const l = state.links.get(s.id); return !l || !!l.ended || l.owner; };
export const canInvite = () => shoppes().filter(mineToShare).length > 1;
export const openInvites = () => { wrong = ""; bulk = { picked: new Set(), step: "", made: null, failed: [] }; state.page = "shoppes"; state.shoppe = null; open("shoppe:invite"); };
/** One after the other. Says how far it is, goes on when one doesn't work, and stops when the server can't be reached. */
async function oneByOne<T>(list: T[], what: (x: T) => string, step: (t: string) => void, work: (x: T) => Promise<void>): Promise<string[]> {
  const failed: string[] = [];
  for (const [i, x] of list.entries()) {
    step(`${i + 1} of ${list.length}: ${what(x)}…`);
    try { await work(x); } catch (e) { failed.push(`${what(x)}: ${whyNot(e)}`); if (lostTouch(e)) { failed.push(...list.slice(i + 1).map((y) => `${what(y)}: not tried yet.`)); break; } }
  }
  return failed;
}
const copyLink = (made: { link: string; copied: boolean }, key: string) => main(made.copied ? "Copied" : "Copy the link", () => void navigator.clipboard.writeText(made.link).then(() => { made.copied = true; render(); }).catch(() => say("Couldn't copy it. Select the link and press Ctrl+C.")), key);
const notDone = (list: string[], title: string) => (list.length ? [el("div", { className: "sh-failed", role: "alert" }, el("b", { textContent: title }), el("ul", {}, ...list.map((t) => el("li", { textContent: t }))))] : []);

export function invitesCard(): HTMLElement {
  const title = "Invite to several shoppes";
  if (!getToken()) return card(title, talk("cheer", SAYINGS.shareNone), hint("Sign in with Discord first, so the server knows who may open them. The one you invite signs in too."), row(signIn(), link("Cancel", () => open(null))), ...trouble());
  if (bulk.made) {
    const { made } = bulk;
    return card(title, el("p", { textContent: `One link for ${made.names.length === 1 ? made.names[0] : `${made.names.length} shoppes: ${made.names.join(", ")}`}. Send it to one person, in a private message.` }), el("div", { className: "sh-link", textContent: made.link }),
      row(copyLink(made, "bulk:copy"), link("Done", () => open(null), "bulk:done")), ...notDone(bulk.failed, "These aren't in it:"),
      hint(`It works once, until ${day(made.until)}. For somebody else, make another one, but only after this person joined: a shoppe has one open invite at a time, and a new one replaces it.`));
  }
  const all = shoppes(), can = all.filter(mineToShare), theirs = all.length - can.length;
  const name = text(typed.name || (proper(state.me) ?? ""), "Your pirate", 30);
  name.dataset.k = "bulk:name"; name.addEventListener("input", () => { typed.name = name.value; });
  const go = main(busy ? bulk.step || "Making the invite…" : bulk.picked.size ? `Make an invite for ${bulk.picked.size} ${bulk.picked.size === 1 ? "shoppe" : "shoppes"}` : "Make the invite", () => {
    const list = can.filter((s) => bulk.picked.has(s.id)), me = proper(name.value);
    if (!list.length) { wrong = "Pick the shoppes first."; render(); return; }
    if (!me) { wrong = "Type your pirate's name, letters only."; render(); return; }
    typed.name = me;
    const invites: Invite[] = [], names: string[] = [];
    let until = Infinity;
    void doing(async () => {
      bulk.failed = await oneByOne(list, (s) => s.name, (t) => { bulk.step = t; render(); }, async (s) => {
        const had = (await loadLinks()).get(s.id);
        if (!had || had.ended) await share(s, me);
        const i = await invite((await loadLinks()).get(s.id)!);
        invites.push({ code: i.code, name: s.name, what: whatIs(s), island: s.island }); names.push(s.name); until = Math.min(until, i.until);
      });
      bulk.step = "";
      if (invites.length) bulk.made = { link: inviteLink(invites), until, names, copied: false };
      else wrong = bulk.failed[0] ?? "";
    });
  }, "bulk:go");
  go.disabled = busy;
  const boxes = can.map((s) => {
    const { input, box } = check(s.name, bulk.picked.has(s.id)), l = state.links.get(s.id), w = l && !l.ended ? others(l) : null;
    input.disabled = busy; input.dataset.k = `bulk:${s.id}`;
    input.addEventListener("change", () => { bulk.picked[input.checked ? "add" : "delete"](s.id); wrong = ""; render(); });
    return line(box, el("span", { className: "quiet", textContent: [whatIs(s), s.island && shortIsland(s.island), w ? (w.length ? `shared with ${w.join(", ")}` : "shared, nobody joined yet") : "not shared yet"].filter(Boolean).join(" · ") }));
  });
  const every = can.every((s) => bulk.picked.has(s.id));
  return card(title, el("p", { textContent: "Pick the shoppes, and Barnacle makes one link for all of them. Shoppes you don't share yet are shared first." }),
    el("p", { textContent: "Whoever joins sees everything about these shoppes: the coffers, your notes, and your notes about the staff." }),
    row(link(every ? "Pick none" : "Pick all of them", () => { bulk.picked = new Set(every ? [] : can.map((s) => s.id)); wrong = ""; render(); }, "bulk:all")), el("div", { className: "sh-pick" }, ...boxes),
    ...(theirs ? [hint(theirs === 1 ? "One more is shared by somebody else. Only they can invite people to it." : `${theirs} more are shared by somebody else. Only they can invite people to those.`)] : []),
    row(field("Your pirate, so the others know who it is", name)), ...trouble(), row(go, ...(busy ? [] : [link("Cancel", () => { wrong = ""; open(null); })])));
}

// ---------- Joining ----------

/** What joining several at once came to. */
let joining = { step: "", failed: [] as string[], done: 0 };
export const openJoin = (invite = "") => { wrong = ""; joining = { step: "", failed: [], done: 0 }; typed = { code: invite, name: typed.name }; state.page = "shoppes"; state.shoppe = null; open("shoppe:join"); };
/** What the invites say they're for. The names come from whoever sent them, so they're only shown. */
const listed = (list: Invite[]) => (list.some((i) => i.name) ? [el("ul", { className: "sh-for" }, ...list.map((i) => el("li", {}, el("b", { textContent: i.name ?? "A shoppe" }), ` ${[i.what, i.island].filter(Boolean).join(", ")}`)))] : list.length > 1 ? [hint(`${list.length} invites.`)] : []);
export function joinCard(): HTMLElement {
  const about = el("div", { className: "sh-about" }), show = () => about.replaceChildren(...listed(invitesIn(typed.code)));
  show();
  if (!getToken()) return card("Join a shoppe", talk("coin", SAYINGS.shareJoin), about, hint("Sign in with Discord first, so the server knows who may open it."), row(signIn(), link("Cancel", () => open(null))), ...trouble());
  if (joining.failed.length && !busy) return card("Join a shoppe", talk(joining.done ? "calm" : "sad", SAYINGS.shareJoin), el("p", { textContent: joining.done ? `You're in ${joining.done} of them. They're on your list.` : "You're in none of them yet." }), ...notDone(joining.failed, "These didn't work:"), row(main("OK", () => { typed.code = ""; open(null); }, "join:ok"), link("Try another invite", () => openJoin(), "join:again")));
  const code = text(typed.code, "Invite code or link", 4000), name = text(typed.name || (proper(state.me) ?? ""), "Your pirate", 30);
  code.placeholder = "XXXX-XXXX-XXXX-XXXX-XXXX";
  code.dataset.k = "join:code"; name.dataset.k = "join:name";
  code.addEventListener("input", () => { typed.code = code.value; show(); }); name.addEventListener("input", () => { typed.name = name.value; });
  const start = () => {
    typed = { code: code.value, name: name.value };
    const list = invitesIn(code.value), me = proper(name.value);
    if (!list.length) { wrong = "That isn't an invite code. It's 20 letters and numbers, or the whole link you were sent."; render(); return; }
    if (!me) { wrong = "Type your pirate's name, letters only."; render(); return; }
    if (list.length > 1) {
      void doing(async () => {
        let ocean = "";
        joining = { step: "", failed: [], done: 0 };
        joining.failed = await oneByOne(list, (i) => i.name ?? i.code, (t) => { joining.step = t; render(); }, async (i) => { ocean = (await join(i.code, me)).ocean; joining.done++; });
        joining.step = "";
        if (ocean) state.ocean = ocean;
        if (joining.failed.length) return;
        typed.code = ""; state.form = null;
        say(`You're in. ${joining.done} shoppes are on your list.`);
      });
      return;
    }
    void doing(async () => {
      const j = await join(list[0].code, me);
      typed.code = "";
      await reload();
      state.ocean = j.ocean;
      go(j.id);
      say(j.met ? `You're in. ${j.name} and the copy you had are one now.` : `You're in. ${j.name} is on your list.`);
    });
  };
  for (const i of [code, name]) i.addEventListener("keydown", (e) => { if (e.key === "Enter") start(); });
  const b = main(busy ? joining.step || "Joining…" : "Join it", start, "join:go");
  b.disabled = busy;
  return card("Join a shoppe", talk("coin", SAYINGS.shareJoin), el("div", { className: "bz-form" }, el("p", { textContent: "Paste the invite you were sent: the code, or the whole link. If you have this shoppe here already, with the same name on the same island, the two become one, and what they shared goes first." }),
    field("Invite", code), about, field("Your pirate, so the others know who it is", name), ...trouble(), row(b, ...(busy ? [] : [link("Cancel", () => { wrong = ""; open(null); })]))));
}
