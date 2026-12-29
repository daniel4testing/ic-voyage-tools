import "@fontsource/bree-serif/latin-400.css";
// My page (2.0): make barnacle.here/<ocean>/<pirate>. The main window hears the phrase in the chat log and signs in; the rest is here.
import { invoke } from "@tauri-apps/api/core";
import { COLOURS, DEFAULT_LOOK, MOTTO_MAX, PAGE_CSS, PICTURES, SECTIONS, STATIONS, ownWords, pageBody, pictureFile, type Content, type Look, type Section, type Station, type Tab } from "../../worker/src/page-view";
import { BADGES, FIRST, LEVELS, badgeLine, badgeName, levelOf, medalFile, SECRET, type Badge } from "../../worker/src/badges";
import { getToken } from "./auth";
import { BUSINESS_CHANNEL, BUSINESS_WHO, loadAll } from "./biz-db";
import { SHOPPES } from "./edition";
import { readDuty } from "./duty-stats";
import { gameFound } from "./game-badges";
import { askBadges } from "./history-ask";
import { card, check, hint, link, main, row, small, text } from "./biz-look";
import { NOTHING, shownFields } from "./biz-show";
import type { Shoppe } from "./biz-types";
import { PAGES_KEY, PAGE_BADGES, PAGE_CHANNEL, PAGE_LISTEN, PAGE_WHO, badgeLink, buildContent, keep, kept, pagesApi, sendPage, shoppeKey, shownAs, type Kept, type Listen, type MyPage, type PageNote, type Shown } from "./page-api";
import { HISTORY_CHANNEL } from "./run-db";
import { talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { PAGE_HELP } from "./help-pages";
import { helpBeside, newHere, windowFoot } from "./window-help";
import { $, el } from "./util";

const PICS = import.meta.glob<string>("../../worker/help-site/img/pirate/*", { eager: true, query: "?url", import: "default" });
const pic = (file: string) => Object.entries(PICS).find(([p]) => p.endsWith(`/${file}`))?.[1] ?? "";
const channel = new BroadcastChannel(PAGE_CHANNEL);

let who: string | null = null;
let page: MyPage | null = null, waiting = false;
let mine: Kept = { on: false, look: DEFAULT_LOOK, shoppes: {} };
let shoppes: Shoppe[] = [];
let content: Content | null = null, tab: Tab | null = null;
let phrase: { words: string; until: number } | null = null;
let turn = 0;

const pirate = () => { const n = (who ?? "").split("@")[0]; return n.split("-").map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join("-"); };
const ocean = () => { const o = (who ?? "").split("@")[1] ?? ""; return o.charAt(0).toUpperCase() + o.slice(1); };
const key = () => `${ocean()}/${pirate()}`.toLowerCase();
const address = () => `barnacle.here/${page?.address ?? key()}`;
const say = (t: string) => { $("saved").textContent = t; };
const show = (...n: Node[]) => $("page").replaceChildren(...n);
const one = (title: string, ...body: (Node | string)[]) => { const c = card(title, ...body); c.classList.add("pw-one"); return c; };
const p = (t: string) => el("p", { textContent: t });

// ---------- Which of the screens ----------

async function start() {
  const now = ++turn;
  who = localStorage.getItem(PAGE_WHO);
  page = null; phrase = null; content = null; tab = null; waiting = false;
  localStorage.removeItem(PAGE_LISTEN);
  $("whose").textContent = who ? `${pirate()}, ${ocean()}` : "";
  say("");
  if (!who) return show(one("Open the game first", p("A page is about one pirate. Open Puzzle Pirates with the pirate you want a page for, then come back."), row(small("Try again", () => void start()))));
  if (!getToken()) return signedOut();
  show(p("Loading…"));
  let r;
  try { r = await pagesApi<{ pages: MyPage[]; waiting: string[] }>("GET", ""); } catch (e) { r = { status: 0, data: { error: String(e) } as never }; }
  if (now !== turn) return;
  if (r.status === 401) return signedOut();
  if (r.status !== 200) return show(one("The page couldn't be loaded", p(r.data.error ?? "Try again in a minute."), row(small("Try again", () => void start()))));
  page = r.data.pages.find((x) => x.key === key()) ?? null;
  waiting = r.data.waiting.includes(key());
  if (waiting || page?.paused) return settling();
  if (page) return edit();
  show(one(`A page for ${pirate()}`, p(`Your own page on the web, with your best pillages, ${SHOPPES ? "your sea monster hunts and your shoppes" : "and your sea monster hunts"}. You choose what shows, and switch it on or off whenever you like.`),
    p(`Its address is ${address()}.`), row(main("Make my page", () => void newPhrase()))));
}

function signedOut() {
  const wrong = hint(""), go = main("Sign in with Discord", () => { go.disabled = true; go.textContent = "Waiting for Discord…"; channel.postMessage({ signIn: true } satisfies PageNote); });
  show(one("Sign in first", p("Your page is kept with your Discord sign-in, so it stays yours when you change PC. Your Discord name never shows on it."), row(go), wrong));
  signInFailed = (t) => { go.disabled = false; go.textContent = "Sign in with Discord"; wrong.textContent = t; };
}
let signInFailed = (_: string) => {};

function settling() {
  show(one(`Two people say ${pirate()} is theirs`, p("The page is paused until that's settled."),
    p(`If ${pirate()} is yours, log in as ${pirate()} and send a /tell to Pengybr on Emerald. On another ocean, or if Pengybr isn't there, use the contact form on barnacle.here/contact.`), row(small("Look again", () => void start()))));
}

// ---------- The name check ----------

async function newPhrase() {
  const now = ++turn;
  const r = await pagesApi<{ phrase: string; seconds: number }>("POST", "/phrase", { ocean: ocean(), pirate: pirate() }).catch((e) => ({ status: 0, data: { error: String(e) } as never as { phrase: string; seconds: number; error?: string } }));
  if (now !== turn) return;
  if (r.status !== 200) return show(one("That didn't work", p(r.data.error ?? "Try again in a minute."), row(small("Back", () => void start()))));
  phrase = { words: r.data.phrase, until: Date.now() + r.data.seconds * 1000 };
  localStorage.setItem(PAGE_LISTEN, JSON.stringify({ who: who!, phrase: phrase.words, until: phrase.until } satisfies Listen));
  const left = el("p", { className: "hint" });
  left.setAttribute("role", "status");
  const copy = main("Copy", () => void navigator.clipboard.writeText(r.data.phrase).then(() => { copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy"; }, 2000); }));
  show(one(`Is ${pirate()} your pirate?`, p(`Say this in the game, word for word, while playing ${pirate()} on ${ocean()}:`), el("div", { className: "phrase", textContent: phrase.words }),
    el("ol", {}, el("li", { textContent: "Copy it, or type it yourself." }), el("li", { textContent: "Say it in normal chat, anywhere." }), el("li", { textContent: "Barnacle sees it in your chat log." })),
    row(copy, small("Another phrase", () => void newPhrase())), left));
  const tick = () => {
    if (now !== turn || !phrase) return;
    const s = Math.ceil((phrase.until - Date.now()) / 1000);
    left.textContent = s > 0 ? `Waiting for ${pirate()} to say it. ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left. Nothing happening? Check your chat log in Barnacle's Settings.` : "Time's up. Get another phrase.";
    if (s > 0) setTimeout(tick, 1000); else { phrase = null; localStorage.removeItem(PAGE_LISTEN); }
  };
  tick();
}
async function claimed(said: string, at: string) {
  const now = ++turn;
  phrase = null;
  const r = await pagesApi<{ page?: MyPage; waiting?: boolean }>("POST", "/claim", { ocean: ocean(), pirate: pirate(), said }).catch((e) => ({ status: 0, data: { error: String(e) } as { page?: MyPage; waiting?: boolean; error?: string } }));
  if (now !== turn) return;
  if (r.status !== 200) return show(one("That didn't work", p(r.data.error ?? "Try again in a minute."), row(small("Try again", () => void newPhrase()))));
  if (!r.data.page) return settling();
  page = r.data.page;
  const barney = el("img", { src: pic("cheer.svg"), alt: "", width: 130 });
  show(one("That's you!", barney, el("p", { className: "won", textContent: `✓ ${pirate()} said it at ${at.slice(0, 5)}.` }), p(`This address is now yours: ${address()}`), row(main("Set up my page", () => void edit()))));
}

// ---------- The editor ----------

const preview = el("div", { className: "preview" }), shadow = preview.attachShadow({ mode: "open" });
function drawPreview() {
  const v = { address: page?.address ?? key(), ocean: ocean(), pirate: pirate(), look: mine.look, content: content ?? { pc: "", runs: 0 }, tab, first: page?.first, pic, link: () => null };
  shadow.innerHTML = `<style>${PAGE_CSS} .pf{min-height:0}</style>${pageBody(v)}`; // pageBody escapes everything it's given
}
shadow.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest?.("a");
  if (!a) return;
  e.preventDefault(); // it's only a preview
  if (a.dataset.tab) { tab = a.dataset.tab as Tab; drawPreview(); }
});

const withShoppes = (l: Look): Look => (l.on.includes("shoppes") ? l : { ...l, on: [...l.on, "shoppes"] });
async function edit() {
  const now = ++turn, here = kept(who!);
  // The server's own layout wins: it may have been changed on another PC. Shoppes picked elsewhere stay picked
  const look = page!.look ?? here?.look ?? DEFAULT_LOOK;
  // One the server doesn't know of yet, or doesn't list for an older Barnacle, goes after the others
  const order = [...look.order, ...(Object.keys(SECTIONS) as Section[]).filter((s) => !look.order.includes(s))];
  badgeCounts = null;
  mine = { on: page!.on, address: page!.address, look: { ...(here?.turnOn ? withShoppes(look) : look), order }, turnOn: here?.turnOn, shoppes: here?.shoppes ?? Object.fromEntries((page!.content?.shoppes ?? []).map((s) => [shoppeKey(s), shownAs(s)])) };
  keep(who!, mine);
  if (SHOPPES) shoppes = (await loadAll().catch(() => ({ shoppes: [] as Shoppe[] }))).shoppes.filter((s) => s.ocean === who!.split("@")[1]);
  if (now !== turn) return;
  drawEditor();
  if (localStorage.getItem(PAGE_BADGES)) showBadges();
  else await count();
}
/** Opened from the card of a new badge: that click switches them on, first on the page if they weren't there yet. */
function showBadges() {
  localStorage.removeItem(PAGE_BADGES);
  if (!mine.look.on.includes("badges")) mine.look = { ...mine.look, on: [...mine.look.on, "badges"], order: ["badges", ...mine.look.order.filter((s) => s !== "badges")] };
  tab = null;
  drawEditor();
  changed(true);
}
let counts = 0;
/** The number for each badge, also the ones that aren't earned yet. Null: still counting. */
let badgeCounts: Record<string, number> | null = null;
async function count() {
  const whose = who!, at = turn;
  void askBadges(whose).then((c) => { if (at === turn && JSON.stringify(c) !== JSON.stringify(badgeCounts)) { badgeCounts = c; drawBadges(); } }).catch((e) => console.warn("badges", e));
  const now = turn, n = ++counts; // two quick changes: an older count that ends last mustn't undo the newer one
  try { const c = await buildContent(who!, mine, page?.content ?? null); if (now === turn && n === counts) { content = c; drawPreview(); } } catch (e) { say(`The history couldn't be read (${String(e)}).`); }
}

let timer = 0, saves = 0;
/** Every change saves by itself. `again`: what's counted changes too. */
function changed(again = false) {
  keep(who!, mine);
  if (again) void count(); else drawPreview();
  clearTimeout(timer);
  timer = window.setTimeout(() => void send(), 700);
}
async function send(): Promise<boolean> {
  const n = ++saves, whose = who!;
  clearTimeout(timer);
  say("Saving…");
  try {
    const r = await sendPage(whose, mine, page?.content ?? null);
    if (n !== saves || whose !== who) return r.status === 200;
    if (r.status === 200) { page = r.data.page; if (mine.turnOn) { mine.turnOn = undefined; keep(whose, mine); } say(mine.on ? "Saved. It's online." : "Saved."); return true; }
    say(r.data.error ?? "That couldn't be saved.");
  } catch (e) { say(`That couldn't be saved (${String(e)}).`); }
  return false;
}

function drawEditor() {
  const on = el("input", { type: "checkbox", className: "switch", checked: mine.on, ariaLabel: "Page is online" }), title = el("b", { textContent: mine.on ? "Page is online" : "Page is off" });
  on.setAttribute("role", "switch");
  on.addEventListener("change", async () => {
    mine = { ...mine, on: on.checked };
    keep(who!, mine);
    on.disabled = true;
    if (!(await send())) { mine = { ...mine, on: !mine.on }; on.checked = mine.on; keep(who!, mine); }
    on.disabled = false;
    title.textContent = mine.on ? "Page is online" : "Page is off";
    drawBadges();
  });
  const copy = small("Copy", () => void navigator.clipboard.writeText(`https://${address()}`).then(() => { copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy"; }, 2000); }));
  const motto = text(mine.look.motto, "Motto", MOTTO_MAX), wrong = hint("");
  motto.placeholder = "One more battle, then we port.";
  motto.addEventListener("input", () => {
    const ok = ownWords(motto.value);
    wrong.textContent = ok === null ? "No web addresses here, please." : "";
    if (ok !== null) { mine.look = { ...mine.look, motto: ok }; changed(); }
  });
  let sure = false;
  const remove = link("Delete my page", () => {
    if (!sure) { sure = true; remove.textContent = "Press again to delete the page and give up its address"; return; }
    void pagesApi("POST", "/delete", { ocean: ocean(), pirate: pirate() }).then((r) => { if (r.status !== 200) return say(r.data.error ?? "That didn't work."); clearTimeout(timer); keep(who!, null); void start(); });
  });
  const first = newHere("ivt_seen_page", talk("cheer", SAYINGS.myPage), [
    ["Tick what shows,", "and drag it into the order you like. Everything else stays on your PC."],
    ["Pick a picture, a color and a motto.", "The preview shows the page as other people see it."],
    ["Switch it on when you like it.", "Then share its address. Switched off, what it showed is deleted from the server."],
  ], () => {});
  show(el("div", { className: "pw" }, el("div", { className: "stack" }, ...(first ? [first] : []),
    card("", el("div", { className: "pw-on" }, title, on), el("div", { className: "address" }, el("code", { textContent: address() }), copy),
      hint(page!.takenDown ? "This page was taken down for breaking the terms of use. If you think that's wrong, use the contact form on barnacle.here." : "Turn it off and on whenever you like. Off, everything it shows is deleted from the server, and the address stays yours. Anyone who knows the address can see it while it's on; search engines are asked not to list it."), remove),
    card("What shows, in this order", order(), hint("Drag to change the order, or press the up and down keys. Pirates who sailed with you shows other players' names.")),
    badgesCard(),
    dutyCard(),
    ...(SHOPPES ? [shops()] : []),
    card("Picture", ...Object.entries(PICTURES).flatMap(([group, list]) => [hint(group), el("div", { className: `pics ${group.toLowerCase()}` }, ...Object.entries(list).map(([id, name]) =>
      choice(el("img", { src: pic(pictureFile(id)), alt: "" }), name, mine.look.picture === id, () => { mine.look = { ...mine.look, picture: id }; })))])),
    card("Look", el("label", { className: "bz-field" }, el("span", { textContent: "Motto" }), motto), wrong,
      el("div", { className: "colours" }, ...Object.entries(COLOURS).map(([id, name]) => { const b = choice("", name, mine.look.colour === id, () => { mine.look = { ...mine.look, colour: id as Look["colour"] }; }); b.className = id; return b; })))),
    el("div", {}, hint("Preview"), preview)));
  drawPreview();
}
function choice(inside: Node | string, name: string, on: boolean, pick: () => void) {
  const b = el("button", { type: "button", title: name, ariaLabel: name }, inside);
  b.setAttribute("aria-pressed", String(on));
  b.addEventListener("click", () => { pick(); for (const x of b.parentElement!.closest(".hp")!.querySelectorAll(b.parentElement!.classList.contains("colours") ? ".colours button" : ".pics button")) x.setAttribute("aria-pressed", String(x === b)); changed(); });
  return b;
}

/** The sections, dragged by their grip or moved with the arrow keys. */
function order(): HTMLElement {
  const ul = el("ul", { className: "order" });
  const without = SHOPPES ? [] : (["shoppes"] as Section[]); // kept as they are on the server, for a 2.0 on another PC
  const done = () => { mine.look = { ...mine.look, order: [...[...ul.children].map((li) => (li as HTMLElement).dataset.s as Section), ...without] }; changed(); };
  for (const s of mine.look.order.filter((x) => !without.includes(x))) {
    const c = check(SECTIONS[s], mine.look.on.includes(s)), grip = el("button", { type: "button", className: "grip", textContent: "⋮⋮", ariaLabel: `Move ${SECTIONS[s]}` });
    const li = el("li", { className: c.input.checked ? "" : "off" }, grip, c.box);
    li.dataset.s = s;
    c.input.addEventListener("change", () => {
      mine.turnOn = undefined;
      mine.look = { ...mine.look, on: c.input.checked ? [...mine.look.on, s] : mine.look.on.filter((x) => x !== s) };
      li.className = c.input.checked ? "" : "off";
      if (s === "badges") drawBadges();
      if (s === "duty") document.querySelector(".duty")!.replaceWith(dutyCard());
      if (s === "shoppes" || s === "monsters" || s === "duty") tab = c.input.checked ? s : null; // see what was just switched on
      changed(true);
    });
    grip.addEventListener("keydown", (e) => {
      const to = e.key === "ArrowUp" ? li.previousElementSibling : e.key === "ArrowDown" ? li.nextElementSibling : null;
      if (!to) return;
      e.preventDefault();
      if (e.key === "ArrowUp") to.before(li); else to.after(li);
      grip.focus();
      done();
    });
    grip.addEventListener("pointerdown", (e) => {
      grip.setPointerCapture(e.pointerId);
      li.classList.add("held");
      const before = [...ul.children];
      const move = (m: PointerEvent) => {
        const over = [...ul.children].find((x) => { const b = x.getBoundingClientRect(); return x !== li && m.clientY > b.top && m.clientY < b.bottom; });
        if (!over) return;
        const b = over.getBoundingClientRect(), down = li.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
        // The others move around the held one: moving that would let go of it
        const list = [...ul.children], from = list.indexOf(li), to = list.indexOf(over);
        if (down && m.clientY > b.top + b.height / 2) li.before(...list.slice(from + 1, to + 1));
        else if (!down && m.clientY < b.top + b.height / 2) li.after(...list.slice(to, from));
      };
      const end = () => { grip.removeEventListener("pointermove", move); li.classList.remove("held"); if ([...ul.children].some((x, i) => x !== before[i])) done(); };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("lostpointercapture", end, { once: true });
    });
    ul.append(li);
  }
  return ul;
}

/** Every badge: what it takes, how far you are, and which ones show. */
function badgesCard(): HTMLElement {
  const on = mine.look.on.includes("badges"), link = mine.on && on;
  const one = (b: Badge) => {
    const n = b.id === FIRST ? Number(!!page!.first) : (badgeCounts?.[b.id] ?? 0), level = levelOf(b, n), secret = !!b.secret && !level, next = secret ? 0 : b.steps[level], num = (x: number) => Math.round(x).toLocaleString("en-US");
    const k = check("", !mine.look.hideBadges?.includes(b.id)), li = el("li", { className: level ? "" : "off" }, el("img", { src: pic(secret ? SECRET : medalFile(b, Math.max(1, level))), alt: "" }),
      el("div", {}, el("b", { textContent: level ? badgeName(b, level) : secret ? "???" : b.name }), el("span", { textContent: level ? badgeLine(b, n) : secret ? "A secret of Barney's game" : b.how }),
        ...(next && b.id !== FIRST ? [el("small", { textContent: `${num(n)} of ${num(next)} for ${LEVELS[level + 1]}` })] : [])));
    if (!level) return li;
    k.input.ariaLabel = `Show ${b.name}`;
    k.input.addEventListener("change", () => { mine.look = { ...mine.look, hideBadges: k.input.checked ? mine.look.hideBadges?.filter((x) => x !== b.id) : [...(mine.look.hideBadges ?? []), b.id] }; tab = null; drawBadges(); changed(true); });
    if (link && k.input.checked) {
      const copy = small("Copy link", () => void navigator.clipboard.writeText(badgeLink(who!, mine, b.id)).then(() => { copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy link"; }, 2000); }));
      copy.ariaLabel = `Copy a link to ${b.name}`;
      li.append(copy);
    }
    if (on) li.append(k.box);
    return li;
  };
  const c = card("Your badges", hint(!on ? "Tick Badges in the list above to put them on your page." : link ? "Untick one to leave it off your page. Paste a badge's link in Discord and its picture shows there." : "Untick one to leave it off your page. Switch the page on, and each badge gets a link to share."),
    ...(badgeCounts ? [el("ul", {}, ...BADGES.filter((b) => !b.game || gameFound() || badgeCounts![b.id] > 0).map(one)), ...(gameFound() ? [] : [hint("Barney keeps a few more to himself. He'll show you, once you find out where.")])] : [hint("Counting…")]),
    hint("Only the game's own numbers count, from the runs in your full history. Sailed before you had Barnacle? Open the full history and add past runs from your chat log."));
  c.classList.add("badges");
  return c;
}
function drawBadges() { document.querySelector(".badges")?.replaceWith(badgesCard()); }

/** Whether Barnacle reads the game's duty report file, and which stations show. The same switch as "On duty" in the list. */
function dutyCard(): HTMLElement {
  const on = mine.look.on.includes("duty"), k = check("Read my duty reports", on), found = hint("");
  k.input.addEventListener("change", () => { const c = document.querySelector<HTMLInputElement>('.order [data-s="duty"] input')!; c.checked = k.input.checked; c.dispatchEvent(new Event("change")); });
  found.setAttribute("role", "status");
  if (on) void readDuty(who!).catch(() => null).then((text) => {
    found.textContent = text?.trim() ? `Found ${pirate()}'s duty reports.` : `There are no duty reports of ${pirate()} on this PC yet. In the game, open Options, then General, and switch on logging your duty performance. They count from then on.`;
  });
  const stations = el("div", { className: "stations" }, ...(Object.keys(STATIONS) as Station[]).map((s) => {
    const c = check(STATIONS[s], !mine.look.hide?.includes(s));
    c.input.addEventListener("change", () => { mine.look = { ...mine.look, hide: c.input.checked ? mine.look.hide?.filter((x) => x !== s) : [...(mine.look.hide ?? []), s] }; tab = "duty"; changed(true); });
    return c.box;
  }));
  const c = card("Duty stats", k.box, ...(on ? [found, hint("Stations to show, once they have 10 reports"), stations] : [hint("Your ratings at each station, cannons, maneuver tokens and chests, from a file the game keeps when you ask it to.")]),
    hint("Barnacle reads that file only while this is ticked, and only the totals in the preview go on your page. The game's rules for tools don't mention this file, so using it is your choice."));
  c.classList.add("duty");
  return c;
}

/** Which shoppes show, and what the page says about each. */
function shops(): HTMLElement {
  const all = [...shoppes, ...(page?.content?.shoppes ?? []).filter((s) => !shoppes.some((x) => shoppeKey(x) === shoppeKey(s)))];
  const business = small("Open my shoppes", () => { localStorage.setItem(BUSINESS_WHO, who!); void invoke("open_business_window").catch((e) => say(`That window couldn't be opened (${String(e)}).`)); });
  const c = card("Shoppes on your page", ...(all.length ? [] : [hint("Do you own or manage a shoppe or a stall? Add it to Barnacle for Business, and it can be on your page too.")]), ...all.map((s) => {
    const key = shoppeKey(s), k = check(s.name, key in mine.shoppes), body = el("div");
    let last = mine.shoppes[key] ?? NOTHING;
    const put = (v: Shown | null) => { const { [key]: _, ...others } = mine.shoppes; mine = { ...mine, shoppes: v ? { ...others, [key]: v } : others }; tab = "shoppes"; changed(true); };
    const draw = () => body.replaceChildren(...(k.input.checked ? [shownFields(shoppes.find((x) => x === s) ?? null, s.name, last, (v) => { last = v; put(v); })] : []));
    k.input.addEventListener("change", () => {
      if (k.input.checked && !mine.look.on.includes("shoppes")) {
        mine = { ...mine, look: withShoppes(mine.look) };
        const li = document.querySelector('.order [data-s="shoppes"]')!;
        li.querySelector("input")!.checked = true;
        li.className = "";
      }
      put(k.input.checked ? last : null);
      draw();
    });
    draw();
    return el("div", {}, k.box, body);
  }), ...(all.length ? [hint("People see the name, type, island, whether you own or manage it, and what you fill in here. Never its coffers, orders, staff, or how much it has.")] : []), row(business));
  c.classList.add("shops");
  return c;
}

// ---------- Start ----------

channel.onmessage = (e: MessageEvent<PageNote>) => {
  if ("said" in e.data && e.data.who === who && phrase) void claimed(e.data.said, e.data.at);
  if ("signedIn" in e.data) { if (e.data.signedIn === null) void start(); else signInFailed(e.data.signedIn); }
};
for (const c of SHOPPES ? [HISTORY_CHANNEL, BUSINESS_CHANNEL] : [HISTORY_CHANNEL]) new BroadcastChannel(c).addEventListener("message", () => { if (page && !page.paused) void count(); });
// A shoppe was put on the page, or taken off, in its own window
window.addEventListener("storage", (e) => {
  const now = e.key === PAGES_KEY && who && page && !page.paused ? kept(who) : null;
  if (!now || JSON.stringify(now.shoppes) === JSON.stringify(mine.shoppes)) return;
  mine = { ...mine, shoppes: now.shoppes, turnOn: now.turnOn, look: now.turnOn ? withShoppes(mine.look) : mine.look };
  tab = "shoppes";
  drawEditor();
  void count();
});
// Opened again from the main window, maybe for another pirate
window.addEventListener("storage", (e) => { if (e.key === PAGE_WHO && e.newValue !== who) void start(); else if (e.key === PAGE_BADGES && e.newValue && page && !page.paused) showBadges(); });
helpBeside(document.querySelector<HTMLElement>("main")!, PAGE_HELP);
windowFoot($("foot"), { page: "pirate-page" });
void start().then(() => { document.body.dataset.ready = "1"; });
