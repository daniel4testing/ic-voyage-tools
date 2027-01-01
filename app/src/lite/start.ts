// Where Barnacle Lite starts (instead of main.ts): its stand-in for the native side first, then the app itself.
import "./clock";
import "./native";
import "./lite.css";
import { BARNEY_SLEEPY } from "../barney-faces";
import { el } from "../util";

const NAME = "barnacle-lite";

/** Two pages counting the same pillage would both write it down: the newest one carries on, and the other says so. */
function elsewhere() {
  const again = el("button", { className: "primary", textContent: "Use it here instead" });
  again.addEventListener("click", () => location.replace(location.pathname + (location.hash || "")));
  const face = el("div", { className: "lite-asleep" });
  face.innerHTML = BARNEY_SLEEPY; // our own fixed drawing
  document.body.replaceChildren(el("main", { className: "lite-elsewhere" }, face, el("h1", { textContent: "Barnacle is open in another window" }),
    el("p", { textContent: "Barney can only count one ship at a time, so this one is having a nap." }), again));
}

if (location.search === "?elsewhere") elsewhere();
else {
  void navigator.locks?.request(NAME, { steal: true }, () => new Promise(() => {})).catch(() => location.replace(`${location.pathname}?elsewhere`));
  // Its steps are the Windows app's: lite.ts has its own
  localStorage.setItem("ivt_checklist_hidden", "1");
  void import("../main");
}
