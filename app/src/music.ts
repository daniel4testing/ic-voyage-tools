// The music bar (2.0): what's playing on this PC, at the bottom of the main window on every tab. Windows' own media controls say
// what it is (src-tauri/src/music.rs), so it works with Spotify, YouTube in a browser and most players, with no sign-in. The song
// never leaves the PC. Nothing playing, or switched off: no bar.
import { BARNEY_MUSIC, BARNEY_MUSIC_SLEEPY } from "./barney-faces";

export interface Playing {
  title: string; artist: string; playing: boolean;
  /** Seconds into the song when this was sent, and its length (0: not known, like a live stream). */
  pos: number; len: number;
  /** What the player lets others do */
  toggle: boolean; next: boolean; previous: boolean;
}
export type Press = "toggle" | "next" | "previous";
interface Native { watch(on: boolean): Promise<unknown>; press(button: Press): Promise<unknown>; listen(cb: (now: Playing | null, says?: string) => void): Promise<unknown> }

/** How far into the song, 0 to 1, `ms` after the player said so. */
export function progress(now: Playing, ms: number): number {
  if (!(now.len > 0)) return 0;
  return Math.min(1, Math.max(0, (now.pos + (now.playing ? ms / 1000 : 0)) / now.len));
}
/** The two lines: the song, and who it's by. Some players give no artist, or no title at all. */
export function lines(now: Playing): [string, string] {
  const artist = now.artist.trim();
  return [now.title.trim() || "Something without a name", now.playing ? artist : artist ? `Paused · ${artist}` : "Paused"];
}

const icon = (d: string) => `<svg viewBox="0 0 18 18" aria-hidden="true"><path d="${d}"/></svg>`;
const PAUSE = icon("M4 3h3.6v12H4zM10.4 3H14v12h-3.6z"), PLAY = icon("M5 2.5v13L15.5 9z");
const NOTE = '<svg class="mus-note" viewBox="0 0 11 13" aria-hidden="true"><path d="M4 10.2 V2 L9.6 1 V9" fill="none" stroke="#fff262" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="2.7" cy="10.5" rx="2.1" ry="1.7" fill="#fff262"/><ellipse cx="8.2" cy="9.3" rx="2.1" ry="1.7" fill="#fff262"/></svg>';
// Our own fixed drawings only: the song's name goes in with textContent
const BAR = `<div class="mus-line"></div><div class="mus-barney"><div class="mus-dance">${BARNEY_MUSIC}${BARNEY_MUSIC_SLEEPY}</div>${NOTE}${NOTE}</div>
<div class="mus-song"><b></b><span></span></div>
<div class="mus-buttons"><button type="button" data-press="previous" aria-label="Previous song" title="Previous">${icon("M3 3h2.6v12H3zM15 3v12L6.4 9z")}</button><button type="button" class="mus-toggle" data-press="toggle"></button><button type="button" data-press="next" aria-label="Next song" title="Next">${icon("M12.4 3H15v12h-2.6zM3 3v12l8.6-6z")}</button></div>`;

export function startMusicBar(bar: HTMLElement, native: Native) {
  let now: Playing | null = null, says = "", at = 0, timer = 0, on = false, listening: Promise<unknown> | null = null;
  const q = <T extends HTMLElement>(s: string) => bar.querySelector<T>(s)!;
  const line = () => { if (now) q(".mus-line").style.transform = `scaleX(${progress(now, performance.now() - at).toFixed(4)})`; };
  const draw = () => {
    clearInterval(timer);
    bar.hidden = !now;
    if (!now) return;
    if (!bar.firstChild) {
      bar.innerHTML = BAR;
      bar.addEventListener("click", (e) => {
        const b = (e.target as Element).closest<HTMLButtonElement>("[data-press]");
        if (b) void native.press(b.dataset.press as Press).catch(() => {}); // the player answers by changing, or it doesn't
      });
    }
    bar.classList.toggle("playing", now.playing);
    bar.classList.toggle("says", !!says);
    const [song, by] = says ? [says, ""] : lines(now), title = q(".mus-song b");
    title.textContent = song;
    q(".mus-song").title = [song, now.artist.trim()].filter(Boolean).join(", ");
    q(".mus-song span").textContent = by;
    const toggle = q<HTMLButtonElement>(".mus-toggle"), what = now.playing ? "Pause" : "Play";
    // only when it changes, so a click isn't lost while the button is being drawn again
    if (toggle.title !== what) { toggle.title = what; toggle.setAttribute("aria-label", what); toggle.innerHTML = now.playing ? PAUSE : PLAY; }
    toggle.disabled = !now.toggle;
    q<HTMLButtonElement>("[data-press=next]").disabled = !now.next;
    q<HTMLButtonElement>("[data-press=previous]").disabled = !now.previous;
    line();
    if (now.playing && now.len > 0) timer = window.setInterval(line, 1000);
  };
  return {
    async show(want: boolean) {
      on = want;
      if (!want) { now = null; draw(); }
      try {
        // listen first, so the first answer isn't missed
        if (want) await (listening ??= native.listen((p, words = "") => { now = on ? p : null; says = words; at = performance.now(); draw(); }));
        await native.watch(on);
      } catch { /* a version of Barnacle without the native part, or not Windows: no bar */ }
    },
  };
}
