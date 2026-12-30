/** Barney's long wait (game.js), as the app uses it. */
export interface WaitGame {
  /** Something in the real game needs you: it stops, says why, and waits. `quiet`: that already made a sound. */
  pause(title: string, more: string, alarm?: boolean, quiet?: boolean): void;
  hold(): void;
  /** Out of sight: paused, and no work at all until `wakeUp`. */
  sleep(): void;
  wakeUp(): void;
  readonly playing: boolean;
  loud: boolean;
}
export function waitGame(root: HTMLElement, host?: { silent?: () => boolean }): WaitGame;
