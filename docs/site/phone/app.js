// Barnacle on your phone (2.0): links this phone with a code from the app on the PC, and nothing else. No sign-in, no tracking.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
  const p = (text, className = "") => el("p", { textContent: text, className });
  const card = (title, ...body) => el("section", {}, el("h1", { textContent: title }), ...body);
  const barney = (face, words) => { $("face").src = `/img/pirate/${face}.svg`; $("words").textContent = words; };
  const show = (...n) => $("page").replaceChildren(...n);
  const post = async (what, body) => {
    try {
      const res = await fetch(`/phone/api/${what}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      return { ok: res.ok, ...(await res.json()) };
    } catch { return { ok: false, error: "There's no connection. Try again in a moment." }; }
  };
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const works = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

  function homeScreen() {
    barney("calm", "On an iPhone I have to move in first. I travel light.");
    show(card("Put me on your Home Screen", p("iPhones and iPads only let a page send notifications from there."),
      el("ol", {}, el("li", { textContent: "Open this page in Safari." }), el("li", { textContent: "Tap the Share button, then Add to Home Screen." }), el("li", { textContent: "Open Barnacle from your Home Screen. The rest is there." })),
      p("It needs iOS 16.4 or newer.", "small")));
  }
  function cannot() {
    barney("sad", "I knocked, but this browser won't let me in.");
    show(card("Not in this browser", p("It can't show notifications from a page. On Android, open barnacle.here/phone in Chrome or Firefox.")));
  }
  function refused() {
    barney("sad", "You told me to be quiet. I'm being very quiet.");
    show(card("Notifications are switched off", p(apple ? "Open Settings on your phone, then Notifications, then Barnacle, and allow them." : "Allow them for barnacle.here in your browser's site settings."), el("button", { textContent: "Look again", onclick: start })));
  }

  function link() {
    barney("calm", "Psst. What's the code? I only knock for people who know the code.");
    const code = el("input", { id: "code", autocomplete: "one-time-code", autocapitalize: "characters", spellcheck: false, maxLength: 12, placeholder: "XXXX-XXXX" });
    const wrong = p("", "wrong"), go = el("button", { type: "submit", textContent: "Link this phone" });
    wrong.setAttribute("role", "alert");
    const form = el("form", {}, el("label", { htmlFor: "code", textContent: "The code from your PC" }), code, wrong, go);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      wrong.textContent = "";
      if (code.value.replace(/[^a-z0-9]/gi, "").length !== 8) { wrong.textContent = "The code has 8 letters and numbers."; return; }
      go.disabled = true;
      go.textContent = "Linking…";
      try {
        // Asked for right after the tap: browsers want that
        const said = await Notification.requestPermission();
        if (said === "denied") return refused();
        if (said !== "granted") throw new Error("Notifications have to be allowed for this to work.");
        const reg = await navigator.serviceWorker.ready, key = await fetch("/phone/api/key").then((r) => r.json());
        if (!key.key) throw new Error(key.error || "Try again later.");
        // One from before may belong to another key
        const old = await reg.pushManager.getSubscription();
        if (old) await old.unsubscribe();
        const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key.key) })).toJSON();
        const r = await post("link", { code: code.value, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
        if (!r.ok) throw new Error(r.error);
        linked(sub.endpoint, true);
      } catch (err) {
        wrong.textContent = err && err.message ? err.message : "That didn't work. Try again.";
        go.disabled = false;
        go.textContent = "Link this phone";
      }
    });
    show(card("Link this phone", el("ol", {}, el("li", { textContent: "On your PC, open Barnacle for Business and click Phone." }), el("li", { textContent: "Click Link a phone. It shows a code." }), el("li", { textContent: "Type the code here, and allow notifications." })), form),
      el("section", {}, p("Your phone only gets the notifications. Your shoppes stay on your PC.", "small")));
  }

  function linked(endpoint, fresh) {
    barney(fresh ? "cheer" : "coin", fresh ? "We're linked! I'll knock when your shoppes need you." : "All quiet. You'd know if it wasn't. I'm a loud knocker.");
    const said = p("", "small"), test = el("button", { textContent: "Send me a test" }), off = el("button", { className: "quiet", textContent: "Unlink this phone" });
    said.setAttribute("role", "status");
    test.addEventListener("click", async () => { test.disabled = true; const r = await post("test", { endpoint }); said.textContent = r.ok ? "Sent. It should be here in a few seconds." : r.error; test.disabled = false; });
    let sure = false;
    off.addEventListener("click", async () => {
      if (!sure) { sure = true; off.textContent = "Tap again to unlink"; return; }
      const r = await post("off", { endpoint });
      if (!r.ok) { said.textContent = r.error; return; }
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      link();
    });
    show(card("This phone is linked", p("Rent, badges and labor come here, even with your PC off. You choose what's sent, and at what time, in Barnacle on your PC."), test, off, said));
  }

  async function start() {
    if (apple && !installed) return homeScreen();
    if (!works) return cannot();
    if (Notification.permission === "denied") return refused();
    try {
      await navigator.serviceWorker.register("/phone/sw.js", { scope: "/phone" });
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!sub) return link();
      const r = await post("status", { endpoint: sub.endpoint });
      if (r.ok && !r.linked) return link();
      linked(sub.endpoint, false);
    } catch { cannot(); }
  }
  void start();
})();
