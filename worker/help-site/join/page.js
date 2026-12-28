// The page an invite to a shared shoppe opens (2.0). The code and what the shoppe is called are after the # in the link, which
// a browser doesn't send to any server. This only shows them; the page isn't allowed to connect to anything.
// One invite is CODE~name~type~island, and there can be several, with commas (inviteLink in app/src/biz-share.ts).
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const words = (t) => { try { return decodeURIComponent(t || "").replace(/_/g, " ").trim().slice(0, 80); } catch { return ""; } };
  function invites() {
    const hash = location.hash.slice(1);
    if (!/^[\w~%,-]{1,4000}$/.test(hash)) return [];
    return hash.split(",").map((one) => {
      const [c, name, what, island] = one.split("~"), code = c.toUpperCase().replace(/-/g, "");
      return /^[2-9A-HJ-NP-Z]{20}$/.test(code) ? { code: code.match(/.{4}/g).join("-"), name: words(name), what: words(what), island: words(island) } : null;
    }).filter(Boolean);
  }
  function show() {
    const list = invites(), ok = list.length > 0, many = list.length > 1;
    $("has").hidden = !ok;
    $("none").hidden = ok;
    if (!ok) { $("face").src = "/img/pirate/sad.svg"; $("words").textContent = "Half an invite. I've had worse. Not many."; return; }
    $("has-title").textContent = many ? `You're invited to ${list.length} shoppes` : list[0].name ? "You're invited to" : "Your invite";
    $("shoppes").hidden = !many && !list[0].name;
    $("shoppes").replaceChildren(...list.map((i) => {
      const li = document.createElement("li"), b = document.createElement("b"), small = document.createElement("span");
      b.textContent = i.name || "A shoppe"; small.textContent = [i.what, i.island].filter(Boolean).join(" \u00b7 ");
      li.append(b, small);
      return li;
    }));
    $("open").href = `barnacle://join${location.hash}`;
    $("code").textContent = many ? "" : list[0].code;
    $("code").hidden = many;
  }
  $("copy").addEventListener("click", async () => {
    const text = $("code").textContent || location.href;
    try { await navigator.clipboard.writeText(text); $("said").textContent = "Copied. Paste it in Barnacle, under Join a shoppe."; }
    catch { $("code").textContent = text; $("code").hidden = false; getSelection().selectAllChildren($("code")); $("said").textContent = "Press Ctrl+C to copy it."; }
  });
  addEventListener("hashchange", show);
  show();
})();
