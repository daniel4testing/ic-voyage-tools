// Barnacle for Business: the shoppes and stalls a pirate owns or manages, from their public Yoweb page, to add them at once.
import { pirateHtml, proper } from "./biz-levels";
import { shoppeCalled } from "./biz-apply";
import { card, check, field, hint, line, link, main, pick, row, small, text, two } from "./biz-look";
import { room } from "./biz-art";
import { renamed } from "./biz-names";
import { followShoppe } from "./biz-show";
import { removeShoppe } from "./biz-db";
import { open, reload, render, say, shoppeById, shoppes, state, store } from "./biz-state";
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
  const beside = (old: HTMLElement | null, words: HTMLElement) => (old ? el("div", { className: "was" }, words, old) : words);
  /** Yours of the same kind and place that isn't on the page: it can have got another name. */
  const before = (m: Mine, pirate: string, list: Mine[]) => shoppes().filter((s) => s.trade === m.trade && s.role === m.role && isStall(s) === m.stall && (!s.island || shortIsland(s.island).toLowerCase() === shortIsland(m.island).toLowerCase())
    && !list.some((x) => shoppeCalled(x.name, x.trade, [s])) && (m.role === "owner" ? !s.owner || s.owner.toLowerCase() === pirate.toLowerCase() : !s.managers.length || s.managers.some((n) => n.toLowerCase() === pirate.toLowerCase())));
  const body: Node[] = [row(field("Pirate", name), again)];
  if (busy) body.push(hint("Reading their page…"));
  if (trouble) body.push(hint(trouble, "warn"));
  if (found) {
    const { pirate, list } = found, fresh = list.filter((m) => !shoppeCalled(m.name, m.trade, shoppes())), had = list.length - fresh.length;
    if (!fresh.length) body.push(hint(list.length ? "All of them are here already." : `${pirate}'s page shows no shoppes or stalls.`));
    else {
      adding = true;
      const could = fresh.map((m) => before(m, pirate, list));
      const ticks = fresh.map((m, i) => {
        // Only one it can be, on the same island, and that one can't be another: most likely it is
        const like = could[i], sure = like.length === 1 && !!like[0].island && !could.some((l, n) => n !== i && l.includes(like[0]));
        return { m, box: check(m.name, true), old: like.length ? pick(`What ${m.name} is`, [["", "A new one"], ...like.map((s): [string, string] => [s.id, `${s.name}, renamed`])], sure ? like[0].id : "") : null };
      });
      body.push(...ticks.map(({ m, box, old }) => line(el("span", { className: "thing" }, room(m.trade, "mini"), box.box), beside(old, el("span", { className: "quiet", textContent: [`${m.trade}${m.stall ? " stall" : ""}`, shortIsland(m.island), m.role === "owner" ? "Owner" : "Manager"].join(" · ") })))));
      if (ticks.some((t) => t.old)) body.push(hint("If a shoppe got another name in the game, pick the name it had. Its records, staff, goals and sharing stay."));
      if (had) body.push(hint(`${had} more ${had === 1 ? "is" : "are"} here already.`));
      body.push(hint("The page doesn't say how big they are, so check the size of each one. Barnacle also sets it by itself when it reads the shoppe's Staff page."));
      body.push(row(main("Add them", () => {
        const on = ticks.filter((t) => t.box.input.checked), all = on.filter((t) => !t.old?.value).map((t) => toShoppe(t.m, pirate));
        const again = on.flatMap((t) => { const s = shoppeById(t.old?.value || null); return s ? [{ s, next: { ...s, ...renamed(s, t.m.name), island: s.island || toShoppe(t.m, pirate).island } }] : []; });
        if (!on.length) return;
        if (new Set(again.map((x) => x.s.id)).size < again.length) { say("You picked the same shoppe twice. It can only have one new name."); return; }
        const back = again.map((x) => followShoppe(x.s, x.next)), count = (n: number) => `${n} ${n === 1 ? "shoppe" : "shoppes"}`;
        state.form = null; found = null;
        void store({ shoppes: [...all, ...again.map((x) => x.next)] }).then(() => say(`${[...(all.length ? [`${count(all.length)} added${all.some(isStall) ? ", stalls too" : ""}`] : []), ...(again.length ? [`${count(again.length)} renamed`] : [])].join(", ")}.`, () => { void (async () => { for (const b of back) b(); if (again.length) await store({ shoppes: again.map((x) => ({ ...x.s, was: x.s.was ?? [] })) }); for (const s of all) await removeShoppe(s.id, [], []); await reload(); render(); })(); }));
      }), link("Cancel", () => { found = null; open(null); })));
    }
  }
  if (!adding) body.push(row(link("Close", () => { found = null; open(null); })));
  return card("Add my shoppes", el("div", { className: "bz-form" }, ...body));
}
