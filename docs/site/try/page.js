// barnacle.here/try: puts Barnacle Lite in the page, or in a small window that stays above the game (Chrome and Edge).
// It never touches the chat log: that's between the app in the frame and the browser. It does add to our daily totals
// (worker/src/try-count.ts): a word like "visit", with no name, no ID and no cookie.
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
  // Each thing once for every time the page is opened. Not at all if the browser asks not to be tracked
  const counted = new Set(), quiet = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  window.barnacleCount = (what) => {
    if (quiet || counted.has(what)) return;
    counted.add(what);
    navigator.sendBeacon?.(`/try/count?what=${what}`);
  };
  window.barnacleCount("visit");
  for (const min of [1, 5, 15, 60]) setTimeout(() => window.barnacleCount(`m${min}`), min * 60_000);
  for (const a of document.querySelectorAll(".cta a")) a.addEventListener("click", () => window.barnacleCount("get"));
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
    over.barnacleCount = window.barnacleCount; // for the app, which asks the window it's in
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
