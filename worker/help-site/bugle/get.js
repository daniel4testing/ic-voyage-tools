// barnacle.here/bugle/get: a notification on this phone or computer for each new paper. No sign-in and no tracking: the server
// only gets the address this browser gives out for notifications, and forgets it on "Stop".
(() => {
  "use strict";
  const box = document.getElementById("phone");
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
  const p = (text, className = "") => el("p", { textContent: text, className });
  const show = (...n) => box.replaceChildren(...n);
  const post = async (body) => {
    try { const r = await fetch("/bugle/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return { ok: r.ok, ...(await r.json()) }; }
    catch { return { ok: false, error: "There's no connection. Try again in a moment." }; }
  };
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const works = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const names = { "": "Every ocean's papers", Cerulean: "Only Cerulean", Emerald: "Only Emerald", Meridian: "Only Meridian", Obsidian: "Only Obsidian" };
  const asked = new URLSearchParams(location.search).get("ocean") || "";
  const first = Object.keys(names).find((o) => o && o.toLowerCase() === asked.toLowerCase()) || "";

  const pick = (now) => {
    const s = el("select", { id: "ocean" });
    for (const [v, t] of Object.entries(names)) s.append(el("option", { value: v, textContent: t, selected: v === now }));
    return s;
  };
  const wrong = () => { const w = p("", "wrong"); w.setAttribute("role", "alert"); return w; };

  function off() {
    const s = pick(first), bad = wrong(), go = el("button", { className: "btn", textContent: "Knock when there's a new paper" });
    go.addEventListener("click", async () => {
      bad.textContent = "";
      go.disabled = true;
      try {
        // Asked for right after the tap: browsers want that
        const said = await Notification.requestPermission();
        if (said === "denied") return refused();
        if (said !== "granted") throw new Error("Notifications have to be allowed for this to work.");
        const key = await post({ what: "key" });
        if (!key.key) throw new Error(key.error || "Try again later.");
        const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
        if (old) await old.unsubscribe(); // one from before may belong to another key
        const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key.key) })).toJSON();
        const r = await post({ what: "start", endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, ocean: s.value });
        if (!r.ok) throw new Error(r.error);
        on(sub.endpoint, r.ocean);
      } catch (err) { bad.textContent = (err && err.message) || "That didn't work. Try again."; go.disabled = false; }
    });
    show(p("No sign-in. Barney knocks on this phone or computer when a new paper is out."), el("label", { htmlFor: "ocean", textContent: "Which papers?" }), s, bad, go);
  }
  function on(endpoint, ocean) {
    const s = pick(ocean), bad = wrong(), stop = el("button", { className: "btn", textContent: "Stop knocking" });
    s.addEventListener("change", async () => { const r = await post({ what: "start", endpoint, ocean: s.value }); bad.textContent = r.ok ? "" : r.error; });
    stop.addEventListener("click", async () => {
      stop.disabled = true;
      const r = await post({ what: "stop", endpoint });
      if (!r.ok) { bad.textContent = r.error; stop.disabled = false; return; }
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      off();
    });
    show(p("It's on. I'll knock when there's a new paper. Gently. I'm a barnacle."), el("label", { htmlFor: "ocean", textContent: "Which papers?" }), s, bad, stop);
  }
  const refused = () => show(p(`Notifications are switched off for the Bugle. ${apple ? "Open Settings on your phone, then Notifications, then Bugle, and allow them." : "Allow them for barnacle.here in your browser's site settings, then open this page again."}`));

  async function start() {
    if (apple && !installed) return show(p("On an iPhone or iPad, the Bugle has to move in first (iOS 16.4 or newer):"), el("ol", {}, el("li", { textContent: "Open this page in Safari." }), el("li", { textContent: "Tap the Share button, then Add to Home Screen." }), el("li", { textContent: "Open Bugle from your Home Screen." })));
    if (!works) return show(p("This browser can't show notifications from a page. On Android, open barnacle.here/bugle/get in Chrome or Firefox."));
    await navigator.serviceWorker.register("/bugle/sw.js", { scope: "/bugle/" });
    if (Notification.permission === "denied") return refused();
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    const r = sub ? await post({ what: "look", endpoint: sub.endpoint }) : { on: false };
    if (r.on) on(sub.endpoint, r.ocean); else off();
  }
  start().catch(() => show(p("This isn't working in this browser. The other ways do.")));
})();
