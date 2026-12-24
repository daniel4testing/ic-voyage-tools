// Barney's bigger moments on the website: the front page's large Barney, the flag and sign Barneys on /download,
// and steam on the coffee. No scripts and no inline styles (the site's policy): everything moves from CSS.
// Barney's moves are small, so they play whatever the visitor's "reduce motion" setting says (the owner's choice, Dec 22, 2026).
// "Pause Barney" at the bottom of these two pages stops everything on the page.
// His body is cut from the locked master drawing (docs/barney/barney-master.svg) and never changed (docs/BARNEY.md).
// The flag and sign poses are from the Discord 1.7 pack (approved Dec 22, 2026).

const INK = "#2a2208", SKIN = "#e8c9a0", GOLD = "#f0d64a";
const line = (d, w, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

export function scenes(master) {
  const cut = (from, to) => {
    const a = master.indexOf(from), b = master.indexOf(to, a);
    if (a < 0 || b < 0) throw new Error("barney-master.svg isn't the drawing barney-scenes.mjs expects");
    return master.slice(a, b);
  };
  const LIP = '<path d="M33 50';
  const shadow = cut('<ellipse cx="50" cy="85"', "<polygon");
  const plates = cut('<polygon points="14,84', '<g class="bn-eye"');
  const eyes = cut('<g class="bn-eye"', LIP).replace(/ style="[^"]*"/g, "");
  const front = master.slice(master.indexOf(LIP)).replace(/\s*(<metadata|<\/svg>)[\s\S]*$/, "");
  const rim = (id) => `<defs><clipPath id="${id}"><rect x="-20" y="-20" width="140" height="71.5"/></clipPath></defs>`;

  // The cheering eyes, as in the app (barney-faces.ts)
  const happy = [42.5, 57.5].map((x) => `<g transform="translate(${x} 42) scale(1.35)"><circle r="6.8" fill="#fff" stroke="${INK}" stroke-width="2.4"/>${line("M-4.2 2 Q0 -4.6 4.2 2", 2.4)}</g>`).join("");
  // His small arm (coffee, cannon): a round end, never fingers
  const ARM = "M62 47 Q69 39 75 43 Q78 45 81 44";
  const arm = line(ARM, 5.2) + line(ARM, 3, SKIN);
  const fist = `<circle cx="81" cy="44" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width="1.5"/>`;
  const stick = (top) => line(`M81 51 V${top}`, 4.4) + line(`M81 51 V${top}`, 1.8, "#8a5a2e");

  return {
    hero: `<svg class="barney hero-barney" role="img" aria-label="Barney the barnacle" viewBox="11 35 78 54" xmlns="http://www.w3.org/2000/svg">${rim("hero-rim")}${shadow}<g class="hero-body">${plates}<g clip-path="url(#hero-rim)"><g class="hero-eyes">${eyes}</g></g>${front}</g></svg>`,
    flag: `<svg class="dl-flag" viewBox="10 -8 104 98" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${shadow}<g class="dl-sway">${plates}${happy}${front}<g class="dl-wave">${arm}${stick(1)}<path class="dl-cloth" d="M81 5 Q88 1.5 94 5 T107 5 V22 Q100 25.5 94 22 T81 22 Z" fill="${GOLD}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>${fist}</g></g></svg>`,
    sign: `<svg class="dl-sign" viewBox="10 -12 98 102" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${shadow}${plates}${happy}${front}<g transform="rotate(5 81 44)">${arm}${stick(26)}<rect x="63" y="-7" width="38" height="35" rx="4.5" fill="#ebead5" stroke="${INK}" stroke-width="2.6"/>${line("M71.5 11 L79.5 19 L93 2", 7, "#3f8f4a")}${fist}</g></svg>`,
  };
}

/** Steam over the full mug: goes inside the first coffee face (BARNEY_COFFEE_HUNGRY), site only. */
export const STEAM = `<g class="cf-steam">${[83, 90.5].map((x) => line(`M${x} 42 q-3.4 -3.4 0 -6.8 q3.4 -3.4 0 -6.8`, 2.4, "#cfdde2")).join("")}</g>`;

/** "Pause Barney", for the footer of the pages where he moves most. A plain checkbox: the CSS does the rest. */
export const PAUSE = `<label class="still"><input type="checkbox" id="still"> Pause Barney</label>`;
const PAUSE_CSS = `
.still { display: inline-flex; align-items: center; gap: 0.35rem; margin-left: 0.6rem; cursor: pointer; }
.still input { accent-color: var(--brass); margin: 0; }
html:has(#still:checked) * { animation-play-state: paused !important; }
`;

export const HERO_CSS = `${PAUSE_CSS}
/* The big Barney: looks around and blinks; every 18 s he ducks into his shell, peeks out both ways and pops back up */
.hero-barney { overflow: visible; }
.hero-barney .bn-eye { transform-box: fill-box; transform-origin: center; animation: hero-blink 18s linear infinite; }
.hero-barney .bn-pupil { animation: hero-look 18s ease-in-out infinite; }
.hero-eyes { animation: hero-hide 18s ease-in-out infinite; }
.hero-body { transform-origin: 50px 84px; animation: hero-pop 18s ease-in-out infinite; }
@keyframes hero-blink { 0%, 7%, 8.6%, 24%, 25.6%, 27.2%, 46%, 47.6%, 93%, 94.6%, 100% { transform: scaleY(1); } 7.8%, 24.8%, 26.4%, 46.8%, 93.8% { transform: scaleY(0.1); } }
@keyframes hero-look { 0%, 12% { transform: translate(0, 0); } 14%, 21% { transform: translate(-4.8px, 0.3px); } 23.5%, 33% { transform: translate(0, 0); } 35%, 41% { transform: translate(-2.4px, -2.6px); } 43%, 56% { transform: translate(0, 0); }
  62%, 67% { transform: translate(-2.4px, -2.8px); } 69%, 72.5% { transform: translate(-5px, -2.6px); } 74.5%, 78% { transform: translate(0.4px, -2.6px); } 82%, 100% { transform: translate(0, 0); } }
@keyframes hero-hide { 0%, 54% { transform: translateY(0); } 56%, 63% { transform: translateY(18px); } 67%, 79% { transform: translateY(4.6px); } 81%, 100% { transform: translateY(0); } }
@keyframes hero-pop { 0%, 53.4% { transform: none; } 55.4% { transform: scale(1.03, 0.95); } 57.5%, 79% { transform: none; } 80% { transform: scale(1.03, 0.95); } 81.6% { transform: translateY(-4px) scale(0.98, 1.03); } 83.4% { transform: scale(1.02, 0.97); } 85%, 100% { transform: none; } }
/* Steam while the mug is full */
.cf-steam path { animation: cf-steam 2s ease-in-out infinite; }
.cf-steam path + path { animation-delay: -1s; }
@keyframes cf-steam { 0% { transform: translateY(4px); opacity: 0; } 45% { opacity: 0.95; } 100% { transform: translateY(-7px); opacity: 0; } }
`;

export const DOWNLOAD_CSS = `/* /download: the ways to get it on the left, the app with Barney on top of it on the right */
body.download main, body.download footer { max-width: 64rem; }
.dl-hero { display: grid; grid-template-columns: minmax(0, 1fr) 16.5rem; gap: 2.4rem; align-items: center; margin: 0.4rem 0 1.6rem; }
.dl-hero h1 { font-size: 2.5rem; color: var(--sun); margin-top: 0; }
.dl-hero .lead { font-size: 1.1rem; }
.dl-art { display: flex; flex-direction: column; align-items: center; }
.dl-art img { width: 100%; margin: 0; border-color: var(--gold); box-shadow: 0 0 0 1px var(--edge), 0 14px 30px rgba(0, 0, 0, 0.45); }
.dl-flag { width: 9.4rem; height: auto; margin-bottom: -0.42rem; position: relative; overflow: visible; }
.dl-sway { transform-origin: 50px 84px; animation: dl-sway 2.4s ease-in-out infinite; }
.dl-wave { transform-origin: 64px 47px; animation: dl-wave 1.2s ease-in-out infinite; }
.dl-cloth { transform-origin: 81px 13px; animation: dl-cloth 0.6s ease-in-out infinite; }
@keyframes dl-sway { 0%, 100% { transform: rotate(-1.5deg); } 50% { transform: rotate(1.5deg); } }
@keyframes dl-wave { 0%, 100% { transform: rotate(-15deg); } 50% { transform: rotate(9deg); } }
@keyframes dl-cloth { 0%, 100% { transform: skewY(-5deg); } 50% { transform: skewY(6deg) scaleX(0.95); } }
.dl-next { display: grid; grid-template-columns: 1fr auto; gap: 0 2rem; align-items: center; }
.dl-next ol { margin-top: 0; }
@media (min-width: 52.01rem) { .dl-hero .button { padding: 0.6rem 0.9rem; white-space: nowrap; } }
.dl-sign { width: 8.5rem; height: auto; margin-bottom: 0.6rem; }
@media (max-width: 52rem) { .dl-hero { grid-template-columns: 1fr; gap: 1.6rem; } .dl-hero h1 { font-size: 2rem; } .dl-art { max-width: 16.5rem; margin: 0 auto; } }
@media (max-width: 30rem) { .dl-sign { width: 5.5rem; } .dl-next { gap: 0 0.8rem; } }
${PAUSE_CSS}`;
