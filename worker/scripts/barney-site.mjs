// Barney on the website (1.6.0). No new drawings: the header Barney is the app's own (app/index.html) and every
// face comes from app/src/barney-faces.ts, so the site always matches the app (and the Barney lock).
// The site's policy allows no scripts and no inline styles, so his moments play from CSS alone, one after another:
// idle (blink, look) → warning (eyes pop) → docking (double take) → cheer → waiting (glance) → sad → doze → coin.
// Each moment has a 4 s slot in a 32 s loop. "Reduce motion" in the visitor's system keeps him still.
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "../../app");

/** The face strings, exactly as the app has them. */
const faces = {};
for (const m of readFileSync(resolve(APP, "src/barney-faces.ts"), "utf8").matchAll(/export const (BARNEY_\w+) = (".*?");\n/g)) {
  faces[m[1]] = JSON.parse(m[2]);
}

/** Inline style attributes are blocked by the site's policy; the CSS sets the same transform origins. */
const clean = (svg) => svg.replace(/ style="[^"]*"/g, "").replace(/ focusable="false"/g, "");

const HEADER = clean(readFileSync(resolve(APP, "index.html"), "utf8").match(/<svg class="barney".*?<\/svg>/s)[0]);

// The moments, in order. `svg` is the drawing; the class picks its moves in BARNEY_CSS.
const MOMENTS = [
  ["idle", HEADER], ["alarm", HEADER], ["dock", HEADER], ["cheer", faces.BARNEY_CHEER],
  ["wait", HEADER], ["sad", faces.BARNEY_SAD], ["doze", faces.BARNEY_SLEEPY], ["coin", faces.BARNEY_COIN],
];

/** Barney for the header bar, cycling through his moments. */
export const BARNEY_HEADER = `<span class="bn-cycle" aria-hidden="true">${MOMENTS.map(([k, svg], i) =>
  `<span class="bn-l bn-${k} bn-s${i}"><span class="bn-in">${clean(svg).replace(/<svg class="[^"]*"/, '<svg class="bn-art"')}</span></span>`).join("")}</span>`;

/** The four coffee faces, cycling, each with its own move (as on the app's coffee notes). */
const COFFEE = ["HUNGRY", "SAD", "CRYING", "GRUMPY"];
export const BARNEY_COFFEE = `<span class="cf-cycle" aria-hidden="true">${COFFEE.map((k, i) =>
  `<span class="cf-l cf-s${i}">${clean(faces[`BARNEY_COFFEE_${k}`])}</span>`).join("")}</span>`;

// Sizes: the header Barney's viewBox is 78 × 54 units at 44 × 31 px (0.5641 px a unit). The faces share his body's
// coordinates, so each sits at its own viewBox offset from his.
const K = 44 / 78;
const place = (x, y, w, h) => `left: ${((x - 11) * K).toFixed(2)}px; top: ${((y - 35) * K).toFixed(2)}px; width: ${(w * K).toFixed(2)}px; height: ${(h * K).toFixed(2)}px;`;

const SLOTS = MOMENTS.map((_, i) => `.bn-s${i} { animation-delay: ${i * 4}s; }`).join("\n");

export const BARNEY_CSS = `
/* Barney in the header: his app moments, one by one (scripts/barney-site.mjs) */
.bn-cycle { position: relative; display: inline-block; flex: none; width: 44px; height: 31px; }
.bn-l { position: absolute; ${place(11, 35, 78, 54)} opacity: 0; animation: bn-slot 32s linear infinite both; }
.bn-cheer, .bn-sad, .bn-doze { ${place(4, 16, 92, 74)} }
.bn-coin { ${place(4, 4, 92, 86)} }
.bn-in { display: block; width: 100%; height: 100%; }
.bn-l svg { display: block; width: 100%; height: 100%; overflow: visible; }
${SLOTS}
@keyframes bn-slot { 0% { opacity: 0; } 1.5%, 12.5% { opacity: 1; } 14%, 100% { opacity: 0; } }
.bn-cycle .bn-eye, .bn-cycle .bn-pupil, .bn-cycle .coin, .bn-cycle .spark { transform-box: fill-box; transform-origin: center; }
/* idle: blinks and looks around */
.bn-idle .bn-eye { animation: bn-blink 2s infinite; }
.bn-idle .bn-pupil { animation: bn-look 4s infinite; }
@keyframes bn-blink { 0%, 86%, 100% { transform: scaleY(1); } 92% { transform: scaleY(0.1); } }
@keyframes bn-look { 0%, 20% { transform: translateX(0); } 28%, 48% { transform: translateX(1.6px); } 56%, 76% { transform: translateX(-2.4px); } 84%, 100% { transform: translateX(0); } }
/* a blocklisted pirate: eyes pop */
.bn-alarm .bn-eye { animation: bn-alarm 0.5s ease-in-out infinite; transform: scale(1.45); }
.bn-alarm .bn-pupil { transform: scale(0.75); }
@keyframes bn-alarm { 0%, 100% { transform: scale(1.45); } 50% { transform: scale(1.2); } }
/* docking: a double take toward the game */
.bn-dock .bn-pupil { animation: bn-take 2s ease-out infinite; }
.bn-dock .bn-in { animation: bn-nudge 2s ease-out infinite; }
@keyframes bn-take { 0% { transform: translateX(0); } 12%, 30% { transform: translateX(2.6px); } 38% { transform: translateX(-1px); } 46%, 75% { transform: translateX(2.6px); } 100% { transform: translateX(0); } }
@keyframes bn-nudge { 0% { transform: translateX(0); } 12% { transform: translateX(-2px); } 30%, 100% { transform: translateX(0); } }
/* battle won / lost: he swells, then hops or slumps */
.bn-cheer .bn-in, .bn-sad .bn-in { transform-origin: 80% 85%; animation: bn-swell 4s ease-out infinite; }
.bn-cheer svg { animation: bn-hop 0.9s ease-out infinite; }
.bn-cheer .spark { animation: bn-twinkle 1.9s infinite; }
.bn-sad svg { transform-origin: 50% 100%; animation: bn-slump 4s ease-in-out infinite; }
@keyframes bn-swell { 0% { transform: scale(1); } 14%, 80% { transform: scale(1.35); } 100% { transform: scale(1); } }
@keyframes bn-hop { 0%, 100% { transform: translateY(0); } 35% { transform: translateY(-4px); } 60% { transform: translateY(0); } 75% { transform: translateY(-2px); } }
@keyframes bn-slump { 0% { transform: rotate(0) translateY(0); } 20%, 80% { transform: rotate(-7deg) translateY(2px); } 100% { transform: rotate(0) translateY(0); } }
@keyframes bn-twinkle { 0%, 12% { opacity: 0; transform: scale(.3); } 25%, 62% { opacity: 1; transform: scale(1); } 87%, 100% { opacity: 0; transform: scale(.5); } }
/* waiting for Discord: glances toward the browser */
.bn-wait .bn-pupil { animation: bn-glance 2s ease-in-out infinite; }
@keyframes bn-glance { 0%, 100% { transform: translateX(2.6px); } 50% { transform: translateX(1.6px) translateY(-1px); } }
/* nothing to do: dozing */
.bn-doze .zz { animation: bn-zz 2s ease-in-out infinite; }
@keyframes bn-zz { 0%, 100% { opacity: 0.25; } 50% { opacity: 0.9; } }
/* everyone paid: the coin flips */
.bn-coin .coin { animation: bn-flip 2s ease-in-out infinite; }
@keyframes bn-flip { 0%, 20% { transform: scaleX(1); } 32% { transform: scaleX(0.15); } 44% { transform: scaleX(1); } 56% { transform: scaleX(0.15); } 68%, 100% { transform: scaleX(1); } }

/* The coffee faces (front page): hungry → sad → crying → grumpy, 3 s each, each with its move */
.cf-cycle { position: relative; display: block; width: 100%; aspect-ratio: 108 / 84; }
.cf-l { position: absolute; inset: 0; opacity: 0; animation: cf-slot 12s linear infinite both; }
.cf-l svg { display: block; width: 100%; height: 100%; overflow: visible; }
.cf-s1 { animation-delay: 3s; } .cf-s2 { animation-delay: 6s; } .cf-s3 { animation-delay: 9s; }
@keyframes cf-slot { 0% { opacity: 0; } 3%, 25% { opacity: 1; } 28%, 100% { opacity: 0; } }
.cf-cycle .bn-eye, .cf-cycle .bn-pupil, .cf-cycle .bn-tear, .cf-cycle .bn-puff { transform-box: fill-box; transform-origin: center; }
.cf-cycle .bn-hungry .bn-pupil { animation: cf-glance 3s ease-in-out infinite; }
.cf-cycle .bn-sad .bn-eye { animation: cf-blink 3s ease-in-out infinite; }
.cf-cycle .bn-crying .bn-tear { animation: cf-tear 1.5s ease-in infinite; }
.cf-cycle .bn-grumpy .bn-puff { animation: cf-puff 1.5s ease-out infinite; }
@keyframes cf-glance { 0%, 100% { transform: translateX(0); } 30%, 55% { transform: translateX(-3.6px); } }
@keyframes cf-blink { 0%, 100% { transform: scaleY(1); } 40%, 55% { transform: scaleY(0.25); } }
@keyframes cf-tear { 0% { transform: translateY(-4px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(0); opacity: 1; } }
@keyframes cf-puff { 0% { transform: translateY(6px) scale(0.6); opacity: 0; } 60% { opacity: 1; } 100% { transform: translateY(0) scale(1); opacity: 1; } }

/* "Reduce motion" on: Barney sits still, and the coffee card shows its first face */
@media (prefers-reduced-motion: reduce) {
  .bn-cycle *, .cf-cycle * { animation: none !important; }
  .bn-l, .cf-l { opacity: 0; }
  .bn-s0, .cf-s0 { opacity: 1; }
}
`;
