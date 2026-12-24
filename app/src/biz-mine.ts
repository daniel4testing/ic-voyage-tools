// Barnacle for Business: the shoppes and stalls a pirate owns or manages, from their public Yoweb page, to add them at once.
import { pirateHtml, proper } from "./biz-levels";
import { shoppeCalled } from "./biz-apply";
import { card, check, field, hint, line, link, main, row, small, text, two } from "./biz-look";
import { room } from "./biz-art";
import { removeShoppe } from "./biz-db";
import { open, reload, render, say, shoppes, state, store } from "./biz-state";
import { TRADES, isStall, newShoppe, type Shoppe, type Trade } from "./biz-types";
import { ISLANDS, shortIsland } from "./islands";
import { el } from "./util";

export interface Mine { name: string; trade: Trade; island: string; role: Shoppe["role"]; stall: boolean }

const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const letters = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
/** The icon's file says what it is: shop-weavery.png, or shop-managed-weavery.png. Inns, forts and the like aren't shoppes. */
function icon(html: string): { trade: Trade; role: Shoppe["role"] } | null {
  const m = /shop-(managed-)?([a-z_-]+)\.(?:png|gif)/i.exec(html), trade = m && TRADES.find((t) => letters(t) === letters(m[2]));
  return trade ? { trade, role: m![1] ? "manager" : "owner" } : null;
}
/** "Name on Island". A name can have " on " in it too, so the last one counts. */
function place(words: string): { name: string; island: string } | null {
  const m = /^(.+) on (.+)$/.exec(plain(words));
  return m ? { name: m[1], island: m[2] } : null;
}

export function shoppesFrom(html: string): Mine[] {
  const out: Mine[] = [];
  const add = (html: string, words: string, stall: boolean) => {
    const i = icon(html), p = place(words);
    if (i && p && !out.some((x) => x.name === p.name && x.trade === i.trade && x.island === p.island)) out.push({ ...p, ...i, stall });
  };
  for (const r of html.split(/<tr\b/i).slice(1)) {
    const said = /<b>\s*(?:Owns|Manages):\s*<\/b>([\s\S]*?)<\/font>/i.exec(r);
    // Several of one kind are in one row, each on its own line with a comma before it
    if (said) for (const one of said[1].split(/\n\s*,/)) add(r, one, false);
  }
  // Stalls are only icons, with the name as their label
  for (const [img] of html.matchAll(/<img\b[^>]*>/gi)) {
    const label = /\b(?:title|alt)="([^"]+)"/i.exec(img);
    if (label) add(img, label[1], true);
  }
  return out;
}

/** What the page doesn't say is left empty: the size of a stall is a guess until its Staff page is read. */
const toShoppe = (m: Mine, pirate: string): Shoppe => newShoppe({ ocean: state.ocean, name: m.name, trade: m.trade, role: m.role, size: m.stall ? "medium" : "shoppe",
  island: (ISLANDS[state.ocean] ?? []).find((i) => i.toLowerCase() === m.island.toLowerCase()) ?? m.island, owner: m.role === "owner" ? pirate : "" });

let found: { pirate: string; list: Mine[] } | null = null, asked = "", trouble = "", busy = false;
async function lookUp(pirate: string) {
  busy = true; asked = pirate; trouble = ""; found = null;
  render();
  try {
    const list = shoppesFrom(await pirateHtml(state.ocean, pirate));
    found = { pirate, list };
  } catch { trouble = `Couldn't read ${pirate}'s page. Check the name and try again.`; }
  busy = false;
  if (state.form === "shoppe:mine") render();
}

/** "Add my shoppes": opens the card, and looks up the pirate you play at once. */
export const openMine = () => { found = null; trouble = ""; asked = ""; open("shoppe:mine"); const me = proper(state.me); if (me) void lookUp(me); };

export function mineCard(): HTMLElement {
  const name = text(asked, "Pirate", 30);
  const go = () => { const p = proper(name.value); if (p) void lookUp(p); else { trouble = "Type the pirate's name, letters only."; render(); } };
  name.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  const again = small("Look up", go, "mine:look");
  again.disabled = busy;
  let adding = false;
  const body: Node[] = [row(field("Pirate", name), again)];
  if (busy) body.push(hint("Reading their page…"));
  if (trouble) body.push(hint(trouble, "warn"));
  if (found) {
    const { pirate, list } = found, fresh = list.filter((m) => !shoppeCalled(m.name, m.trade, shoppes())), had = list.length - fresh.length;
    if (!fresh.length) body.push(hint(list.length ? "All of them are here already." : `${pirate}'s page shows no shoppes or stalls.`));
    else {
      adding = true;
      const ticks = fresh.map((m) => ({ m, box: check(m.name, true) }));
      body.push(...ticks.map(({ m, box }) => line(el("span", { className: "thing" }, room(m.trade, "mini"), box.box), el("span", { className: "quiet", textContent: [`${m.trade}${m.stall ? " stall" : ""}`, shortIsland(m.island), m.role === "owner" ? "Owner" : "Manager"].join(" · ") }))));
      if (had) body.push(hint(`${had} more ${had === 1 ? "is" : "are"} here already.`));
      body.push(hint("The page doesn't say how big they are, so check the size of each one. Barnacle also sets it by itself when it reads the shoppe's Staff page."));
      body.push(row(main("Add them", () => {
        const all = ticks.filter((t) => t.box.input.checked).map((t) => toShoppe(t.m, pirate));
        if (!all.length) return;
        state.form = null; found = null;
        void store({ shoppes: all }).then(() => say(`${all.length} ${all.length === 1 ? "shoppe" : "shoppes"} added${all.some(isStall) ? ", stalls too" : ""}.`, () => { void (async () => { for (const s of all) await removeShoppe(s.id, [], []); await reload(); render(); })(); }));
      }), link("Cancel", () => { found = null; open(null); })));
    }
  }
  if (!adding) body.push(row(link("Close", () => { found = null; open(null); })));
  return card("Add my shoppes", el("div", { className: "bz-form" }, ...body));
}
