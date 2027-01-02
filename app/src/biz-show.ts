// A shoppe on your pirate page (2.0): what the page says about it. The same fields are in My page and in the shoppe itself.
import { invoke } from "@tauri-apps/api/core";
import { MOTTO_MAX, SELLS_MAX, ownWords } from "../../worker/src/page-view";
import { card, check, hint, line, link, main, pick, poe, row, small, text } from "./biz-look";
import { talk } from "./biz-art";
import { BUSINESS_WHO } from "./biz-db";
import { proper } from "./biz-levels";
import { SAYINGS } from "./biz-sayings";
import { shoppes, state } from "./biz-state";
import type { Shoppe } from "./biz-types";
import { PAGE_WHO, keep, kept, onSale, pageOn, shoppeKey, underNewNames, type Shown } from "./page-api";
import { el } from "./util";

export const NOTHING: Shown = { about: "", hiring: false, sells: [], prices: true };

/** A line of your own, whether it's hiring, and what it sells. `s` is null for a shoppe that was put on the page from another PC. */
export function shownFields(s: Shoppe | null, name: string, shown: Shown, changed: (s: Shown) => void): HTMLElement {
  let now = shown;
  const set = (v: Partial<Shown>) => { now = { ...now, ...v }; changed(now); };
  const about = text(now.about, `About ${name}`, MOTTO_MAX), wrong = hint(""), hiring = check("Now hiring", now.hiring), goods = el("div", { className: "shown-goods" });
  about.dataset.k = `about:${name}`;
  about.placeholder = "Taking cloth orders.";
  about.addEventListener("input", () => { const ok = ownWords(about.value); wrong.textContent = ok === null ? "No web addresses here, please." : ""; if (ok !== null) set({ about: ok }); });
  hiring.input.addEventListener("change", () => set({ hiring: hiring.input.checked }));
  const draw = () => {
    if (!s) return;
    const sale = s.stock.filter((l) => l.sell !== null).sort((a, b) => a.item.localeCompare(b.item)), left = sale.filter((l) => !now.sells.includes(l.item));
    const more = pick("Something it sells", [["", now.sells.length ? "Add another" : "Pick something it sells"], ...left.map((l): [string, string] => [l.item, l.item])], "");
    more.addEventListener("change", () => { if (more.value) { set({ sells: [...now.sells, more.value] }); draw(); goods.querySelector<HTMLElement>("select, button")?.focus(); } });
    const prices = check("Show the prices", now.prices);
    prices.input.addEventListener("change", () => { set({ prices: prices.input.checked }); draw(); });
    goods.replaceChildren(...now.sells.map((item) => {
      const at = onSale(s, item);
      return line(at ? item : el("span", {}, item, el("small", { className: "isl quiet", textContent: "Not on sale now, so the page leaves it off" })), row(...(at && now.prices ? [el("b", { className: "kb", textContent: `${poe(at.sell!)} PoE` })] : []), link("Remove", () => { set({ sells: now.sells.filter((x) => x !== item) }); draw(); })));
    }), ...(sale.length || now.sells.length ? [] : [hint("To show what it sells, paste its prices in Restock first.")]),
    ...(left.length && now.sells.length < SELLS_MAX ? [more] : []), ...(now.sells.length ? [prices.box] : []));
  };
  draw();
  return el("div", { className: "shown" }, el("label", { className: "bz-field" }, el("span", { textContent: "Your line about it" }), about), wrong, hiring.box, goods);
}

const openPage = (who: string) => { localStorage.setItem(PAGE_WHO, who); void invoke("open_page_window").catch((e) => console.warn("page window", e)); };

const shownBy = (who: string) => { const k = kept(who); return k && { ...k, shoppes: underNewNames(k.shoppes, shoppes()) }; };
/** In a shoppe's Overview: the switch that puts it on the page of the pirate you play there. */
export function showCard(s: Shoppe): HTMLElement {
  const who = pageOn(s.ocean, state.me), k = who ? shownBy(who) : null, key = shoppeKey(s);
  if (!who || !k) {
    const me = localStorage.getItem(BUSINESS_WHO)?.endsWith(`@${s.ocean}`) ? `${state.me}@${s.ocean}` : null;
    return card("On your pirate page", talk("cheer", SAYINGS.noPage), hint("A free page on the web about your pirate. It can show this shoppe, what it sells and that you're hiring."),
      me && state.me ? row(small("Make my page", () => openPage(me), "make-page")) : hint(`Play your pirate on ${s.ocean.charAt(0).toUpperCase()}${s.ocean.slice(1)} to make one.`));
  }
  const on = el("input", { type: "checkbox", className: "switch", checked: key in k.shoppes, ariaLabel: `Show on ${proper(who.split("@")[0])}'s page` }), body = el("div");
  on.setAttribute("role", "switch");
  on.dataset.k = "show-on-page";
  const save = (shown: Shown | null) => {
    const now = shownBy(who) ?? k, list = { ...now.shoppes };
    if (shown) list[key] = shown; else delete list[key];
    const first = !!shown && !now.look.on.includes("shoppes");
    keep(who, { ...now, shoppes: list, ...(first ? { look: { ...now.look, on: [...now.look.on, "shoppes"] }, turnOn: true } : {}) });
  };
  let last = k.shoppes[key] ?? NOTHING; // switched off and on again: what was filled in is still there
  const draw = () => body.replaceChildren(...(on.checked ? [shownFields(s, s.name, last, (v) => { last = v; save(v); })] : []),
    hint(!on.checked ? "Your page doesn't mention this shoppe." : k.on ? "It's on your page within a minute. Coffers, orders, staff and how much it has never are." : "Your page is off, so nobody sees this yet. Switch it on in My page."));
  on.addEventListener("change", () => { save(on.checked ? last : null); draw(); });
  draw();
  return card("On your pirate page", el("label", { className: "pw-on" }, el("span", { textContent: `Show on ${proper(who.split("@")[0])}'s page` }), on), body, row(main("Open My page", () => openPage(who), "my-page")));
}

/** A shoppe got another name or type (`to`), or was deleted: every page on its ocean follows. What it said before, to take it back. */
export function followShoppe(s: Shoppe, to: Pick<Shoppe, "name" | "trade"> | null): () => void {
  const from = shoppeKey(s), who = pageOn(s.ocean, state.me), k = who ? kept(who) : null, shown = k?.shoppes[from];
  if (!who || !k || !shown || (to && shoppeKey(to) === from)) return () => {};
  const { [from]: _, ...others } = k.shoppes;
  keep(who, { ...k, shoppes: to ? { ...others, [shoppeKey(to)]: shown } : others });
  return () => { const now = kept(who); if (now) keep(who, { ...now, shoppes: { ...now.shoppes, [from]: shown } }); };
}
