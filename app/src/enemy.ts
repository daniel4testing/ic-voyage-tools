// The enemy window in the Split layout. It holds no state of its own: the main window sends the
// damage state, and clicks here are sent back to the main window to apply.
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { createCard } from "./card";
import type { DamageAction, DamageState, Side } from "./damage";
import { $ } from "./util";

interface SharedState {
  damage: DamageState;
  currentVessel: string | null;
  statsHidden: Record<Side, boolean>;
  enemySide: "left" | "right";
}

let state: SharedState | null = null;
let reportedNoRoom = false;

const card = createCard($("card-them"), "them", {
  dispatch: (a: DamageAction) => void emit("damage-action", a),
  toggleStats: () => void emit("toggle-stats", "them"),
});

void listen<SharedState>("damage-state", (e) => {
  if (state && state.enemySide !== e.payload.enemySide) reportedNoRoom = false; // moved sides: check room again
  state = e.payload;
  card.render({ ...state, shortStats: true });
  $("enemy-title").textContent = state.damage.enemyName ?? "No battle in progress";
});
void emit("enemy-hello");

// Dock on the opposite side of the game from the main window. If there's no room there,
// tell the main window, which falls back to the compact layout and closes this one.
setInterval(async () => {
  if (!state || reportedNoRoom) return;
  try {
    const status = await invoke<string>("dock_to_client", { side: state.enemySide });
    if (status === "flipped" || status === "overlap") {
      reportedNoRoom = true;
      void emit("split-no-room");
    }
  } catch { /* try again next time */ }
}, 400);
