// The main window's part of pirate pages (2.0): the way into My page, hearing the Barney phrase in the chat log, signing in for
// that window (which can't use Tauri's plugins), and sending a page that's on again when the history or a shoppe changes.
import { invoke } from "@tauri-apps/api/core";
import { wordsOf } from "../../worker/src/phrases";
import { getToken } from "./auth";
import { BUSINESS_CHANNEL } from "./biz-db";
import { PAGES_KEY, PAGE_CHANNEL, PAGE_LISTEN, PAGE_WHO, keep, kept, pagesApi, sendPage, type Listen, type MyPage, type PageNote } from "./page-api";
import { HISTORY_CHANNEL } from "./run-db";
import { load } from "./util";

const SOON = 20_000, AGAIN = 12 * 3600_000;

export function setupPages(o: { who: () => string | null; signIn: () => Promise<string | null>; error: (what: string, why: string) => void }) {
  const channel = new BroadcastChannel(PAGE_CHANNEL), tell = (n: PageNote) => channel.postMessage(n);
  let timer = 0, sending = false;

  async function send() {
    const who = o.who(), k = who ? kept(who) : null;
    if (!who || !k?.on || !getToken()) return;
    if (sending) return soon();
    sending = true;
    try {
      const all = await pagesApi<{ pages: MyPage[] }>("GET", "");
      if (all.status !== 200) return;
      const [pirate, ocean] = who.split("@"), page = all.data.pages.find((p) => p.key === `${ocean}/${pirate}`), now = kept(who);
      if (!page || !page.on) { if (now) keep(who, { ...now, on: false }); return; } // switched off on another PC, or settled for someone else
      if (!now?.on || page.paused) return;
      const r = await sendPage(who, now, page.content);
      if (r.status !== 200) o.error("pirate page", r.data.error ?? String(r.status));
      else { const after = kept(who); if (after && (after.turnOn || after.address !== page.address)) keep(who, { ...after, turnOn: undefined, address: page.address }); }
    } catch (e) { o.error("pirate page", String(e)); }
    finally { sending = false; }
  }
  /** After a while: a division, its edits and Kraken's blood come close together. */
  function soon(wait = SOON) { clearTimeout(timer); timer = window.setTimeout(() => void send(), wait); }
  for (const c of [HISTORY_CHANNEL, BUSINESS_CHANNEL]) new BroadcastChannel(c).addEventListener("message", () => soon());
  window.addEventListener("storage", (e) => { if (e.key === PAGES_KEY) soon(); }); // a shoppe was put on the page, or taken off
  setInterval(() => soon(), AGAIN); // "Last 30 days" moves on by itself
  soon(60_000);

  channel.onmessage = async (e: MessageEvent<PageNote>) => { if ("signIn" in e.data) tell({ signedIn: await o.signIn().catch(() => "Couldn't open the browser for sign-in. Try again.") }); };
  for (const b of document.querySelectorAll<HTMLElement>("[data-my-page]")) b.addEventListener("click", () => {
    const who = o.who();
    if (who) localStorage.setItem(PAGE_WHO, who); else localStorage.removeItem(PAGE_WHO);
    invoke("open_page_window").catch((e) => o.error("page window", String(e)));
  });

  return {
    /** Now, not in a while: a badge was just earned. */
    send: () => soon(0),
    /** Something the pirate being followed said out loud. */
    heard(pirate: string, text: string, at: string) {
      const l = load<Listen | null>(PAGE_LISTEN, null), who = o.who();
      if (!l || !who || l.who !== who || Date.now() > l.until || pirate.toLowerCase() !== who.split("@")[0] || wordsOf(text) !== wordsOf(l.phrase)) return;
      localStorage.removeItem(PAGE_LISTEN);
      tell({ said: text, who, at });
    },
  };
}
