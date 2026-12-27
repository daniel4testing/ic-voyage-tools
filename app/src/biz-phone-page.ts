// Barnacle for Business: notifications on your phone. The phone is linked with a code; there's nothing to install.
import { getToken } from "./auth";
import { talk } from "./biz-art";
import { card, check, cardWith, field, head, hint, line, link, main, pick, row, small, two } from "./biz-look";
import { SAYINGS } from "./biz-sayings";
import { say, render, state } from "./biz-state";
import { day } from "./history-look";
import { PAGE_CHANNEL, type PageNote } from "./page-api";
import { forgetPhone } from "./phonetab";
import { keepPhone, phoneApi, phoneData, phoneSettings, watched, type PhoneSettings } from "./phone-data";
import { el } from "./util";

interface Linked { id: string; label: string; addedAt: number }
let phones: Linked[] | null = null, wrong = "", code: { text: string; until: number } | null = null, asking = false, poll = 0;
const channel = new BroadcastChannel(PAGE_CHANNEL);
channel.onmessage = (e: MessageEvent<PageNote>) => { if (!("signedIn" in e.data) || state.page !== "phone") return; wrong = e.data.signedIn ?? ""; render(); };

/** Which phones are linked. While a code is showing it looks every few seconds, so the page notices the phone. */
async function look() {
  if (asking || !getToken()) return;
  asking = true;
  try {
    const r = await phoneApi<{ on: boolean; phones: Linked[] }>("GET", ""), before = phones;
    if (r.status === 200) {
      phones = r.data.phones; wrong = "";
      if (!r.data.on && phoneSettings().on) keepPhone({ ...phoneSettings(), on: false }); // switched off on another PC
      if (code && before && phones.length > before.length) { code = null; say("Your phone is linked."); }
    } else { phones ??= []; wrong = r.data.error ?? "That couldn't be loaded."; }
  } catch (e) { phones ??= []; wrong = `The server can't be reached (${String(e)}).`; }
  finally { asking = false; }
  if (state.page === "phone") render();
}
function watchCode() {
  clearTimeout(poll);
  if (!code || state.page !== "phone") return;
  if (Date.now() > code.until) { code = null; render(); return; }
  poll = window.setTimeout(() => void look().then(watchCode), 4_000);
}
/** From the nav: loaded afresh. */
export function openPhone() { phones = null; wrong = ""; }

const send = (v: PhoneSettings, start = false) => phoneApi<{ ok?: true }>("POST", "/save", { ...(start ? { start } : {}), data: phoneData(state.all.shoppes, state.all.staff, v), hour: v.hour, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });

export function phonePage(): Node[] {
  const v = phoneSettings(), top = head("On your phone", "");
  if (!getToken()) {
    const go = main("Sign in with Discord", () => { go.disabled = true; go.textContent = "Waiting for Discord…"; channel.postMessage({ signIn: true } satisfies PageNote); });
    return [top, el("section", { className: "hp empty" }, talk("cheer", SAYINGS.phone), el("p", { textContent: "Get a notification on your phone when the coffers can't cover the rent, a badge dusts or labor runs out, even with your PC off. Sign in here first, so your phone can be linked to you. You don't sign in on the phone." }), row(go), ...(wrong ? [hint(wrong, "warn")] : []))];
  }
  if (!v.on) {
    const go = main("Switch it on", () => { go.disabled = true; void (async () => {
      const next = { ...v, on: true };
      try { const r = await send(next, true); if (r.status !== 200) throw new Error(r.data.error ?? String(r.status)); forgetPhone(); keepPhone(next); phones = null; wrong = ""; } catch (e) { wrong = e instanceof Error ? e.message : String(e); }
      render();
    })(); });
    return [top, el("section", { className: "hp empty" }, talk("cheer", SAYINGS.phone), el("p", { textContent: "Get a notification on your phone when the coffers can't cover the rent, a badge dusts or labor runs out, even with your PC off. There's nothing to install from a store." }),
      el("p", { textContent: "To do that with your PC off, a small copy goes to Barnacle's server: the names and rent days of shoppes whose coffers look too low for the rent, and your staff's names with the days their badges and labor run out. Never coffers, prices, orders or notes. Switching it off deletes the copy." }), row(go), ...(wrong ? [hint(wrong, "warn")] : []))];
  }
  if (phones === null) { void look(); return [top, hint("Loading…")]; }

  const change = (p: Partial<PhoneSettings>) => { keepPhone({ ...phoneSettings(), ...p }); void send(phoneSettings()).then((r) => { if (r.status !== 200) say(`That couldn't be saved (${r.data.error ?? r.status}). Barnacle tries again by itself.`); }).catch(() => say("That couldn't be saved. Barnacle tries again by itself.")); render(); };
  const tick = (key: "rent" | "staff" | "now" | "sold" | "cheaper", name: string, about: string) => { const c = check(name, v[key]); c.input.dataset.k = `phone:${key}`; c.input.addEventListener("change", () => change({ [key]: c.input.checked })); return el("div", { className: "ph-pick" }, c.box, el("small", { className: "quiet", textContent: about })); };
  const hour = pick("Time", Array.from({ length: 13 }, (_, i): [string, string] => [String(i + 6), `${String(i + 6).padStart(2, "0")}:00`]), String(v.hour));
  hour.addEventListener("change", () => change({ hour: Number(hour.value) }));
  const newCode = () => void phoneApi<{ code: string; seconds: number }>("POST", "/code", {}).then((r) => { if (r.status !== 200) return say(r.data.error ?? "That didn't work."); code = { text: r.data.code, until: Date.now() + r.data.seconds * 1000 }; render(); watchCode(); }).catch(() => say("The server can't be reached. Try again in a minute."));
  const linking = code ? card("Link your phone", el("ol", { className: "ph-steps" }, el("li", {}, "On your phone, open ", el("b", { textContent: "barnacle.here/phone" }), "."), el("li", { textContent: "On an iPhone, add it to your Home Screen and open it from there. The page shows how." }), el("li", { textContent: "Type this code there, and allow notifications." })), el("div", { className: "ph-code", textContent: code.text }), hint("It works once, for ten minutes."), row(link("Cancel", () => { code = null; render(); }))) : null;
  const all = state.all.shoppes, seen = watched(all).length, blind = all.length - seen;
  let sure = false;
  const off = link("Switch it off and delete the copy", () => {
    if (!sure) { sure = true; off.textContent = "Press again to switch it off and unlink your phones"; return; }
    void phoneApi("POST", "/delete", {}).then((r) => { if (r.status !== 200) return say(r.data.error ?? "That didn't work."); keepPhone({ ...phoneSettings(), on: false }); forgetPhone(); code = null; phones = null; render(); say("Phone notifications are off, and the copy is deleted."); }).catch(() => say("The server can't be reached, so nothing was deleted yet. Try again in a minute."));
  });
  return [top, talk(phones.length ? "coin" : "calm", phones.length ? SAYINGS.phoneOn : SAYINGS.phoneNone), ...(wrong ? [hint(wrong, "warn")] : []),
    el("div", { className: "two" }, el("div", { className: "stack" }, ...(linking ? [linking] : []),
      cardWith("Your phones", phones.length < 5 && !code ? main("Link a phone", newCode, "link-phone") : el("span"), ...(phones.length ? phones.map((p) => line(two(p.label, `Linked ${day(p.addedAt * 1000)}`), link("Remove", () => void phoneApi("POST", "/remove", { id: p.id }).then(look), `phone-off:${p.id}`))) : [hint("None yet.")])),
      card("Turn it off", hint("Your phones stop getting anything, and what the server kept is deleted."), row(off))),
    el("div", { className: "stack" }, card("Even with your PC off", tick("rent", "Rent the coffers can't cover", "The day before, and on the day"), tick("staff", "Badges and labor", "Three days before, and on the day"), field("Once a day, at", hour)),
      card("While Barnacle is open on your PC", tick("now", "What Barnacle notices", "Orders that should be ready, coffers too low for the rent, and more labor than a shoppe can use")),
      card("At the market", tick("sold", "Something of yours sold out", "Or was taken off sale"), tick("cheaper", "Somebody is cheaper on your island", "When it happens, once a day at most for each thing"),
        hint("Barnacle's server reads the ocean's public market list once an hour during the day, once for everybody. For these it also gets each shoppe's island and the names of what it sells, not your prices."),
        ...((v.sold || v.cheaper) && blind ? [hint(`${seen} of your ${all.length} shoppes can be watched. The others need an island in About, and something for sale in the prices you paste.`, "warn")] : []))))];
}
