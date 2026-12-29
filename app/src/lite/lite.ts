// Barnacle Lite's own parts, on top of the app: the first visit (the pretend pillage, then your own chat log), a click to
// carry on with last time's log, the "Windows app" badges, and floating above the game (the page around it does that:
// docs/site/try/page.js).
import { talk } from "../biz-art";
import { whoseLog } from "../firstlook";
import { DISCORD_INVITE, help } from "../links";
import { cleanPirate } from "../lists";
import { $, el, selectEl } from "../util";
import { allowAgain, canReadLive, follow, lastLog, onPhone, onWindows, pickLog, pickOnce, readOnce, type Who } from "./native";
import { BADGES, HIDDEN, STORE } from "./windows-app";

export interface LiteHost {
  practice: { open(closed: (seen: boolean) => void, o?: { focus: boolean }): void };
  /** Why a file isn't a chat log, or null. */
  notAChatLog(path: string): Promise<string | null>;
  /** Their last pillage, as the setup guide shows it. Fills itself in: `drawn` is called when it has. */
  firstLook(path: string): HTMLElement;
  /** Reads this log from here on, for this pirate. `again`: carry on where it was left. */
  follow(who: Who, path: string, again: boolean): Promise<void>;
  acceptTerms(): void;
  error(what: string, why: string): void;
}

/** What the page around it can do for us (docs/site/try/page.js). */
interface Around { barnacleCanFloat?: boolean; barnacleFloat?: () => Promise<boolean>; barnacleCount?: (what: "demo" | "log" | "get") => void }
const around = (): Around => { try { return window.parent as unknown as Around; } catch { return {}; } };
/** One more in our anonymous daily totals: only that word, never anything about the log or the pirate. */
const count = (what: "demo" | "log" | "get") => around().barnacleCount?.(what);
const floating = location.search === "?float";

const button = (label: string, className: string, run: () => unknown) => {
  const b = el("button", { type: "button", className, textContent: label });
  b.addEventListener("click", () => void run());
  return b;
};
const out = (label: string, href: string, className = "") => el("a", { href, target: "_blank", rel: "noopener", textContent: label, className });
const question = (page: string, about: string) => {
  const a = out("", help(page), "qhelp");
  a.setAttribute("aria-label", `Help: ${about}`);
  a.title = "How does this work?";
  return a;
};

/** A box over the app, like the setup guide's. */
function modal(id: string, closable: () => boolean) {
  const title = el("h1", { id: `${id}-title` }), body = el("div", { className: "lite-body" });
  const box = el("div", { id, className: "modal", hidden: true }, el("div", { className: "modal-box lite-box" }, title, body));
  let back: HTMLElement | null = null;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", title.id);
  const close = () => { box.hidden = true; back?.focus?.(); };
  box.addEventListener("keydown", (e) => { if (e.key === "Escape" && closable()) { e.stopPropagation(); close(); } });
  document.body.append(box);
  return {
    box, close,
    show(words: string, page: string | null, ...nodes: (Node | string)[]) {
      if (box.hidden) back = document.activeElement as HTMLElement | null;
      title.replaceChildren(words, ...(page ? [" ", question(page, words)] : []));
      body.replaceChildren(...nodes);
      box.hidden = false;
      box.querySelector<HTMLElement>(".primary")?.focus({ preventScroll: true });
    },
  };
}

// ---------- What only the Windows app does ----------

const note = () => (noteBox ??= modal("lite-note", () => true));
let noteBox: ReturnType<typeof modal> | null = null;

/** Barney's note: what the Windows app does here, and where to get it. */
function tellAbout(does: string, here = "") {
  note().show("The Windows app does this for you", null,
    talk("cheer", does),
    ...(here ? [el("p", { textContent: here })] : []),
    el("p", { className: "hint keep", textContent: onWindows() ? "It's free too, and it has everything Barnacle Lite has. No account needed." : "It's free too, but it needs a PC with Windows 10 or 11. On this one, Barnacle Lite is all yours for as long as you like." }),
    el("div", { className: "choices" }, out("Get the Windows app", STORE, "primary lite-get"), button("Stay here", "secondary", () => note().close())),
    el("p", { className: "hint" }, "Not using the Microsoft Store? ", out("Other ways to get it", help("download"))));
}

function badge(name: string, does: string, here?: string) {
  const b = button("", "lite-badge", () => tellAbout(does, here));
  b.append(el("span", { className: "lite-what", textContent: name }), el("span", { className: "lite-tag", textContent: "Windows app" }));
  return b;
}

function putBadges() {
  for (const sel of HIDDEN) for (const e of document.querySelectorAll(sel)) e.classList.add("lite-off");
  for (const { at, where, items } of BADGES) {
    const spot = document.querySelector(at);
    if (!spot) { console.error(`Barnacle Lite: no place for "${items[0].name}" (${at})`); continue; }
    const group = el("div", { className: "lite-badges" }, ...items.map((i) => badge(i.name, i.does, i.here)));
    if (where === "in") { for (const e of spot.children) e.classList.add("lite-off"); spot.append(group); } // hidden, not gone: the app still writes there
    else if (where === "end") spot.append(group);
    else { spot.after(group); if (where === "instead") spot.classList.add("lite-off"); }
  }
  // "My page" is in a menu, where a badge must be the menu's own button
  const mine = $("you-page");
  mine.append(el("span", { className: "lite-tag", textContent: "Windows app" }));
  mine.addEventListener("click", (e) => { e.stopImmediatePropagation(); tellAbout("I make a web page for your pirate: your best pillages and hunts, and only what you choose to show."); }, true);
  for (const b of document.querySelectorAll("#settings-jump .jump")) if (b.textContent === "Account") b.remove(); // its group is hidden
  document.querySelector('#layout option[value="split"]')?.remove();
}

// ---------- Your own chat log ----------

export function setupLite(host: LiteHost) {
  putBadges();
  document.addEventListener("click", (e) => { const to = (e.target as Element).closest?.("a")?.href; if (to === STORE || to === help("download")) count("get"); }, true);
  $("status-dot").before(button("Lite", "lite-tag lite-brand", () => tellAbout("I pay the crew, plank the trouble and post to vessel chat by myself there. One click, and I do the typing.", "Here you get the same counting and the same numbers, with a Copy button wherever the app would type.")));

  const own = modal("lite-own", () => true);
  const strip = el("div", { id: "lite-strip", className: "lite-strip", hidden: true });
  document.querySelector("nav.tabs")!.after(strip);
  let reading: { who: Who; path: string } | null = null;

  const terms = () => el("p", { className: "hint keep" }, "By going on you agree to ", out("Barnacle's terms", help("terms")), ". ", out("Privacy", help("privacy#barnacle-lite")), ".");
  const stays = () => el("p", { className: "lite-stays" }, el("b", { textContent: "It stays on this computer." }), " This page reads it here and never sends any of it anywhere.");
  const appButton = () => out("Get the Windows app", STORE, "secondary lite-get");

  function drawStrip(...nodes: (Node | string)[]) { strip.replaceChildren(...nodes); strip.hidden = !nodes.length; }
  function stripNow() {
    if (!reading) drawStrip(el("span", { textContent: "This is Barnacle, waiting for your chat log." }), button("Use my chat log", "primary small-btn", ask));
    else if (!floating && around().barnacleCanFloat) drawStrip(el("span", { textContent: `Reading ${reading.who.pirate}'s chat log.` }), button("Float above the game", "secondary small-btn", () => around().barnacleFloat?.()));
    else drawStrip();
  }

  async function start(who: Who, path: string, again: boolean) {
    host.acceptTerms();
    await follow(path, who);
    await host.follow(who, path, again);
    reading = { who, path };
    count("log");
    stripNow();
  }

  /** "Now try it with your own chat log" */
  function ask(problem: unknown = "") {
    const wrong = typeof problem === "string" && problem ? [el("p", { className: "state bad", textContent: problem })] : [];
    const how = el("details", { className: "lite-how" }, el("summary", { textContent: "Where's my chat log?" }),
      el("ol", { className: "steps" }, el("li", { textContent: "In Puzzle Pirates, open Ye › Options › Chat." }),
        el("li", { textContent: "Turn on chat logging, and save the file in Documents. The game starts its name with your pirate's, like Pengybr_emerald_chat." }),
        el("li", { textContent: "Come back here and choose that file. It fills as people talk in the game." })),
      el("p", {}, out("Show me with pictures", help("chat-log"))));
    if (canReadLive()) {
      return own.show("Now try it with your own chat log", "lite#your-own-chat-log",
        el("p", { textContent: "The game writes your chat to a file. Choose it, and everything you just saw happens with your own crew." }), stays(), ...wrong,
        el("div", { className: "choices" }, button("Choose my chat log", "primary", choose), button("Not now", "secondary", own.close)), how, terms());
    }
    const phone = onPhone();
    own.show("Now try it with your own chat log", "lite#which-browsers",
      el("p", { textContent: phone ? "Your chat log is on the computer you play on, so open this page there: barnacle.here/try, in Chrome or Edge."
        : "To count while you play, Barnacle Lite has to keep reading the file as the game writes to it. Chrome and Edge let a page do that. This browser doesn't." }),
      ...(phone ? [] : [el("p", { textContent: "Open barnacle.here/try in Chrome or Edge. Or have a look at your last pillage here:" }), stays()]), ...wrong,
      el("div", { className: "choices" }, ...(phone ? [] : [button("Show my last pillage", "primary", once)]), appButton(), button("Look around", "secondary", own.close)), ...(phone ? [] : [how, terms()]));
  }

  async function choose() {
    let picked: Awaited<ReturnType<typeof pickLog>>;
    try { picked = await pickLog(); }
    catch (e) { host.error("chat log", String(e)); return ask("The browser didn't open its file box. Reload the page and try again."); }
    if (!picked) return ask("Nothing chosen yet. If the browser said it can't open that folder, save the log in Documents: browsers keep pages out of the game's own folder.");
    const wrong = await host.notAChatLog(picked.path);
    if (wrong) return ask(wrong);
    const who = whoseLog(picked.path);
    if (who) return begin(who, picked.path, picked.again);
    whoIsIt(picked.path, picked.again);
  }

  /** The file was given another name, so it doesn't say who's playing. */
  function whoIsIt(path: string, again: boolean) {
    const name = el("input", { type: "text", maxLength: 40, autocomplete: "off", spellcheck: false }), ocean = selectEl("Ocean", ["Cerulean", "Emerald", "Meridian", "Obsidian"].map((o) => [o, o]), "Emerald");
    const problem = el("p", { className: "hint warn" });
    const go = () => {
      const pirate = cleanPirate(name.value);
      if (!pirate) { problem.textContent = "That isn't a pirate's name."; return; }
      return begin({ pirate, ocean: ocean.value }, path, again);
    };
    const form = el("form", { className: "form" }, el("label", {}, "Your pirate ", name), el("label", {}, "Ocean ", ocean));
    form.addEventListener("submit", (e) => { e.preventDefault(); void go(); });
    own.show("Whose chat log is this?", null, el("p", { textContent: `"${path}" doesn't start with a pirate's name, so Barnacle can't tell who you are.` }), form, problem,
      el("div", { className: "choices" }, button("That's me", "primary", go), button("Choose another file", "secondary", choose)));
    name.focus();
  }

  async function begin(who: Who, path: string, again: boolean) {
    await start(who, path, again);
    const canFloat = !floating && around().barnacleCanFloat;
    own.show(`Ahoy, ${who.pirate}!`, "lite#floating-above-the-game",
      el("p", { className: "state ok", textContent: `✓ Reading ${path}` }), host.firstLook(path),
      el("p", { textContent: canFloat ? "Keep it in a small window on top of the game, and it counts while you sail." : "Leave this page open while you play, and it counts while you sail." }),
      el("div", { className: "choices" }, ...(canFloat ? [button("Float above the game", "primary", () => { own.close(); return around().barnacleFloat?.(); })] : []), button("Show me Barnacle", canFloat ? "secondary" : "primary", own.close)),
      el("p", { className: "hint" }, "Stuck, or got an idea? ", out("Come and say so on Discord", DISCORD_INVITE), "."));
  }

  /** Other browsers: only what's in the file now. */
  async function once() {
    const file = await pickOnce();
    if (!file) return;
    const path = readOnce(file), wrong = await host.notAChatLog(path);
    if (wrong) return ask(wrong);
    count("log");
    own.show("From your own chat log", "lite#which-browsers", host.firstLook(path),
      el("p", { textContent: "To have this counted while you play, open barnacle.here/try in Chrome or Edge, or get the Windows app." }),
      el("div", { className: "choices" }, appButton(), button("Look around", "secondary", own.close)));
  }

  $("log-btn").addEventListener("click", (e) => { e.stopImmediatePropagation(); if (canReadLive()) void choose(); else ask(); }, true);
  $("status-dot").addEventListener("click", (e) => { if (!reading) { e.stopImmediatePropagation(); ask(); } }, true);
  window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data === "barnacle-own-log") { if (canReadLive()) void choose(); else ask(); } });

  void (async () => {
    stripNow();
    const last = canReadLive() ? await lastLog() : null;
    if (last?.allowed) return start({ pirate: last.pirate, ocean: last.ocean }, last.path, true);
    if (last) {
      own.show(`Welcome back, ${last.pirate}`, "lite#coming-back", talk("calm", "Your browser wants to hear it from you before I open your log again."), stays(),
        el("div", { className: "choices" }, button(`Carry on with ${last.pirate}'s chat log`, "primary", async () => {
          if (await allowAgain(last.path).catch(() => false)) { own.close(); await start({ pirate: last.pirate, ocean: last.ocean }, last.path, true); }
          else ask("The browser didn't get your yes. Choose the file again, or try once more.");
        }), button("Another chat log", "secondary", choose)),
        el("p", { className: "hint keep", textContent: "Tired of being asked? Choose \"Allow on every visit\" in the browser's box." }), terms());
      return;
    }
    if (localStorage.getItem(SEEN)) return ask();
    host.practice.open((seen) => { localStorage.setItem(SEEN, "1"); if (seen) count("demo"); ask(); }, { focus: false });
  })();
}
const SEEN = "ivt_lite_seen";
