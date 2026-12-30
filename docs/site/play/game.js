// barnacle.here/play: a tap game for 3 to 4 year olds. Barney's boat goes pew, the monsters giggle and pop into bubbles.
// Keep it that way: no losing, score, timer, words, links or ads, and nothing is sent or loaded from anywhere.
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const INK = '#2a2208';
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const make = (parent, html) => { const g = document.createElementNS(NS, 'g'); g.innerHTML = html; parent.append(g); return g; };

/* ---------- Barney: the locked drawing. Only his pupils move. ---------- */
const BARNEY = '<ellipse cx="50" cy="85" rx="38" ry="4" fill="#000" opacity="0.28"/><polygon points="14,84 33,50 39,50 27,84" fill="#a7aa8e"/><polygon points="27,84 39,50 46,50 42,84" fill="#c9caaf"/><polygon points="42,84 46,50 54,50 58,84" fill="#ebead5"/><polygon points="58,84 54,50 61,50 73,84" fill="#d9d9c1"/><polygon points="73,84 61,50 67,50 86,84" fill="#b3b59a"/><line x1="27" y1="84" x2="39" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="42" y1="84" x2="46" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="58" y1="84" x2="54" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="73" y1="84" x2="61" y2="50" stroke="#8d8f74" stroke-width="1.6"/><ellipse cx="50" cy="50" rx="15" ry="4.5" fill="#0f2633"/><g class="bn-eye"><circle cx="42.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><g class="bn-pupil"><circle cx="44.9" cy="45.5" r="3.3" fill="#2a2208"/><circle cx="45.9" cy="44.2" r="1" fill="#fff"/></g></g><g class="bn-eye"><circle cx="57.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><g class="bn-pupil"><circle cx="59.9" cy="45.5" r="3.3" fill="#2a2208"/><circle cx="60.9" cy="44.2" r="1" fill="#fff"/></g></g><path d="M33 50 L36.4 46 L39.8 50 L43.2 46 L46.6 50 L50 46 L53.4 50 L56.8 46 L60.2 50 L63.6 46 L67 50 L63 53 Q50 55.5 37 53 Z" fill="#ebead5" stroke="#2a2208" stroke-width="2" stroke-linejoin="round"/><path d="M14 84 L33 50 L67 50 L86 84 Z" fill="none" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M45 56 L41 79" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>';
const CHEER = '<path class="spark" d="M20 26.5 L22.4 31.6 L27.5 34 L22.4 36.4 L20 41.5 L17.6 36.4 L12.5 34 L17.6 31.6 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path class="spark" d="M80 23.75 L82.0 28.0 L86.25 30 L82.0 32.0 L80 36.25 L78.0 32.0 L73.75 30 L78.0 28.0 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path class="spark" d="M68 15.5 L69.44 18.56 L72.5 20 L69.44 21.44 L68 24.5 L66.56 21.44 L63.5 20 L66.56 18.56 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path class="spark" d="M30 15.75 L31.36 18.64 L34.25 20 L31.36 21.36 L30 24.25 L28.64 21.36 L25.75 20 L28.64 18.64 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><ellipse cx="50" cy="85" rx="38" ry="4" fill="#000" opacity="0.28"/><polygon points="14,84 33,50 39,50 27,84" fill="#a7aa8e"/><polygon points="27,84 39,50 46,50 42,84" fill="#c9caaf"/><polygon points="42,84 46,50 54,50 58,84" fill="#ebead5"/><polygon points="58,84 54,50 61,50 73,84" fill="#d9d9c1"/><polygon points="73,84 61,50 67,50 86,84" fill="#b3b59a"/><line x1="27" y1="84" x2="39" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="42" y1="84" x2="46" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="58" y1="84" x2="54" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="73" y1="84" x2="61" y2="50" stroke="#8d8f74" stroke-width="1.6"/><ellipse cx="50" cy="50" rx="15" ry="4.5" fill="#0f2633"/><g transform="translate(42.5 42) scale(1.35) translate(-42.5 -45)"><circle cx="42.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><path d="M38.3 47 Q42.5 40.4 46.7 47" fill="none" stroke="#2a2208" stroke-width="2.4" stroke-linecap="round"/></g><g transform="translate(57.5 42) scale(1.35) translate(-57.5 -45)"><circle cx="57.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><path d="M53.3 47 Q57.5 40.4 61.7 47" fill="none" stroke="#2a2208" stroke-width="2.4" stroke-linecap="round"/></g><path d="M33 50 L36.4 46 L39.8 50 L43.2 46 L46.6 50 L50 46 L53.4 50 L56.8 46 L60.2 50 L63.6 46 L67 50 L63 53 Q50 55.5 37 53 Z" fill="#ebead5" stroke="#2a2208" stroke-width="2" stroke-linejoin="round"/><path d="M14 84 L33 50 L67 50 L86 84 Z" fill="none" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M45 56 L41 79" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>';
$('barney').innerHTML = `<g transform="scale(2) translate(-50 -84)"><g id="look">${BARNEY}</g><g id="cheer" display="none">${CHEER}</g></g>`;
const pupils = [...$('look').querySelectorAll('.bn-pupil')];

/* ---------- The monsters ---------- */
const COLOURS = [ // body, shade, light
  ['#9a63dd', '#7643b8', '#c49bf2'],
  ['#35bf87', '#22946a', '#86e6ba'],
  ['#ff9640', '#dd6f22', '#ffc68a'],
  ['#f26d9f', '#cb477b', '#ffabc9'],
  ['#4d8df0', '#3067c4', '#94bdff'],
];
const eye = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="5"/>
  <g class="pupil"><circle cx="${x}" cy="${y}" r="${r * .5}" fill="${INK}"/><circle cx="${x + r * .16}" cy="${y - r * .2}" r="${r * .17}" fill="#fff"/></g>`;
const smileEye = (x, y, r) => `<path d="M${x - r} ${y + r * .4} Q${x} ${y - r * 1.1} ${x + r} ${y + r * .4}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`;
const face = (y, gap, r, my, w) => `
  <g class="calm">${eye(-gap, y, r)}${eye(gap, y, r)}
    <path d="M${-w} ${my} Q0 ${my + w * .9} ${w} ${my}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/></g>
  <g class="happy" display="none">${smileEye(-gap, y, r)}${smileEye(gap, y, r)}
    <path d="M${-w * 1.25} ${my - 6} Q0 ${my - 2} ${w * 1.25} ${my - 6} Q${w * 1.1} ${my + w * 1.5} 0 ${my + w * 1.5} Q${-w * 1.1} ${my + w * 1.5} ${-w * 1.25} ${my - 6} Z" fill="#7a1f3a" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="0" cy="${my + w * 1.05}" rx="${w * .6}" ry="${w * .32}" fill="#ff8fa8"/></g>
  <g fill="#ff7d95" opacity=".6"><ellipse cx="${-gap - r - 4}" cy="${my - 2}" rx="10" ry="7"/><ellipse cx="${gap + r + 4}" cy="${my - 2}" rx="10" ry="7"/></g>`;
const limb = (d, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 10}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="var(--b)" stroke-width="${w}" stroke-linecap="round"/>`;
const dots = list => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="var(--l)"/>`).join('');

const KINDS = {
  octopus: { pitch: 330, art: `
    <g class="wag">${limb('M-70 30 C-92 -14 -128 -18 -122 -54 C-118 -76 -92 -70 -98 -52', 21)}${dots([[-88, -4], [-108, -20], [-121, -42]])}</g>
    <g class="wag back">${limb('M70 30 C92 -14 128 -18 122 -54 C118 -76 92 -70 98 -52', 21)}${dots([[88, -4], [108, -20], [121, -42]])}</g>
    <g clip-path="url(#octoclip)"><rect x="-100" y="-150" width="200" height="200" fill="var(--b)"/>
      <path d="M34 -150 C74 -100 62 -20 12 50 H120 V-150 Z" fill="var(--s)"/>
      <ellipse cx="-34" cy="-108" rx="17" ry="11" fill="var(--l)" transform="rotate(-38 -34 -108)"/></g>
    <path d="M-64 40 C-84 -30 -78 -134 0 -136 C78 -134 84 -30 64 40" fill="none" stroke="${INK}" stroke-width="6"/>
    ${face(-74, 25, 18, -36, 17)}` },
  serpent: { pitch: 440, art: `
    <path d="M62 40 V8 A31 31 0 0 1 124 8 V40 Z" fill="var(--b)" stroke="${INK}" stroke-width="6"/>
    <path d="M80 -20 L92 -42 L106 -21 Z" fill="#ffe066" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-124 40 C-132 0 -112 -22 -128 -48 L-96 -44 C-88 -14 -84 10 -88 40 Z" fill="var(--b)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-112 -40 C-148 -44 -150 -68 -142 -78 C-128 -74 -118 -68 -112 -58 C-104 -68 -94 -74 -80 -76 C-74 -62 -80 -44 -112 -40 Z" fill="var(--l)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <g fill="#ffe066" stroke="${INK}" stroke-width="5" stroke-linejoin="round"><path d="M40 -66 L66 -54 L42 -38 Z"/><path d="M42 -30 L68 -16 L42 0 Z"/></g>
    <path d="M-40 40 C-34 0 -40 -40 -36 -80 H36 C42 -40 40 0 44 40 Z" fill="var(--b)" stroke="${INK}" stroke-width="6"/>
    <path d="M14 -76 H33 C39 -40 37 0 41 40 H18 C22 0 20 -40 14 -76 Z" fill="var(--s)"/>
    <g fill="none" stroke="var(--l)" stroke-width="7" stroke-linecap="round"><path d="M-22 -34 Q-4 -28 12 -34"/><path d="M-22 -12 Q-4 -6 12 -12"/></g>
    <g stroke="${INK}" stroke-width="5"><path d="M-34 -150 L-44 -182 M34 -150 L44 -182" stroke-width="13" stroke-linecap="round"/><circle cx="-45" cy="-184" r="11" fill="#ffe066"/><circle cx="45" cy="-184" r="11" fill="#ffe066"/></g>
    <path d="M-66 -112 C-66 -172 66 -172 66 -112 C78 -56 -78 -56 -66 -112 Z" fill="var(--b)" stroke="${INK}" stroke-width="6"/>
    <path d="M44 -146 C58 -112 48 -82 14 -71 C58 -70 70 -90 63 -112 C62 -128 54 -140 44 -146 Z" fill="var(--s)"/>
    <ellipse cx="-34" cy="-145" rx="12" ry="7" fill="var(--l)" transform="rotate(-24 -34 -145)"/>
    ${face(-118, 24, 17, -91, 14)}` },
  puffer: { pitch: 620, art: `
    <g fill="var(--l)" stroke="${INK}" stroke-width="5" stroke-linejoin="round">${[-150, -122, -94, -66, -38].concat([-178, -10]).map(a => `<path d="M64 -13 L92 0 L64 13 Z" transform="translate(0 -66) rotate(${a})"/>`).join('')}</g>
    <g class="wag"><path d="M-60 -52 C-96 -70 -108 -44 -100 -20 C-88 -14 -72 -22 -60 -32 Z" fill="var(--s)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>
    <g class="wag back"><path d="M60 -52 C96 -70 108 -44 100 -20 C88 -14 72 -22 60 -32 Z" fill="var(--s)" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/></g>
    <g clip-path="url(#puffclip)"><rect x="-80" y="-140" width="160" height="150" fill="var(--b)"/>
      <path d="M34 -140 C70 -96 58 -20 10 10 H90 V-140 Z" fill="var(--s)"/>
      <path d="M-80 -26 Q0 -56 80 -26 V10 H-80 Z" fill="#fff3d6"/>
      <ellipse cx="-34" cy="-112" rx="15" ry="9" fill="var(--l)" transform="rotate(-36 -34 -112)"/></g>
    <circle cy="-66" r="70" fill="none" stroke="${INK}" stroke-width="6"/>
    ${face(-80, 27, 20, -44, 15)}` },
};
const NAMES = Object.keys(KINDS);

/* ---------- Three places in the sea ---------- */
const slots = [0, 1, 2].map(i => {
  const g = make($('monsters'), `<ellipse cy="6" rx="112" ry="17" fill="#0a5470" opacity=".35"/>
    <g clip-path="url(#above)"><g class="body">${NAMES.map(n => `<g data-kind="${n}" display="none">${KINDS[n].art}</g>`).join('')}</g></g>
    <g class="foam" fill="none" stroke="#e9fbf7" stroke-linecap="round" stroke-width="8"><path d="M-114 9 Q-57 17 0 13 T114 9"/><path d="M-70 27 Q-20 35 40 30" stroke-width="5" opacity=".7"/></g>`);
  const slot = { i, g, body: g.querySelector('.body'), foam: g.querySelector('.foam'), x: 0, y: 0, s: 1, t: 0, state: 'away', wait: .2 + i * .45, phase: i * 2.1, kind: '' };
  return slot;
});
function appear(slot, kind) {
  slot.kind = kind; slot.state = 'rise'; slot.t = 0;
  slot.body.querySelectorAll('[data-kind]').forEach(k => k.setAttribute('display', k.dataset.kind === kind ? 'inline' : 'none'));
  const shown = slots.filter(o => o !== slot).map(o => o.colour);
  slot.colour = pick(COLOURS.filter(c => !shown.includes(c) && c !== slot.colour));
  ['--b', '--s', '--l'].forEach((v, n) => slot.g.style.setProperty(v, slot.colour[n]));
  slot.art = slot.body.querySelector(`[data-kind=${kind}]`);
  slot.pupils = [...slot.art.querySelectorAll('.pupil')];
  slot.wags = [...slot.art.querySelectorAll('.wag')];
  mood(slot, false);
}
function mood(slot, happy) {
  slot.art.querySelector('.calm').setAttribute('display', happy ? 'none' : 'inline');
  slot.art.querySelector('.happy').setAttribute('display', happy ? 'inline' : 'none');
}

/* ---------- Layout: the sea fills any screen ---------- */
let W = 1000, H = 700, unit = 1, sea = 250;
const boat = { x: 500, y: 600, dir: 1, turn: 1, aim: -.7, kick: 0, hop: 9, look: [1, 0] };
const RAINBOW = ['#f2574b', '#ff9a3d', '#ffdf4d', '#4fc878', '#46a5f0', '#9a63dd'];
let stripes = 0;
const waveLine = (y, high, w) => { let d = `M-10 ${y}`; for (let x = -10; x < w + 170; x += 160) d += ` q40 ${-high} 80 0 t80 0`; return d; };
function layout() {
  const w = innerWidth, h = innerHeight;
  unit = Math.min(w / 620, h / 520); W = w / unit; H = h / unit;
  for (const id of ['back', 'stage']) $(id).setAttribute('viewBox', `0 0 ${W} ${H}`);
  const tall = H > W * 1.25, tight = W < 800;
  sea = H * (tall ? .3 : .34);
  boat.x = W / 2; boat.y = H - Math.max(66, H * .1);
  const at = tall ? [[.25, .5, 1], [.72, .64, 1.08], [.68, .4, .88]] : tight ? [[.2, .62, .85], [.8, .62, .85], [.5, .5, .72]] : [[.18, .74, 1.05], [.82, .74, 1.05], [.5, .53, .85]];
  slots.forEach((s, i) => { s.x = at[i][0] * W; s.y = at[i][1] * H; s.s = at[i][2]; });
  [...slots].sort((a, b) => a.y - b.y).forEach(s => $('monsters').append(s.g));
  const cx = W * .5, R = Math.min(W * .47, sea * .92), band = R * .075;
  $('scene').innerHTML = `
    <rect width="${W}" height="${sea + 20}" fill="url(#sky)"/>
    <circle cx="${W * .14}" cy="${sea * .34}" r="62" fill="#fff2a8" opacity=".5"/><circle cx="${W * .14}" cy="${sea * .34}" r="42" fill="#ffd94a"/>
    <g id="rainbow" fill="none" stroke-width="${band + 1}">${RAINBOW.map((c, i) => { const r = R - i * band, len = Math.PI * r; return `<path class="stripe" d="M${cx - r} ${sea + 6} A${r} ${r} 0 0 1 ${cx + r} ${sea + 6}" stroke="${c}" stroke-dasharray="${len + 2} ${len + 20}" stroke-dashoffset="${i < stripes ? 0 : len + 4}"/>`; }).join('')}</g>
    ${[[.3, .22, 1], [.72, .42, 1.15], [.9, .16, .7]].map(([x, y, s], i) => `<g class="cloud c${i}"><g transform="translate(${x * W} ${sea * y + 14}) scale(${s})"><path d="M-62 18 A20 20 0 0 1 -48 -14 A30 30 0 0 1 6 -26 A24 24 0 0 1 46 -8 A15 15 0 0 1 58 18 Z" fill="#fff"/><path d="M-62 18 Q-30 6 58 6 L58 18 Z" fill="#d5eef5"/></g></g>`).join('')}
    <g transform="translate(${W * .84} ${sea + 4})">
      <path d="M-120 6 Q-80 -34 -20 -34 Q40 -58 84 -20 Q108 -10 130 6 Z" fill="#8bcf9a"/><path d="M-20 -34 Q40 -58 84 -20 Q108 -10 130 6 H10 Q40 -20 -20 -34 Z" fill="#6cb887"/>
      <path d="M-130 6 Q0 -16 142 6 Z" fill="#ffe3a3"/>
      <path d="M-34 -28 Q-26 -62 -36 -92" stroke="#b9824c" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M-36 -92 Q-70 -108 -84 -78 Q-60 -88 -36 -92 Q-60 -124 -20 -120 Q-30 -106 -36 -92 Q0 -116 12 -84 Q-12 -92 -36 -92 Q-14 -84 -12 -62 Q-28 -74 -36 -92 Z" fill="#46a86c"/></g>
    <rect y="${sea}" width="${W}" height="${H - sea}" fill="url(#sea)"/>
    ${[.12, .32, .55].map((f, i) => { const y = sea + (H - sea) * f; return `<path class="wave w${i}" d="${waveLine(y, 9 + i * 4, W)} V${H + 10} H-10 Z" fill="#0c6284" opacity=".16"/><path class="wave w${i}" d="${waveLine(y, 9 + i * 4, W)}" fill="none" stroke="#a5ecdf" stroke-width="${3 + i}" opacity=".5"/>`; }).join('')}`;
  $('front').innerHTML = `<g class="wave w3"><path d="${waveLine(boat.y + 14, 18, W)} V${H + 10} H-10 Z" fill="#0d5f82"/><path d="${waveLine(boat.y + 14, 18, W)}" fill="none" stroke="#d6f8f0" stroke-width="6"/></g>
    <g class="wave w4"><path d="${waveLine(boat.y + 46, 14, W)} V${H + 10} H-10 Z" fill="#0a4d6d"/></g>`;
}
function setStripes(n) {
  stripes = n;
  $('scene').querySelectorAll('.stripe').forEach((p, i) => p.setAttribute('stroke-dashoffset', i < n ? 0 : p.getAttribute('stroke-dasharray').split(' ')[0] * 1 + 2));
}

/* ---------- Bubbles, stars and cannonballs ---------- */
const bits = [];
const STAR = 'M0 -20 Q4 -4 20 0 Q4 4 0 20 Q-4 4 -20 0 Q-4 -4 0 -20 Z';
const BUBBLE = '<circle r="20" fill="#d9fbff" fill-opacity=".42" stroke="#fff" stroke-width="3.5"/><path d="M-11 -5 A12 12 0 0 1 -3 -12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>';
function bit(type, x, y, o) {
  if (bits.length > 110) return;
  const el = make($('bits'), type === 'star' ? `<path d="${STAR}" fill="${o.fill || '#f0d64a'}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
    : type === 'ball' ? `<circle r="17" fill="#f0d64a" stroke="${INK}" stroke-width="5"/><circle cx="-5" cy="-6" r="4" fill="#fff"/>` : BUBBLE);
  bits.push({ type, el, x, y, t: 0, ...o });
}
function bubbles(x, y, n, spread, size = 1) {
  for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), v = rnd(.2, 1) * spread; bit('bubble', x + Math.cos(a) * 18, y + Math.sin(a) * 18, { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, s: rnd(.35, 1.25) * size, life: rnd(1, 2.1) }); }
}
function stars(x, y, n, spread) {
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + .3; bit('star', x, y, { vx: Math.cos(a) * spread, vy: Math.sin(a) * spread, s: rnd(.6, 1.1), life: .8 }); }
}

/* ---------- Sound, all made here ---------- */
let audio = null, out = null, loud = true;
try { loud = localStorage.getItem('barney-boat-sound') !== 'off'; } catch {}
function wake() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audio) {
    audio = new Ctx(); out = audio.createGain(); out.gain.value = loud ? .32 : 0;
    const soft = audio.createBiquadFilter(), squeeze = audio.createDynamicsCompressor();
    soft.type = 'lowpass'; soft.frequency.value = 3200; out.connect(soft).connect(squeeze).connect(audio.destination);
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
function note(from, to, wait, len, type = 'sine', vol = .5) {
  if (!audio) return;
  const t = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
}
const say = {
  pew: () => { note(980, 190, 0, .2, 'triangle', .6); note(1500, 300, 0, .12, 'sine', .25); },
  giggle: p => { for (let i = 0; i < 6; i++) note(p * (1.25 - i * .03), p * (i % 2 ? 1.75 : 1.6), i * .13, .1, 'triangle', .5); },
  pop: () => { note(280, 1050, 0, .09, 'sine', .8); for (let i = 0; i < 5; i++) note(rnd(500, 800), rnd(1100, 1700), .06 + i * .07, .07, 'sine', .28); },
  plop: () => note(520, 170, 0, .14, 'sine', .5),
  hello: p => note(p * .6, p * 1.1, 0, .16, 'sine', .22),
  hooray: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => note(f, f * 1.005, i * .14, .3, 'triangle', .45)),
  boing: () => { note(260, 620, 0, .13, 'sine', .5); note(600, 330, .13, .16, 'sine', .35); },
};

/* ---------- Playing ---------- */
let quiet = 4, party = 0;
const heart = s => ({ x: s.x, y: s.y - (s.kind === 'serpent' ? 100 : 66) * s.s });
function muzzle() {
  const a = boat.aim, bx = boat.x + 84 * boat.dir, by = boat.y - 62;
  return { x: bx + Math.cos(a) * 60 * boat.dir, y: by + Math.sin(a) * 60 };
}
function pew(x, y, slot) {
  const dx = x - boat.x;
  if (Math.abs(dx) > 60) boat.dir = dx > 0 ? 1 : -1;
  boat.aim = Math.max(-1.75, Math.min(.12, Math.atan2(y - (boat.y - 62), (x - (boat.x + 84 * boat.dir)) * boat.dir)));
  const m = muzzle(), d = Math.hypot(x - boat.x, y - boat.y) || 1;
  boat.look = [dx / d, (y - boat.y) / d]; boat.kick = 1;
  if (bits.filter(b => b.type === 'ball').length < 7) {
    bit('ball', m.x, m.y, { x0: m.x, y0: m.y, x1: x, y1: y, slot, life: .42, s: 1 });
    bubbles(m.x, m.y, 3, 60, .5); say.pew();
  }
}
function tap(px, py) {
  quiet = 7;
  const x = px / unit, y = py / unit;
  if (Math.abs(x - boat.x) < 95 && y > boat.y - 130) { if (boat.hop > .7) { boat.hop = 0; say.boing(); stars(boat.x, boat.y - 120, 4, 130); } return; }
  // Small fingers miss: anything near a monster counts.
  let best = null, near = 175;
  for (const s of slots) { const h = heart(s), d = Math.hypot(x - h.x, y - h.y); if (d < near && s.state !== 'away') { near = d; best = s; } }
  if (best) { const h = heart(best); pew(h.x, h.y, best); } else pew(x, Math.min(y, boat.y - 20), null);
}
function land(b) {
  const s = b.slot;
  if (s && (s.state === 'idle' || s.state === 'rise')) {
    s.state = 'tickle'; s.t = 0; mood(s, true); say.giggle(KINDS[s.kind].pitch); stars(b.x, b.y, 5, 190);
  } else { bubbles(b.x, b.y, 7, 130, .7); say.plop(); }
}
function burst(s) {
  const h = heart(s);
  s.state = 'away'; s.t = 0; s.wait = rnd(.9, 1.5);
  bubbles(h.x, h.y, 20, 240); stars(h.x, h.y, 6, 300); say.pop();
  if (party > 0) return;
  setStripes(stripes + 1);
  if (stripes === RAINBOW.length) {
    party = 5; boat.hop = 0; setTimeout(say.hooray, 350);
    $('look').setAttribute('display', 'none'); $('cheer').setAttribute('display', 'inline');
  }
}

/* ---------- Every frame ---------- */
let last = 0, clock = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; clock += dt; quiet -= dt;
  const slow = calm.matches ? .25 : 1;

  if (party > 0) {
    const before = party; party -= dt;
    if (Math.floor(before * 5) !== Math.floor(party * 5) && party > 1.5) bit('bubble', rnd(0, W), H + 10, { vx: rnd(-20, 20), vy: rnd(-330, -180), s: rnd(.5, 1.5), life: 3 });
    if (boat.hop > .8 && party > 1.2) boat.hop = 0;
    if (party <= 0) {
      $('look').setAttribute('display', 'inline'); $('cheer').setAttribute('display', 'none');
      $('rainbow').style.opacity = 0;
      setTimeout(() => { setStripes(0); setTimeout(() => { $('rainbow').style.opacity = 1; }, 1100); }, 1700);
      party = -1;
    }
  }

  for (const s of slots) {
    s.t += dt;
    let up = 1, sx = 1, sy = 1, tilt = 0;
    if (s.state === 'away') {
      up = 0;
      if (s.t > s.wait) { const free = NAMES.filter(n => n !== s.kind && !slots.some(o => o !== s && o.state !== 'away' && o.kind === n)); appear(s, pick(free.length ? free : NAMES.filter(n => n !== s.kind))); say.hello(KINDS[s.kind].pitch); }
    }
    if (s.state === 'rise') { const k = Math.min(1, s.t / .7); up = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; if (k === 1) s.state = 'idle'; }
    if (s.state === 'tickle') {
      const k = s.t / .95;
      tilt = Math.sin(s.t * 26) * 7 * slow; sy = 1 + Math.sin(s.t * 34) * .05 * slow; sx = 2 - sy;
      if (k > .78) { const g = 1 + (k - .78) * 1.1; sx *= g; sy *= g; }
      if (k >= 1) { burst(s); up = 0; }
    }
    const bob = Math.sin(clock * 1.7 + s.phase) * 7 * slow;
    if (s.state === 'idle') tilt = Math.sin(clock * 1.2 + s.phase) * 3.5 * slow;
    s.g.setAttribute('transform', `translate(${s.x} ${s.y}) scale(${s.s})`);
    s.body.setAttribute('transform', `translate(0 ${(1 - up) * 260 + bob + 6}) rotate(${tilt}) scale(${sx} ${sy})`);
    s.body.setAttribute('display', up <= 0 ? 'none' : 'inline');
    s.foam.setAttribute('opacity', up <= 0 ? .45 : 1);
    s.foam.setAttribute('transform', `scale(${1 + Math.sin(clock * 2 + s.phase) * .05 * slow} 1)`);
    if (s.wags && up > 0) {
      const w = Math.sin(clock * (s.state === 'tickle' ? 20 : 2.6) + s.phase) * (s.state === 'tickle' ? 9 : 6) * slow;
      for (const el of s.wags) el.setAttribute('transform', `rotate(${el.classList.contains('back') ? -w : w})`);
      const dx = boat.x - s.x, dy = boat.y - 60 - s.y + 80, d = Math.hypot(dx, dy) || 1;
      for (const p of s.pupils) p.setAttribute('transform', `translate(${dx / d * 5} ${dy / d * 5})`);
    }
  }

  // The boat rocks, turns to its target and kicks back a little on each pew.
  boat.hop += dt; boat.kick = Math.max(0, boat.kick - dt * 5);
  boat.turn += (boat.dir - boat.turn) * Math.min(1, dt * 14);
  const turn = Math.abs(boat.turn) < .12 ? .12 * Math.sign(boat.turn || 1) : boat.turn;
  const jump = boat.hop < .6 ? Math.sin(boat.hop / .6 * Math.PI) * 46 : 0;
  $('boat').setAttribute('transform', `translate(${boat.x - boat.kick * 9 * boat.dir} ${boat.y + Math.sin(clock * 1.9) * 5 * slow}) rotate(${Math.sin(clock * 1.4) * 2.5 * slow})`);
  $('hull').setAttribute('transform', `scale(${turn} 1)`); $('hullback').setAttribute('transform', `scale(${turn} 1)`);
  $('barrel').setAttribute('transform', `rotate(${boat.aim * 180 / Math.PI}) translate(${-boat.kick * 12} 0)`);
  $('barney').setAttribute('transform', `translate(${-8 * boat.turn} ${-22 - jump})`);
  $('flag').setAttribute('transform', `translate(-62 -153) skewY(${Math.sin(clock * 4) * 6 * slow}) translate(62 153)`);
  for (const p of pupils) p.setAttribute('transform', `translate(${boat.look[0] * 2.4 - 2.4} ${boat.look[1] * 2.2 - .2})`);

  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.t += dt;
    const k = b.t / b.life; let s = b.s, fade = 1;
    if (b.type === 'ball') { const q = Math.min(1, k); b.x = b.x0 + (b.x1 - b.x0) * q; b.y = b.y0 + (b.y1 - b.y0) * q - Math.sin(q * Math.PI) * 70; }
    else {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 1.8 * dt;
      if (b.type === 'bubble') { b.vy += (-95 - b.vy) * Math.min(1, dt * 2); b.x += Math.sin(b.t * 5 + b.s * 9) * 14 * dt; s *= Math.min(1, b.t * 7); } else b.vy *= 1 - 1.8 * dt;
      fade = k > .75 ? (1 - k) * 4 : 1;
    }
    if (k >= 1) { b.el.remove(); bits.splice(i, 1); if (b.type === 'ball') land(b); continue; }
    b.el.setAttribute('transform', `translate(${b.x} ${b.y}) scale(${s})`);
    b.el.setAttribute('opacity', Math.max(0, fade));
  }

  // Nobody tapping for a while: a ring shows where to tap. No words needed.
  const target = slots.find(s => s.state === 'idle');
  if (quiet < 0 && target) {
    const h = heart(target), k = (clock * .8) % 1;
    $('hint').setAttribute('transform', `translate(${h.x} ${h.y}) scale(${(1.35 - k * .45) * target.s})`);
    $('hint').setAttribute('opacity', Math.sin(k * Math.PI) * .9);
  } else $('hint').setAttribute('opacity', 0);

  requestAnimationFrame(frame);
}

/* ---------- Fingers, mouse and keyboard ---------- */
addEventListener('pointerdown', e => {
  if (e.target.closest('#sound') || e.button > 0) return;
  wake(); tap(e.clientX, e.clientY);
});
addEventListener('pointerup', wake);
addEventListener('keydown', e => { // Any key is a pew, for keyboard bashers.
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /^(Tab|Escape|F\d+|Shift)$/.test(e.key) || e.target.closest?.('#sound')) return;
  e.preventDefault(); wake(); quiet = 7;
  const ready = slots.filter(s => s.state === 'idle');
  if (ready.length) { const s = pick(ready), h = heart(s); pew(h.x, h.y, s); }
});
for (const type of ['contextmenu', 'dblclick', 'gesturestart', 'touchmove', 'dragstart']) addEventListener(type, e => e.preventDefault(), { passive: false });
const showSound = () => $('sound').setAttribute('aria-pressed', loud);
$('sound').addEventListener('click', () => {
  loud = !loud; wake(); if (out) out.gain.value = loud ? .32 : 0; showSound();
  try { localStorage.setItem('barney-boat-sound', loud ? 'on' : 'off'); } catch {}
});
showSound();
addEventListener('resize', layout);
layout();
requestAnimationFrame(frame);
