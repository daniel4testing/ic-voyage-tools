// 1.9: Barnacle on a phone or tablet, live (barnacle.here/live), and its part of Settings. The phone shows what the Pillage tab
// has and taps go back here, where everything is checked again: the phone can't name a pirate or an amount that isn't owed.
// Nothing leaves this PC until a phone is linked and looking. Locking and the words between the two: live-lock.ts.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import qrcode from "qrcode-generator";
import { cantSay, freshTap, linkAddress, linkKey, linkRoom, lockLive, newLinkCode, newLiveKey, newPhoneId, newRoom, plainChat, unlockLive, type LiveDone, type LiveTap, type LiveView, type Tapped } from "./live-lock";
import { $, el, load, save } from "./util";

export interface LiveHost {
  view(): LiveView;
  /** Nobody has used the mouse or keyboard for 5 minutes: the game's rules don't allow typing then. */
  away(): Promise<boolean>;
  pay(who: unknown): Promise<LiveDone>;
  stop(): void;
  greedies(): Promise<LiveDone>;
  score(): Promise<LiveDone>;
  say(text: string): Promise<LiveDone>;
  plank(id: unknown): Promise<LiveDone>;
  noteError(what: string, why: string): void;
}
/** `fresh`: just linked, and nobody at the PC has said it's theirs yet. */
interface Linked { id: string; key: string; label: string; addedAt: number; fresh?: boolean }
interface Kept { room: string; phones: Linked[]; say: boolean; pay: boolean; quick: string[] }
const KEY = "ivt_live", CODE_MS = 10 * 60_000, BEAT_MS = 10_000, MOST_LINKED = 2, MOST_LINES = 6;
const QUICK = ["Swords up!", "Bilge, please", "Sails, please", "Porting soon"];
type Slot = "live" | "link";

export function setupLive(host: LiveHost) {
  const kept = load<Kept>(KEY, { room: "", phones: [], say: false, pay: false, quick: QUICK });
  const keep = () => save(KEY, kept);
  const session = newPhoneId(), seen = new Map<string, number>();
  let here: string[] = [], up = false, away = false, sent = "", sentAt = 0, looking = false;
  let code: { text: string; key: string; until: number } | null = null, problem = "";
  const did: { at: number; text: string; ok: boolean }[] = [];

  const open = (slot: Slot, room: string) => invoke("live_open", { slot, room }).catch((e) => { problem = `Barnacle couldn't connect (${String(e)}).`; host.noteError("phone", String(e)); render(); });
  const shut = (slot: Slot) => void invoke("live_close", { slot }).catch(() => {});
  const send = (slot: Slot, to: string, m: string) => invoke("live_send", { slot, text: JSON.stringify({ to, m }) }).catch(() => {});
  const connect = () => { if (kept.phones.length) void open("live", kept.room); else { shut("live"); here = []; up = false; } };

  // ---------- Linking ----------

  async function start() {
    if (kept.phones.length >= MOST_LINKED) { problem = `You can link ${MOST_LINKED}, like a phone and a tablet. Unlink one first.`; return render(); }
    const text = newLinkCode(), mine = { text, key: await linkKey(text), until: Date.now() + CODE_MS };
    code = mine; problem = "";
    await open("link", await linkRoom(text));
    render();
  }
  function stopLinking() { code = null; shut("link"); render(); }
  /** The phone showed the code: it gets a lock of its own, and the code is used up. */
  async function welcome(from: string, m: string) {
    if (!code || Date.now() > code.until) return;
    const { key } = code;
    let label = "";
    try { label = String((await unlockLive<{ hello: string }>(key, `${from}>pc`, m)).hello ?? "").replace(/[^\w ]/g, "").slice(0, 20); } catch { return; }
    if (!code) return; // two at once: the first has it
    code = null;
    kept.room ||= newRoom();
    const phone: Linked = { id: newPhoneId(), key: newLiveKey(), label: label || "Phone", addedAt: Date.now(), fresh: true };
    kept.phones.push(phone);
    keep();
    await send("link", from, await lockLive(key, `pc>${from}`, { room: kept.room, id: phone.id, key: phone.key }));
    note(`${phone.label} linked`, true);
    connect();
    setTimeout(() => { if (!code) shut("link"); }, 3_000);
    render();
  }
  async function unlink(ids: string[]) {
    const gone = kept.phones.filter((p) => ids.includes(p.id));
    kept.phones = kept.phones.filter((p) => !ids.includes(p.id));
    problem = "";
    keep(); // first: from here on nothing it asks is done
    render();
    await Promise.all(gone.filter((p) => here.includes(p.id)).map(async (p) => send("live", p.id, await lockLive(p.key, `pc>${p.id}`, { gone: true }))));
    if (!kept.phones.length) { kept.room = ""; keep(); }
    connect();
  }

  // ---------- What the phones see ----------

  async function tell() {
    const to = kept.phones.filter((p) => here.includes(p.id));
    if (!up || !to.length || looking) return;
    looking = true;
    try {
      away = await host.away();
      const what = { ...host.view(), can: { say: kept.say, pay: kept.pay }, away, quick: kept.quick, did: did.slice(-4) }, text = JSON.stringify(what);
      if (text === sent && Date.now() - sentAt < BEAT_MS) return;
      sent = text; sentAt = Date.now();
      await Promise.all(to.map(async (p) => send("live", p.id, await lockLive(p.key, `pc>${p.id}`, { s: session, now: Date.now(), view: what }))));
    } catch (e) { host.noteError("phone", String(e)); }
    finally { looking = false; }
  }
  function note(text: string, ok: boolean) { did.push({ at: Date.now(), text, ok }); did.splice(0, Math.max(0, did.length - 20)); renderDid(); }

  // ---------- Taps ----------

  async function tapped(from: string, m: string) {
    const phone = kept.phones.find((p) => p.id === from);
    if (!phone) return;
    let t: Tapped;
    try { t = await unlockLive<Tapped>(phone.key, `${from}>pc`, m); } catch { return; }
    if (!freshTap(t, session, Date.now(), seen)) return;
    await send("live", from, await lockLive(phone.key, `pc>${from}`, { k: t.k })); // it arrived: paying can take a while
    let done: LiveDone;
    try { done = await act(t.tap); } catch (e) { done = { ok: false, text: `That didn't work (${String(e)}).` }; }
    if (done.text) note(done.text, done.ok);
    await send("live", from, await lockLive(phone.key, `pc>${from}`, { k: t.k, done }));
    sent = "";
    void tell();
  }
  async function act(tap: LiveTap): Promise<LiveDone> {
    const no = (text: string): LiveDone => ({ ok: false, text });
    if (tap.do === "stop") { host.stop(); return { ok: true, text: "Stopped paying" }; }
    if (!(tap.do === "pay" ? kept.pay : kept.say)) return no(`${tap.do === "pay" ? "Paying" : "Typing in the game"} from a phone is switched off in Barnacle.`);
    if (await host.away()) return no("Nobody has used the PC for 5 minutes.");
    switch (tap.do) {
      case "pay": return host.pay(tap.who);
      case "greedies": return host.greedies();
      case "score": return host.score();
      case "plank": return host.plank(tap.id);
      case "say": { const text = plainChat(String(tap.text ?? "")), why = cantSay(text); return why ? no(why) : host.say(text); }
      default: return no("This Barnacle doesn't know that button. Is there an update?");
    }
  }

  void listen<{ slot: Slot; up?: boolean; text?: string }>("live", ({ payload: p }) => {
    if (p.up !== undefined) {
      if (p.slot === "live") { up = p.up; if (!up) here = []; }
      if (p.up) problem = "";
      return render();
    }
    let said: { phones?: string[]; from?: string; m?: string };
    try { said = JSON.parse(p.text ?? "") as typeof said; } catch { return; }
    if (typeof said.from === "string" && typeof said.m === "string") return void (p.slot === "link" ? welcome(said.from, said.m) : tapped(said.from, said.m));
    if (p.slot === "live" && Array.isArray(said.phones)) { here = said.phones; sent = ""; render(); void tell(); }
  });

  // ---------- Settings › Phone or tablet ----------

  const say = $<HTMLInputElement>("live-say"), pay = $<HTMLInputElement>("live-pay"), quick = $<HTMLTextAreaElement>("live-quick");
  say.checked = kept.say; pay.checked = kept.pay; quick.value = kept.quick.join("\n");
  say.addEventListener("change", () => { kept.say = say.checked; keep(); void tell(); });
  pay.addEventListener("change", () => { kept.pay = pay.checked; keep(); void tell(); });
  quick.addEventListener("change", () => {
    const lines = quick.value.split("\n").map(plainChat).filter(Boolean), bad = lines.find((l) => cantSay(l));
    $("live-quick-msg").textContent = bad ? `"${bad.slice(0, 30)}": ${cantSay(bad)}` : lines.length > MOST_LINES ? `Only the first ${MOST_LINES} show.` : "";
    kept.quick = lines.filter((l) => !cantSay(l)).slice(0, MOST_LINES);
    keep(); void tell();
  });
  /** The newest device nobody has said is theirs: a notice on every tab, until it's answered. */
  const unknown = () => [...kept.phones].reverse().find((p) => p.fresh);
  $("live-banner-ok").addEventListener("click", () => { const p = unknown(); if (p) { delete p.fresh; keep(); render(); } });
  $("live-banner-unlink").addEventListener("click", () => { const p = unknown(); if (p) void unlink([p.id]); });
  $("live-link").addEventListener("click", () => void start());
  $("live-jump").addEventListener("click", (e) => { e.preventDefault(); $("live-link").scrollIntoView({ block: "center" }); $("live-link").focus(); });
  $("live-cancel").addEventListener("click", stopLinking);
  $("live-unlink-all").addEventListener("click", () => void unlink(kept.phones.map((p) => p.id)));

  function render() {
    const p = unknown();
    $("live-banner").hidden = !p;
    if (p) $("live-banner-text").textContent = `A new device was linked to Barnacle: ${p.label}, at ${new Date(p.addedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Is it yours?`;
    $("live-code").hidden = !code;
    $("live-link").hidden = !!code;
    $("live-link").textContent = kept.phones.length ? "Link another" : "Link a phone or tablet";
    if (code && $("live-code-text").textContent !== code.text) {
      const qr = qrcode(0, "M"), n = (qr.addData(linkAddress(code.text)), qr.make(), qr.getModuleCount());
      const path = Array.from({ length: n * n }, (_, i) => (qr.isDark(Math.floor(i / n), i % n) ? `M${(i % n) + 4} ${Math.floor(i / n) + 4}h1v1h-1z` : "")).join("");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), dots = document.createElementNS("http://www.w3.org/2000/svg", "path");
      svg.setAttribute("viewBox", `0 0 ${n + 8} ${n + 8}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "The code to scan"); svg.setAttribute("shape-rendering", "crispEdges");
      dots.setAttribute("d", path);
      svg.append(dots);
      $("live-qr").replaceChildren(svg);
      $("live-code-text").textContent = code.text;
    }
    if (!code) $("live-code-text").textContent = "";
    $("live-phones").replaceChildren(...kept.phones.map((p) => {
      const off = el("button", { className: "secondary small-btn", textContent: "Unlink", type: "button" });
      off.setAttribute("aria-label", `Unlink ${p.label}`);
      off.addEventListener("click", () => void unlink([p.id]));
      return el("li", {}, el("span", {}, el("b", { textContent: p.label }), el("small", { className: "hint keep", textContent: here.includes(p.id) ? "Connected now" : `Linked ${new Date(p.addedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` })), off);
    }));
    $("live-can").hidden = !kept.phones.length;
    $("live-unlink-all").hidden = kept.phones.length < 2;
    $("live-msg").textContent = problem;
    renderDid();
  }
  function renderDid() {
    $("live-did-wrap").hidden = !did.length;
    $("live-did").replaceChildren(...did.slice(-6).reverse().map((d) => el("li", { className: d.ok ? "" : "warn" }, el("span", { textContent: d.text }), el("small", { className: "hint keep", textContent: new Date(d.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }))));
  }

  render();
  connect();
  setInterval(() => { if (code && Date.now() > code.until) stopLinking(); void tell(); }, 1000);
}
