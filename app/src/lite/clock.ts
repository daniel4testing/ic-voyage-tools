// Barnacle Lite sits behind the game, and a browser slows a page nobody sees: its clocks tick once a minute, so a warning or
// the end of a segment would come late. A worker's clock isn't slowed, so while the page is hidden it runs what's due.
const real = { set: window.setInterval.bind(window), clear: window.clearInterval.bind(window) };
const jobs = new Map<number, { run: () => void; every: number; last: number }>();

window.setInterval = ((fn: TimerHandler, every = 0, ...args: unknown[]) => {
  if (typeof fn !== "function") return real.set(fn, every);
  const job = { every, last: Date.now(), run: () => { job.last = Date.now(); fn(...args); } };
  const id = real.set(job.run, every);
  jobs.set(id, job);
  return id;
}) as typeof window.setInterval;
window.clearInterval = ((id?: number) => { real.clear(id); if (id !== undefined) jobs.delete(id); }) as typeof window.clearInterval;

const worker = new Worker(new URL("./clock-worker.ts", import.meta.url), { type: "module" });
worker.onmessage = () => {
  if (!document.hidden) return;
  const now = Date.now();
  for (const job of [...jobs.values()]) if (now - job.last >= job.every) try { job.run(); } catch (e) { console.error(e); }
};
export {};
