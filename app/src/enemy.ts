import "@fontsource/bree-serif/latin-400.css"; // the 2.0 look's heading font, bundled with the app
// The enemy window in the Split layout. It holds no state of its own: the main window keeps the
// damage state in the app's native side, this window fetches it when it loads and then gets each
// update; its clicks go back to the main window to apply.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { barneyReact } from "./barney-react";
import { createCard } from "./card";
import type { DamageAction, DamageState, Side } from "./damage";
import { $ } from "./util";

interface SharedState {
  damage: DamageState;
  currentVessel: string | null;
  currentCrew?: string | null;
  statsHidden: Record<Side, boolean>;
  enemySide: "left" | "right";
  pirate: string | null;
  score?: { wins: number; losses: number };
}

let state: SharedState | null = null;
let reportedNoRoom = false;
/** Checks in a row that found no room; a single one can be a moment where a window is still settling. */
let noRoomChecks = 0;

const send = (msg: DamageAction | { type: "hello" } | { type: "toggleStats"; side: Side } | { type: "noRoom"; detail?: string }) =>
  void invoke("enemy_action", { json: JSON.stringify(msg) }).catch(() => {});

const card = createCard($("card-them"), "them", {
  dispatch: (a: DamageAction) => { send(a); if (a.type === "hit" && a.kind === "shot") barneyReact(a.side, a.count); },
  toggleStats: () => send({ type: "toggleStats", side: "them" }),
});

function apply(json: string | null) {
  if (!json) return;
  let next: SharedState;
  try { next = JSON.parse(json); } catch { return; }
  if (state && state.enemySide !== next.enemySide) { reportedNoRoom = false; noRoomChecks = 0; } // moved sides: check room again
  state = next;
  card.render({ ...state, shortStats: true });
  // The strip says what the card doesn't: this pillage's score (the card already names the enemy)
  const sc = state.score ?? { wins: 0, losses: 0 };
  $("enemy-title").textContent = `This pillage: ${sc.wins} won · ${sc.losses} lost`;
  $("connecting").hidden = true;
}

void listen<string>("damage-state", (e) => apply(e.payload));
// Fetch the current state straight away (it may have been sent before this window was ready).
void invoke<string | null>("get_damage_state").then(apply).catch(() => {});
send({ type: "hello" });

// Dock on the opposite side of the game from the main window. If there's no room there,
// tell the main window, which falls back to the compact layout and closes this one.
setInterval(async () => {
  if (!state || reportedNoRoom) return;
  try {
    const status = await invoke<string>("dock_to_client", { side: state.enemySide, pirate: state.pirate });
    if (status.startsWith("flipped") || status.startsWith("overlap")) {
      // Only give up after ~3 seconds without room: right after opening, Windows can still be
      // sizing this window for the screen (that made Split fall back to compact in 1.6.0-beta.1).
      if (++noRoomChecks >= 8) {
        reportedNoRoom = true;
        send({ type: "noRoom", detail: status });
      }
    } else noRoomChecks = 0;
  } catch { /* try again next time */ }
}, 400);
