// A pretend pillage (1.8): Barney plays a one-minute example, so people see what Barnacle does before they're on a
// ship. The made-up chat lines go through the app's real reader, blocklist check and greedy count, but everything
// happens inside this window: nothing is typed into the game, sent anywhere, or saved, and no real count changes.
import { BARNEY_CHEER, BARNEY_COIN, BARNEY_SAD } from "./barney-faces";
import { parseLine } from "./logparse";
import { AlertMaker, Blocklist, type Alert } from "./matcher";
import { DEFAULT_RULES, PillageTracker, computePayouts, type Pillage } from "./pillage";
import { COPIES } from "./platform";
import { el } from "./util";

const OCEAN = "Emerald";
/** Longer than the game lets a pirate's name be, so none of them can be a real pirate. */
export const TROUBLE = "Pretendpeggotty";
export const CAPTAIN = "Captainpretend";
export const JOBBERS = ["Imaginarybart", "Madeupmargaret"] as const;

export interface Scene { say: string; face: "calm" | "sad" | "cheer" | "coin"; lines: string[]; show: "nothing" | "warning" | "pillage" | "pay" }

export const SCENES: Scene[] = [
  { say: "We're setting sail! The game writes everything to your chat log, and I read along.", face: "calm", show: "nothing",
    lines: ["Going aboard the Soggy Biscuit...", "This vessel is now Pillaging.", `${JOBBERS[0]} has come aboard.`, `${JOBBERS[1]} has come aboard.`] },
  { say: "Hold on! That one's on your blocklist. I warn you with a sound the moment they apply or come aboard.", face: "sad", show: "warning",
    lines: [`${TROUBLE} has come aboard.`] },
  { say: COPIES ? "Off they go. In a real pillage, copy /plank here and paste it in the game." : "Off they go. In a real pillage, Plank does it with one click.", face: "calm", show: "warning",
    lines: [`${CAPTAIN} forced ${TROUBLE} to walk the plank.`] },
  { say: "Battle! When the brawl starts, I count every greedy hit, so you don't have to.", face: "calm", show: "pillage",
    lines: ["You intercepted the Sloop 'Grumpy Herring'!", "Soggy Biscuit has grappled Grumpy Herring. A melee breaks out between the crews!",
      `${JOBBERS[0]} swings a devious blow against Lazy Jack, jarring some treasure loose!`,
      `${JOBBERS[1]} executes a masterful strike against Salty Sue, who drops some treasure in surprise!`,
      `${JOBBERS[0]} performs a powerful attack against Salty Sue, and steals some loot in the process!`] },
  { say: "We won! Each battle goes on the list, with its result and the PoE.", face: "cheer", show: "pillage",
    lines: ["The victors plundered 6,480 pieces of eight from the defeated vessel.", "Ye received 1,215 pieces of eight as your initial cut of the booty!"] },
  { say: COPIES ? "Time to pay the greedies. You choose the rate, and I write each /pay for you to copy. The Windows app even types them."
      : "Time to pay the greedies. You choose the rate, and Barnacle types each /pay for you when you click.", face: "coin", show: "pay",
    lines: ["The booty has been divided!"] },
];
const LINE_MS = 1300;
const READ_MS = 5200; // after a scene's last line, time to read what Barney says

/** The pretend pillage after these scenes: what the window shows. */
export class PracticeRun {
  readonly tracker = new PillageTracker();
  readonly log: string[] = [];
  warning: Alert | null = null;
  planked = false;
  private readonly alerts = new AlertMaker();
  private readonly list = new Blocklist([{ pirate: TROUBLE, ocean: OCEAN, reason: "Left in the middle of a battle", addedBy: "", addedAt: 0, expiresAt: null }]);
  private seconds = 0;

  line(text: string) {
    this.seconds += 7;
    const line = `[20:${String(Math.floor(this.seconds / 60)).padStart(2, "0")}:${String(this.seconds % 60).padStart(2, "0")}] ${text}`;
    this.log.push(line);
    const event = parseLine(line);
    this.tracker.line(event);
    if (event?.kind === "boarded" || event?.kind === "applied") this.warning = this.alerts.check(event, this.list, OCEAN, null) ?? this.warning;
    if (event?.kind === "planked") this.planked = true;
  }
  get pillage(): Pillage { return this.tracker.pillage; }
  get payouts() { return computePayouts(this.pillage, DEFAULT_RULES, null); }
}

const poe = (n: number) => n.toLocaleString("en-US");

export function setupPractice() {
  const face = el("div", { className: "pr-face" });
  const say = el("p", { className: "pr-say" });
  const log = el("ul", { className: "pr-log" });
  const show = el("div", { className: "pr-show" });
  const step = el("p", { className: "guide-step" });
  const button = (textContent: string, className: string, run: () => void) => {
    const b = el("button", { textContent, className, type: "button" });
    b.addEventListener("click", run);
    return b;
  };
  const stop = button(COPIES ? "Skip" : "Stop", "link", () => close());
  const pause = button("Pause", "secondary", () => { paused = !paused; pause.textContent = paused ? "Go on" : "Pause"; if (!paused) next(); else clearTimeout(timer); });
  const ahead = button("Next", "primary", () => { if (over()) close(); else skip(); });
  const again = button("Watch again", "secondary", () => start());
  const title = el("h1", { id: "practice-title", textContent: "A pretend pillage" });
  const box = el("div", { id: "practice", className: "modal", hidden: true },
    el("div", { className: "modal-box guide-box pr-box" }, step, title,
      el("div", { className: "pr-barney" }, face, say),
      el("h2", { className: "sec", textContent: "What the game writes" }), log,
      el("h2", { className: "sec", textContent: "What Barnacle shows" }), show,
      el("p", { className: "hint keep", textContent: COPIES ? "Only an example, with made-up pirates." : "Only an example: nothing is typed into the game, sent or saved." }),
      el("div", { className: "row guide-nav" }, stop, el("span", { className: "grow" }), pause, again, ahead)));
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-labelledby", "practice-title");
  say.setAttribute("aria-live", "polite");
  document.body.append(box);

  let run = new PracticeRun();
  let scene = 0;
  let line = 0;
  let paused = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let back: HTMLElement | null = null; // what had the focus before
  let closed: (seen: boolean) => void = () => {};
  const over = () => scene === SCENES.length - 1 && line >= SCENES[scene].lines.length;

  function draw() {
    const now = SCENES[scene];
    step.textContent = `Example · ${scene + 1} of ${SCENES.length}`;
    if (say.textContent !== now.say) {
      say.textContent = now.say;
      const calm = document.querySelector("header.bar svg.barney")?.cloneNode(true);
      // our own fixed drawings, no outside text
      if (now.face === "calm" && calm) face.replaceChildren(calm);
      else face.innerHTML = now.face === "cheer" ? BARNEY_CHEER : now.face === "coin" ? BARNEY_COIN : now.face === "sad" ? BARNEY_SAD : "";
    }
    log.replaceChildren(...run.log.slice(-3).map((t) => el("li", { textContent: t })));
    show.replaceChildren(...shown(now.show));
    pause.hidden = over();
    again.hidden = !over();
    stop.hidden = over();
    ahead.textContent = !over() ? "Next" : COPIES ? "Now try it with your own chat log" : "Done";
  }

  function shown(what: Scene["show"]): HTMLElement[] {
    const p = run.pillage;
    if (what === "warning" && run.warning) {
      return [el("div", { className: "pr-warning" }, el("b", { textContent: run.warning.pirate }),
        el("span", { className: "what", textContent: run.planked ? "Walked the plank" : "Came aboard, and is on My list" }),
        el("span", { className: "quiet small", textContent: run.warning.reason }))];
    }
    if (what === "pillage" && p.battles.length) {
      const words = { won: "Won", lost: "Lost", sunk: "Sunk", disengaged: "Disengaged", ongoing: "Fighting", checking: "Fighting" } as const;
      return [
        el("ul", { className: "battles" }, ...p.battles.map((b) => el("li", {}, el("span", { textContent: `vs ${b.enemy}` }),
          el("span", { className: `res ${b.result}`, textContent: `${words[b.result]}${b.result === "won" && b.plunder ? ` · ${poe(b.plunder)} PoE` : ""}` })))),
        ...people(run.payouts.map((r) => [r.pirate, `${r.greedies + (r.live ?? 0)} ${r.greedies + (r.live ?? 0) === 1 ? "greedy" : "greedies"}`])),
      ];
    }
    if (what === "pay") {
      return [...people(run.payouts.map((r) => [r.pirate, `${r.greedies} × ${poe(DEFAULT_RULES.rate)} = ${poe(r.pay)} PoE`]))];
    }
    return [el("p", { className: "quiet small", textContent: "Nothing yet: watching the ship." })];
  }
  const people = (rows: [string, string][]) => rows.length ? [el("ul", { className: "battles" }, ...rows.map(([who, what]) =>
    el("li", {}, el("span", { textContent: who }), el("span", { textContent: what }))))] : [];

  /** One line at a time; after a scene's last line, a pause to read, then the next scene. */
  function next() {
    clearTimeout(timer);
    if (box.hidden || paused || over()) return;
    timer = setTimeout(() => {
      if (line < SCENES[scene].lines.length) run.line(SCENES[scene].lines[line++]);
      else { scene++; line = 0; }
      draw();
      next();
    }, line < SCENES[scene].lines.length ? LINE_MS : READ_MS);
  }
  /** Next: the rest of this scene at once, then on to the next one. */
  function skip() {
    while (line < SCENES[scene].lines.length) run.line(SCENES[scene].lines[line++]);
    if (scene < SCENES.length - 1) { scene++; line = 0; }
    draw();
    next();
  }
  function start(focus = true) {
    run = new PracticeRun();
    scene = 0; line = 0; paused = false;
    pause.textContent = "Pause";
    say.textContent = "";
    draw();
    if (focus) ahead.focus();
    next();
  }
  function close() {
    clearTimeout(timer);
    box.hidden = true;
    back?.focus();
    closed(over());
  }
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });

  return {
    /** `whenClosed` hears whether it was seen to the end. `focus`: false when it opens by itself on a web page, which mustn't jump to it. */
    open(whenClosed: (seen: boolean) => void = () => {}, { focus = true } = {}) {
      back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      closed = whenClosed;
      box.hidden = false;
      start(focus);
    },
  };
}
