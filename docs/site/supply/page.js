// The list "Send to my phone" makes (app/src/biz-supply-phone.ts). It's after the # in the link, which a browser doesn't send
// to any server. This only shows it, and keeps the ticks on this phone; the page isn't allowed to connect to anything.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id), n = (v) => Math.round(v).toLocaleString("en-US"), KEY = "barnacle-supply";
  const words = (t) => { try { return decodeURIComponent(t || "").replace(/_/g, " ").trim().slice(0, 60); } catch { return ""; } };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const HEAD = { b: "Buy from your ship", t: "Place these bids", m: "Buy prices to match" }, SAID = { b: "each, at most", t: "each, at most", m: "each" };
  let stops = [], at = 0, now = 0, on = new Set(), help = false;
  function read() {
    const hash = location.hash.slice(1), parts = hash.split(","), first = /^1~(\d{7,9})$/.exec(parts[0]);
    if (hash.length > 8000 || !first) return [];
    at = Number(first[1]) * 60000;
    return parts.slice(1).map((p) => { const [island, how, ...todo] = p.split("~"); return { island: words(island), how: words(how), todo: todo.map((t) => { const m = /^([btm])\.(\d{1,7})\.(\d{1,9})\.(\d{1,9})\.(.+)$/.exec(t); return m ? { way: m[1], qty: Number(m[2]), most: Number(m[3]), other: Number(m[4]), item: words(m[5]) } : null; }).filter(Boolean) }; }).filter((s) => s.todo.length);
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ hash: location.hash, on: [...on], now })); } catch { /* no room, or not allowed: it still works until the page closes */ } };
  function draw() {
    const s = stops[now], ok = !!s;
    $("has").hidden = !ok; $("none").hidden = ok;
    if (!ok) { $("face").src = "/img/pirate/sad.svg"; $("words").textContent = "An empty list. I do those very fast."; return; }
    const id = (i) => `${now}.${i}`, cost = (list) => list.reduce((t, x) => t + (x.way === "m" ? 0 : x.qty * x.most), 0), all = cost(s.todo), done = cost(s.todo.filter((_, i) => on.has(id(i)))), when = new Date(at), done1 = s.todo.every((_, i) => on.has(id(i)));
    $("face").src = `/img/pirate/${done1 ? "coin" : "cheer"}.svg`;
    $("words").textContent = done1 ? "All done here! I didn't drop anything. I also didn't hold anything." : "I'd carry the bags. Tick things off, so I feel useful.";
    $("island").textContent = s.island;
    $("which").textContent = `Stop ${now + 1} of ${stops.length} \u00b7 ${s.how} \u00b7 prices from ${when.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
    $("money").hidden = !all;
    $("left").textContent = n(all - done); $("bar").style.width = `${all ? Math.round((100 * done) / all) : 0}%`; $("spent").textContent = `${n(done)} of ${n(all)} PoE spent, at the most`;
    $("lists").replaceChildren(...["b", "t", "m"].map((way) => {
      const box = el("section"), rows = s.todo.map((t, i) => [t, i]).filter(([t]) => t.way === way);
      if (!rows.length) return null;
      box.append(el("h2", "", way === "b" && s.how === "At home" ? "Buy here" : HEAD[way]));
      for (const [t, i] of rows) {
        const b = el("button", "tick"), w = el("span", "w"), p = el("span", "p"), ticked = on.has(id(i));
        b.type = "button"; b.setAttribute("aria-pressed", String(ticked)); b.dataset.i = String(i);
        w.append(el("b", "", `${n(t.qty)} ${t.item.charAt(0).toLowerCase()}${t.item.slice(1)}`)); p.append(el("b", "", t.most ? n(t.most) : "\u2013"), el("small", "", t.most ? SAID[way] : "")); b.append(el("i", "", ticked ? "\u2713" : ""), w, p);
        b.addEventListener("click", () => { if (on.has(id(i))) on.delete(id(i)); else on.add(id(i)); keep(); draw(); document.querySelector(`[data-i="${i}"]`).focus(); });
        box.append(b);
        if (help && !ticked) box.append(el("p", "small dearer", way === "t" ? "Is the high bid above this? Then the dock is the better deal: leave it." : way === "m" ? "Paying this already? Then leave it." : t.other > t.most ? `Up to ${n(t.other)} each still beats buying it at home. Above that, or sold out: leave it.` : "Dearer, or sold out? Leave it, and check prices again in Barnacle."));
      }
      return box;
    }).filter(Boolean));
    $("dear").setAttribute("aria-expanded", String(help)); $("dear").textContent = help ? "Hide the tips" : "Sold out, or dearer?";
    $("back").hidden = now === 0; $("next").hidden = now === stops.length - 1;
    if (now < stops.length - 1) $("next").textContent = `Next: ${stops[now + 1].island}`;
  }
  const move = (by) => () => { now += by; help = false; keep(); draw(); scrollTo(0, 0); };
  $("back").addEventListener("click", move(-1)); $("next").addEventListener("click", move(1));
  $("dear").addEventListener("click", () => { help = !help; draw(); });
  function start() {
    stops = read(); now = 0; on = new Set();
    try { const k = JSON.parse(localStorage.getItem(KEY) || "null"); if (k && k.hash === location.hash) { on = new Set(k.on); now = Math.min(Math.max(0, k.now | 0), Math.max(0, stops.length - 1)); } } catch { /* nothing kept */ }
    draw();
  }
  addEventListener("hashchange", start);
  start();
})();
