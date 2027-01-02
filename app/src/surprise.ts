// Barney's surprise songs (2.0): once in a while, when one song has ended and the next begins, the music pauses, Barney plays a short
// song of his own, and the music goes on where it was. Our own tunes and voices (scripts/make-songs.py). It sits between Windows'
// news about the music and the bar (music.ts), so the bar shows Barney's song while it plays.
import { progress, type Playing, type Press } from "./music";
import LINES from "./songs/lines.json"; // what Barney says and when, in seconds, by make-songs.py

export const SONGS = {
  secret: "A normal song",
  salsa: "Barney's salsa",
  theme: "The Barnacle theme",
  kraken: "Can we keep it?",
  shoppes: "No refunds!",
  pillage: "Greedy! Greedy!",
  gunning: "I forgot the water",
} as const;
export type SongId = keyof typeof SONGS;
export type Where = "pillage" | "smh" | "shoppes";
const ANYWHERE: SongId[] = ["secret", "salsa", "theme"];
const THEMED: Record<Where, SongId[]> = { pillage: ["pillage", "gunning"], smh: ["kraken", "gunning"], shoppes: ["shoppes"] };

export const CHANCE = 1 / 25;
const APART_MS = 30 * 60_000;
/** A song counts as heard to its end from here; skipping to the next one brings no surprise. */
const HEARD = 0.93, HEARD_MS = 30_000;
/** Longer than this is a film or a stream, not a song */
const LONGEST_S = 15 * 60;
/** How long the player gets to pause */
const PAUSE_MS = 6_000;

/** Half the time one that fits what you're doing, otherwise one of the three that fit anywhere. Never the same twice in a row. */
export function pick(where: Where, last: string | null, random: () => number): SongId {
  const from = (random() < 0.5 ? THEMED[where] : ANYWHERE).filter((s) => s !== last);
  const list = from.length ? from : ANYWHERE.filter((s) => s !== last);
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

export interface Sound { start(ended: () => void): void; stop(): void }
interface Host {
  press(button: Press): void;
  /** Gets a song ready, or null if this PC can't play it: then the music isn't touched. */
  load(song: SongId): Promise<Sound | null>;
  /** Switched on, and nothing going on that needs quiet (a battle, a warning) */
  free(): boolean;
  where(): Where;
  /** `says`: Barney's words, shown while he says them */
  show(now: Playing | null, says?: string): void;
  last(): { at: number; song: string } | null;
  played(at: number, song: SongId): void;
  random?: () => number;
}

export function startSurprise(host: Host) {
  const random = host.random ?? Math.random;
  let now: Playing | null = null, at = 0, since = 0, heard = 0;
  let step: "off" | "loading" | "pausing" | "undo" | "song" = "off";
  /** The music was playing when Barney came in, so it's put back on after */
  let resume = false;
  let sound: Sound | null = null, id: SongId = "secret", words: ReturnType<typeof setTimeout>[] = [], giveUp: ReturnType<typeof setTimeout> | undefined;

  function begin() {
    step = "song";
    clearTimeout(giveUp);
    host.played(Date.now(), id);
    const barney: Playing = { title: SONGS[id], artist: resume ? "Barney (yours is next)" : "Barney", playing: true, pos: 0, len: 0, toggle: true, next: true, previous: false };
    host.show(barney);
    sound!.start(() => end(true));
    words = LINES[id].flatMap(({ at, to, text }) => [setTimeout(() => host.show(barney, text), at * 1000), setTimeout(() => host.show(barney), to * 1000)]);
  }
  /** Barney's done. `back`: the music goes on, unless you've already done something with it yourself. */
  function end(back: boolean) {
    if (step !== "song") return;
    step = "off";
    words.forEach(clearTimeout);
    sound?.stop();
    sound = null;
    if (back && resume && now && !now.playing) host.press("toggle");
    host.show(now);
  }
  async function go(song: SongId, asked: boolean) {
    step = "loading";
    id = song;
    sound = await host.load(song).catch(() => null);
    if (step !== "loading" || !sound || (!asked && (!host.free() || !now?.playing))) { step = "off"; sound = null; return; }
    resume = !!now?.playing;
    if (!resume) { begin(); return; }
    if (!now!.toggle) { step = "off"; sound = null; return; } // can't be paused
    step = "pausing";
    host.press("toggle");
    giveUp = setTimeout(() => { if (step === "pausing" || step === "undo") { step = "off"; sound = null; } }, PAUSE_MS);
  }
  const next = () => pick(host.where(), host.last()?.song ?? null, random);

  return {
    /** What Windows says about the music */
    feed(p: Playing | null) {
      const t = performance.now(), before = now;
      if (before) heard = Math.max(heard, progress(before, t - at));
      const ended = !!before && heard >= HEARD && t - since >= HEARD_MS;
      const fresh = p?.title !== before?.title;
      now = p;
      at = t;
      if (fresh) { since = t; heard = 0; }
      if (step === "undo" && p && !p.playing) { step = "off"; clearTimeout(giveUp); host.press("toggle"); }
      if (step === "pausing") {
        if (!p) { step = "off"; sound = null; clearTimeout(giveUp); } else if (!p.playing) { begin(); return; }
      } else if (step === "song") {
        // You started the music yourself, or closed the player: that wins
        if (p?.playing || (resume && !p)) end(false);
        return;
      }
      host.show(p);
      if (step === "off" && fresh && ended && p?.playing && p.toggle && p.title && p.len > 0 && p.len <= LONGEST_S && host.free()
        && Date.now() - (host.last()?.at ?? 0) >= APART_MS && random() < CHANCE) void go(next(), false);
    },
    /** A button on the bar. While Barney sings, any of them sends him off. */
    press(button: Press) {
      if (step === "song") end(true); else if (step !== "pausing" && step !== "undo") host.press(button);
    },
    /** A warning, or the bar is switched off: Barney stops and the music goes on. */
    stop() {
      // Asked to pause but not paused yet: undone as soon as it is
      if (step === "pausing") { step = "undo"; sound = null; } else end(true);
    },
    /** "Hear one now" in Settings */
    hear() { if (step === "off") void go(next(), true); else if (step === "song") end(true); },
  };
}

const FILES = import.meta.glob<string>("./songs/*.ogg", { eager: true, query: "?url", import: "default" });

/** Played straight to the speakers: an <audio> element would show up in Windows as a music player itself, and so in our own bar. */
export async function loadSong(song: SongId): Promise<Sound | null> {
  const ctx = new AudioContext();
  try {
    const data = await ctx.decodeAudioData(await (await fetch(FILES[`./songs/${song}.ogg`])).arrayBuffer());
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1000))]);
    if (ctx.state !== "running") throw new Error("no sound");
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = data;
    gain.gain.value = 0.65;
    src.connect(gain).connect(ctx.destination);
    return {
      start(ended) { src.onended = ended; src.start(); },
      stop() {
        src.onended = null;
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); // no click when it's cut short
        setTimeout(() => void ctx.close(), 200);
      },
    };
  } catch {
    void ctx.close();
    return null;
  }
}
