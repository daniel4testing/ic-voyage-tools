// Barney's long wait: a one-button game for long waits, on barnacle.here/wait (site.js) and in Barnacle 2.0. One game for both.
// Jump over what's in the sea. There's more to it than that, but it's better to find out by playing.
// It draws on a canvas, keeps its best score and what was found in the browser (barney-wait-*), and sends nothing anywhere.
const BODY = `<div class="wg-stage" tabindex="-1">
  <canvas class="wg-sea" role="img" aria-label="Barney the barnacle in a small red boat, sailing right over the waves."></canvas>
  <div class="wg-hud"><div class="wg-score">0</div><div class="wg-best"></div></div>
  <div class="wg-trip" aria-hidden="true" hidden><i></i><b></b></div>
  <div class="wg-say" aria-live="polite"></div>
  <section class="wg-card wg-intro"><h2>Barney's long wait</h2><p>Press space or tap to jump.<br>Hold to jump higher.</p><ul class="wg-shelf"></ul><button class="wg-go" type="button">Set sail</button></section>
  <section class="wg-card wg-over" aria-live="polite" hidden><h2 class="wg-final">0</h2><p class="wg-verdict"></p><p class="wg-near"></p><ul class="wg-shelf"></ul><button class="wg-again" type="button">Sail again</button></section>
  <section class="wg-card wg-paused" aria-live="assertive" hidden><h2 class="wg-why">Paused</h2><p class="wg-whymore">Your game waits right here.</p><button class="wg-back" type="button">Back to the game</button></section>
  <section class="wg-card wg-won" aria-live="polite" hidden><svg class="wg-prize" viewBox="0 0 60 60"></svg><div><h2 class="wg-wonhead"></h2><p class="wg-wontext"></p><button class="wg-on" type="button">Sail on</button></div></section>
  <div class="wg-count" hidden></div>
</div>`;

/** Puts the game in `root` and starts it. `pause` is for when something in the real game needs you; `sleep` and `wakeUp` are for a window that hides it.
 *  `host.silent`: whether the app's own sounds are off. */
export function waitGame(root, host = {}) {
  root.classList.add('wait-game');
  root.insertAdjacentHTML('afterbegin', BODY);
  const $ = name => root.querySelector(`.wg-${name}`);
  const on = (where, what, fn) => where.addEventListener(what, fn);
  const INK = '#2a2208', TAU = Math.PI * 2;
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = l => l[Math.floor(Math.random() * l.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t * t * (3 - 2 * t);
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

  /* ---------- Barney: the locked drawing and his existing faces, never redrawn ---------- */
  const FACES = {
    calm: `<polygon points="14,84 33,50 39,50 27,84" fill="#a7aa8e"/><polygon points="27,84 39,50 46,50 42,84" fill="#c9caaf"/><polygon points="42,84 46,50 54,50 58,84" fill="#ebead5"/><polygon points="58,84 54,50 61,50 73,84" fill="#d9d9c1"/><polygon points="73,84 61,50 67,50 86,84" fill="#b3b59a"/><line x1="27" y1="84" x2="39" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="42" y1="84" x2="46" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="58" y1="84" x2="54" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="73" y1="84" x2="61" y2="50" stroke="#8d8f74" stroke-width="1.6"/><ellipse cx="50" cy="50" rx="15" ry="4.5" fill="#0f2633"/><g><circle cx="42.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><g><circle cx="44.9" cy="45.5" r="3.3" fill="#2a2208"/><circle cx="45.9" cy="44.2" r="1" fill="#fff"/></g></g><g><circle cx="57.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><g><circle cx="59.9" cy="45.5" r="3.3" fill="#2a2208"/><circle cx="60.9" cy="44.2" r="1" fill="#fff"/></g></g><path d="M33 50 L36.4 46 L39.8 50 L43.2 46 L46.6 50 L50 46 L53.4 50 L56.8 46 L60.2 50 L63.6 46 L67 50 L63 53 Q50 55.5 37 53 Z" fill="#ebead5" stroke="#2a2208" stroke-width="2" stroke-linejoin="round"/><path d="M14 84 L33 50 L67 50 L86 84 Z" fill="none" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M45 56 L41 79" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>`,
    cheer: `<path d="M20 26.5 L22.4 31.6 L27.5 34 L22.4 36.4 L20 41.5 L17.6 36.4 L12.5 34 L17.6 31.6 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path d="M80 23.75 L82.0 28.0 L86.25 30 L82.0 32.0 L80 36.25 L78.0 32.0 L73.75 30 L78.0 28.0 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path d="M68 15.5 L69.44 18.56 L72.5 20 L69.44 21.44 L68 24.5 L66.56 21.44 L63.5 20 L66.56 18.56 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><path d="M30 15.75 L31.36 18.64 L34.25 20 L31.36 21.36 L30 24.25 L28.64 21.36 L25.75 20 L28.64 18.64 Z" fill="#f0d64a" stroke="#2a2208" stroke-width="0.8"/><polygon points="14,84 33,50 39,50 27,84" fill="#a7aa8e"/><polygon points="27,84 39,50 46,50 42,84" fill="#c9caaf"/><polygon points="42,84 46,50 54,50 58,84" fill="#ebead5"/><polygon points="58,84 54,50 61,50 73,84" fill="#d9d9c1"/><polygon points="73,84 61,50 67,50 86,84" fill="#b3b59a"/><line x1="27" y1="84" x2="39" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="42" y1="84" x2="46" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="58" y1="84" x2="54" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="73" y1="84" x2="61" y2="50" stroke="#8d8f74" stroke-width="1.6"/><ellipse cx="50" cy="50" rx="15" ry="4.5" fill="#0f2633"/><g transform="translate(42.5 42) scale(1.35) translate(-42.5 -45)"><circle cx="42.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><path d="M38.3 47 Q42.5 40.4 46.7 47" fill="none" stroke="#2a2208" stroke-width="2.4" stroke-linecap="round"/></g><g transform="translate(57.5 42) scale(1.35) translate(-57.5 -45)"><circle cx="57.5" cy="45" r="6.8" fill="#fff" stroke="#2a2208" stroke-width="2.4"/><path d="M53.3 47 Q57.5 40.4 61.7 47" fill="none" stroke="#2a2208" stroke-width="2.4" stroke-linecap="round"/></g><path d="M33 50 L36.4 46 L39.8 50 L43.2 46 L46.6 50 L50 46 L53.4 50 L56.8 46 L60.2 50 L63.6 46 L67 50 L63 53 Q50 55.5 37 53 Z" fill="#ebead5" stroke="#2a2208" stroke-width="2" stroke-linejoin="round"/><path d="M14 84 L33 50 L67 50 L86 84 Z" fill="none" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M45 56 L41 79" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>`,
    sad: `<polygon points="14,84 33,50 39,50 27,84" fill="#a7aa8e"/><polygon points="27,84 39,50 46,50 42,84" fill="#c9caaf"/><polygon points="42,84 46,50 54,50 58,84" fill="#ebead5"/><polygon points="58,84 54,50 61,50 73,84" fill="#d9d9c1"/><polygon points="73,84 61,50 67,50 86,84" fill="#b3b59a"/><line x1="27" y1="84" x2="39" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="42" y1="84" x2="46" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="58" y1="84" x2="54" y2="50" stroke="#8d8f74" stroke-width="1.6"/><line x1="73" y1="84" x2="61" y2="50" stroke="#8d8f74" stroke-width="1.6"/><ellipse cx="50" cy="50" rx="15" ry="4.5" fill="#0f2633"/><g transform="translate(42.5 42) scale(1.35) translate(-42.5 -45)"><clipPath id="bnlid101"><circle cx="42.5" cy="45" r="6.8"/></clipPath><circle cx="42.5" cy="45" r="6.8" fill="#fff"/><circle cx="43.1" cy="47.6" r="3.1" fill="#2a2208" clip-path="url(#bnlid101)"/><polygon points="34.5,36 50.5,36 50.5,41.5 34.5,46.5" fill="#c9caaf" clip-path="url(#bnlid101)"/><line x1="35.5" y1="46.1875" x2="49.5" y2="41.8125" stroke="#2a2208" stroke-width="1.6" clip-path="url(#bnlid101)"/><circle cx="42.5" cy="45" r="6.8" fill="none" stroke="#2a2208" stroke-width="2.4"/></g><g transform="translate(57.5 42) scale(1.35) translate(-57.5 -45)"><clipPath id="bnlid102"><circle cx="57.5" cy="45" r="6.8"/></clipPath><circle cx="57.5" cy="45" r="6.8" fill="#fff"/><circle cx="56.9" cy="47.6" r="3.1" fill="#2a2208" clip-path="url(#bnlid102)"/><polygon points="49.5,36 65.5,36 65.5,46.5 49.5,41.5" fill="#c9caaf" clip-path="url(#bnlid102)"/><line x1="50.5" y1="41.8125" x2="64.5" y2="46.1875" stroke="#2a2208" stroke-width="1.6" clip-path="url(#bnlid102)"/><circle cx="57.5" cy="45" r="6.8" fill="none" stroke="#2a2208" stroke-width="2.4"/></g><path d="M33.5 54 q-3.6 5.4 0 8.2 q3.6 -2.8 0 -8.2 Z" fill="#9fd3f0" stroke="#2a2208" stroke-width="1.1"/><path d="M33 50 L36.4 46 L39.8 50 L43.2 46 L46.6 50 L50 46 L53.4 50 L56.8 46 L60.2 50 L63.6 46 L67 50 L63 53 Q50 55.5 37 53 Z" fill="#ebead5" stroke="#2a2208" stroke-width="2" stroke-linejoin="round"/><path d="M14 84 L33 50 L67 50 L86 84 Z" fill="none" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M45 56 L41 79" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" opacity="0.55"/>`,
  };
  const faces = {};
  for (const k in FACES) {
    const img = new Image();
    img.onload = () => { const c = document.createElement('canvas'); c.width = 460; c.height = 400; c.getContext('2d').drawImage(img, 0, 0, 460, 400); faces[k] = c; };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="460" height="400" viewBox="4 10 92 80">${FACES[k]}</svg>`);
  }

  /* ---------- Rules. Heights are measured away from the surface: up when sailing, down when capsized. ---------- */
  const AHEAD = 470;                       // sea in view in front of the boat, the same on every screen
  const START = 255, TOP = 540, GAIN = 3.6; // speed, and how fast it grows each second
  const LEAP = 560, HOLD = 1400, FALL = 1750, CUT = 3000;
  const BOAT = { half: 23, tall: 32 };
  const NEED = 3;                          // bubbles that turn the boat back over
  const THINGS = {                         // w: width, lo to hi: the heights it fills
    rock: { w: 32, lo: 0, hi: 29 }, rocks: { w: 62, lo: 0, hi: 33, from: 90 }, fin: { w: 32, lo: 0, hi: 27 },
    keg: { w: 25, lo: 0, hi: 25 }, tentacle: { w: 20, lo: 0, hi: 48, from: 60 }, gull: { w: 28, lo: 66, hi: 90, from: 220 },
    ghost: { w: 34, lo: 0, hi: 40 }, skull: { w: 26, lo: 0, hi: 28 }, grab: { w: 20, lo: 0, hi: 48 },
    jelly: { w: 28, lo: 0, hi: 37 }, mine: { w: 28, lo: 0, hi: 32 }, anchor: { w: 22, lo: 0, hi: 50 }, keel: { w: 60, lo: 0, hi: 25 }, angler: { w: 36, lo: 68, hi: 94, from: 220 },
  };
  const ABOVE = ['rock', 'rocks', 'fin', 'keg', 'tentacle', 'gull'], BELOW = ['jelly', 'mine', 'anchor', 'keel', 'angler'];


  /* ---------- The endings. Each one found leads to the next; the last one is a secret with no signpost. ---------- */
  const ENDS = {
    atlantis: { name: 'Atlantis', far: 75000, head: 'Atlantis, at last!', text: 'It was here the whole time. Barney gets a golden sail, and he keeps it.', things: ABOVE },
    kraken: { name: 'The Kraken', far: 45000, finale: 11, head: 'Can we keep it?', text: 'The Kraken gave up and made friends. Barney gets a tentacle for his bow.', things: ['tentacle', 'tentacle', 'rock', 'keg', 'rocks', 'gull'] },
    haunted: { name: 'Haunted Seas', far: 40000, finale: 11, top: 440, head: 'Boo to you too!', text: 'The ghosts had never had a visitor. They lend Barney a lantern for the way.', things: ['ghost', 'ghost', 'skull', 'rocks', 'gull'] },
    home: { name: 'Home', head: 'Barney is home', text: 'Everybody he knows hangs around down here. One of them comes along for the ride.' },
  };
  /* Each stretch is a little quicker than the last and has a quirk of its own. The first has none; the open sea after them all has every one. */
  const STRETCH = {
    atlantis: { start: 255, tight: 1 },
    kraken: { start: 280, tight: .96, hide: .6, hint: 'Something hides under the water here. Watch for bubbles.' },
    haunted: { start: 295, tight: .94, hint: "Ghosts can't make up their minds. Some want jumping, some don't." },
    '': { start: 310, tight: .92, hide: .5, dash: .7, hint: 'The open sea: all of it at once, and the sharks are hungry.' },
  };
  const WILD = [...ABOVE, 'fin', 'ghost'];
  const ORDER = ['atlantis', 'kraken', 'haunted'], DEEP = 45; // seconds upside down that lead home
  let found = [];
  try { found = JSON.parse(store.get('barney-wait-found') || '[]').filter(k => ENDS[k]); } catch {}
  const nextEnd = () => ORDER.find(k => !found.includes(k)) || '';
  let best = +store.get('barney-wait-best') || 0;
  let S;
  const fresh = mode => ({ mode, t: 0, score: 0, speed: START, h: 0, v: 0, air: false, held: false, under: false, roll: 0, turning: false,
    stop: 0, next: 1.3, last: '', since: 0, got: 0, things: [], bubbles: [], bits: [], far: 0, face: 'calm', faceT: 0, sink: 0, ended: 0, record: best,
    leg: nextEnd(), dist: 0, low: 0, finale: 0, big: false, arr: null, past: null, mood: 0, dark: 0, beast: 0, look: '' });
  S = fresh('intro');

  function press() {
    if (S.mode === 'run' && !S.turning && !S.arr) { S.want = .11; S.held = true; }
  }
  function release() { S.held = false; }
  function jump() { S.v = LEAP; S.air = true; S.want = 0; play.jump(S.under); splash(0, 5, S.under); }

  function spawn() {
    const leg = ENDS[S.leg], krakens = S.big && S.leg === 'kraken';
    const list = (krakens ? [S.under ? 'grab' : 'tentacle'] : S.under ? BELOW : leg ? leg.things : WILD).filter(k => (THINGS[k].from || 0) <= S.score && !(!krakens && k === S.last && Math.random() < .7));
    const kind = pick(list), d = THINGS[kind];
    S.last = kind;
    const x = AHEAD + 45 + d.w / 2;
    const way = STRETCH[S.leg], o = { kind, x, ...d, seed: Math.random() };
    if (kind === 'tentacle' && Math.random() < (S.big ? .35 : way.hide || 0)) o.hidden = true;                       // only bubbles until it's near
    if (kind === 'ghost') { o.high = Math.random() < .45; float(o); }                                                 // settles low (jump) or high (don't)
    if (kind === 'fin' && Math.random() < (way.dash || 0)) { o.dash = 85; o.x += S.speed * .4; }                      // swims at you, so it starts further out
    S.things.push(o);
    const quick = clamp((S.speed - START) / (TOP - START), 0, 1);
    let gap = rnd(1.2 - quick * .15, 2 - quick * .45) + d.w / S.speed;
    gap = Math.max(1.02, gap * way.tight); if (o.dash) gap += .4;
    if (S.big) { S.finale--; gap = rnd(1.05, 1.4); }
    if (S.under && ++S.since >= 2) {
      S.since = 0;
      if (d.hi < 38 && d.w < 50 && Math.random() < .5) S.bubbles.push({ x, h: 130, seed: Math.random() });
      else { S.bubbles.push({ x: x + S.speed * 1.15, h: 88, seed: Math.random() }); gap = Math.max(gap, 2.3); }
    }
    S.next = gap;
  }
  function float(o) { const k = ease(clamp((S.speed * 1.5 - o.x) / (S.speed * .7), 0, 1)); o.lo = 28 + ((o.high ? 58 : 0) - 28) * k; o.hi = o.lo + 40; if (o.lo < .5) o.lo = 0; }
  const hits = o => Math.abs(o.x) < o.w / 2 + BOAT.half && S.h < o.hi && S.h + BOAT.tall > o.lo;

  function turnOver(under) {
    S.under = under; S.turning = true; S.got = 0; S.since = 0; S.next = 1.75; S.last = ''; S.want = 0; S.held = false;
    S.things.forEach(o => o.gone = 1); S.bubbles.forEach(o => o.gone = 1);
  }
  /* The end of a voyage: the sea clears, the place comes into view and the boat stops beside it. */
  function arrive(id) {
    S.things.forEach(o => o.gone = Math.min(o.gone ?? 1, 1)); S.bubbles.forEach(o => o.gone = Math.min(o.gone ?? 1, 1));
    if (S.under && id !== 'home') { S.under = false; S.turning = true; }
    S.arr = { id, t: 0, fire: 0 }; S.want = 0; S.held = false; S.finale = 0; S.big = false; S.low = 0; speak('');
  }
  function party() {
    const { id } = S.arr, e = ENDS[id], isNew = !found.includes(id);
    S.mode = 'won'; S.wonAt = S.t;
    if (isNew) { found.push(id); store.set('barney-wait-found', JSON.stringify(found)); }
    $('prize').innerHTML = PRIZE[id]; $('wonhead').textContent = e.head; $('wontext').textContent = e.text;
    $('won').hidden = false; shelves();
  }
  function sailOn() {
    if (S.mode !== 'won' || S.t - S.wonAt < .6) return;
    $('won').hidden = true;
    S.past = { id: S.arr.id, x: PLACE }; S.arr = null; S.mode = 'run'; S.leg = nextEnd(); S.dist = 0; S.low = 0; S.next = 1.6; S.last = '';
    S.speed = Math.min(S.speed, 370); speak(STRETCH[S.leg].hint || '', 4); S.got = 0; S.since = 0;
    if (S.under) { turnOver(false); play.up(); }
  }
  function crash() {
    S.stop = .13; S.shake = .4;
    splash(0, 22, S.under);
    if (!S.under) {
      play.splash(); mood('sad', .7); turnOver(true);
      speak('Splash! Good thing barnacles live upside down.', 2.4, `Double points! Catch ${NEED} bubbles to flip back.`);
    } else {
      play.end(); S.mode = 'over'; S.ended = 0; S.face = 'sad'; S.faceT = 1e9; speak('');
      const n = Math.floor(S.score), won = n > S.record;
      if (won) { best = n; store.set('barney-wait-best', n); }
      $('final').textContent = n;
      $('verdict').textContent = won && S.record ? `Your best yet. The old one was ${S.record}.` : won ? 'That is the score to beat.' : `Your best is ${best}.`;
      $('best').textContent = `Best ${best}`;
      const to = ENDS[S.leg];
      $('near').textContent = to ? (S.big ? 'So close! Barney was right there.' : `Barney was ${Math.floor(S.dist / to.far * 100)}% of the way${S.leg === 'atlantis' ? ' to Atlantis' : ' to somewhere new'}.`)
        : found.includes('home') ? '' : 'One place left. What if Barney never came back up?';
    }
  }
  function mood(face, t) { S.face = face; S.faceT = t; }

  function step(dt) {
    S.t += dt;
    if (S.shake > 0) S.shake -= dt;
    if (S.stop > 0) { S.stop -= dt; return; }
    for (const b of S.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; }
    S.bits = S.bits.filter(b => b.t < b.life);
    if ((S.faceT -= dt) < 0) S.face = 'calm';
    const roll = S.under ? 1 : 0;
    if (S.roll !== roll) { S.roll = clamp(S.roll + (roll ? 1 : -1) * dt / .95, 0, 1); if (S.roll === roll) S.turning = false; }
    const theme = S.leg === 'kraken' || S.leg === 'haunted' ? S.leg : '';
    if (theme && !S.look) S.look = theme;
    const same = theme && theme === S.look; S.mood = clamp(S.mood + (same ? dt : -dt) / 2.5, 0, 1); if (!S.mood && !same) S.look = theme;
    S.dark = clamp(S.dark + (S.big && S.leg === 'haunted' ? dt : -dt) / 1.6, 0, 1);
    S.beast = clamp(S.beast + ((S.big || S.arr) && S.leg === 'kraken' && (!S.arr || S.arr.id === 'kraken') ? dt : -dt) / 1.4, 0, 1);
    if (S.arr) {
      S.arr.t += dt;
      if ((S.arr.fire -= dt) < 0 && S.arr.t > 2.1) { S.arr.fire = rnd(.25, .6); burst(rnd(-20, 420), S.under ? rnd(110, 230) : -rnd(120, 250)); if (S.arr.t < 9) play.pop(); }
      if (S.arr.t > 2.1) mood('cheer', 1);
      if (S.mode === 'run' && S.arr.t > 2.2 && !S.arr.sang) { S.arr.sang = true; play.party(); }
      if (S.mode === 'run' && S.arr.t > 3.6) party();
    }
    const run = S.mode === 'run', stopping = S.arr ? Math.max(0, 1 - S.arr.t / 2.6) : 1, go = S.mode === 'won' ? 0 : run ? S.speed * stopping : S.mode === 'intro' ? 90 : S.speed * Math.max(0, 1 - S.ended * 1.6);
    S.far += go * dt; if (S.past && (S.past.x -= go * dt) < -view.boat - 400) S.past = null;
    for (const o of S.things) { o.x -= (go + (o.dash && go ? o.dash : 0)) * dt; if (o.high !== undefined) float(o); if (o.gone) o.gone -= dt * 2.2; }
    for (const o of S.bubbles) { o.x -= go * dt; if (o.gone) o.gone -= dt * 2.2; }
    const keep = o => o.x > -view.boat - 80 && (o.gone === undefined || o.gone > 0);
    S.things = S.things.filter(keep); S.bubbles = S.bubbles.filter(keep);
    if (S.mode === 'over') {
      S.ended += dt; S.sink += dt;
      if (S.ended >= .75 && $('over').hidden) $('over').hidden = false;
      S.h += 16 * dt;
      return;
    }
    if (!run) return;
    const was = S.score;
    if (S.arr) { if (S.air) { S.v -= FALL * dt; S.h = Math.max(0, S.h + S.v * dt); if (!S.h) { S.v = 0; S.air = false; } } return; }
    const cap = ENDS[S.leg]?.top || TOP; S.speed = S.speed > cap ? Math.max(cap, S.speed - 60 * dt) : Math.min(cap, S.speed + GAIN * dt);
    S.dist += S.speed * dt;
    if (S.under && !S.turning) { if ((S.low += dt) > DEEP && !found.includes('home')) return arrive('home'); } else if (!S.under) S.low = 0;
    const leg = ENDS[S.leg];
    if (leg && !S.big && S.dist > leg.far) { S.big = true; S.finale = leg.finale || 0; S.next = leg.finale ? 2.6 : 99; if (leg.finale) { play.rumble(); speak(S.leg === 'kraken' ? 'Something big is coming up...' : 'The lights go out...', 2.4); } }
    if (S.big && S.finale <= 0 && !S.turning && !S.things.some(o => o.gone === undefined && o.x > -70)) return arrive(S.leg);
    S.score += S.speed * dt / 26 * (S.under ? 2 : 1);
    if (Math.floor(was / 100) < Math.floor(S.score / 100)) { play.hundred(); mood('cheer', .9); }
    if (S.want > 0) { S.want -= dt; if (!S.air && !S.turning) jump(); }
    if (S.air) {
      S.v -= (S.v > 0 ? (S.held ? HOLD : CUT) : FALL) * dt; S.h += S.v * dt;
      if (S.h <= 0) { S.h = 0; S.v = 0; S.air = false; splash(0, 7, S.under); }
    }
    if ((S.next -= dt) <= 0 && !(S.big && S.finale <= 0)) spawn();
    if (S.turning) return;
    for (const b of S.bubbles) if (!b.gone && !b.taken && Math.abs(b.x) < 34 && S.h < b.h + 26 && S.h + BOAT.tall > b.h - 26) {
      b.taken = true; b.gone = .25; S.got++; mood('cheer', .5); play.bubble(S.got); fizz(b.x, b.h, 9);
      if (S.got >= NEED) { turnOver(false); play.up(); mood('cheer', 1.6); splash(0, 22, false); speak('Up we go!', 1.6); return; }
    }
    for (const o of S.things) if (!o.gone && hits(o)) { crash(); return; }
  }

  /* ---------- Drops and fizz ---------- */
  function splash(x, n, under) { for (let i = 0; i < n; i++) S.bits.push({ x: x + rnd(-26, 26), y: 0, vx: rnd(-90, 60) - 40, vy: (under ? 1 : -1) * rnd(60, 210) * (n > 10 ? 1.4 : .7), g: under ? -260 : 620, r: rnd(1.5, 4.5), t: 0, life: rnd(.35, .7), under }); }
  function fizz(x, h, n) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU); S.bits.push({ x, y: h, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, g: -120, r: rnd(2, 5), t: 0, life: rnd(.4, .8), under: true }); } }

  const PAPER = ['#ffd94a', '#f26d9f', '#4fc878', '#46a5f0', '#ffffff', '#ff9640'];
  function burst(x, y) { const c = pick(PAPER); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, v = rnd(70, 130); S.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 90, r: rnd(2, 3.6), t: 0, life: rnd(.7, 1.2), c }); } }

  /* ---------- Words on the sea ---------- */
  let talk = [];
  function speak(text, secs = 2, then) { talk = then ? [{ text, secs }, { text: then, secs: 4 }] : text ? [{ text, secs }] : []; $('say').textContent = text; }
  function talkOn(dt) { if (talk.length && (talk[0].secs -= dt) <= 0) { talk.shift(); $('say').textContent = talk.length ? talk[0].text : ''; } }

  /* ---------- Drawing ---------- */
  const cv = $('sea'), g = cv.getContext('2d');
  let view = { s: 1, w: 560, h: 400, boat: 90, dpr: 1 };
  function size() {
    const r = $('stage').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2.5);
    const s = Math.min(r.width / (AHEAD + 90), r.height / 400) || 1;
    cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
    view = { s: s * dpr, w: r.width / s, h: r.height / s, boat: r.width / s - AHEAD, dpr };
  }
  const mix = (a, b, t) => { const p = c => c[0] === 'r' ? c.slice(4, -1).split(',').map(Number) : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t))})`; };
  const DAY = [ // sky top, sky low, far land, near land, sea top, sea deep, light, cloud
    ['#4fb9ea', '#c9f1ee', '#9fd6cf', '#6cb887', '#2cb5bd', '#0b4f6d', '#ffe27a', '#ffffff'],
    ['#e8637a', '#ffd08a', '#c97f8d', '#7d4a6e', '#d9736b', '#4a2455', '#fff1b8', '#ffd9c4'],
    ['#0d1d42', '#3b5a8c', '#2a4270', '#14264a', '#1d5a80', '#071a33', '#f6f3df', '#51699b'],
    ['#7f8fdc', '#ffd3c9', '#a9a5d4', '#6f8fa8', '#4fa7bd', '#173f66', '#fff0c4', '#fff0ee'],
  ];
  const LOOKS = { kraken: ['#3a3f66', '#a88fb0', '#6d6a92', '#454571', '#4a5f8f', '#191a3d', '#e9dff5', '#7a7ba3'], haunted: ['#0b1220', '#2f5a57', '#1f3f45', '#12282f', '#20504f', '#061418', '#d8ffe9', '#33524f'] };
  function palette() {
    const p = S.score / 300, i = Math.floor(p) % 4, f = ease(clamp((p % 1 - .75) * 4, 0, 1));
    const look = LOOKS[S.look], m = look ? ease(S.mood) : 0, c = DAY[i].map((v, n) => mix(v, DAY[(i + 1) % 4][n], f)), n = i === 2 ? 1 - f : i === 1 ? f : 0;
    return { c: m ? c.map((v, k) => mix(v, look[k], m)) : c, night: n + ((S.look === 'haunted' ? 1 : S.look === 'kraken' ? 0 : n) - n) * m };
  }
  const paths = {}, P = d => paths[d] || (paths[d] = new Path2D(d));
  function shape(d, fill, line = 2.4, stroke = INK) { const p = P(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { g.lineWidth = line; g.strokeStyle = stroke; g.lineJoin = g.lineCap = 'round'; g.stroke(p); } }
  function dot(x, y, r, fill, line = 0, stroke = INK) { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(); } }
  function at(x, y, sx, sy, fn) { g.save(); g.translate(x, y); g.scale(sx, sy); fn(); g.restore(); }
  const loop = (x, span) => ((x % span) + span) % span;
  const swell = x => Math.sin((x + S.far) / 38) * 2.6 + Math.sin((x + S.far * .6) / 17 + S.t) * 1.1;
  const googly = (x, y, r) => { dot(x, y, r, '#fff', 2); dot(x - r * .3, y, r * .48, INK); };

  const ART = { // drawn at the waterline, sailing right way up; the ones below hang down
    rock() { shape('M-24 8 L-17 -15 L-6 -30 L6 -24 L15 -27 L24 8 Z', '#8a8f9c'); shape('M6 -24 L15 -27 L24 8 H4 Z', '#666b7a', 0); shape('M-14 -13 L-6 -25', null, 2.6, '#c3c8d2'); shape('M-24 8 L-17 -15 L-6 -30 L6 -24 L15 -27 L24 8 Z'); },
    rocks() { at(-17, 0, .92, .9, ART.rock); at(17, 0, -1, 1.12, ART.rock); },
    fin(o) { if (o.dash) for (const i of [0, 1, 2]) shape(`M${24 + i * 13} ${3 - i} q7 -5 13 0`, null, 3, '#fff'); g.rotate(Math.sin(S.t * 7 + o.seed * 9) * .05); shape('M-17 7 C-12 -8 -14 -22 -23 -29 C0 -31 14 -14 18 7 Z', '#6d8494'); shape('M2 -20 C10 -12 14 -2 18 7 H4 C6 -4 6 -12 2 -20 Z', '#516675', 0); shape('M-17 7 C-12 -8 -14 -22 -23 -29 C0 -31 14 -14 18 7 Z'); },
    keg(o) { g.rotate(Math.sin(S.t * 3 + o.seed * 9) * .1); shape('M-14 9 Q-18 -9 -13 -23 H13 Q18 -9 14 9 Z', '#a4622f'); shape('M5 -23 H13 Q18 -9 14 9 H4 Q9 -8 5 -23 Z', '#7d4720', 0); shape('M-15 -16 H15 M-16 0 H16', null, 4, '#c9cdd2'); shape('M-14 9 Q-18 -9 -13 -23 H13 Q18 -9 14 9 Z'); shape('M0 -23 Q1 -30 7 -31', null, 2.2); dot(8, -32, 2.6 + Math.sin(S.t * 30) * .8, '#ffc93c', 1.4, '#e4513a'); },
    tentacle(o) {
      const rise = o.hidden ? clamp((S.speed * .88 - o.x) / (S.speed * .16), 0, 1) : clamp((AHEAD + 20 - o.x) / 150, 0, 1), sway = Math.sin(S.t * 4 + o.seed * 9) * 2;
      if (rise < 1 && o.hidden) for (let i = 0; i < 5; i++) { const b = (S.t * 1.7 + i / 5) % 1; dot(-18 + i * 9, 5 - b * 21, 2.6 + b * 3.4, '#d9fbffcc', 1.6, '#fff'); }
      if (!rise) return;
      g.translate(0, (1 - ease(rise)) * 52);
      const d = 'M-13 14 C-15 -14 -13 -30 -4 -42 C4 -52 17 -46 13 -37 C10 -31 3 -35 1 -28 C-1 -14 8 -4 12 14 Z';
      g.rotate(sway * .02); shape(d, '#9a63dd'); [[-3, -4], [-6, -16], [-4, -28]].forEach(([x, y]) => dot(x, y, 2.6, '#e4c9ff', 1.2)); shape(d);
    },
    gull(o) { const f = Math.sin(S.t * 11 + o.seed * 9) * 9; g.translate(0, -78); shape(`M-3 -2 Q4 ${(-16 - f).toFixed(0)} 22 ${(-13 - f).toFixed(0)} Q15 -4 6 3 Z`, '#c4d3dc'); shape('M-17 1 C-14 -9 -2 -9 6 -4 Q15 -4 21 -7 Q18 6 5 8 C-6 10 -15 9 -17 1 Z', '#fff'); shape('M-16 -1 L-26 2 L-16 5 Z', '#ff9d3a', 2); dot(-10, -1, 1.8, INK); shape(`M0 0 Q-2 ${(-14 - f).toFixed(0)} 14 ${(-18 - f).toFixed(0)} Q13 -5 8 3 Z`, '#e8f1f5'); },
    grab(o) { g.scale(1, -1); ART.tentacle(o); },
    ghost(o) { g.translate(0, Math.sin(S.t * 4 + o.seed * 9) * 2 - 2 - (o.lo || 0)); g.globalAlpha *= .88; shape('M-18 6 C-22 -46 22 -46 18 6 Q13 -1 9 6 Q4 -1 0 6 Q-4 -1 -9 6 Q-13 -1 -18 6 Z', '#dffbf0'); shape('M7 -31 C22 -26 18 -6 18 6 Q13 -1 9 6 C12 -10 14 -22 7 -31 Z', '#a9dccb', 0); dot(-7, -19, 3.2, INK); dot(4, -19, 3.2, INK); g.beginPath(); g.ellipse(-2, -9, 3.4, 4.6, 0, 0, TAU); g.fillStyle = INK; g.fill(); },
    skull(o) { g.rotate(Math.sin(S.t * 3 + o.seed * 9) * .12); shape('M-9 -7 H9 V4 H-9 Z', '#d9d9c1'); shape('M-14 -14 C-16 -34 16 -34 14 -14 C14 -8 9 -6 8 -5 H-8 C-9 -6 -14 -8 -14 -14 Z', '#ebead5'); dot(-6, -15, 4, INK); dot(5, -15, 4, INK); dot(-6, -15, 1.6, '#7dffc0'); dot(5, -15, 1.6, '#7dffc0'); shape('M-4 -5 V1 M1 -5 V1 M6 -5 V1', null, 1.8); },
    jelly(o) { const w = Math.sin(S.t * 5 + o.seed * 9) * 2.5; [-9, -3, 3, 9].forEach((x, i) => shape(`M${x} 14 Q${(x + (i % 2 ? w : -w)).toFixed(1)} 26 ${x} 38`, null, 4, i % 2 ? '#ffb3d3' : '#f26d9f')); shape('M-17 17 C-20 -9 20 -9 17 17 Q12 12 8 17 Q4 12 0 17 Q-4 12 -8 17 Q-12 12 -17 17 Z', '#f26d9f'); shape('M-10 6 Q-8 0 -2 -1', null, 3, '#ffd0e2'); googly(-6, 9, 3.4); googly(4, 9, 3.4); },
    mine() { for (let i = 0; i < 8; i++) { g.save(); g.translate(0, 14); g.rotate(i * TAU / 8); shape('M-4 -13 L0 -20 L4 -13 Z', '#2f3d49', 2); g.restore(); } dot(0, 14, 14, '#45596a', 2.4); shape('M-8 8 Q-5 3 1 3', null, 3, '#8ea5b6'); dot(0, 15, 4, S.t % .7 < .35 ? '#ff5a45' : '#8b2c25', 2); },
    anchor() { shape('M0 -6 V44', null, 8); shape('M0 -6 V44', null, 4, '#b8c2c9'); shape('M-9 14 H9', null, 7); shape('M-9 14 H9', null, 3, '#b8c2c9'); shape('M-16 32 Q-12 48 0 49 Q12 48 16 32', null, 8.5); shape('M-16 32 Q-12 48 0 49 Q12 48 16 32', null, 4, '#b8c2c9'); shape('M-21 34 L-16 26 L-10 33 Z M21 34 L16 26 L10 33 Z', '#b8c2c9', 2); shape('M0 -8 V-24', null, 3, '#8a6a45'); },
    keel() { shape('M-40 -16 H40 Q36 20 14 25 H-20 Q-37 18 -40 -16 Z', '#7a4b27'); shape('M-37 4 H37 M-31 15 H31', null, 2, '#573215'); shape('M-40 -16 H40 L39 -7 H-39 Z', '#d1b82a'); dot(-18, 10, 3.4, '#b9bda0', 1.4); dot(-8, 18, 2.8, '#d9d9c1', 1.3); dot(17, 9, 3.2, '#b9bda0', 1.4); },
    angler(o) { g.translate(0, 81 + Math.sin(S.t * 3 + o.seed * 9) * 2); shape('M16 0 L30 -11 L27 0 L30 11 Z', '#3b2f63'); shape('M-22 4 C-20 -17 14 -19 19 0 C15 17 -14 18 -22 4 Z', '#584891'); shape('M-22 4 L-5 6 L-17 12 Z', '#1a1330', 2); shape('M-18 5 L-16 9 L-13 6 L-11 9 L-8 6', '#fff', 1.2); googly(-8, -4, 4.6); shape('M-3 -14 Q-10 -27 -25 -19', null, 2.2); g.globalAlpha *= .35; dot(-26, -16, 11, '#ffe27a'); g.globalAlpha /= .35; dot(-26, -16, 4.2, '#fff3b0', 1.6); },
  };

  const HULL = 'M-120 -44 Q-20 -30 92 -46 L132 -66 Q122 8 72 38 L-74 38 Q-112 10 -120 -44 Z';
  const KEEP = { // what Barney brought back, on the boat for good (drawn at the boat's own size)
    sail: () => { shape('M-85 -164 Q-158 -128 -162 -52 Q-122 -66 -85 -56 Z', '#f0c93a', 5); shape('M-96 -142 Q-138 -112 -146 -72', null, 7, '#fff0a0'); },
    tentacle: () => { shape('M96 -46 C108 -70 104 -92 124 -104 C142 -112 154 -92 142 -84 C132 -80 132 -92 126 -84 C118 -70 128 -56 122 -42 Z', '#9a63dd', 5); [[112, -62], [112, -78], [122, -92]].forEach(([x, y]) => dot(x, y, 5, '#e4c9ff', 2.5)); },
    lantern: () => { shape('M-78 -150 H-44 V-138', null, 9); shape('M-78 -150 H-44 V-138', null, 4, '#c98a4b'); const a = g.globalAlpha; g.globalAlpha = a * (.28 + Math.sin(S.t * 6) * .05); dot(-44, -118, 44, '#7dffc0'); g.globalAlpha = a; shape('M-56 -136 H-32 L-30 -104 H-58 Z', '#7dffc0', 5); shape('M-58 -136 H-30 M-60 -103 H-28', null, 7); },
    friend: () => { if (faces.calm) g.drawImage(faces.calm, 40, -36, 62, 54); },
  };
  function drawBoat(y, sy) {
    g.save(); g.translate(view.boat, y); g.scale(1, sy);
    g.rotate(clamp(-S.v / 2600, -.2, .2) + (S.air ? 0 : Math.sin(S.t * 3) * .035)); g.translate(0, -3); g.scale(.3, .3);
    shape('M-78 -40 V-170', null, 13); shape('M-78 -40 V-170', null, 6, '#c98a4b');
    const f = (Math.sin(S.t * 9) * 5).toFixed(0); shape(`M-82 -168 Q-108 ${-160 - f} -136 ${-150 + +f} Q-108 -138 -82 -128 Z`, '#f0d64a', 5);
    if (found.includes('atlantis')) KEEP.sail();
    if (found.includes('haunted')) KEEP.lantern();
    if (found.includes('kraken')) KEEP.tentacle();
    const b = faces[S.face] || faces.calm;
    if (b) g.drawImage(b, 4 - 46 * 2.3, -24 - 74 * 2.3, 92 * 2.3, 80 * 2.3);
    g.save(); g.clip(P(HULL)); g.fillStyle = '#e4513a'; g.fillRect(-130, -80, 280, 130);
    shape('M-130 4 Q0 16 150 -8 V60 H-130 Z', '#b93a2b', 0); shape('M-130 -44 Q-20 -28 92 -46 L140 -72 V-52 L96 -26 Q-20 -10 -130 -26 Z', '#ffe9b8', 0); g.restore();
    shape(HULL, null, 8);
    [[-62, 0], [-14, 3], [34, 0]].forEach(([x, y]) => dot(x, y, 9, '#ffe9b8', 5));
    if (found.includes('home')) KEEP.friend();
    g.restore();
  }
  function hills(col, base, par, amp, span) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, base + 6);
    for (let x = 0; x <= view.w + 8; x += 8) { const u = (x + S.far * par) / span; g.lineTo(x, base - Math.max(0, Math.sin(u) + Math.sin(u * 2.3) * .45 - .35) * amp); }
    g.lineTo(view.w + 8, base + 6); g.fill();
  }
  /* The sunken city, on the sea floor where only the capsized can see it */
  function temple(x, y, s, col, lit) {
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col;
    g.fillRect(-58, -8, 116, 14); g.fillRect(-52, -14, 104, 8);
    for (let i = 0; i < 5; i++) g.fillRect(-46 + i * 20.5, -66, 10, 54);
    g.fillRect(-54, -74, 108, 9); g.beginPath(); g.moveTo(-58, -74); g.lineTo(0, -102); g.lineTo(58, -74); g.fill();
    g.fillStyle = lit; for (let i = 0; i < 4; i++) g.fillRect(-34 + i * 20.5, -40, 7, 26);
    g.restore();
  }
  function tower(x, y, s, col, lit) {
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.fillRect(-17, -92, 34, 98); g.fillRect(-23, -96, 46, 8);
    g.beginPath(); g.arc(0, -96, 19, Math.PI, 0); g.fill(); g.fillRect(-1.5, -128, 3, 16);
    g.fillStyle = lit; [[-8, -76], [3, -76], [-8, -52], [3, -30]].forEach(([a, b]) => g.fillRect(a, b, 5, 11)); g.restore();
  }

  /* The places themselves, beside the boat at the end of a voyage */
  const PLACE = 215;
  function kraken(x, up, happy) {
    g.save(); g.translate(x, (1 - ease(up)) * 175 + Math.sin(S.t * 1.6) * 3); g.scale(1.25, 1.25);
    g.save(); g.beginPath(); g.rect(-120, -200, 240, 205 - (1 - ease(up)) * 140); g.clip();
    for (const m of [-1, 1]) at(m * 72, 8, m * 1.5, 1.6, () => { g.rotate(Math.sin(S.t * (happy ? 6 : 2.4) + m) * .14); shape('M-13 14 C-15 -14 -13 -30 -4 -42 C4 -52 17 -46 13 -37 C10 -31 3 -35 1 -28 C-1 -14 8 -4 12 14 Z', '#7643b8', 1.8); });
    shape('M-54 14 C-70 -40 -62 -112 0 -114 C62 -112 70 -40 54 14 Z', '#9a63dd', 3); shape('M26 -108 C62 -92 66 -34 54 14 H28 C46 -30 46 -74 26 -108 Z', '#7643b8', 0); shape('M-38 -78 Q-32 -96 -14 -102', null, 6, '#c49bf2');
    if (happy) { shape('M-34 -52 Q-22 -72 -10 -52 M10 -52 Q22 -72 34 -52', null, 5); shape('M-20 -34 Q0 -30 20 -34 Q16 -10 0 -10 Q-16 -10 -20 -34 Z', '#7a1f3a', 3); }
    else { for (const m of [-1, 1]) { dot(m * 21, -56, 14, '#fff', 3); dot(m * 21 - 6, -53, 6, INK); shape(`M${m * 38} -78 L${m * 8} -66`, null, 6); } shape('M-14 -26 Q0 -36 14 -26', null, 4); }
    g.restore(); g.restore();
  }
  function ghostShip(x, up) {
    g.save(); g.translate(x, -4 + Math.sin(S.t * 1.8) * 4); g.globalAlpha = .9 * up; g.scale(1.2, 1.2);
    shape('M-20 -30 V-150 M42 -30 V-128', null, 6, '#5d8f85'); shape('M-16 -140 Q34 -124 30 -76 Q8 -88 -16 -78 Z M46 -120 Q84 -106 80 -66 Q62 -76 46 -68 Z', '#c6f5e4', 2.4); shape('M-24 -132 Q-58 -108 -56 -76 L-24 -80 Z', '#a9dccb', 2.4);
    shape('M-78 -44 L-58 -34 H70 L96 -56 Q92 -4 66 10 H-54 Q-74 -8 -78 -44 Z', '#7fc4b2', 3); shape('M-70 -16 H84', null, 3, '#4d8577');
    [-36, -6, 24, 54].forEach(p => dot(p, -20, 5, '#eafff5', 2));
    [[-44, 0], [8, 1.4], [62, 2.6]].forEach(([p, d]) => at(p, -38 - Math.abs(Math.sin(S.t * 4 + d)) * 9, .9, .9, () => ART.ghost({ seed: d })));
    g.restore();
  }
  function place(id, x, t) {
    const up = ease(clamp(t / 2.4, 0, 1)), mid = view.boat + x;
    if (id === 'atlantis') {
      g.save(); g.beginPath(); g.rect(-20, -view.h, view.w + 40, view.h + 4); g.clip(); const dy = (1 - up) * 190;
      tower(mid - 118, dy + 8, .8, '#e7c98a', '#2c7f95'); tower(mid + 122, dy + 8, 1.15, '#e7c98a', '#2c7f95'); tower(mid + 172, dy + 8, .75, '#d9b670', '#2c7f95');
      temple(mid, dy + 4, 1.45, '#fff0c9', '#ffb83d'); g.restore();
      for (const p of [-70, 0, 70]) shape(`M${mid + p - 26} 3 Q${mid + p} -7 ${mid + p + 26} 3`, null, 4, '#ffffff');
    } else if (id === 'kraken') kraken(mid, 1, true);
    else if (id === 'haunted') ghostShip(mid, up);
    else { // the bottom of a great ship, where barnacles live
      g.save(); g.translate(mid + 30, 0); g.scale(1.5, 1.15);
      shape('M-120 -40 H130 Q124 34 80 44 H-74 Q-116 34 -120 -40 Z', '#7a4b27', 3); shape('M-117 0 H127 M-108 22 H116', null, 2, '#573215'); shape('M-120 -40 H130 L129 -24 H-120 Z', '#d1b82a', 2.4); g.restore();
      [[-105, 48, .62], [-58, 52, .8], [-4, 52, 1], [52, 52, .7], [102, 52, .9], [146, 50, .6]].forEach(([p, y, k], i) => at(mid + p, y, k, -k, () => { const f = i % 2 === Math.floor(S.t * 2) % 2 ? faces.cheer : faces.calm; if (f) g.drawImage(f, -46, -74, 92, 80); }));
    }
  }

  function draw() {
    const { w: W, h: H } = view, { c, night } = palette(), cam = H * (.66 + (.3 - .66) * ease(S.roll)), floor = H * .7 - 14;
    g.setTransform(view.s, 0, 0, view.s, 0, 0);
    if (S.shake > 0 && !calm.matches) g.translate(rnd(-1, 1) * S.shake * 12, rnd(-1, 1) * S.shake * 12);
    g.translate(0, cam);
    // sky
    const sky = g.createLinearGradient(0, -H * .66, 0, 0); sky.addColorStop(0, c[0]); sky.addColorStop(1, c[1]);
    g.fillStyle = sky; g.fillRect(-20, -H, W + 40, H + 10);
    if (night > 0) { g.globalAlpha = night; for (let i = 0; i < 46; i++) dot(loop(i * 137.5 - S.far * .01, W), -40 - loop(i * 71.3, H * .62), i % 5 ? .9 : 1.7, '#fff'); g.globalAlpha = 1; }
    const sx = W * .72, sy = -H * .36; g.globalAlpha = .3; dot(sx, sy, 40, c[6]); g.globalAlpha = 1; dot(sx, sy, 27, c[6]);
    if (night > 0) { g.globalAlpha = night; dot(sx + 11, sy - 6, 23, c[0]); g.globalAlpha = 1; }
    [[60, .5, 1], [300, .3, .7], [520, .44, 1.15], [760, .24, .8]].forEach(([x, y, s]) => at(loop(x - S.far * .05 * s, W + 240) - 120, -H * y, s, s, () => shape('M-48 12 A15 15 0 0 1 -36 -11 A23 23 0 0 1 5 -20 A18 18 0 0 1 35 -6 A11 11 0 0 1 45 12 Z', c[7], 0)));
    hills(c[2], 0, .1, 46, 92); hills(c[3], 0, .22, 24, 61);
    // sea
    const sea = g.createLinearGradient(0, 0, 0, H * .7); sea.addColorStop(0, c[4]); sea.addColorStop(.5, c[5]); sea.addColorStop(1, c[5]);
    const line = () => { g.beginPath(); g.moveTo(-20, swell(-20)); for (let x = -12; x <= W + 20; x += 7) g.lineTo(x, swell(x - view.boat)); };
    line(); g.lineTo(W + 20, H + 20); g.lineTo(-20, H + 20); g.fillStyle = sea; g.fill();
    if (S.roll > 0) {
      g.globalAlpha = .13 * S.roll; g.fillStyle = '#d6f8f0';
      for (let i = 0; i < 6; i++) { const x = loop(i * 190 - S.far * .12, W + 260) - 60; g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 34, 2); g.lineTo(x - 30, floor); g.lineTo(x - 110, floor); g.fill(); }
      g.globalAlpha = S.roll;
      const farC = '#2f7f95', nearC = '#123f58', lit = '#ffe9a0', big = clamp(H / 460, .75, 1.35);
      g.save(); g.globalAlpha = S.roll * .5; [[0, 0, .8], [150, 1, .8], [300, 0, .62], [430, 1, 1], [590, 0, .8]].forEach(([x, k, s]) => (k ? tower : temple)(loop(x - S.far * .16, W + 260) - 130, floor + 2, s * big, farC, '#a9e6e0')); g.restore();
      [[70, 1, .75], [330, 0, .9], [640, 1, 1]].forEach(([x, k, s]) => (k ? tower : temple)(loop(x - S.far * .34, W + 380) - 190, floor + 8, s * big, nearC, lit));
      g.fillStyle = '#0a2c42'; g.beginPath(); g.moveTo(-20, H); for (let x = -20; x <= W + 20; x += 9) g.lineTo(x, floor + 4 + Math.sin((x + S.far * .55) / 47) * 5 + Math.sin((x + S.far * .55) / 19) * 2); g.lineTo(W + 20, H); g.fill();
      g.globalAlpha = 1;
    } 
    if (S.roll < 1) { g.globalAlpha = (1 - S.roll) * .4; [[.09, .5, 14], [.18, .75, 20], [.27, 1.05, 30]].forEach(([d, p, l]) => { g.lineWidth = 2.4; g.strokeStyle = '#e9fbf7'; g.lineCap = 'round'; for (let x = -loop(S.far * p, 120); x < W + 60; x += 120) { const y = H * d + 6; g.beginPath(); g.moveTo(x + d * 300, y); g.quadraticCurveTo(x + d * 300 + l / 2, y - 5, x + d * 300 + l, y); g.stroke(); } }); g.globalAlpha = 1; }
    const spot = S.arr ? { id: S.arr.id, x: PLACE + 430 * (1 - ease(clamp(S.arr.t / 2.6, 0, 1))), t: S.arr.t } : S.past ? { ...S.past, t: 9 } : null;
    if (spot && spot.id !== 'kraken') { g.save(); if (!S.arr && spot.id === 'home') g.globalAlpha = S.roll; place(spot.id, spot.x, spot.t); g.restore(); }
    if (S.beast > 0) { const t = S.arr ? ease(clamp(S.arr.t / 2.6, 0, 1)) : 0; kraken(view.boat + 392 + (PLACE - 392) * t, S.beast, t > .4); } else if (S.past?.id === 'kraken') place('kraken', S.past.x, 9);
    if (S.look === 'haunted' && S.mood > 0) { g.globalAlpha = .1 * S.mood; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(loop(i * 170 - S.far * (.3 + i % 3 * .12), W + 400) - 200, -18 - i % 3 * 26, 150, 17, 0, 0, TAU); g.fillStyle = '#d8ffe9'; g.fill(); } g.globalAlpha = 1; }
    // things in the way
    for (const o of S.things) { g.save(); if (o.gone) g.globalAlpha = clamp(o.gone, 0, 1); g.translate(view.boat + o.x, swell(o.x) * (o.lo ? 0 : 1)); ART[o.kind](o); g.restore(); }
    for (const b of S.bubbles) { const k = b.taken ? 1 + (.25 - b.gone) * 4 : 1 + Math.sin(S.t * 5 + b.seed * 9) * .06; g.save(); if (b.gone) g.globalAlpha = clamp(b.taken ? b.gone * 4 : b.gone, 0, 1); at(view.boat + b.x, b.h, k, k, () => { dot(0, 0, 15, '#d9fbff55', 2.6, '#fff'); shape('M-9 -3 A9 9 0 0 1 -3 -9', null, 3, '#fff'); }); g.restore(); }
    // boat: it rolls over at the waterline
    const side = Math.cos(ease(S.roll) * Math.PI), sy2 = Math.abs(side) < .12 ? .12 * (side < 0 ? -1 : 1) : side;
    drawBoat(swell(0) * (S.air ? 0 : 1) - S.h * (S.turning ? side : S.under ? -1 : 1), sy2);
    // surface in front of everything
    line(); g.lineWidth = 3; g.strokeStyle = '#e9fbf7'; g.stroke();
    const veil = g.createLinearGradient(0, 0, 0, 34); veil.addColorStop(0, c[4]); veil.addColorStop(1, c[4].replace('rgb', 'rgba').replace(')', ',0)'));
    line(); g.lineTo(W + 20, 34); g.lineTo(-20, 34); g.globalAlpha = .65 * (1 - S.roll); g.fillStyle = veil; g.fill(); g.globalAlpha = 1;
    for (const b of S.bits) { g.globalAlpha = clamp((b.life - b.t) * 4, 0, 1); if (b.c) dot(view.boat + b.x, b.y, b.r, b.c); else dot(view.boat + b.x, b.y, b.r, b.under ? '#d9fbff66' : '#e9fbf7', b.under ? 1.3 : 0, '#fff'); } g.globalAlpha = 1;
    if (S.dark > 0) { // only what's near the boat is lit, but eyes glow further out
      const l = g.createRadialGradient(view.boat + 60, 0, 130, view.boat + 60, 0, 330); l.addColorStop(0, 'rgba(3,10,14,0)'); l.addColorStop(1, 'rgba(3,10,14,.94)');
      g.globalAlpha = S.dark; g.fillStyle = l; g.fillRect(-20, -H, W + 40, H * 2);
      for (const o of S.things) if (o.gone === undefined && o.x > 150) { const y = (S.under ? 1 : -1) * (o.lo + o.hi) / 2; dot(view.boat + o.x - 5, y, 2.6, '#7dffc0'); dot(view.boat + o.x + 5, y, 2.6, '#7dffc0'); }
      g.globalAlpha = 1;
    }
    if (S.under && S.mode === 'run' && !S.arr) for (let i = 0; i < NEED; i++) { const px = view.dpr / view.s, y = -cam + 60 * px, x = (25 + i * 23) * px; dot(x, y, 8 * px, i < S.got ? '#d9fbff' : '#ffffff22', 2, '#fff'); }
  }

  /* ---------- Sound, all made here ---------- */
  let audio = null, out = null, loud = store.get('barney-wait-sound') !== 'off';
  function wake() {
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    if (!audio) { audio = new Ctx(); out = audio.createGain(); out.gain.value = loud ? .16 : 0; out.connect(audio.destination); }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }
  function note(from, to, wait, len, type = 'triangle', vol = .5) {
    if (!audio || !loud || host.silent?.()) return;
    const t = audio.currentTime + wait, o = audio.createOscillator(), v = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + .01); v.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(v).connect(out); o.start(t); o.stop(t + len + .02);
  }
  const play = {
    jump: u => u ? note(420, 210, 0, .16, 'sine', .5) : note(300, 620, 0, .13),
    hundred: () => { note(784, 790, 0, .08); note(1047, 1050, .09, .14); },
    splash: () => { note(500, 70, 0, .5, 'sine', .9); for (let i = 0; i < 6; i++) note(rnd(200, 400), rnd(500, 900), .25 + i * .07, .07, 'sine', .4); },
    bubble: n => note(400 + n * 130, 900 + n * 200, 0, .12, 'sine', .7),
    up: () => [392, 523, 659, 784].forEach((f, i) => note(f, f * 1.01, i * .08, .16)),
    rumble: () => { note(70, 48, 0, .9, 'sawtooth', .5); note(94, 60, .2, .9, 'sawtooth', .35); },
    pop: () => note(rnd(300, 500), rnd(900, 1500), 0, .09, 'sine', .3),
    party: () => [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => note(f, f * 1.003, [0, .12, .24, .36, .52, .68, .8, .94][i], i === 7 ? .5 : .14)),
    end: () => [330, 262, 196].forEach((f, i) => note(f, f * .94, i * .15, .24)),
    alarm: () => [880, 660, 880].forEach((f, i) => note(f, f, i * .17, .14, 'square', .3)),
  };

  /* ---------- The shelf of keepsakes: what's still missing is only a dark shape ---------- */
  const PRIZE = {
    atlantis: '<path d="M46 4V56" stroke="#2a2208" stroke-width="6" stroke-linecap="round"/><path d="M41 7Q10 20 8 50Q25 44 41 48Z" fill="#f0c93a" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M35 17Q18 26 15 41" fill="none" stroke="#fff0a0" stroke-width="3.5" stroke-linecap="round"/>',
    kraken: '<path d="M16 56C12 34 14 22 27 11C40 1 55 11 48 22C43 28 34 23 33 31C31 41 42 46 44 56Z" fill="#9a63dd" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><g fill="#e4c9ff" stroke="#2a2208" stroke-width="1.6"><circle cx="24" cy="46" r="4"/><circle cx="22" cy="34" r="4"/><circle cx="27" cy="22" r="3.6"/></g>',
    haunted: '<path d="M20 14Q30 -2 40 14" fill="none" stroke="#2a2208" stroke-width="3.5"/><path d="M17 16H43L47 50H13Z" fill="#7dffc0" stroke="#2a2208" stroke-width="3" stroke-linejoin="round"/><path d="M13 16H47M10 51H50" stroke="#2a2208" stroke-width="6" stroke-linecap="round"/><path d="M30 26C39 36 34 44 30 44C26 44 21 36 30 26Z" fill="#fff"/>',
    home: `<g transform="translate(-2.5 -7) scale(.65)">${FACES.calm}</g>`,
  };
  function shelves() { for (const u of root.querySelectorAll('.wg-shelf')) u.innerHTML = [...ORDER, 'home'].map(k => { const has = found.includes(k); return `<li${has ? '' : ' class="wg-no"'}><svg viewBox="0 0 60 60" aria-hidden="true">${PRIZE[k]}</svg>${has ? ENDS[k].name : '???'}</li>`; }).join(''); }
  shelves();

  /* ---------- Start, pause, go on ---------- */
  let count = 0;
  function start(leg = nextEnd()) { S = fresh('run'); S.leg = leg; S.speed = STRETCH[leg].start; $('intro').hidden = $('over').hidden = $('won').hidden = true; speak(STRETCH[leg].hint || '', 4); }
  /* `alarm`: something in the real game needs you. It shows even between games. `quiet`: it already made a sound of its own. */
  function pause(title, more, alarm, quiet) {
    if (alarm && !quiet) play.alarm();
    if (S.mode !== 'run' && !(count > 0) && !alarm) return;
    if (alarm) S.ready = 0;
    if (S.mode === 'run') { S.mode = 'pause'; release(); }
    count = 0; $('count').hidden = true;
    $('why').textContent = title; $('whymore').textContent = more; $('paused').classList.toggle('wg-alarm', !!alarm); $('paused').hidden = false;
    $('intro').hidden = $('over').hidden = $('won').hidden = true;
    $('back').textContent = S.mode === 'pause' ? 'Back to the game' : 'Got it';
  }
  function goOn() {
    if ($('paused').hidden) return;
    $('paused').hidden = true;
    if (S.mode === 'pause') { count = 2.4; $('count').hidden = false; } else if (S.mode !== 'run') $(S.mode).hidden = false;
  }
  function act() {
    wake();
    if (!$('paused').hidden) return S.ready > .5 ? goOn() : undefined;
    if (count > 0) return;
    if (S.mode === 'won') return sailOn();
    if (S.mode === 'intro') start(); else if (S.mode === 'over') { if (S.ended > .9) start(); } else press();
  }
  const JUMPS = ['Space', 'ArrowUp', 'ArrowDown', 'KeyW'];
  on(window, 'keydown', e => {
    if (!awake) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (JUMPS.includes(e.code)) { if (e.code === 'Space' && e.target.closest('button')) return; e.preventDefault(); if (!e.repeat) act(); }
    else if (e.code === 'Escape' || e.code === 'KeyP') { if (S.mode === 'run') hold(); else goOn(); }
  });
  on(window, 'keyup', e => { if (JUMPS.includes(e.code)) release(); });
  on($('stage'), 'pointerdown', e => { if (e.button || e.target.closest('button')) return; e.preventDefault(); window.focus(); act(); });
  for (const n of ['pointerup', 'pointercancel']) on(window, n, release);
  on($('stage'), 'contextmenu', e => e.preventDefault());
  const hold = () => pause('Paused', 'Your game waits right here.');
  on(window, 'blur', () => { release(); hold(); });
  on(document, 'visibilitychange', () => { if (document.hidden) hold(); });
  const tap = (id, fn) => $(id).addEventListener('click', e => { wake(); fn(); e.currentTarget.blur(); });
  tap('go', () => start()); tap('again', () => start()); tap('back', goOn); tap('on', sailOn);

  /* ---------- The clock ---------- */
  let then = 0, left = 0, shown = -1, awake = true;
  function frame(now) {
    if (!awake) return;
    const dt = Math.min(.05, (now - then) / 1000 || 0); then = now;
    S.ready = $('paused').hidden ? 0 : (S.ready || 0) + dt;
    if (count > 0) { count -= dt; $('count').textContent = Math.ceil(count / .8); if (count <= 0) { $('count').hidden = true; S.mode = 'run'; } }
    if (S.mode !== 'pause') { talkOn(dt); left += dt; while (left >= 1 / 120) { step(1 / 120); left -= 1 / 120; } }
    const key = Math.floor(S.score) * 2 + (S.under ? 1 : 0);
    if (key !== shown) { shown = key; $('score').textContent = Math.floor(S.score) + (S.under && S.mode !== 'over' ? ' ×2' : ''); }
    const to = ENDS[S.leg], trip = !!to && !S.arr && (S.mode === 'run' || S.mode === 'pause');
    $('trip').hidden = !trip;
    if (trip) { $('trip').firstChild.style.width = `${Math.min(100, S.dist / to.far * 100)}%`; $('trip').lastChild.textContent = S.leg === 'atlantis' ? 'A' : '?'; }
    draw();
    requestAnimationFrame(frame);
  }
  $('best').textContent = best ? `Best ${best}` : '';
  const watch = new ResizeObserver(size); watch.observe($('stage')); size();
  requestAnimationFrame(frame);

  return {
    pause, hold,
    /** Out of sight: paused, and no work at all until it's back */
    sleep() { hold(); release(); awake = false; },
    wakeUp() { if (awake) return; awake = true; then = 0; size(); requestAnimationFrame(frame); },
    get playing() { return S.mode === 'run' || count > 0; },
    get loud() { return loud; },
    set loud(yes) { loud = yes; store.set('barney-wait-sound', loud ? 'on' : 'off'); if (out) out.gain.value = loud ? .16 : 0; },
    /** For the tests: the rules, without the clock */
    rules: { get run() { return S; }, get found() { return found; }, set found(v) { found = v; shelves(); }, start, step, press, release, crash, arrive, ENDS, STRETCH, LEAP, HOLD, CUT, FALL, BOAT, DEEP },
  };
}
