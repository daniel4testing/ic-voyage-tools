// Barnacle on a phone or tablet, live (1.9): shows what Barnacle on the PC has, and sends taps back to it. Everything between
// the two is locked, and only this device and the PC have the key. No sign-in, no tracking. app/src/live-lock.ts is the other
// side: change both together.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id), KEPT = "barnacle_live", enc = new TextEncoder();
  const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
  const p = (text, className = "") => el("p", { textContent: text, className });
  const card = (title, ...body) => el("section", {}, el("h2", { textContent: title }), ...body);
  const button = (text, go, className = "") => { const b = el("button", { type: "button", textContent: text, className }); b.addEventListener("click", go); return b; };
  const talk = (face, words) => el("div", { className: "talk" }, el("img", { src: `/img/pirate/${face}.svg`, alt: "" }), p(words));
  const poe = (n) => n.toLocaleString("en-US"), many = (n, one, more) => `${poe(n)} ${n === 1 ? one : more}`;

  // ---------- The lock ----------

  const to64 = (b) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")), from64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(""), random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const digest = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
  const aes = (key, use) => crypto.subtle.importKey("raw", from64(key), "AES-GCM", false, [use]);
  async function lock(key, what, value) {
    const iv = random(12), locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(what) }, await aes(key, "encrypt"), enc.encode(JSON.stringify(value))));
    const all = new Uint8Array(12 + locked.length); all.set(iv); all.set(locked, 12);
    return to64(all);
  }
  async function unlock(key, what, text) {
    const all = from64(text);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12), additionalData: enc.encode(what) }, await aes(key, "decrypt"), all.subarray(12))));
  }
  const codeIn = (text) => { const c = text.slice(text.lastIndexOf("#") + 1).toUpperCase().replace(/[^A-Z0-9]/g, ""); return /^[2-9A-HJ-NP-Z]{20}$/.test(c) ? c.match(/.{4}/g).join("-") : null; };

  // ---------- The way to the PC ----------

  /** Stays connected by itself. `heard` gets what the PC locked for this device; `pc` whether the PC is there. */
  function line(room, id, heard, pc) {
    let ws = null, over = false, wait = 1000, timer = 0, last = 0, queue = Promise.resolve();
    const go = () => {
      clearTimeout(timer);
      if (over || document.hidden || (ws && ws.readyState < 2)) return;
      const mine = ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}/live/ws?room=${room}&id=${id}`);
      last = Date.now();
      mine.onmessage = (e) => {
        last = Date.now(); wait = 1000;
        if (e.data === "pong" || mine !== ws) return;
        let said; try { said = JSON.parse(e.data); } catch { return; }
        if (typeof said.pc === "boolean") pc(said.pc);
        if (typeof said.m === "string") queue = queue.then(() => heard(said.m)).catch(() => {}); // in the order they came
      };
      mine.onclose = (e) => {
        if (mine !== ws) return;
        ws = null; pc(null);
        if (e.code === 4001) { over = true; return other(); }
        if (!over) { timer = setTimeout(go, wait); wait = Math.min(wait * 2, 20_000); }
      };
    };
    const beat = setInterval(() => {
      if (!ws || ws.readyState !== 1) return;
      if (Date.now() - last > 45_000) { const old = ws; ws = null; old.close(); pc(null); return go(); }
      ws.send("ping");
    }, 15_000);
    const back = () => { if (!document.hidden) { wait = 1000; go(); } };
    document.addEventListener("visibilitychange", back);
    addEventListener("online", back);
    go();
    return {
      send: (m) => { if (!ws || ws.readyState !== 1) return false; ws.send(m); return true; },
      stop: () => { over = true; clearInterval(beat); clearTimeout(timer); document.removeEventListener("visibilitychange", back); removeEventListener("online", back); if (ws) ws.close(); },
    };
  }

  // ---------- Linking ----------

  const what = /iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "iPad" : /iPhone/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? (/Mobile/.test(navigator.userAgent) ? "Android phone" : "Android tablet") : "Computer";
  const read = () => { try { const k = JSON.parse(localStorage.getItem(KEPT)); return k && k.room && k.id && k.key ? k : null; } catch { return null; } };
  const show = (...n) => { $("tabs").hidden = true; $("state").hidden = true; $("who").textContent = ""; $("page").replaceChildren(...n, foot()); };
  const foot = () => el("footer", {}, el("a", { href: "/second-screen", textContent: "Help" }), el("a", { href: "/privacy", textContent: "Privacy" }), el("a", { href: "https://buymeacoffee.com/barnacledev", textContent: "Buy Barney a coffee" }));
  let now = null; // the line in use

  function start(problem = "") {
    if (now) now.stop();
    now = null; view = null;
    const code = el("input", { id: "code", className: "code", autocomplete: "off", autocapitalize: "characters", spellcheck: false, placeholder: "XXXX-XXXX-XXXX-XXXX-XXXX" });
    const wrong = p(problem, "bad"), go = el("button", { type: "submit", textContent: "Link this device" }), form = el("form", {}, el("label", { htmlFor: "code", textContent: "Or type the code from under it" }), code, wrong, go);
    wrong.setAttribute("role", "alert");
    form.addEventListener("submit", (e) => { e.preventDefault(); const c = codeIn(code.value); if (c) void link(c); else wrong.textContent = "That isn't the whole code. It has 20 letters and numbers."; });
    show(talk("calm", "I live on your PC. But I can be in two places. I'm very flat."),
      card("Your pillage, on this screen", el("ol", {}, el("li", { textContent: "1. On your PC, open Barnacle, then Settings, Phone or tablet." }), el("li", { textContent: "2. Click Link a phone or tablet." }), el("li", { textContent: "3. Point this device's camera at the code." })), form),
      p("Barnacle is a free Windows app for Puzzle Pirates. It has to be open on your PC.", "small"));
  }
  async function link(code) {
    show(talk("compass", "Looking for your PC…"));
    const room = hex((await digest(`barnacle live room ${code}`)).subarray(0, 16)), key = to64(await digest(`barnacle live key ${code}`)), id = hex(random(8));
    let done = false;
    const hello = () => void lock(key, `${id}>pc`, { hello: what }).then((m) => way.send(m));
    const fail = () => { if (done) return; done = true; way.stop(); start("That code doesn't work any more, or Barnacle isn't open on your PC. Get a new code there."); };
    const late = setTimeout(fail, 15_000);
    const way = line(room, id, async (m) => {
      const got = await unlock(key, `pc>${id}`, m);
      if (done || !got.room) return;
      done = true; clearTimeout(late); way.stop();
      try { localStorage.setItem(KEPT, JSON.stringify({ room: got.room, id: got.id, key: got.key })); } catch { /* private browsing: linked until it's closed */ }
      live(got);
      toast("Linked! Now put your feet up. Not on the screen.");
    }, (pc) => { if (pc) hello(); });
  }

  // ---------- Live ----------

  let view = null, pcHere = null, session = "", ahead = 0, gotAt = 0, keys = null, part = "pillage", busy = new Map(), words = "", seenWarnings = new Set(), drawn = "";
  function live(k) {
    keys = k; view = null; pcHere = null; drawn = "";
    if (now) now.stop();
    now = line(k.room, k.id, async (m) => {
      const got = await unlock(k.key, `pc>${k.id}`, m);
      if (got.gone) { localStorage.removeItem(KEPT); return start("This device was unlinked in Barnacle."); }
      if (got.k) return answer(got);
      if (!got.view) return;
      session = got.s; ahead = got.now - Date.now(); gotAt = Date.now(); view = got.view; pcHere = true;
      draw();
    }, isPcHere);
    draw();
    awake();
  }
  const quiet = () => !!view && Date.now() - gotAt > 35_000; // it says something every 10 seconds
  function isPcHere(pc) {
    pcHere = pc && !quiet(); // the server can think it's there for a while after its power went
    if (!pc) for (const k of [...busy.keys()]) answer({ k, done: { ok: false, text: "Your PC went away. Check there what was done." } });
    draw();
  }
  function other() { show(talk("sad", "I'm open in another tab on this device."), card("Open somewhere else", p("Only one page at a time can show it."), button("Use this one", () => live(keys)))); }

  /** To the PC. `name`: which button it was, so that it can't be tapped again meanwhile. */
  async function tap(name, tap) {
    if ([...busy.values()].some((b) => b.name === name)) return;
    const k = hex(random(8)), m = await lock(keys.key, `${keys.id}>pc`, { s: session, at: Date.now() + ahead, k, tap });
    if (!now.send(m)) return toast("Not connected to your PC, so nothing was sent.");
    busy.set(k, { name, said: name === "say" ? words : null, timer: setTimeout(() => answer({ k, done: { ok: false, text: "Your PC didn't answer. Check there what was done." } }), 12_000) });
    draw();
  }
  function answer({ k, done }) {
    const b = busy.get(k);
    if (!b) return;
    clearTimeout(b.timer);
    if (!done) return; // it arrived; the rest comes when it's done
    busy.delete(k);
    if (done.text) toast(done.text);
    if (done.ok && b.said === words) words = "";
    drawn = "";
    draw();
  }
  let toasting = 0;
  function toast(text) { const t = $("toast"); t.textContent = text; t.hidden = false; clearTimeout(toasting); toasting = setTimeout(() => { t.hidden = true; }, 5_000); }

  function askPay(rows) {
    const total = rows.reduce((s, r) => s + r.owed, 0), box = $("ask"), who = rows.map((r) => [r.pirate, r.owed]);
    box.replaceChildren(el("h2", { id: "ask-title", textContent: rows.length === 1 ? `Pay ${rows[0].pirate}?` : `Pay ${rows.length} pirates?` }),
      el("ul", {}, ...rows.map((r) => el("li", {}, el("span", { className: "who", textContent: r.pirate }), el("span", { className: "num", textContent: poe(r.owed) })))),
      button(`Pay ${poe(total)} PoE`, () => { box.close(); void tap("pay", { do: "pay", who }); }), button("Not now", () => box.close(), "b2"));
    box.showModal();
  }
  function askPlank(w) {
    const box = $("ask");
    box.replaceChildren(el("h2", { id: "ask-title", textContent: `Plank ${w.pirate}?` }), p(w.reason ? `On your blocklist: ${w.reason}` : "On your blocklist."), button("Plank them", () => { box.close(); void tap(`plank${w.id}`, { do: "plank", id: w.id }); }), button("Not now", () => box.close(), "b2"));
    box.showModal();
  }

  /** Ready to do things: connected, the PC is in use, and it's allowed there. */
  const ready = () => pcHere === true && !!view && !view.away;
  function draw() {
    if (!keys || !now) return;
    const state = $("state"), text = pcHere === null ? "Connecting" : !pcHere ? "PC not here" : !view ? "Connecting" : view.away ? "Watching only" : "Live";
    state.hidden = false; state.textContent = text; state.className = text === "Live" ? "" : "wait";
    // Only when something changed: a redraw would take the finger off a button, or close the keyboard
    const same = JSON.stringify([view, pcHere, part, [...busy.values()].map((b) => b.name)]);
    if (same === drawn) return;
    drawn = same;
    if (!view) {
      $("tabs").hidden = true;
      $("page").replaceChildren(pcHere === false ? talk("sleepy", "Your PC isn't here yet. Open Barnacle on it and I'll wake up.") : talk("compass", "Swimming over to your PC…"), forgetIt(), foot());
      return;
    }
    $("who").textContent = view.pirate;
    const at = document.activeElement, typing = at && at.id === "words" ? [at.selectionStart, at.selectionEnd] : null, scroll = scrollY;
    const parts = { pillage: [...note(), ...pillage()], warnings: warnings(), say: say() };
    const wrap = (id, ...n) => { const d = el("div", {}, ...n); d.hidden = part !== id; return d; };
    const right = el("div", {}, wrap("warnings", ...parts.warnings), wrap("say", ...parts.say));
    const wide = matchMedia("(min-width: 740px)").matches;
    if (wide) for (const d of right.children) d.hidden = false;
    $("page").replaceChildren(el("div", { className: `cols${pcHere ? "" : " stale"}` }, wrap("pillage", ...parts.pillage), right), forgetIt(), foot());
    if (typing) { const w = $("words"); if (w) { w.focus(); w.setSelectionRange(...typing); } }
    scrollTo(0, scroll);
    const fresh = view.warnings.filter((w) => !seenWarnings.has(w.id)).length;
    if (part === "warnings" || wide) for (const w of view.warnings) seenWarnings.add(w.id);
    $("tabs").hidden = false;
    $("tabs").replaceChildren(...[["pillage", "Pillage"], ["warnings", "Warnings"], ["say", "Say"]].map(([id, name]) => {
      const b = button(name, () => { part = id; draw(); scrollTo(0, 0); });
      if (id === part) b.setAttribute("aria-current", "true");
      if (id === "warnings" && fresh && part !== "warnings") b.append(el("span", { className: "badge", textContent: String(fresh) }));
      return b;
    }));
  }
  const forgetIt = () => button("Unlink this device", (e) => {
    if (e.target.dataset.sure) { localStorage.removeItem(KEPT); keys = null; return start(); }
    e.target.dataset.sure = "1"; e.target.textContent = "Tap again to unlink";
  }, "quiet");
  const note = () => !pcHere ? [talk("sleepy", "I lost your PC. This is the last I saw.")] : view.away ? [talk("sleepy", "Nobody's touched the PC for a while. Nudge the mouse and I'll carry on.")] : [];

  const since = () => { const m = view.pillage.since ? Math.max(0, Math.floor((Date.now() + ahead - view.pillage.since) / 60_000)) : null; return m === null || m > 1440 ? "" : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
  function about() { const v = view; return [v.ship, since(), v.aboard ? `${v.aboard} aboard` : ""].filter(Boolean).join(" · "); }
  function pillage() {
    const v = view, g = v.pillage, out = [], can = ready() && v.can.pay;
    if (v.mode === "smh") out.push(talk("kraken", "I'm hunting sea monsters. For now I only show pillages here."));
    const title = g.ended ? "The booty is divided" : g.now ? `Battle ${g.battles.length ? "against " : ""}${g.now}` : "Pillaging", any = g.since || g.battles.length;
    out.push(any ? el("section", {}, el("h2", { textContent: title }), p(`${g.won} won, ${g.lost} lost`, "big"), el("p", { id: "about", className: "small", textContent: about() }),
      ...(g.battles.length ? [el("ul", {}, ...g.battles.slice().reverse().slice(0, 4).map((b) => el("li", {}, el("span", { className: "who", textContent: b.enemy }), el("span", { className: b.kind === "won" ? "good" : b.kind === "lost" || b.kind === "sunk" ? "bad" : "small", textContent: b.result }))))] : []))
      : el("section", {}, el("h2", { textContent: "No pillage yet" }), p("It shows up here by itself when your ship sets out.")));
    const owed = v.rows.filter((r) => r.owed > 0 && r.state !== "offline"), total = owed.reduce((s, r) => s + r.owed, 0), sending = v.paying || [...busy.values()].some((b) => b.name === "pay");
    const rows = v.rows.map((r) => {
      const sub = [many(r.greedies, "greedy", "greedies"), r.live ? `+${r.live} now` : "", r.note].filter(Boolean).join(" · "), b = button("Pay", () => askPay([r]), "b2 in");
      b.setAttribute("aria-label", `Pay ${r.pirate}`);
      b.disabled = !can || sending;
      const end = r.state === "sending" ? [el("span", { className: "small", textContent: "Paying…" })] : r.state === "paid" ? [el("span", { className: "good", textContent: "Paid" })] : r.owed > 0 ? [el("span", { className: "num", textContent: poe(r.owed) }), ...(v.can.pay && r.state !== "offline" ? [b] : [])] : [];
      return el("li", {}, el("span", { className: "who" }, el("b", { textContent: r.pirate }), el("small", { textContent: sub, className: r.state === "failed" || r.state === "offline" ? "bad" : "" })), ...end);
    });
    const all = sending ? button("Stop paying", () => void tap("stop", { do: "stop" }), "b2") : button(`Pay ${many(owed.length, "pirate", "pirates")} (${poe(total)} PoE)`, () => askPay(owed));
    all.disabled = sending ? !pcHere : !can;
    out.push(card("Greedies", ...(rows.length ? [el("ul", {}, ...rows)] : [p("None yet. They count live during the swordfight.", "small")]),
      ...(v.can.pay && (owed.length || sending) ? [all] : owed.length ? [p(`${poe(total)} PoE owed. To pay from here, tick Taps can pay greedies in Barnacle on your PC.`, "small")] : [])));
    if (v.can.say) out.push(el("div", { className: "pair" }, act("Post greedies", "greedies", { do: "greedies" }), act("Post damage", "score", { do: "score" })));
    return out;
  }
  const typing = () => [...busy.values()].some((b) => !["pay", "stop"].includes(b.name)); // paying takes a while, and the PC does one after another
  const act = (text, name, what) => { const b = button([...busy.values()].some((x) => x.name === name) ? "Sending…" : text, () => void tap(name, what), "b2"); b.disabled = !ready() || !view.can.say || typing(); return b; };
  function warnings() {
    const list = view.warnings;
    if (!list.length) return [card("Warnings", p("Nobody on your blocklist is about.", "small"))];
    return list.map((w) => { const s = card(w.pirate, p(`${w.aboard ? "Came aboard" : "Applied for the job"} at ${w.time}. ${w.reason}`)); s.className = "warned"; if (w.plank) s.append(p(w.plank, "small")); if (w.canPlank && view.can.say) { const b = button("Plank…", () => askPlank(w)); b.disabled = !ready(); s.append(b); } return s; });
  }
  const plain = (s) => s.replace(/[‘’‚`´]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim();
  function say() {
    if (!view.can.say) return [card("Say something", p("To talk in vessel chat from here, tick the box for it in Barnacle on your PC: Settings, Phone or tablet."))];
    const box = el("textarea", { id: "words", rows: 2, maxLength: 120, value: words, placeholder: "Everyone aboard sees it" }), left = p("", "small"), go = button("Say it", () => void tap("say", { do: "say", text: plain(box.value) }));
    box.setAttribute("aria-label", "What to say in vessel chat");
    const check = () => {
      words = box.value;
      const t = plain(words), odd = /[^\x20-\x7e]/.test(t), slash = t.startsWith("/");
      left.textContent = odd ? "The game's chat can't show emoji or some of those letters." : slash ? "It can't start with a slash." : `${t.length} of 120`;
      left.className = odd || slash ? "bad" : "small";
      go.disabled = !ready() || !t || odd || slash || typing();
    };
    box.addEventListener("input", check);
    check();
    if ([...busy.values()].some((b) => b.name === "say")) go.textContent = "Sending…";
    const quick = view.quick.map((q, i) => act(q, `quick${i}`, { do: "say", text: q }));
    return [card("Say to the ship", box, left, go), ...(quick.length ? [card("One tap", el("div", { className: "pair" }, ...quick))] : []),
      ...(view.did.length ? [card("Just now", el("ul", {}, ...view.did.slice().reverse().map((d) => el("li", {}, el("span", { className: `who${d.ok ? "" : " bad"}`, textContent: d.text }), el("span", { className: "small", textContent: new Date(d.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) })))))] : [])];
  }

  // The screen stays on while a pillage is showing
  let lockOn = null;
  async function awake() {
    if (!("wakeLock" in navigator) || document.hidden || !keys || lockOn) return;
    try { lockOn = await navigator.wakeLock.request("screen"); lockOn.addEventListener("release", () => { lockOn = null; }); } catch { /* low battery, or not allowed */ }
  }
  document.addEventListener("visibilitychange", () => void awake());
  document.addEventListener("click", () => void awake());
  matchMedia("(min-width: 740px)").addEventListener("change", () => { drawn = ""; draw(); });
  setInterval(() => {
    const a = $("about");
    if (a && view) a.textContent = about();
    if (pcHere && quiet()) isPcHere(false);
  }, 5_000);

  const first = location.hash.length > 1 ? codeIn(location.hash) : null;
  if (location.hash) history.replaceState(null, "", location.pathname);
  // A code scanned while this page was already open only changes the part after the #
  addEventListener("hashchange", () => { const c = codeIn(location.hash); history.replaceState(null, "", location.pathname); if (c) { if (now) now.stop(); now = null; void link(c); } });
  const k = read();
  if (first) void link(first); else if (k) live(k); else start();
})();
