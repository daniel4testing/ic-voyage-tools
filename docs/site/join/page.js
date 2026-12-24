// The page an invite to a shared shoppe opens (2.0). The code is after the # in the link, which a browser doesn't send to
// any server. This only shows it; the page isn't allowed to connect to anything.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function show() {
    const code = (location.hash.slice(1).toUpperCase().match(/[2-9A-HJ-NP-Z]/g) ?? []).join(""), ok = code.length === 20 && /^[\w-]+$/.test(location.hash.slice(1));
    $("has").hidden = !ok;
    $("none").hidden = ok;
    if (ok) $("code").textContent = code.match(/.{4}/g).join("-");
    else { $("face").src = "/img/pirate/sad.svg"; $("words").textContent = "Half an invite. I've had worse. Not many."; }
  }
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("code").textContent); $("said").textContent = "Copied. Paste it in Barnacle, under Join a shoppe."; }
    catch { getSelection().selectAllChildren($("code")); $("said").textContent = "Press Ctrl+C to copy it."; }
  });
  addEventListener("hashchange", show);
  show();
})();
