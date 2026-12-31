// The Supply run on your phone. The list goes in the link itself, after the #, which a browser never sends to a server: the page
// on barnacle.here (docs/site/supply) only shows it. So nothing about it is stored online.
import qrcode from "qrcode-generator";
import { cardWith, hint, link, main, poe, row, small } from "./biz-look";
import { say } from "./biz-state";
import { buyAt, ferry, type Result, type Setup } from "./biz-supply";
import { market } from "./biz-supply-state";
import { num } from "./history-look";
import { shortIsland as short } from "./islands";
import { HELP_SITE } from "./links";
import { el } from "./util";

/** `way`: b buy, t bid ticket, m match the buy price. `most`: for one, 0 when it isn't known. `else`: what one costs at home, for when it got dearer. */
export interface Todo { way: "b" | "t" | "m"; item: string; qty: number; most: number; else: number }
export interface Stop { island: string; how: string; todo: Todo[] }
/** The stops with something to do on them, home first. */
export function phoneStops(r: Result, s: Setup): Stop[] {
  const all = [s.home, ...r.fetch.map((f) => f.island).filter((i) => i !== s.home && !r.trip.stops.includes(i)), ...r.trip.stops];
  return all.map((island) => ({
    island: short(island), how: island === s.home ? "At home" : r.trip.stops.includes(island) ? "With your ship" : ferry(s.ocean, s.home, island) ? "By free ferry" : "When you pass by",
    todo: r.lines.flatMap((l): Todo[] => {
      const p = l.plan;
      if (p.way === "bid" && p.island === island) return [{ way: "t", item: l.item, qty: l.qty, most: p.cap ?? 0, else: 0 }];
      if (p.way === "merchants" && island === s.home) return [{ way: "m", item: l.item, qty: l.qty, most: p.top ?? 0, else: 0 }];
      return p.way !== "dock" ? [] : p.buys.filter((b) => b.island === island).map((b) => { const h = island === s.home ? null : buyAt(market, [s.home], l.item, b.qty); return { way: "b", item: l.item, qty: b.qty, most: b.top, else: h && !h.short ? Math.floor(h.cost / b.qty) : 0 }; });
    }),
  })).filter((x) => x.todo.length);
}
const inLink = (t: string) => encodeURIComponent(t.replace(/[~,_]/g, " ")).replace(/%20/g, "_").replace(/[!'()*.]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
/** 1~when the prices are from, in minutes, then each stop: island~how~way.qty.most.else.item~… */
export const phoneLink = (stops: Stop[], at: number) => `${HELP_SITE}/supply#${[`1~${Math.floor(at / 60_000)}`, ...stops.map((s) => [inLink(s.island), inLink(s.how), ...s.todo.map((t) => `${t.way}.${t.qty}.${t.most}.${t.else}.${inLink(t.item)}`)].join("~"))].join(",")}`;
const WORDS = { b: "Buy", t: "Bid on", m: "Match the buy price for" } as const;
export const phoneText = (stops: Stop[]) => stops.map((s) => [`${s.island} (${s.how.toLowerCase()})`, ...s.todo.map((t) => `- ${WORDS[t.way]} ${num(t.qty)} ${t.item}${t.most ? `, ${t.way === "m" ? "" : "up to "}${poe(t.most)} each` : ""}`)].join("\n")).join("\n\n");

function qr(text: string): HTMLElement | null {
  try {
    const q = qrcode(0, "L"); q.addData(text); q.make();
    const n = q.getModuleCount(), c = el("canvas", { className: "sr-qr", width: (n + 8) * 4, height: (n + 8) * 4 }), g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * 4, (y + 4) * 4, 4, 4);
    c.setAttribute("role", "img"); c.setAttribute("aria-label", "A code to scan with your phone's camera");
    return c;
  } catch { return null; } // too long for one
}
export function sendCard(r: Result, s: Setup, at: number, close: () => void): HTMLElement {
  const stops = phoneStops(r, s), to = phoneLink(stops, at), copy = (text: string, done: string) => () => void navigator.clipboard.writeText(text).then(() => say(done)).catch(() => say("Couldn't copy it. Try again.")), code = to.length < 2200 ? qr(to) : null;
  return cardWith("Send to my phone", link("Close", close, "supply:close"), el("div", { className: "sr-phone" }, ...(code ? [code] : []), el("div", {}, el("p", { textContent: code ? "Point your phone's camera at the code and open the link. You get this list, stop by stop, to tick off while you buy." : "This list is too long for a code. Copy the link and send it to yourself instead." }),
    row(...(code ? [small("Copy the link", copy(to, "Copied. Send it to yourself, and open it on your phone."), "supply:link")] : [main("Copy the link", copy(to, "Copied. Send it to yourself, and open it on your phone."), "supply:link")]), small("Copy it as text", copy(phoneText(stops), "Copied, as plain text."), "supply:text")),
    hint("The list travels in the link itself: nothing is stored online. Prices change, so send it again when you check them again."))));
}
