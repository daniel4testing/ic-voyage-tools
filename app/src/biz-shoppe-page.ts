// Barnacle for Business: the list of shoppes, and each shoppe's own pages.
import { dueNow, isAbandoned, isReady, rentOf, shortOf, type Due } from "./biz-due";
import { hoursLeft } from "./biz-parse";
import { fromPanel } from "./biz-apply";
import type { PanelRead } from "./biz-parse";
import { kindIn, kindsOf } from "./biz-kinds";
import { orderable } from "./biz-limited";
import { recipeOf, WAYS, paidFor, type MadeCost, type Recipe, type Way } from "./biz-tree";
import { LABORS, SIZES, TRADES, hasBadges, isStall, limitOf, newShoppe, type Order, type Shoppe, type Size, type Trade } from "./biz-types";
import { byKind, card, cardWith, check, date, dateOf, dueDay, field, form, head, hint, kpi, levelClass, line, link, main, number, numberOf, pick, poe, price, priceOf, row, sizeName, small, text, two } from "./biz-look";
import { clock, day, headRow, num, quiet, table, td } from "./history-look";
import { costs, goals, open, patch, paySaid, reload, needRecords, reloadLedgers, render, say, setPrice, setWay, tickets, shoppeById, shoppes, staff, state, store, storeLedger, taxNote, usual, type Tab } from "./biz-state";
import { loadLedgers, removeShoppe } from "./biz-db";
import { ledgerLinks, ledgerTab } from "./biz-ledger-page";
import { keepPay, ownPay, paidAt } from "./biz-labor";
import { otherPrice, ticketCard, useTicket } from "./biz-ticket-card";
import { samePay, shoppeStaff, wagesCard } from "./biz-staff-page";
import { goalsTab } from "./biz-goals-page";
import { ordersForm, recordForm, reminderForm, stockForm } from "./biz-hand";
import { showRecipe } from "./biz-recipe-page";
import { bidCard } from "./biz-bid";
import { lossCount } from "./biz-loss";
import { lossCard } from "./biz-loss-card";
import { doubloonCard, doubloonCell } from "./biz-doubloon-card";
import { optionsOf } from "./biz-colors";
import { orderPrice, productOf, unknownProducts } from "./biz-products";
import { taxesOf } from "./biz-tax";
import { nameNow, renamed } from "./biz-names";
import { followShoppe, showCard } from "./biz-show";
import { canInvite, invitesCard, joinCard, openInvites, openJoin, sharedLine, sharedTop, sharingTab } from "./biz-share-page";
import { mineCard, openMine } from "./biz-mine";
import { laborLine } from "./biz-labor-bar";
import { healthBadge, healthSaying, losing, suppliesBox } from "./biz-health-card";
import { needsSetup, setupLeft } from "./biz-setup";
import { overview, overviewLinks } from "./biz-overview";
import { pricesTab } from "./biz-prices";
import { startCard } from "./biz-start";
import { suggest } from "./suggest";
import { findIslands, shortIsland } from "./islands";
import { goods, room, saying, talk, thing } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { $, el } from "./util";

const TABS: [Tab, string, string][] = [["overview", "Overview", "compass"], ["orders", "Orders", "scroll"], ["staff", "Staff", "pirate"], ["restock", "Restock", "chest"], ["prices", "Prices", "swords"], ["costs", "Costs", "coin"], ["goals", "Goals", "star"], ["ledger", "Ledger", "book"], ["sharing", "Sharing", "flag"]];
let trade = "", island = "";
export const go = (id: string | null, tab: Tab = "overview") => { state.page = "shoppes"; state.shoppe = id; state.tab = tab; state.form = null; render(); scrollTo(0, 0); };
/** Asks the window to read what's on the clipboard (business-window.ts). */
export const clip = { paste: () => {} };
ledgerLinks.paste = () => clip.paste();
ledgerLinks.go = (id, tab) => go(id, tab);
overviewLinks.paste = () => clip.paste();
overviewLinks.go = (id, tab) => go(id, tab);
const when = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? `today, ${clock(t)}` : day(t));

// ---------- All shoppes ----------

export function listPage(): Node[] {
  needRecords();
  const now = Date.now(), all = shoppes(), due = dueNow(all, staff(), now, all, lossCount);
  if (!all.length) {
    return [...(state.form ? [] : [el("section", { className: "hp empty first" }, el("div", { className: "street" }, room("Apothecary", "card"), room("Iron monger", "card"), room("Weavery", "card")), talk("cheer", SAYINGS.first), el("h2", { textContent: "Your shoppes and stalls, in one place" }),
      el("p", { textContent: "See what you earn, what's ready, who has to renew their labor and what everything costs you to make." }),
      el("p", { textContent: "Barnacle finds the shoppes and stalls you own or manage on your public pirate page. Then click Watch the game above, go to a shoppe and open its orders, wages or staff: Barnacle reads the rest." }), row(main("Add my shoppes", openMine), small("Add a shoppe", () => open("shoppe:new")), small("Join a shoppe", () => openJoin(), "join"))), ...startCard()]),
      ...(state.form === "shoppe:new" ? [head("Add a shoppe", ""), details(null)] : state.form === "shoppe:mine" ? [mineCard()] : state.form === "shoppe:join" ? [joinCard()] : [])];
  }
  const kinds = [...new Set(all.map((s) => s.trade))].sort();
  if (trade && !kinds.includes(trade as Trade)) trade = "";
  const type = pick("Type", [["", "Every type"], ...kinds.map((t): [string, string] => [t, t])], trade);
  type.addEventListener("change", () => { trade = type.value; render(); });
  const isles = [...new Set(all.map((s) => s.island).filter(Boolean))].sort();
  if (island && !isles.includes(island)) island = "";
  const where = pick("Island", [["", "Every island"], ...isles.map((i): [string, string] => [i, shortIsland(i)])], island);
  where.addEventListener("change", () => { island = where.value; render(); });
  const showing = all.filter((s) => (!trade || s.trade === trade) && (!island || s.island === island));
  type.dataset.k = "filter:type"; where.dataset.k = "filter:island";
  const out: Node[] = [head("All shoppes", `${all.length} ${all.length === 1 ? "shoppe" : "shoppes"} on ${state.ocean.charAt(0).toUpperCase()}${state.ocean.slice(1)}`, ...(isles.length > 1 ? [where] : []), ...(kinds.length > 1 ? [type] : []), small("Join a shoppe", () => openJoin(), "join"), ...(canInvite() ? [small("Invite somebody", openInvites, "invites")] : []), small("Add my shoppes", openMine, "mine"), main("Add shoppe", () => open("shoppe:new")))];
  if (state.form === "shoppe:new") out.push(details(null));
  else if (state.form === "shoppe:mine") out.push(mineCard());
  else if (state.form === "shoppe:join") out.push(joinCard());
  else if (state.form === "shoppe:invite") out.push(invitesCard());
  else { const said = saying(due, null, state.ocean), many = new Set(due.filter((d) => d.level === "bad" || d.level === "soon").map((d) => d.shoppe)).size; out.push(talk(said.mood, said.words, quiet(many ? `${many} of ${all.length} ${all.length === 1 ? "needs" : "need"} you.` : "Nothing urgent anywhere."))); }
  if (!state.form) out.push(...startCard());
  if (!showing.length) out.push(row(hint(`You have no ${trade.toLowerCase()} on ${shortIsland(island)}.`), link("Show all of them", () => { trade = island = ""; render(); })));
  out.push(el("div", { className: "shops" }, ...showing.map((s) => {
    const mine = due.filter((d) => d.shoppe === s.id), urgent = mine.some((d) => d.level === "bad" || d.level === "soon"), inside = room(s.trade, "card", urgent ? "!" : mine.length ? "coin" : ""), loses = losing(s);
    inside.addEventListener("click", () => go(s.id)); // the Open button does the same
    return el("article", { className: "shop" }, inside, ...healthBadge(s), el("h2", { className: "sign", textContent: s.name }),
      el("p", { className: "shop-what", textContent: [sizeName(s), s.island && shortIsland(s.island), s.role === "owner" ? "Owner" : "Manager"].filter(Boolean).join(" · ") }),
      el("ul", { className: "shop-due" }, ...(loses ? [el("li", { textContent: "Costs more than it earns" })] : []), ...(mine.length ? mine.slice(0, 3).map((d) => el("li", {}, dueLine(d))) : loses ? [] : [el("li", {}, quiet(needsSetup(s) ? `Not set up yet: ${setupLeft(s).done} of ${setupLeft(s).all}` : "All good"))]), ...(mine.length > 3 ? [el("li", {}, quiet(`and ${mine.length - 3} more`))] : []), ...rentLine(s, now)),
      ...laborLine(s), ...sharedLine(s), ...(s.notes ? [el("p", { className: "shop-note", textContent: s.notes.length > 90 ? `${s.notes.slice(0, 87)}…` : s.notes })] : []), row(main("Open", () => go(s.id), `open:${s.id}`), deleteLink(s)));
  })));
  return out;
}
/** The game takes it by itself, so it's only said. When the coffers are too low it's among what needs you. */
function rentLine(s: Shoppe, now: number): HTMLElement[] {
  const r = rentOf(s, now);
  return r && !r.missed ? [el("li", {}, quiet(`Rent ${dueDay(r.day, now).replace(/^To/, "to")}${s.rent === null ? "" : `, ${poe(s.rent)}`}`))] : [];
}
/** Deletes a shoppe, its records and the jobs there, and offers to take it back. */
function erase(s: Shoppe) {
  const people = staff().filter((h) => h.jobs.some((j) => j.shoppe === s.id)), aims = goals().filter((g) => g.shoppes.includes(s.id));
  state.form = null;
  const back = followShoppe(s, null);
  void loadLedgers().then((all) => all.get(s.id)).then((had) => removeShoppe(s.id, people, aims).then(reload).then(() => reloadLedgers()).then(() => { go(null); say(`${s.name} deleted.`, () => { back(); void store({ shoppes: [s], staff: people, goals: aims }).then(() => (had ? storeLedger(had, s) : undefined)); }); }));
}
const kindOf = (s: Shoppe) => (isStall(s) ? "stall" : "shoppe");
/** The same, where a slip is easy: it asks for a second click. */
function deleteLink(s: Shoppe, words = "Delete"): HTMLButtonElement {
  let sure = false;
  const b = link(words, () => { if (state.links.has(s.id) && !state.links.get(s.id)!.ended) { go(s.id, "sharing"); say(`${s.name} is shared, so it isn't deleted yet. ${state.links.get(s.id)!.owner ? "Stop sharing it" : "Leave it"} here first.`); return; } if (sure) { erase(s); return; } sure = true; b.textContent = "Click again to delete it"; }, `delete:${s.id}`);
  b.setAttribute("aria-label", `${words === "Delete" ? "Delete" : words}${words === "Delete" ? ` ${s.name}` : ""}`);
  b.addEventListener("click", () => { if (sure) b.setAttribute("aria-label", `Click again to delete ${s.name}`); });
  b.addEventListener("blur", () => { sure = false; b.textContent = words; });
  return b;
}
const dueLine = (d: Due) => el("span", { className: levelClass[d.level], textContent: d.text });

// ---------- One shoppe ----------

export function shoppePage(s: Shoppe): Node[] {
  needRecords();
  const others = pick("Switch shoppe", shoppes().map((x): [string, string] => [x.id, x.name]), s.id);
  others.addEventListener("change", () => go(others.value, state.tab));
  const due = dueNow([s], staff(), Date.now(), shoppes(), lossCount), said = healthSaying(s, due) ?? saying(due, s.trade, s.id), urgent = due.some((d) => d.level === "bad" || d.level === "soon");
  const gear = small("Settings", () => go(s.id, "settings"), "settings");
  gear.classList.add("gear"); gear.setAttribute("aria-pressed", String(state.tab === "settings"));
  const top = el("section", { className: "hero" }, room(s.trade, "hero", urgent ? "!" : due.length ? "coin" : ""), el("div", { className: "hero-side" },
    head(s.name, [sizeName(s), s.island, s.role === "owner" ? "you own it" : "you manage it"].filter(Boolean).join(" · "), ...(shoppes().length > 1 ? [others] : []), gear), ...sharedTop(s), talk(said.mood, said.words)));
  const tabs = el("nav", { className: "bz-tabs", ariaLabel: s.name }, ...TABS.map(([t, name, icon]) => { const b = el("button", { type: "button", textContent: name, className: state.tab === t ? "on" : "" }); b.dataset.k = `tab:${t}`; b.dataset.icon = icon; if (state.tab === t) b.setAttribute("aria-current", "page"); b.addEventListener("click", () => go(s.id, t)); return b; }));
  const page = { overview: first, settings, orders, staff: shoppeStaff, restock, prices: pricesTab, costs: costPage, goals: goalsTab, ledger: ledgerTab, sharing: sharingTab }[state.tab];
  return [row(link("‹ All shoppes", () => go(null))), top, tabs, ...page(s)];
}

const first = (s: Shoppe) => overview(s, state.form === "notes" ? card("Notes", notesForm(s)) : cardWith("Notes", small(s.notes ? "Edit" : "Add", () => open("notes"), "notes"), el("p", { className: "note", textContent: s.notes || "Nothing yet." })));

/** What the shoppe is, who runs it, and its place on your pirate page. */
function settings(s: Shoppe): Node[] {
  const top = head("Settings", "", link("‹ Overview", () => go(s.id), "settings-back"));
  if (state.form === "shoppe:edit") return [top, details(s)];
  const most = limitOf(s.trade, s.size), total = s.throughput ?? most.basic;
  return [top, el("div", { className: "two" }, cardWith("About", small("Edit", () => open("shoppe:edit"), "about"),
    line("Owner", s.owner || (s.role === "owner" ? "You" : quiet("Not set"))), line("Managers", s.managers.length ? s.managers.join(", ") : quiet("None")),
    line("Weekly rent", s.rent === null ? quiet("Not set") : poe(s.rent)), line("Rent due on", s.rentDue === null ? quiet("Not set") : dueDay(rentOf(s, Date.now())!.day, Date.now())),
    line("Labor, an hour", LABORS.some((l) => s.wages[l] !== null) ? LABORS.map((l) => `${s.wages[l] ?? "–"} ${l}`).join(", ") : quiet("Not set")), line("Most labor", total ? `${total} hours, every hour${isStall(s) && total === most.basic ? `, up to ${most.skilled} skilled and ${most.expert} expert` : ""}` : quiet("Not set")), suppliesBox(s), row(deleteLink(s, `Delete this ${kindOf(s)}`))), showCard(s))];
}

function notesForm(s: Shoppe): HTMLElement {
  const t = el("textarea", { value: s.notes, maxLength: 1000, ariaLabel: "Notes" });
  return form([el("label", { className: "bz-field" }, t)], () => { state.form = null; void patch(s, { notes: t.value.trim() }); return null; }, () => open(null));
}

/** Adding a shoppe, or changing what it is. */
function details(s: Shoppe | null): HTMLElement {
  const name = text(s?.name ?? "", "Name"), kind = pick("Type", TRADES.map((t): [string, string] => [t, t]), s?.trade ?? "Apothecary"), size = pick("Size", Object.entries(SIZES).map(([k, v]): [string, string] => [k, v.name]), s?.size ?? "shoppe");
  const island = text(s?.island ?? "", "Island"), role = pick("You are the", [["owner", "Owner"], ["manager", "Manager"]], s?.role ?? "owner"), owner = text(s?.owner ?? "", "Owner", 30), managers = text(s?.managers.join(", ") ?? "", "Managers", 200);
  const was = text(s?.was?.join(", ") ?? "", "Old names", 400);
  const coffers = number(s?.coffers ?? null, "PoE in the coffers"), rent = number(s?.rent ?? null, "Weekly rent"), due = date(s?.rentDue ?? null, "Rent due on"), through = number(s?.throughput ?? null, "Most labor an hour");
  const usually = () => { through.placeholder = String(limitOf(kind.value as Trade, size.value as Size).basic || ""); };
  for (const x of [kind, size]) x.addEventListener("change", usually);
  usually();
  const wages = LABORS.map((l) => ({ l, input: number(s?.wages[l] ?? null, `${l} labor, an hour`) }));
  // Changed the size: the old size's labor isn't its own any more
  size.addEventListener("change", () => { if (s?.throughput && s.throughput === limitOf(s.trade, s.size).basic) through.value = ""; });
  const save = () => {
    const n = name.value.trim();
    if (!n) return "Give it a name.";
    if (shoppes().some((x) => x.id !== s?.id && x.name.toLowerCase() === n.toLowerCase() && x.trade === kind.value)) return `You already have ${n}.${s ? " If that's this one under its new name, delete the other one first." : ""}`;
    if (kind.value === "Estate agent" && isStall({ size: size.value as Size })) return "An estate agent can't be a stall.";
    const nums = [rent, through, ...wages.map((w) => w.input), coffers].map(numberOf);
    if (nums.some((x) => x === undefined)) return "Use whole numbers for the PoE and the labor.";
    const people = managers.value.split(/[,;]/).map((x) => x.trim()).filter(Boolean), most = SIZES[size.value as Size].managers;
    if (people.length > most) return most ? `A ${SIZES[size.value as Size].name.toLowerCase()} can have ${most} ${most === 1 ? "manager" : "managers"}.` : "A small stall can't have managers.";
    const v: Partial<Shoppe> & Pick<Shoppe, "name" | "trade"> = { ...(s ? renamed(s, n, was.value.split(",")) : { name: n }), trade: kind.value as Trade, size: size.value as Size, island: island.value.trim(), role: role.value as Shoppe["role"], owner: owner.value.trim(), managers: people, rent: nums[0]!, rentDue: dateOf(due), throughput: nums[1]!, wages: { basic: nums[2]!, skilled: nums[3]!, expert: nums[4]! }, ...(nums[5]! !== (s?.coffers ?? null) ? { coffers: nums[5]!, coffersAt: nums[5]! === null ? null : Date.now() } : {}) };
    const next = s ? { ...(shoppeById(s.id) ?? s), ...v } : newShoppe({ ocean: state.ocean, ...v });
    state.form = null;
    if (s) followShoppe(s, next);
    const kept = s ? keepPay(shoppeById(s.id) ?? s, next, staff()) : [];
    void store({ shoppes: [next], staff: kept }).then(() => { if (!s) go(next.id); else if (kept.length) say(paySaid(next, kept.length)); });
    return null;
  };
  const gone = s ? [small("Delete this shoppe", () => erase(s))] : [];
  return card(s ? "About this shoppe" : "", form([el("div", { className: "bz-fields" }, field("Name", name), ...(s ? [field("Old names, with commas between them", was)] : []), field("Type", kind), field("Size", size), field("Island", suggest(island, (t) => findIslands(state.ocean, t), (v) => { island.value = v; })),
    field("You are the", role), field("Owner", owner), field("Managers, with commas between them", managers), field("Weekly rent", rent), field("Rent due on", due), field("PoE in the coffers", coffers), field("Most labor an hour", through), ...wages.map((w) => field(`${w.l.charAt(0).toUpperCase()}${w.l.slice(1)} labor, an hour`, w.input)))], save, () => open(null), "Save", ...gone));
}

/** The old name picked for a new one: the card is drawn again while the game is watched. */
let oldName = { name: "", id: "" };
/** A shoppe Barnacle saw in the game and doesn't have yet. It can be one of yours that got another name there (`like`). */
export function foundCard(p: PanelRead, like: Shoppe[], add: (s: Shoppe) => void, rename: (s: Shoppe) => void, no: () => void): HTMLElement {
  const fresh = () => add(fromPanel(p, state.ocean, state.me)), seen = `Barnacle read a shoppe called ${p.name}. It has the same type and people as`, keeps = "Its records, orders, staff, goals and sharing stay.";
  if (like.length === 1) return card(`Was this ${like[0].name}?`, el("p", { textContent: `${seen} ${like[0].name}. If you gave it a new name in the game, rename it here too. ${keeps}` }),
    row(small("Yes, rename it", () => rename(like[0]), "found:rename"), small("No, add it as new", fresh, "found:add"), link("Not mine", no)));
  if (like.length) {
    const which = pick("Its name before", [["", "None, it's a new one"], ...like.map((s): [string, string] => [s.id, s.name])], oldName.name === p.name && like.some((s) => s.id === oldName.id) ? oldName.id : ""), go = main(which.value ? "Rename it" : "Add it", () => { const s = like.find((x) => x.id === which.value); if (s) rename(s); else fresh(); }, "found:go");
    which.dataset.k = "found:which";
    which.addEventListener("change", () => { oldName = { name: p.name, id: which.value }; go.textContent = which.value ? "Rename it" : "Add it"; });
    return card(`Is ${p.name} yours?`, el("p", { textContent: `${seen} ${like.length} of yours. If one of them got this name in the game, pick it. ${keeps}` }), field("Its name before", which), row(go, link("Not mine", no)));
  }
  return card(`Is ${p.name} yours?`, el("p", { textContent: `Barnacle read an ${p.trade.toLowerCase()} called ${p.name}${p.owner ? `, owned by ${p.owner}` : ""}. Add it to your shoppes?`.replace("an distillery", "a distillery").replace(/an (furnisher|shipyard|tailor|weavery)/, "a $1") }),
    row(main("Add it", fresh), link("Not mine", no)));
}

// ---------- Orders ----------

function orders(s: Shoppe): Node[] {
  const now = Date.now();
  const out: Node[] = [head("Orders", s.ordersAt ? `Read ${when(s.ordersAt)}${s.orders.length < s.ordersTotal ? `, ${s.orders.length} of ${s.ordersTotal}. Scroll the table in the game and read it again` : ""}` : "", small("Remind me to order", () => open("reminder:new"), "reminder:new"), small("Edit", () => open("orders:edit"), "orders:edit"), small("Paste a screenshot", () => clip.paste()))];
  if (state.form === "orders:edit") return [...out, ordersForm(s)];
  if (state.form === "reminder:new") out.push(reminderForm(s));
  if (s.reminders.length) out.push(cardWith("To order", quiet(`${s.reminders.length} ${s.reminders.length === 1 ? "reminder" : "reminders"}`), ...s.reminders.map((r) => {
    const recipe = recipeOf(r.item), short = s.needs.filter((n) => n.id === r.id);
    const drop = (said: string) => void patch(s, { reminders: s.reminders.filter((x) => x !== r), needs: s.needs.filter((n) => n.id !== r.id) }).then(() => say(said, () => void patch(s, { reminders: s.reminders, needs: s.needs })));
    return line(el("span", { className: "thing" }, goods(r.item), two(`Order ${num(r.qty)} ${r.item}`, [r.why, day(r.at), ...(recipe ? [`${num(Math.ceil(r.qty / recipe.makes))} orders`] : []), short.length ? `get ${short.map((n) => `${num(n.qty)} ${n.item}`).join(", ")} first` : "you have everything"].join(" · "))),
      row(small("Ordered", () => drop("Marked as ordered."), `ordered:${r.id}`), link("Remove", () => drop("Reminder removed."))));
  }), hint("A reminder also goes away by itself when its order shows up in the orders Barnacle reads.")));
  if (!s.orders.length) { out.push(el("section", { className: "hp empty" }, talk("sleepy", SAYINGS.noOrders), el("p", { textContent: s.ordersAt ? "No orders at this shoppe." : "Watch the game and open Manage orders there, or take a screenshot of it (Windows key, Shift and S) and paste it here. You can also click Edit and write them down yourself." }))); return out; }
  // The same thing for the same buyer goes on one line
  const kinds: [string, (o: Order) => boolean][] = [["Ready", isReady], ["Being made", (o) => !isReady(o) && !isAbandoned(o) && !/^not started/i.test(o.last)], ["Not started", (o) => !isReady(o) && !isAbandoned(o) && /^not started/i.test(o.last)], ["Abandoned", isAbandoned]];
  const escrow = s.orders.reduce((t, o) => t + (o.escrow ?? 0), 0);
  out.push(el("div", { className: "hk" }, ...kinds.filter(([k]) => k !== "Abandoned").map(([k, is]) => kpi(num(s.orders.filter(is).length), k.toLowerCase(), k === "Ready" ? "good" : "", ({ Ready: "bell", "Being made": "gear", "Not started": "hourglass" } as Record<string, string>)[k])), kpi(poe(escrow), "PoE in escrow", "", "coin")));
  const unsure = s.orders.filter((o) => o.unsure).length;
  if (unsure) out.push(hint(`${unsure} ${unsure === 1 ? "line" : "lines"} marked with ? may be read wrong. Check them in the game.`));
  for (const [title, is] of kinds) {
    const groups = new Map<string, { o: Order; n: number; qty: number; escrow: number; soonest: Order; unsure: boolean }>();
    for (const read of s.orders.filter(is)) {
      // Until the next reboot the game can show a renamed shoppe under its old name
      const o = { ...read, buyer: nameNow(read.buyer, shoppes()) };
      const k = `${o.item}|${o.buyer}`, g = groups.get(k);
      if (!g) groups.set(k, { o, n: 1, qty: o.qty, escrow: o.escrow ?? 0, soonest: o, unsure: !!o.unsure });
      else { g.n++; g.qty += o.qty; g.escrow += o.escrow ?? 0; g.unsure ||= !!o.unsure; if ((hoursLeft(o.ready) ?? Infinity) < (hoursLeft(g.soonest.ready) ?? Infinity)) g.soonest = o; }
    }
    if (!groups.size) continue;
    const later = title === "Being made" || title === "Not started";
    out.push(card(title, table(headRow("Order", "For", "#Orders", "#Quantity", ...(later ? ["Next one ready", "#Escrow"] : [])), [...groups.values()].map((g) => el("tr", {}, el("td", {}, thing(g.o.item, `${g.o.item}${g.unsure ? " ?" : ""}`)), td(g.o.buyer), td(num(g.n), "num"), td(num(g.qty), "num"), ...(later ? [td(readyBy(g.soonest, s.ordersAt!, now)), td(poe(g.escrow), "num")] : [])))), ...(title === "Abandoned" ? [hint(`Nobody picked these up for 40 days. The owner or a manager can deliver them now: open Manage Orders in the game.${hasBadges(s.ocean) ? " If one takes doubloons, whoever delivers it pays them." : ""}`)] : [])));
  }
  return out;
}
/** "8 hours" was said when the orders were read: turned into a day and a time. */
function readyBy(o: Order, at: number, now: number): string {
  const h = hoursLeft(o.ready);
  if (h === null) return o.ready;
  const t = at + h * 3_600_000;
  return t <= now ? "Should be ready" : h < 48 ? `${day(t)}, about ${clock(t)}` : day(t);
}

// ---------- Restock ----------

let every = false, showIgnored = false;
/** Ticked: this one isn't kept in stock, so it never asks to be restocked. */
function ignoreBox(s: Shoppe, item: string, word = ""): HTMLElement {
  const on = !!s.ignored?.includes(item), { input, box } = check(word, on);
  input.setAttribute("aria-label", `Ignore ${item}`);
  input.dataset.k = `ignore:${word}:${item}`;
  input.addEventListener("change", () => {
    const was = shoppeById(s.id)?.ignored ?? [], next = was.filter((x) => x !== item);
    void patch(s, { ignored: input.checked ? [...next, item] : next }).then(() => say(input.checked ? `${item} is ignored: it won't ask to be restocked.` : `${item} counts again.`, () => void patch(s, { ignored: was })));
  });
  return box;
}
function restock(s: Shoppe): Node[] {
  const short = shortOf(s), low = shortOf({ ...s, ignored: [], needs: [] }), ignored = (s.ignored ?? []).map((item) => ({ item, have: s.stock.find((l) => l.item === item)?.have ?? 0, get: low.find((x) => x.item === item)?.get ?? null })), held = ignored.some((x) => x.get !== null);
  const out: Node[] = [head("Restock", s.stockAt ? `Up to date ${when(s.stockAt)}` : "", small("Edit", () => open("stock:edit"), "stock:edit"), small("Paste stock and prices", () => clip.paste()))];
  if (state.form === "stock:edit") return [...out, stockForm(s)];
  if (!s.stock.length) out.push(el("section", { className: "hp empty" }, el("h2", { textContent: "Paste your stock and prices" }), el("p", { textContent: "In the game, open the shoppe's prices page and double-click its tab: the game copies the whole table. Then press Ctrl+V here. Double-click the inventory tab the same way for the hold and the coffers. Or click Edit and type them in." })));
  const skipped = ignored.length ? [row(link(showIgnored ? "Hide what's ignored" : `Show ${ignored.length} ignored`, () => { showIgnored = !showIgnored; render(); }, "ignored"))] : [];
  if (ignored.length && showIgnored) skipped.push(table(headRow("Ignored", "#In the hold", "#Would get", ""), ignored.map((x) => el("tr", {}, td(thing(x.item)), td(num(x.have), "num"), td(x.get === null ? quiet("–") : num(x.get), "num quiet"), td(ignoreBox(s, x.item, "Ignore"))))));
  if (short.length) out.push(card("To get", table(headRow("What", "#In the hold", "#Get", "Why", ""), short.map((x) => {
    const needs = s.needs.filter((n) => n.item === x.item);
    return el("tr", {}, el("td", {}, thing(x.item)), td(num(x.have), "num"), el("td", { className: "num" }, el("b", { className: "kb", textContent: num(x.get) })), td(x.why, "quiet wrap"), td(needs.length ? small("Got it", () => void patch(s, { needs: s.needs.filter((n) => n.item !== x.item) }).then(() => say(`${x.item} is off the list.`, () => void patch(s, { needs: s.needs }))), `got:${x.item}`) : ignoreBox(s, x.item, "Ignore")));
  })), hint("Tick Ignore for what you don't want to keep in stock. It stops asking, here and everywhere else."), ...skipped));
  else if (s.stock.length) out.push(card("To get", hint(`${held ? "Nothing else" : "Nothing"} is down to its minimum. Minimums come from the prices page in the game, so set them there and paste it again.`), ...skipped));
  if (s.stock.length) {
    const list = every ? s.stock : s.stock.filter((l) => l.have || l.min || s.ignored?.includes(l.item));
    const b = small(every ? "Only what's in the hold" : `Show all ${s.stock.length}`, () => { every = !every; render(); }, "every");
    const p = (v: number | null) => (v === null ? quiet("–") : poe(v));
    const top = headRow("What", "#Have", "#Min", "#Max", "#Buying at", "#Selling at", "#Use/cost", "Ignore");
    top.querySelector("th:last-child")!.className = "ignore";
    out.push(cardWith("In the hold", b, table(top, list.map((l) => el("tr", {}, td(thing(l.item)), td(num(l.have), l.min && l.have <= l.min && !s.ignored?.includes(l.item) ? "num lost" : "num"), td(l.min ? num(l.min) : quiet("–"), "num"), td(l.max ? num(l.max) : quiet("–"), "num"), td(p(l.buy), "num"), td(p(l.sell), "num"), td(p(l.use), "num"), td(ignoreBox(s, l.item), "ignore"))))),
      hint("At the minimum, the game stops selling a thing on the dock, but orders can still use it up. At the maximum it stops buying, but you can still deliver more. Use/cost is what an order is charged for it. Barnacle only asks to restock what has a minimum and isn't ignored."));
  }
  return out;
}

// ---------- Costs ----------

/** Looking for one thing among hundreds, and only what the shoppe takes orders for. */
let search = "", offered = false, allOrders = false;
const MANY = 30;
/** Which kinds are picked, for each type of shoppe. None: all of them. */
const picked = new Map<Trade, Set<string>>();
function costPage(s: Shoppe): Node[] {
  needRecords();
  const list = costs(s), taxes = taxesOf(s.ocean), out: Node[] = [head("Costs", "What each thing costs you to make here", row(...(list.length ? [small("Prices of materials", () => $("material-prices").scrollIntoView({ block: "start" }), "materials")] : []), small("Work out a bid", () => open("bid"), "bid"), small("Write down a bid ticket", () => open("record:new"), "ticket")))];
  if (state.form === "record:new") out.push(recordForm(s, "bid"));
  if (state.form === "bid") out.push(bidCard(s));
  if (!list.length) return [...out, el("section", { className: "hp empty" }, el("p", { textContent: `Barnacle has no recipes for ${/^[AEIOU]/.test(s.trade) ? "an" : "a"} ${s.trade.toLowerCase()}.` }))];
  const paid = paidAt(s, staff()), here = staff().filter((h) => ownPay(s, h));
  if (LABORS.some((l) => paid[l] === null)) out.push(wagesCard(s));
  if (!s.stock.length) out.push(card("Your prices", line("Paste them from the prices page in the game, all at once", small("Paste prices", () => clip.paste())), hint("Or type them one by one below.")));
  if (state.ledgers) out.push(...ticketCard(s, [...new Set(list.flatMap((c) => c.recipe.materials.flatMap(([m]) => optionsOf(m) ?? [m])))]), ...lossCard(s));
  const recipes = list.map((c) => c.recipe), waiting = list.some((c) => c.missing.some((m) => !/ wage$/.test(m)));
  // With nothing to show yet, the prices come first
  const first = waiting && list.every((c) => c.missing.length);
  if (first) out.push(pricesCard(s, recipes));
  const unknown = unknownProducts(s);
  out.push(...doubloonCard());
  if (unknown.length) out.push(card("New in the game", hint(`${unknown.map((p) => p.name).join(", ")}: Barnacle doesn't know yet what goes in. The game shows it under Recipes.`)));
  const off = new Set(s.products ? list.filter((c) => !productOf(s, c.recipe.item)?.on).map((c) => c.recipe.item) : []);
  if (!off.size) offered = false;
  // Always by kind, and within one, what can only be ordered for a while comes first
  const soon = (c: MadeCost) => Number(orderable(c.recipe.item) === true);
  const all = kindsOf(s.trade), kind = (c: MadeCost) => kindIn(s.trade, c.recipe.item), at = (c: MadeCost) => all.indexOf(kind(c));
  const has = all.map((k): [string, number] => [k, list.filter((c) => kind(c) === k).length]).filter(([, n]) => n), only = new Set([...(picked.get(s.trade) ?? [])].filter((k) => has.some(([x]) => x === k)));
  const typed = search.trim().toLowerCase(), shown = list.filter((c) => (!offered || !off.has(c.recipe.item)) && (!typed || c.recipe.item.toLowerCase().includes(typed)) && (!only.size || only.has(kind(c)))).sort((a, b) => at(a) - at(b) || soon(b) - soon(a));
  if (has.length > 1) {
    const chip = (text: string, on: boolean, go: () => void, key: string) => { const b = small(text, go, `kind:${key}`); b.className = `chip${on ? " on" : ""}`; b.setAttribute("aria-pressed", String(on)); return b; };
    const chips = el("div", { className: "kinds" }, chip("Everything", !only.size, () => { picked.delete(s.trade); render(); }, ""), ...has.map(([k, n]) => chip(`${k} ${num(n)}`, only.has(k), () => { if (!only.delete(k)) only.add(k); picked.set(s.trade, only); render(); }, k)));
    chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "What to show");
    out.push(chips);
  }
  if (list.length > MANY || off.size) {
    const i = text(search, "Find a product", 40); i.placeholder = "Find a product"; i.dataset.k = "find";
    i.addEventListener("input", () => { search = i.value; render(); });
    const which = pick("Show", [["", "Everything"], ["on", "What it takes orders for"]], offered ? "on" : "");
    which.dataset.k = "offered"; which.addEventListener("change", () => { offered = which.value === "on"; render(); });
    out.push(row(i, ...(off.size ? [which] : []), quiet(shown.length === list.length ? `${num(list.length)} products` : `${num(shown.length)} of ${num(list.length)} products`)));
  }
  const done = shown.filter((c) => !c.missing.length), rest = shown.filter((c) => c.missing.length), dock = done.filter((c) => !c.recipe.toOrder), made = done.filter((c) => c.recipe.toOrder);
  const limited = (item: string) => { const now = orderable(item); return now === null ? [] : [el("small", { className: "isl quiet", textContent: now ? "Limited edition, to order now" : "Limited edition, not to order now" })]; }, left = (n: number | null) => td(n === null ? quiet("–") : `${n >= 0 ? "+" : "−"}${price(Math.abs(n))}`, n === null ? "num" : n >= 0 ? "num won" : "num lost");
  const openIt = (c: MadeCost) => small("Open recipe", () => { showRecipe(c.recipe.item, c.recipe.toOrder ? 1 : c.recipe.makes * 10, s.id); state.page = "recipes"; state.form = null; render(); scrollTo(0, 0); });
  const withThem = (v: number, d: MadeCost["doubloons"]) => (d?.poe ? [el("small", { className: "isl kb", textContent: `${poe(v + d.poe)} with doubloons` })] : []);
  const parts = (c: MadeCost) => [td(price(c.materials), "num"), td(price(c.labor), "num"), ...(taxes ? [td(price(c.tax), "num")] : []), ...(c.doubloons ? [doubloonCell(c.doubloons, c.recipe.makes)] : []), el("td", { className: "num" }, ...(c.from ? [quiet("from ")] : []), el("b", { textContent: price(c.each) }), ...(c.recipe.toOrder ? withThem(c.each, c.doubloons) : []))];
  const doubs = list.some((c) => c.doubloons), wide = 7 + Number(!!taxes) + Number(doubs);
  const profit = (c: MadeCost) => (c.sell === null ? -Infinity : c.sell - c.each);
  if (dock.length) out.push(card(made.length ? "Sold on the dock" : "", table(headRow("Product", "#Materials", "#Labor", ...(taxes ? ["#Tax"] : []), ...(doubs ? ["#Doubloons"] : []), "#Cost each", "#You sell at", taxes ? "#Profit each" : "#Left, before tax", ""), byKind(dock.sort((a, b) => at(a) - at(b) || soon(b) - soon(a) || profit(b) - profit(a) || a.recipe.item.localeCompare(b.recipe.item)), kind, wide, (c) => el("tr", {}, el("td", {}, thing(c.recipe.item), ...limited(c.recipe.item)), ...parts(c), td(c.sell === null ? quiet("–") : poe(c.sell), "num"), left(c.sell === null ? null : c.sell - c.each), td(openIt(c))))),
    hint(`Materials count at what you pay for them, on the dock or with bid tickets, or at your Use/cost price for what you don't buy.${dock.some((c) => c.doubloons?.poe) ? " The doubloons are in the cost: you pay them to deliver your own orders." : ""}`)));
  if (made.length) {
    // Within a kind, what it takes orders for comes first
    const priced = made.map((c) => ({ c, p: orderPrice(s, c.recipe, taxes)! })).sort((a, b) => at(a.c) - at(b.c) || Number(off.has(a.c.recipe.item)) - Number(off.has(b.c.recipe.item)));
    const some = allOrders || priced.length <= MANY ? priced : priced.slice(0, MANY), any = priced.some(({ p }) => !p.missing.length), colors = made.some((c) => c.from);
    out.push(cardWith("Made to order", priced.length > MANY ? small(allOrders ? "Show fewer" : `Show all ${num(priced.length)}`, () => { allOrders = !allOrders; render(); }, "all-orders") : el("span"),
      table(headRow("Product", "#Materials", "#Labor", ...(taxes ? ["#Tax"] : []), ...(doubs ? ["#Doubloons"] : []), "#Cost", "#Order price", taxes ? "#Profit" : "#Left, before tax", ""), byKind(some, ({ c }) => kind(c), wide, ({ c, p }) => { const total = p.missing.length ? null : p.total;
        return el("tr", {}, el("td", {}, thing(c.recipe.item), ...limited(c.recipe.item), ...(off.has(c.recipe.item) ? [el("small", { className: "isl quiet", textContent: "Switched off in the game" })] : [])), ...parts(c), el("td", { className: "num" }, total === null ? quiet("–") : poe(total), ...(total === null ? [] : withThem(total, c.doubloons))), left(total === null ? null : total - c.each * c.recipe.makes), td(openIt(c))); })),
      hint(`These aren't sold on the dock: the game makes them for whoever orders. ${any ? "The order price is what the game charges for one: the Use/cost of its materials, the labor you charge, the sales tax and your own price adjustment." : `For the order price, Barnacle needs ${[...(!s.stock.some((l) => l.use !== null) ? ["your Use/cost prices (paste Prices)"] : []), ...(!s.charged ? ["what you charge for labor (open Wages and Charged rates while Barnacle watches)"] : []), ...(s.stock.some((l) => l.use !== null) && s.charged ? ["a Use/cost price for each material in it"] : [])].join(" and ")}.`}${any && !s.products ? " Paste Products too, or your adjustments aren't in it." : ""}${colors ? " With colors to pick, it's the cheapest color you have a price for: open the recipe to pick others." : ""}${doubs ? " Whoever ordered it pays the doubloons to deliver it, so they aren't in your profit." : ""}`)));
  }
  if (done.length) out.push(taxNote());
  if (waiting && !first) out.push(pricesCard(s, recipes));
  const most = typed ? MANY : 12;
  if (rest.length) out.push(card("Waiting for a price", ...rest.slice(0, most).map((c) => line(thing(c.recipe.item), quiet(`Needs: ${c.missing.join(", ")}`))), ...(rest.length > most ? [hint(`And ${num(rest.length - most)} more.`)] : [])));
  if (!waiting) out.push(pricesCard(s, recipes));
  if (here.length) out.push(hint(`Labor counts at what the staff here are paid, on average: ${LABORS.filter((l) => paid[l] !== null).map((l) => `${price(paid[l]!)} ${l}`).join(", ")}.`), ...samePay(s));
  return out;
}

/** What each material counts at, with a place to type your own price. All of them, always: a hidden one looks like it was forgotten. */
let onlyMissing = false, material = "";
function pricesCard(s: Shoppe, recipes: Recipe[]): HTMLElement {
  const stock = new Map(s.stock.map((l) => [l.item, l])), from = { own: "Your own price", plunder: "Plundered", bid: "", buy: "What this shoppe buys it for", use: "Its Use/cost price" };
  // One color of a kind with a price is enough to work with: the others of that kind aren't missing
  const names = [...new Set(recipes.flatMap((r) => r.materials.map(([m]) => m)))], cost = (item: string) => paidFor(stock.get(item), usual(item, s), tickets(item, s)).price, fixed = new Set(names.filter((m) => !optionsOf(m))), spare = new Set<string>();
  for (const m of names) { const any = optionsOf(m); if (any && any.some((o) => cost(o) !== null)) for (const o of any) if (!fixed.has(o)) spare.add(o); }
  const all = [...new Set(names.flatMap((m) => optionsOf(m) ?? [m]))].sort().map((item) => ({ item, own: usual(item, s), bids: tickets(item, s), ...paidFor(stock.get(item), usual(item, s), tickets(item, s)) }));
  const none = all.filter((m) => m.price === null && !spare.has(m.item)), some = none.length > 0 && none.length < all.length, less = onlyMissing && some, typed = material.trim().toLowerCase();
  // What goes into the shoppe's goods for the dock comes first, and in each group what still needs a price
  const docks = new Set(recipes.filter((r) => !r.toOrder).flatMap((r) => r.materials.flatMap(([m]) => optionsOf(m) ?? [m]))), group = (m: { item: string }) => (docks.has(m.item) ? "For what's sold on the dock" : "For what's made to order");
  const shown = (less ? none : all).filter((m) => m.item.toLowerCase().includes(typed)).sort((a, b) => Number(docks.has(b.item)) - Number(docks.has(a.item)) || Number(none.includes(b)) - Number(none.includes(a)));
  const b = small(less ? `Show all ${all.length}` : "Only what's missing", () => { onlyMissing = !less; render(); }, "all-prices"), find = text(material, "Find a material", 40);
  find.placeholder = "Find a material"; find.dataset.k = "find-material";
  find.addEventListener("input", () => { material = find.value; render(); });
  const card = cardWith("What you pay for materials", some ? b : el("span"), ...(none.length ? [hint(`${none.length} ${none.length === 1 ? "material still needs" : "materials still need"} a price. Type it under Your own price.`)] : []), ...(all.length > 12 || material ? [row(find, ...(shown.length ? [] : [quiet("Nothing here is called that.")]))] : []), table(headRow("Material", "Your own price", "#Counts at", "Because", "How you get it"), byKind(shown, group, 5, (m) => {
    const theirs = stock.get(m.item)?.buy ?? stock.get(m.item)?.use ?? null, i = number(m.own?.price ?? null, `Your own price for ${m.item}`, theirs === null ? "" : String(theirs));
    i.dataset.k = `price:${m.item}`;
    i.addEventListener("change", () => { const v = priceOf(i); if (v === undefined) { say("Use a number for the price, like 12 or 4.5."); i.value = String(m.own?.price ?? ""); return; } void setPrice(s, m.item, v); });
    const ways: [string, string][] = [["", "Barnacle works it out"], ...(["bid", "dock", "plunder", "trade", ...(m.own?.way === "make" ? ["make"] : [])] as Way[]).map((w): [string, string] => [w, WAYS[w]])], how = pick(`How you get ${m.item}`, ways, m.own?.way ?? "");
    how.dataset.k = `way:${m.item}`;
    how.addEventListener("change", () => void setWay(s, m.item, (how.value || null) as Way | null));
    const t = otherPrice(s, m.item), b = m.bids?.bid, why = m.from === "bid" && b ? `Your bid tickets lately: ${num(b.qty)} for ${poe(b.paid)}, the last on ${day(b.last)}` : m.from ? `${m.own?.way === "bid" && m.from !== "own" ? "No bid ticket in this shoppe's records yet. " : ""}${from[m.from]}` : "";
    return el("tr", {}, td(thing(m.item)), td(i), td(m.price === null ? quiet("–") : price(m.price), "num"), el("td", { className: "quiet wrap" }, why || quiet("Not known yet"), ...(t ? [" ", link(`Use your last ticket, ${price(t.each)}`, () => useTicket(s, m.item, t), `last-ticket:${m.item}`)] : [])), td(how));
  })), hint("How you get it and your own price count at this shoppe only. A price you type counts first. Without one, a bid ticket counts at what this shoppe's tickets cost in the last eight weeks of its ledger, and dockside at what the shoppe offers."));
  card.id = "material-prices";
  return card;
}
