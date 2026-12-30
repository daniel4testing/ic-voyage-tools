// 1.8: The Barnacle Bugle in the main window: the card at the end of the Pillage, Atlantis and Kraken tabs, asking once before
// anything goes online, writing the issue when the booty is being divided, and its line in the crew's chat (or Copy).
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Facts } from "../../worker/src/bugle-press";
import { getToken } from "./auth";
import { talk } from "./biz-art";
import { BUGLE_MAX, BUGLE_PAGE, BUGLE_TEXT, bugleLine, bugleText, plainText, type BugleChannel, type BugleSend } from "./bugle";
import { WORKER_URL } from "./config";
import { $, el, load, save } from "./util";

/** `send`: not there until the player has chosen. `text`: their own message, with {headline} where the headline goes. */
interface Settings { send?: BugleSend; text?: string }
interface Last { run: string; code: string; headline: string; at: number; posted?: true }
export interface Issue { run: string; facts: Facts }
const SETTINGS = "ivt_bugle", LAST = "ivt_bugle_last";
/** An Atlantis booty is often counted only after the division: the issue is brought up to date for this long. */
const FRESH_MS = 3 * 3_600_000;
const SAMPLE = "Brigands ask for their hats back";

export interface BugleHost {
  /** Facts of the run going on, or null when there's nothing to print. */
  issue(): Promise<Issue | null>;
  /** Types the line, when you're free. `posted`: it was typed. */
  post(channel: BugleChannel, text: string, code: string, say: (status: string) => void): Promise<boolean>;
  /** An issue is out, and you copy its message yourself. */
  ready(copy: () => void): void;
  /** Resolves to what went wrong, or null. */
  signIn(): Promise<string | null>;
  error(where: string, message: string): void;
}
/** The card shows at the end of the tab that's open, on the tabs that have a place for it. */
export function placeBugle(tab: string) {
  const home = document.querySelector(`#tab-${tab} [data-bugle]`), box = $("bugle");
  if (home && box.parentElement !== home) home.append(box);
}

export function setupBugle(host: BugleHost) {
  const box = $("bugle"), body = $("bugle-body");
  const set = () => load<Settings>(SETTINGS, {}), last = () => load<Last | null>(LAST, null);
  let status = "", busy = false, editing = false;
  /** The message being changed, until Save or Cancel. What goes out is always the saved one. */
  let draft: string | null = null;
  const say = (t: string) => { status = t; const s = document.getElementById("bugle-status"); if (s) s.textContent = t; };
  const channel = (): BugleChannel => (set().send === "vessel" ? "vessel" : "crew");
  const line = (l: Last) => bugleLine(channel(), bugleText(set().text ?? BUGLE_TEXT, l.headline), l.code);

  async function api<T>(path: string, json: unknown): Promise<{ status: number; data: T & { error?: string } }> {
    const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/bugle${path}`, method: "POST", token: getToken() ?? "", json: JSON.stringify(json), etag: null });
    let data = {};
    try { data = JSON.parse(res.body); } catch { /* not JSON */ }
    return { status: res.status, data: data as T & { error?: string } };
  }
  const button = (label: string, cls: string, act: () => void) => { const b = el("button", { type: "button", className: cls, textContent: label, disabled: busy }); b.addEventListener("click", act); return b; };

  async function choose(send: BugleSend) {
    if (busy) return;
    if (send !== "off" && !getToken()) {
      busy = true; status = "Your browser opens Discord to sign in. Come back here afterwards."; draw();
      const problem = await host.signIn().catch(() => "Couldn't open the browser for sign-in. Try again.");
      busy = false; status = problem ?? "";
      if (problem) return draw();
    }
    save(SETTINGS, { ...set(), send });
    draw();
  }

  function draw() {
    const s = set(), l = last();
    if (!s.send) { // the first time: nothing goes online before a yes
      body.replaceChildren(talk("cheer", "I've started a newspaper! It's mostly true."),
        el("p", { textContent: "When you divide the booty, Barnacle can write a funny web page about the trip and post its link in crew chat." }),
        el("p", { className: "hint keep", textContent: "Anyone with the link can read it: pirates' names, your ship, the battles, the greedies and the PoE. Never chat, and never who was planked. It's gone after 30 days." }),
        el("p", { className: "btn-row" }, button(busy ? "Waiting for Discord…" : "Yes, in crew chat", "primary small-btn", () => void choose("crew")), button("I'll copy the link myself", "secondary small-btn", () => void choose("copy")), button("No, thanks", "link", () => void choose("off"))),
        el("p", { id: "bugle-status", className: "quiet small", role: "status", textContent: status }));
      return;
    }
    const pick = el("select", { id: "bugle-send", disabled: busy }, ...([["crew", "In crew chat"], ["vessel", "In vessel chat"], ["copy", "I'll copy it myself"], ["off", "Don't write one"]] as const).map(([value, textContent]) => el("option", { value, textContent, selected: value === s.send })));
    pick.addEventListener("change", () => void choose(pick.value as BugleSend));
    const parts: Node[] = [el("label", { className: "bugle-send" }, "After you divide the booty", pick)];
    if (l && s.send !== "off") parts.push(el("div", { className: "bugle-last" }, el("b", { textContent: l.headline }), el("span", { className: "btn-row" },
      button("Open", "secondary small-btn", () => void openUrl(BUGLE_PAGE + l.code)), button("Copy the message", "secondary small-btn", () => void copy(l)), button("Delete it", "link", () => void remove(l)))));
    if (s.send !== "off") parts.push(message(s));
    parts.push(el("p", { id: "bugle-status", className: "quiet small", role: "status", textContent: status }));
    if (s.send !== "off") parts.push(el("p", { className: "hint", textContent: "It goes out instead of the thank-you. If the page can't be made, the thank-you still goes out." }));
    body.replaceChildren(...parts);
  }

  /** Your own words, kept with Save. The link isn't part of them: it's always added at the end. */
  function message(s: Settings) {
    const text = el("textarea", { id: "bugle-text", rows: 3, maxLength: BUGLE_MAX, value: draft ?? s.text ?? BUGLE_TEXT, spellcheck: true }), preview = el("p", { id: "bugle-preview", className: "bugle-preview" }), note = el("p", { id: "bugle-note", className: "hint keep warn" }), title = el("summary");
    const saved = s.text ?? BUGLE_TEXT, changed = () => (text.value.trim() || BUGLE_TEXT) !== saved.trim();
    const show = () => {
      const raw = text.value, plain = plainText(raw.replaceAll("{headline}", "HEADLINE")), l = last(), all = plainText(raw.replaceAll("{headline}", l?.headline ?? SAMPLE));
      preview.textContent = bugleLine(channel(), bugleText(raw, l?.headline ?? SAMPLE), l?.code ?? "abc234");
      note.textContent = /\/|\.(?=[A-Za-z0-9])/.test(raw) ? "Other links and commands can't be in the message. The Bugle's link is added at the end." : plain !== raw.replaceAll("{headline}", "HEADLINE").replace(/\s+/g, " ").trim() ? "The game's chat only takes plain letters, so some signs are left out." : all.length > BUGLE_MAX ? "Too long for one chat line, so the end is cut off." : "";
      note.hidden = !note.textContent;
      title.textContent = changed() ? "Change the message (not saved yet)" : "Change the message";
    };
    const typing = () => { draft = changed() ? text.value : null; say(""); show(); };
    text.addEventListener("input", typing);
    const close = (t: string) => { draft = null; editing = false; status = t; draw(); $("bugle-message").querySelector("summary")!.focus({ preventScroll: true }); };
    const keep = () => {
      const t = text.value.trim(), was = changed(), now = set();
      if (t && t !== BUGLE_TEXT) now.text = t; else delete now.text;
      save(SETTINGS, now);
      close(was ? "Saved. That's the message from now on." : "");
    };
    const d = el("details", { id: "bugle-message", open: editing }, title,
      el("label", {}, "Your message", text), el("p", { className: "hint keep", textContent: "{headline} becomes the headline of that day's issue. The link always comes at the end." }),
      note, el("p", { className: "small", textContent: "In the game's chat:" }), preview,
      el("div", { className: "btn-row" }, button("Save", "primary small-btn", keep), button("Cancel", "secondary small-btn", () => close("")), button("Back to Barney's words", "link", () => { text.value = BUGLE_TEXT; typing(); })));
    d.addEventListener("toggle", () => { editing = d.open; });
    show();
    return d;
  }

  async function copy(l: Last) {
    try { await navigator.clipboard.writeText(line(l)); say("Copied. Paste it in the game's chat."); } catch { say("Couldn't copy."); }
  }
  async function remove(l: Last) {
    if (busy) return;
    busy = true; draw();
    try {
      const r = await api("/delete", { code: l.code });
      if (r.status === 200) { localStorage.removeItem(LAST); status = "That issue is gone from the web."; } else status = r.data.error ?? "Couldn't delete it. Try again.";
    } catch (e) { host.error("bugle", String(e)); status = "No connection. Try again."; }
    busy = false; draw();
  }

  /** Sends the facts. Null: no issue, with the reason shown. */
  async function print(i: Issue): Promise<Last | null> {
    try {
      const r = await api<{ code?: string; headline?: string }>("", i);
      if (r.status === 200 && r.data.code && r.data.headline) {
        const had = last(), now: Last = { run: i.run, code: r.data.code, headline: r.data.headline, at: had?.run === i.run ? had.at : Date.now(), ...(had?.run === i.run && had.posted ? { posted: true as const } : {}) };
        save(LAST, now);
        return now;
      }
      status = r.status === 401 ? "No Bugle this time: sign in with Discord again." : `No Bugle this time: ${r.data.error ?? `the server answered ${r.status}.`}`;
    } catch (e) { host.error("bugle", String(e)); status = "No Bugle this time: no connection."; }
    draw();
    return null;
  }

  draw();
  return {
    /** From "New in 1.8" and Settings. */
    show() { box.scrollIntoView({ block: "center" }); box.querySelector<HTMLElement>("button, select")?.focus({ preventScroll: true }); },
    /**
     * You're dividing the booty: the line goes out now, while everybody is still aboard (one in three has left a few seconds
     * after the division). Resolves to whether the Bugle's line took the place of the thank-you. Null: it's off.
     */
    dividing(): Promise<boolean> | null {
      const { send } = set();
      if (!send || send === "off") return null;
      return (async () => {
        const i = await host.issue();
        if (!i) return false;
        const had = last();
        if (had?.run === i.run && had.posted) return true; // divided a second time: said once
        say("Barney is writing the Bugle…");
        const l = await print(i);
        if (!l) return false;
        status = send === "copy" ? "Today's Bugle is out. Copy the message and paste it in the game's chat." : "";
        draw();
        if (send === "copy") { host.ready(() => void copy(l)); return false; }
        const posted = await host.post(send, bugleText(set().text ?? BUGLE_TEXT, l.headline), l.code, say);
        if (posted) save(LAST, { ...last()!, posted: true });
        return posted;
      })().catch((e) => { host.error("bugle", String(e)); say("No Bugle this time."); return false; });
    },
    /** The booty was counted: an Atlantis issue that's out gets the numbers. */
    async counted() {
      const l = last(), i = l && Date.now() - l.at < FRESH_MS ? await host.issue() : null;
      if (i && l && i.run === l.run && i.facts.kind === "atlantis") await print(i);
    },
  };
}
