// 1.8: "Shoppes, coming soon" in the list of modes, and the small screen it opens: what Barnacle for Business will be, and
// "Remind me", which has the Discord bot send one DM when 2.0 is out (worker/src/remind.ts). Gone from 2.0 on (edition.ts).
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { getToken } from "./auth";
import { room, talk } from "./biz-art";
import { WORKER_URL } from "./config";
import { DISCORD_INVITE } from "./links";
import EARNED from "./soon/earned.png";
import { $, el } from "./util";

const KEY = "ivt_remind_20";
/** `signIn` resolves to what went wrong, or null. */
export function setupSoon(o: { signIn: (join: boolean) => Promise<string | null>; error: (where: string, message: string) => void }) {
  const box = $("soon"), part = $("soon-remind");
  let signedOut = false, busy = false, waiting = false, closed = false, problem = "", join = true;
  const isOn = () => localStorage.getItem(KEY) === "1";
  const setOn = (on: boolean) => { if (on) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); };

  async function ask(method: "GET" | "POST" | "DELETE") {
    const res = await invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: "/api/remind", method, token: getToken() ?? "", json: null, etag: null });
    let data: { on?: boolean; reason?: string; error?: string } = {};
    try { data = JSON.parse(res.body); } catch { /* not JSON */ }
    if (res.status === 401) signedOut = true;
    if (typeof data.on === "boolean") setOn(data.on);
    return { status: res.status, data };
  }
  const button = (label: string, cls: string, act: () => void) => {
    const b = el("button", { type: "button", className: cls, textContent: label, disabled: busy });
    b.addEventListener("click", act);
    return b;
  };
  function draw(focus = false) {
    const say = problem ? [el("p", { className: "state bad", textContent: problem })] : [];
    if (isOn()) {
      part.replaceChildren(talk("cheer", "I tied a string round my shell so I don't forget."),
        el("p", { className: "soon-on" }, el("b", { textContent: "You're on the list." }), " You'll get one Discord DM when 2.0 is out."), ...say,
        el("p", { className: "btn-row" }, button("Don't remind me", "link", () => void run("DELETE"))));
    } else if (closed) {
      part.replaceChildren(el("p", { className: "state bad", textContent: "Discord didn't let the bot send you a DM." }),
        el("p", { textContent: "Join the Barnacle Discord server and allow direct messages from it (right-click the server, Privacy Settings, Direct Messages). Then try again." }), ...say,
        el("p", { className: "btn-row" }, button("Try again", "primary", () => void run("POST")), button("Open the Discord server", "secondary", () => void openUrl(DISCORD_INVITE))));
    } else {
      const out = signedOut || !getToken(), tick = el("input", { type: "checkbox", id: "soon-join", checked: join, disabled: busy });
      tick.addEventListener("change", () => { join = tick.checked; });
      part.replaceChildren(el("p", { textContent: "Want to know when it's here? Barnacle's Discord bot can send you a DM." }), ...say,
        ...(out ? [el("label", { className: "check" }, tick, " Join the Barnacle Discord server, so the bot can send you DMs")] : []),
        el("p", { className: "btn-row" }, button(waiting ? "Waiting for Discord…" : busy ? "One moment…" : "Remind me", "primary", () => void run("POST"))),
        ...(out ? [el("p", { className: "hint", textContent: "Your browser opens Discord to sign in. Come back here afterwards." })] : []));
    }
    if (focus && !box.hidden) part.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    if (focus) part.scrollIntoView({ block: "nearest" });
  }
  async function run(method: "POST" | "DELETE") {
    if (busy) return;
    busy = true; problem = "";
    draw();
    try {
      if (signedOut || !getToken()) {
        waiting = true; draw();
        problem = (await o.signIn(join)) ?? "";
        waiting = false;
        if (problem) return;
        signedOut = false;
        draw();
      }
      const r = await ask(method);
      closed = r.data.reason === "dm_closed";
      if (r.status === 401) problem = "Your Discord sign-in has ended. Press it once more to sign in.";
      else if (r.status !== 200 && !closed) problem = r.data.error && r.data.error !== "banned" ? r.data.error : "That didn't work. Try again in a little while.";
    } catch (err) {
      problem = "Couldn't reach Barnacle's server. Check your internet and try again.";
      o.error("Remind me", String(err));
    } finally { busy = waiting = false; draw(true); }
  }

  const open = () => {
    $("soon-room").replaceChildren(room("Weavery", "card", "coin"));
    problem = ""; closed = false;
    box.hidden = false;
    draw();
    box.querySelector(".modal-box")!.scrollTop = 0;
    $("soon-close").focus({ preventScroll: true });
    // Another PC may have asked already, or taken it back
    if (getToken() && !busy) ask("GET").then(() => { if (!busy) draw(); }, () => { /* offline: what this PC remembers */ });
  };
  const shut = () => { box.hidden = true; $("soon-room").replaceChildren(); $("mode-btn").focus(); };
  $<HTMLImageElement>("soon-pic").src = EARNED;
  $("mode-soon").addEventListener("click", open);
  $("soon-close").addEventListener("click", shut);
  box.addEventListener("pointerdown", (e) => { if (e.target === box) shut(); });
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.stopPropagation(); shut(); }
    if (e.key !== "Tab") return;
    // The keyboard stays inside while it's open
    const all = [...box.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled])")], at = all.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? at <= 0 : at === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  });
}
