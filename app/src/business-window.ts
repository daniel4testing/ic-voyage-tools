import "@fontsource/bree-serif/latin-400.css"; // the 2.0 look's heading font, bundled with the app
// Barnacle for Business (2.0), in its own window like the full history: your shoppes, their orders, staff and costs.
// Everything is kept on this PC (biz-db.ts). When it opens it asks barnacle.here which limited editions can be ordered now (biz-limited.ts). It asks the game's website for three
// things: a pirate's public page, once a day for who works at a shoppe you open, or when you click for it (biz-levels.ts), and the ocean's Tax Rates page, at most once an hour while you look at costs, or when you click for it (biz-tax.ts),
// and its market list, at most once an hour while you look at a shoppe's prices or the Supply run, or when you click for it (biz-market.ts).
import { copiedPicture, pastedPicture } from "./booty-read";
import { applyPage, applyPaste, looked, shoppeSeen, type Change } from "./biz-apply";
import { couldBe, namesOf, renamed } from "./biz-names";
import { followShoppe } from "./biz-show";
import { BUSINESS_CHANNEL, BUSINESS_GO, BUSINESS_WHO, removeHelper, type BusinessGo } from "./biz-db";
import { parsePaste, type PanelRead } from "./biz-parse";
import { pasteNews } from "./biz-news";
import { ShoppeReader, addsUp, look, pixelsOf, type Known, type PageRead } from "./biz-read";
import { openPhone, phonePage } from "./biz-phone-page";
import { ledgerPage, takeRecords } from "./biz-ledger-page";
import { parseRecords } from "./biz-ledger";
import { goalsPage } from "./biz-goals-page";
import { supplyPage } from "./biz-supply-page";
import { recipePage } from "./biz-recipe-page";
import { clip, foundCard, go, listPage, shoppePage } from "./biz-shoppe-page";
import { freshen, staffPage } from "./biz-staff-page";
import { reload, reloadLedgers, render, say, shoppeById, shoppes, staff, state, store, wire } from "./biz-state";
import { keepAgo, openJoin } from "./biz-share-page";
import { askSync } from "./biz-share-sync";
import { setup } from "./biz-setup";
import { startAgain } from "./biz-start";
import { freshTaxes } from "./biz-tax";
import { freshMarket } from "./biz-market";
import { freshLimited } from "./biz-limited";
import { ITEMS, takeNewRecipes } from "./biz-tree";
import { face, light } from "./biz-art";
import type { Mood } from "./biz-sayings";
import { beside } from "./biz-beside";
import { copies } from "./biz-copies";
import { barneyMayMove } from "./barney-react";
import type { Shoppe } from "./biz-types";
import { watcher } from "./biz-watch";
import { pointer, tipsOn } from "./biz-pointer";
import { BUSINESS_HELP } from "./help-pages";
import { button } from "./history-look";
import { helpBeside, qhelp, windowFoot } from "./window-help";
import { ISLANDS } from "./islands";
import { $, el, load } from "./util";

const OCEANS = Object.keys(ISLANDS);
let found: PageRead | null = null; // a shoppe that was read and isn't on the list
let foundWhole: boolean | null = null; // its orders added up to the game's total
const notMine = new Set<string>();

/** While costs are showing: reads the tax values again when they're too old (biz-tax.ts decides). */
function keepTaxes() {
  const showing = state.page === "recipes" || state.page === "supply" || state.page === "ledger" || (state.page === "shoppes" && state.shoppe && (state.tab === "costs" || state.tab === "prices" || state.tab === "ledger"));
  if (document.hidden || !showing) return;
  void freshTaxes(state.ocean).then((news) => { if ((news === "new" || news === "same") && !state.form) render(); });
}
setInterval(keepTaxes, 5 * 60_000);
/** While a shoppe's prices or the Supply run are showing: the same for the ocean's market list (biz-market.ts). */
function keepMarket() {
  const s = state.page === "shoppes" ? shoppeById(state.shoppe) : null;
  if (document.hidden || side.on() || (state.page !== "supply" && (!s?.island || (state.tab !== "overview" && state.tab !== "prices")))) return;
  void freshMarket(s?.ocean ?? state.ocean).then((news) => { if (news !== "not yet" && !state.form) render(); });
}
setInterval(keepMarket, 5 * 60_000);
void freshLimited().then((news) => { if (news) { takeNewRecipes(); if (!state.form && document.body.dataset.ready) render(); } });

const askFound = () => foundCard(found!.panel!, couldBe(found!.panel!, shoppes(), state.me), (s) => { const p = found!; found = null; void take(p, s, foundWhole); }, (s) => { const p = found!; found = null; void rename(p, s); }, () => { notMine.add(found!.panel!.name); found = null; render(); });
function draw() {
  const at = (document.activeElement as HTMLElement | null)?.dataset?.k;
  const shoppe = state.page === "shoppes" ? shoppeById(state.shoppe) : null;
  if (state.shoppe && !shoppe) state.shoppe = null;
  const cards = found?.panel ? [askFound()] : [];
  side.draw();
  $("page").replaceChildren(...cards, ...(shoppe ? shoppePage(shoppe) : state.page === "recipes" ? recipePage() : state.page === "staff" ? staffPage() : state.page === "goals" ? goalsPage() : state.page === "ledger" ? ledgerPage() : state.page === "supply" ? supplyPage() : state.page === "phone" ? phonePage() : listPage()));
  for (const b of document.querySelectorAll<HTMLElement>(".bz-nav [data-page]")) { b.classList.toggle("on", b.dataset.page === state.page); if (b.dataset.page === state.page) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  const oceans = [...new Set([state.ocean, ...state.all.shoppes.map((s) => s.ocean)])];
  const pickOcean = $<HTMLSelectElement>("ocean");
  pickOcean.hidden = oceans.length < 2;
  pickOcean.replaceChildren(...oceans.map((o) => new Option(o.charAt(0).toUpperCase() + o.slice(1), o, false, o === state.ocean)));
  if (at) {
    const again = document.querySelector<HTMLElement>(`[data-k="${CSS.escape(at)}"]`);
    again?.focus({ preventScroll: true });
    if (again instanceof HTMLInputElement && again.type === "text") again.setSelectionRange(again.value.length, again.value.length); // somebody was typing there
  }
  if (state.form) $("page").querySelector<HTMLElement>(".bz-form input, .bz-form textarea")?.focus({ preventScroll: true });
  if (shoppe) freshen(shoppe);
  keepTaxes();
  keepMarket();
  document.body.dataset.ready = "1";
}

/** Barney's face for a message: a coin when something's paid, glad when something went right, sad when it didn't. */
const moodOf = (words: string): Mood => (/couldn't|isn't|don't add up|there's no|nothing from|doesn't show/i.test(words) ? "sad" : /rent day|ordered/i.test(words) ? "coin" : /add up|reminders sent|staff|orders|hold|prices|new records?/i.test(words) ? "cheer" : "calm");
let undoTimer = 0;
wire(draw, (words, undo) => {
  clearTimeout(undoTimer);
  $("undo").replaceChildren(face(moodOf(words)), el("span", { textContent: words }), ...(undo ? [button("Undo", "link", () => { $("undo").hidden = true; undo(); })] : []));
  $("undo").hidden = false;
  undoTimer = window.setTimeout(() => { $("undo").hidden = true; }, 12_000);
});

// ---------- What was read or pasted ----------

const known = (): Known => ({ items: ITEMS, names: [...new Set(state.all.shoppes.filter((s) => s.ocean === state.ocean).flatMap((s) => [...namesOf(s), s.owner, ...s.managers]).concat(staff().map((h) => h.pirate)).filter(Boolean))] });

/** Saves a change and offers to take it back. */
async function keep(change: Change, before: Shoppe[], also = "", back = () => {}) {
  const had = change.staff.map((h) => state.all.staff.find((x) => x.id === h.id) ?? null), fresh = change.staff.filter((_, i) => !had[i]);
  await store(change);
  say(`${change.shoppes[0].name}: ${change.said || "added"}.${also}`, () => { void (async () => {
    back();
    for (const h of fresh) await removeHelper(h.id);
    await store({ shoppes: before, staff: had.filter((h) => !!h) });
  })(); });
}

/** The shoppe in the game is this one, under a new name: it gets that name, with what was read. */
async function rename(read: PageRead, old: Shoppe) {
  const now = shoppeById(old.id);
  if (!now) return;
  const change = applyPage(read, { ...now, ...renamed(now, read.panel!.name) }, staff(), Date.now());
  const back = followShoppe(now, change.shoppes[0]);
  await keep({ ...change, said: [`renamed from ${now.name}`, change.said].filter(Boolean).join(", ") }, [{ ...now, was: now.was ?? [] }], "", back);
  side.read(change.shoppes[0], read, foundWhole, now, staff().filter((h) => h.jobs.some((j) => j.shoppe === now.id)).map((h) => h.pirate));
  side.at(change.shoppes[0]);
  side.draw();
}
/** Puts a page that was read into its shoppe. `fresh`: a shoppe being added with it. */
async function take(read: PageRead, fresh: Shoppe | null = null, whole: boolean | null = null) {
  const p = read.panel!, s = fresh ?? shoppeSeen(p, shoppes());
  if (!s) {
    if (notMine.has(p.name)) return;
    found = read; foundWhole = whole;
    if (!state.form) render();
    return;
  }
  const change = applyPage(read, s, staff(), Date.now());
  const had = fresh ? null : s, crew = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id)).map((h) => h.pirate);
  document.body.classList.remove("said"); // the list says it
  await keep(change, fresh ? [] : [s], whole ? " They add up to the game's own total." : whole === false ? " They don't add up to the game's own total, so check them." : "");
  side.read(change.shoppes[0], read, whole, had, crew);
  if (fresh) go(fresh.id, read.orders ? "orders" : read.staff ? "staff" : "overview");
}

const reader = new ShoppeReader();
let reading = false;
async function readPicture(file: Blob) {
  if (reading) return;
  reading = true;
  say("Reading the picture…");
  try {
    const p = await pixelsOf(file), seen = look(p);
    const read = seen && await reader.read(p, seen, known());
    if (!read || (!read.orders && !read.staff && !read.wages)) { say("There's no orders, staff or wages page in that picture. It has to show the whole page and the shoppe's name on the right."); return; }
    if (!read.panel) {
      const s = shoppeById(state.page === "shoppes" ? state.shoppe : null);
      if (!s) { say("The picture doesn't show which shoppe it is. Open the shoppe here first, then paste it again."); return; }
      const change = applyPage(read, s, staff(), Date.now());
      await keep(change, [s]);
      return;
    }
    await take(read, null, read.orders ? addsUp(read.orders.rows, read.orders.escrow) : null);
    if (!found) $("page").scrollIntoView({ block: "start" });
  } catch (e) { say(`Couldn't read that picture (${String(e)}).`); }
  finally { reading = false; if (!watch.on()) reader.end(); }
}

/** `into`: the shoppe it was copied in. */
function pasteText(t: string, into: Shoppe | null = null): boolean {
  // Beside the game: it's for the shoppe you're in
  const small = side.on(), beside = into ?? (small ? side.here() : null), records = parseRecords(t);
  if (small) showSaid();
  if (!into) copied.pasted(t);
  if (records) {
    // It isn't clear whose they are: the question is on the ledger page
    void takeRecords(records, beside, !!into).then((s) => { if (s) { tips.copied(s.shoppe, "records"); side.pasted(s.shoppe, "records", s.shoppe.recordsAt === null ? null : s.added ? [`${s.added.toLocaleString("en-US")} new ${s.added === 1 ? "record" : "records"}`] : []); } else if (small && state.form) side.stop(); }).catch((e) => say(`Those records couldn't be added (${String(e)}).`));
    return true;
  }
  const p = parsePaste(t);
  if (!p) return false;
  const s = beside ?? (small ? null : shoppeById(state.page === "shoppes" ? state.shoppe : null)) ?? (shoppes().length === 1 ? shoppes()[0] : null);
  if (!s) { say(small && shoppes().length ? "Go into the shoppe in the game first, so I know which one this is for." : shoppes().length ? "Open the shoppe these are for, then paste again." : "Add your shoppe first, then paste again."); return true; }
  const change = applyPaste(p, s, Date.now()), first = p.kind === "products" ? !s.products?.length : p.kind === "inventory" ? s.coffers === null : !s.stock.some((l) => l.buy !== null || l.sell !== null || l.use !== null);
  void keep(change, [s]).then(() => { tips.copied(shoppeById(s.id) ?? s, p.kind); side.pasted(s, p.kind, first ? null : pasteNews(p.kind, s, change.shoppes[0])); });
  return true;
}

const typing = () => document.activeElement instanceof HTMLElement && document.activeElement.matches("input[type=text], textarea");
document.addEventListener("paste", (e) => {
  const picture = pastedPicture(e), t = e.clipboardData?.getData("text/plain") ?? "";
  if (picture) { e.preventDefault(); void readPicture(picture); } else if (pasteText(t)) e.preventDefault();
  else if (!typing() && t.trim()) { if (side.on()) showSaid(); say(`That isn't a prices, products or inventory table or the Building Records from the game, or a picture. What you copied starts with "${t.trim().replace(/\s+/g, " ").slice(0, 60)}".`); }
});
clip.paste = () => { void (async () => {
  if (side.on()) showSaid();
  try {
    const picture = await copiedPicture();
    if (picture) return void readPicture(picture);
    if (pasteText(await navigator.clipboard.readText())) return;
    say("There's nothing from the game to paste. Copy it there first, or press Ctrl+V here.");
  } catch { say("Press Ctrl+V to paste it here."); }
})(); };

setup.paste = () => clip.paste();
let saidTimer = 0;
/** The small window shows what was said, with Undo, only for what you pasted: what it reads is in its list. */
function showSaid() { clearTimeout(saidTimer); document.body.classList.add("said"); saidTimer = window.setTimeout(() => document.body.classList.remove("said"), 12_000); }

// ---------- Watching ----------

/** You're in a shoppe in the game. `page`: one of its pages is open, and read next: a new shoppe is only asked about then. */
function at(p: PanelRead, page: boolean): string {
  const s = shoppeSeen(p, shoppes()), only = { panel: p, orders: null, staff: null };
  if (found && !found.orders && !found.staff && !found.wages) { found = null; if (!state.form) render(); } // you left without adding it
  if (s) {
    const next = applyPage(only, s, staff(), Date.now()).shoppes[0];
    if (JSON.stringify(next) !== JSON.stringify(s)) void store({ shoppes: [next] });
  } else if (!page && !found && !notMine.has(p.name) && state.me && [p.owner, ...p.managers].some((n) => n?.toLowerCase() === state.me.toLowerCase())) { found = only; foundWhole = null; if (!state.form) render(); }
  side.at(s);
  if (s && state.links.has(s.id)) lookShared(); // somebody else may have done part of it a moment ago
  const said = found ? "New shoppe found. See below." : s ? `You're at ${s.name}.` : `You're at ${p.name}, which isn't on your list.`;
  side.draw();
  return said;
}

const watch = watcher({
  reader, picture: (p) => tips.picture(p), known, where: at, moving: () => side.at(null),
  page: async (read, whole) => { await take(read, null, whole); const said = found ? "New shoppe found. See below." : `Watching. Read ${shoppeSeen(read.panel!, shoppes())?.name ?? read.panel!.name}.`; $("watch-text").textContent = said; $("watch-text").classList.remove("reading"); side.status(said, false, watch.on()); },
  same: (p, page) => { const s = shoppeSeen(p, shoppes()); if (!s) return; side.again(s, page); const next = s.seen?.[page] && !(page === "orders" && s.orders.length < s.ordersTotal) ? looked(s, page, Date.now()) : s; if (next !== s) void store({ shoppes: [next] }); },
  status: (t, reading = false) => { $("watch-text").textContent = t; $("watch-text").classList.toggle("reading", reading); side.status(t || "Not watching.", reading, watch.on()); showWatch(); },
});
/** What the game copies while it's watched. The Paste buttons and Ctrl+V do the same by hand. */
const copied = copies({
  known: (t) => !!parseRecords(t) || !!parsePaste(t), place: () => watch.place(),
  take: (t, p) => {
    const s = shoppeSeen(p, shoppes());
    if (s) { pasteText(t, s); return; }
    if (side.on()) showSaid();
    say(`${p.name} isn't on your list, so what you copied wasn't added. Add it first, or rename the one it was, then copy it again.`);
  },
  lost: () => { if (side.on()) showSaid(); say("I couldn't see which shoppe you copied that in. Click Shoppe on the game's wheel, then copy it again."); },
});
const startWatch = () => { side.at(null); watch.start(); copied.start(); side.start(); showWatch(); }, stopWatch = () => { watch.stop(); side.stop(); showWatch(); };
/** Barney points at the next thing to copy, over the game. */
const tips = pointer({ reader, here: () => side.here() });
/** Small, beside the game. It opens up again when you stop, or when you ask for the full window. */
const side = beside({ stop: () => stopWatch(), again: () => startWatch(), found: () => (found?.panel ? askFound() : null), paste: () => clip.paste(), tips: { on: tipsOn, turn: (on) => tips.turn(on) } });
setup.start = (s) => { if (watch.on()) { watch.recheck(); side.start(); } else startWatch(); side.at(s); };
const showWatch = () => { $("watch").setAttribute("aria-pressed", String(watch.on())); $("watch").textContent = watch.on() ? "Stop watching" : "Watch the game"; document.body.classList.toggle("watching", watch.on()); if (!watch.on()) copied.stop(); };
$("watch").addEventListener("click", () => { if (watch.on()) stopWatch(); else startWatch(); });

// ---------- Start ----------

// A shoppe's own page and a recipe have a name for a heading
helpBeside($("page"), BUSINESS_HELP, (h) => (!h.closest(".hero") ? null : state.page === "recipes" ? "shoppe-recipes" : "shoppes#inside-a-shoppe"));
$("watch").after(qhelp("shoppe-orders#watching-the-game", "watching the game"));
windowFoot($("foot"), { page: "shoppes", shoppes: true, again: { words: "Getting started", go: startAgain } });
$("keeper").replaceChildren(face("calm"));
/** "Animate Barney" is set in the main window. */
const still = () => document.body.classList.toggle("barney-still", !barneyMayMove());
still();
window.addEventListener("storage", still);
/** Outside it's day, evening or night, as it is here. */
const outside = () => { document.querySelector(".bz-head")!.className = `bz-head ${light()}`; };
outside();
setInterval(outside, 10 * 60_000);
keepAgo();

for (const b of document.querySelectorAll<HTMLElement>(".bz-nav [data-page]")) b.addEventListener("click", () => { state.page = b.dataset.page as typeof state.page; if (state.page === "phone") openPhone(); state.shoppe = null; state.form = null; render(); });
$<HTMLSelectElement>("ocean").addEventListener("change", (e) => { state.ocean = (e.target as HTMLSelectElement).value; state.shoppe = null; state.form = null; render(); });
new BroadcastChannel(BUSINESS_CHANNEL).addEventListener("message", (e: MessageEvent<string>) => void reload().then(() => (e.data === "ledger" ? reloadLedgers() : undefined)).then(() => { if (!state.form) render(); }));
function who() {
  const [pirate = "", ocean = ""] = (localStorage.getItem(BUSINESS_WHO) ?? "").split("@");
  state.me = pirate;
  const next = OCEANS.includes(ocean) ? ocean : state.ocean;
  if (next !== state.ocean) { state.ocean = next; state.shoppe = null; state.form = null; }
}
window.addEventListener("storage", (e) => { if (e.key === BUSINESS_WHO) { who(); render(); } });
// While it's in front, a shared shoppe is looked at every minute: the main window does it
const lookShared = () => { if (!document.hidden && [...state.links.values()].some((l) => !l.ended)) askSync(); };
setInterval(lookShared, 60_000);
window.addEventListener("focus", lookShared);
// Days pass while the window is open
setInterval(() => { if (!state.form) render(); }, 10 * 60_000);
/** The main window can ask for a page, or for watching right away. */
function asked() {
  const go = load<BusinessGo | null>(BUSINESS_GO, null);
  localStorage.removeItem(BUSINESS_GO);
  if (!go || Date.now() - go.at > 60_000) return;
  if (go.page) { if (side.on()) side.stop(); state.page = go.page; state.shoppe = null; state.form = null; render(); scrollTo(0, 0); }
  if (go.invite) { if (side.on()) side.stop(); openJoin(go.invite); scrollTo(0, 0); }
  if (go.watch) { if (watch.on()) side.start(); else startWatch(); }
}
window.addEventListener("storage", (e) => { if (e.key === BUSINESS_GO && e.newValue) asked(); });
who();
void reload().catch((e) => say(`Couldn't open your shoppes (${String(e)}).`)).then(render).then(asked).then(lookShared);
