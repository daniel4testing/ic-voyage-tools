// A short two-note warning, generated so there's no sound file to ship.
let ctx: AudioContext | null = null;
/** Told when a warning sounds, so nothing else plays over it (Barney's surprise songs). */
let warned = () => {};
export function onWarning(cb: () => void) { warned = cb; }

export function playWarning() {
  warned();
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  const start = ctx.currentTime;
  [880, 660].forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    const t = start + i * 0.18;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  });
}

/** A short, quiet tick to confirm a keyboard shortcut. */
export function playTick() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = 1320;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.07);
}

/** The docking click (1.6.0): two quick ticks, like a latch catching, under a tenth of a second.
 *  Each tick is a short burst of filtered noise and a bright ring that dies away in a few ms. */
export function playDock() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  const c = ctx;
  const start = c.currentTime + 0.01;
  const noise = c.createBuffer(1, Math.ceil(c.sampleRate * 0.03), c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const tick = (at: number, freq: number, decay: number, level: number) => {
    const out = c.createGain();
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(level, at + 0.0004);
    out.gain.setTargetAtTime(0.0001, at + 0.0004, decay);
    out.connect(c.destination);
    const src = c.createBufferSource();
    src.buffer = noise;
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    const noiseGain = c.createGain();
    noiseGain.gain.value = 0.5;
    src.connect(hp).connect(noiseGain).connect(out);
    src.start(at);
    src.stop(at + 0.03);
    for (const [f, g] of [[freq, 1], [freq * 2.7, 0.4]] as const) {
      const osc = c.createOscillator();
      osc.frequency.value = f;
      const og = c.createGain();
      og.gain.value = g;
      osc.connect(og).connect(out);
      osc.start(at);
      osc.stop(at + 0.03);
    }
  };
  tick(start, 2600, 0.004, 0.2);
  tick(start + 0.022, 3600, 0.003, 0.25);
}
