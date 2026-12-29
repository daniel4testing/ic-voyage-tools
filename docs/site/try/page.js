// barnacle.here/try: puts Barnacle Lite in the page, or in a small window that stays above the game (Chrome and Edge).
// It never touches the chat log: that's between the app in the frame and the browser.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id), APP = "/try/app/";
  let over = null; // the window above the game
  const app = (doc, address) => {
    const f = doc.createElement("iframe");
    f.src = address;
    f.title = "Barnacle";
    f.allow = "clipboard-write; clipboard-read; autoplay";
    return f;
  };
  function here() {
    $("floating").hidden = true;
    $("frame").hidden = false;
    $("frame").replaceChildren(app(document, APP));
  }
  // The app in the frame asks for this when its button is clicked
  window.barnacleCanFloat = "documentPictureInPicture" in window;
  window.barnacleFloat = async () => {
    try { over = await window.documentPictureInPicture.requestWindow({ width: 380, height: 680 }); }
    catch { return false; }
    $("frame").replaceChildren(); // one at a time: it writes down where it was, and the other goes on from there
    $("frame").hidden = true;
    $("floating").hidden = false;
    const doc = over.document, frame = app(doc, location.origin + APP + "?float");
    doc.title = "Barnacle";
    doc.documentElement.style.height = "100%";
    doc.body.style.cssText = "margin:0;height:100%;background:#142f3d;overflow:hidden";
    frame.style.cssText = "display:block;width:100%;height:100%;border:0";
    doc.body.append(frame);
    over.addEventListener("pagehide", () => { over = null; here(); }, { once: true });
    return true;
  };
  $("back").addEventListener("click", () => over?.close());
  here();
})();
