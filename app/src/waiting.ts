// Barney's waiting game (2.0): for the hour before Atlantis. It isn't in any list: now and then, when nothing is going on, Barney sails
// along the bottom of the window with a sign, and a click on him opens it. Once it's been found, Settings has a button for it too.
// The game itself is docs/site/wait/game.js, the same one as on barnacle.here/wait, and loads only when it's opened.
import type { WaitGame } from "../../docs/site/wait/game.js";
import { barneyMayMove } from "./barney-react";
import { $, el, load, save } from "./util";

const MIN = 60_000;
/** The first time, soon after Barnacle opens; then about twice an hour until somebody clicks him, and seldom after that. */
export const FIRST_MS = 4 * MIN, UNTIL_FOUND_MS = 25 * MIN, FOUND_MS = 90 * MIN;
/** How long he takes to cross the window */
const CROSSING_MS = 32_000;
const SEEN = "ivt_wait_boat_at", FOUND = "ivt_wait_found", OFF = "ivt_wait_boat";

/** Whether he's due, once it's quiet. `opened`: when Barnacle was, `last`: when he last sailed by (0: never). */
export const boatDue = (now: number, opened: number, last: number, found: boolean) =>
  now - opened >= FIRST_MS && now - Math.min(last, now) >= (found ? FOUND_MS : UNTIL_FOUND_MS);

interface Host {
  /** Nothing going on: no battle, puzzle, hunt or warning, and no window of ours in the way */
  quiet(): boolean;
  /** Somebody is at the PC */
  here(): Promise<boolean>;
  sound(): boolean;
}

export function startWaiting(host: Host) {
  const over = $("wait"), boat = $<HTMLButtonElement>("wait-boat"), onBox = $<HTMLInputElement>("wait-boat-on"), playButton = $<HTMLButtonElement>("wait-play");
  const opened = Date.now();
  let game: WaitGame | null = null, loading: Promise<void> | null = null, gone: ReturnType<typeof setTimeout> | undefined;
  const isFound = () => localStorage.getItem(FOUND) === "1", isOn = () => localStorage.getItem(OFF) !== "off";
  /** Everything behind the game, so the keyboard stays in it */
  const behind = () => [...document.body.children].filter((e): e is HTMLElement => e instanceof HTMLElement && e !== over && !e.matches("header, script"));

  // The boat: the header's own Barney, never redrawn, in the boat from the game
  const barney = document.querySelector("header.bar svg.barney")!.cloneNode(true) as SVGElement;
  const ship = el("span", { className: "wb-ship" });
  ship.innerHTML = '<svg class="wb-hull" viewBox="-126 -180 264 224" aria-hidden="true"><path d="M-78 -40V-170" stroke="#2a2208" stroke-width="13" stroke-linecap="round"/><path d="M-78 -40V-170" stroke="#c98a4b" stroke-width="6" stroke-linecap="round"/><path d="M-74 -170L-22 -152L-74 -132Z" fill="#ffd23f" stroke="#2a2208" stroke-width="7" stroke-linejoin="round"/><path d="M-120 -44Q-20 -30 92 -46L132 -66Q122 8 72 38H-74Q-112 10 -120 -44Z" fill="#e4513a" stroke="#2a2208" stroke-width="8" stroke-linejoin="round"/><path d="M-114 -36Q-20 -20 94 -37L124 -52" fill="none" stroke="#ffe9b8" stroke-width="11"/><g fill="#ffe9b8" stroke="#2a2208" stroke-width="5"><circle cx="-62" cy="4" r="9"/><circle cx="-14" cy="7" r="9"/><circle cx="34" cy="4" r="9"/></g></svg>';
  ship.prepend(barney);
  boat.append(el("span", { className: "wb-sign", textContent: "Click for a surprise" }), ship);

  function hideBoat() { clearTimeout(gone); boat.hidden = true; }
  /** Not from under the mouse: he stands still for that */
  const leaveBoat = () => { if (boat.matches(":hover")) gone = setTimeout(leaveBoat, CROSSING_MS / 2); else hideBoat(); };
  function sail() {
    const music = $("music");
    boat.style.bottom = `${music.hidden ? 0 : music.offsetHeight}px`; // he sails on top of the music bar
    boat.classList.toggle("still", !barneyMayMove());
    boat.hidden = false;
    clearTimeout(gone);
    gone = setTimeout(leaveBoat, CROSSING_MS);
    save(SEEN, Date.now());
  }
  async function look() {
    if (!boat.hidden) { if (!host.quiet()) hideBoat(); return; }
    if (!isOn() || !over.hidden || document.hidden || !host.quiet() || !boatDue(Date.now(), opened, load<number>(SEEN, 0), isFound())) return;
    if (await host.here() && host.quiet() && over.hidden) sail();
  }

  async function open() {
    hideBoat();
    localStorage.setItem(FOUND, "1");
    drawSettings();
    if (!over.hidden) return;
    over.hidden = false;
    for (const e of behind()) e.inert = true;
    loading ??= build();
    await loading.catch(() => { loading = null; close(); });
    if (over.hidden) return;
    game?.wakeUp();
    over.querySelector<HTMLElement>(".wg-stage")?.focus();
  }
  async function build() {
    const { waitGame } = await import("./waiting-game");
    const sound = el("button", { type: "button", className: "wait-sound" }), leave = el("button", { type: "button", className: "wait-leave", textContent: "Back to Barnacle" });
    const root = el("div", {}, el("div", { className: "wait-foot" }, leave, sound));
    over.replaceChildren(root);
    const made = waitGame(root, { silent: () => !host.sound() });
    const show = () => { sound.hidden = !host.sound(); sound.textContent = made.loud ? "Sound on" : "Sound off"; sound.ariaPressed = String(made.loud); };
    sound.addEventListener("click", () => { made.loud = !made.loud; show(); sound.blur(); });
    leave.addEventListener("click", close);
    show();
    game = made;
  }
  /** Back to Barnacle. The game waits where it was, until Barnacle closes. */
  function close() {
    game?.sleep();
    over.hidden = true;
    for (const e of behind()) e.inert = false;
  }
  // Escape pauses, and once more leaves. Before the game's own keys, which would go on with it.
  document.addEventListener("keydown", (e) => {
    if (over.hidden || e.key !== "Escape" || game?.playing) return;
    e.stopPropagation();
    close();
  }, true);

  function drawSettings() { onBox.checked = isOn(); playButton.hidden = !isFound(); }
  drawSettings();
  onBox.addEventListener("change", () => { localStorage.setItem(OFF, onBox.checked ? "on" : "off"); if (!onBox.checked) hideBoat(); });
  boat.addEventListener("click", () => void open());
  playButton.addEventListener("click", () => void open());
  setInterval(() => void look(), 5000);

  return {
    /** Something in the real game: the waiting game stops and says what. `quiet`: a warning has already sounded. */
    needsYou(title: string, text: string, quiet = false) {
      hideBoat();
      if (!over.hidden) game?.pause(title, text, true, quiet);
    },
  };
}
