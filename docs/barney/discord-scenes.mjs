// The two bigger Barneys for Discord profiles (2.0, approved Dec 25, 2026): counting coins while you mind shoppes, and dodging
// tentacles on a Kraken Hunt. `coins(u)` and `tentacles(u)` give the picture at u, from 0 to 1 through the loop.
// His body is cut from the locked master drawing and never changed (docs/BARNEY.md); discord-gifs.mjs makes the GIFs.
import { readFileSync } from "node:fs";
const master = readFileSync(new URL("barney-master.svg", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const INK = "#2a2208", SKIN = "#e8c9a0", GOLD = "#f0d64a", GOLD2 = "#d1b82a";
const cut = (a, b) => { const i = master.indexOf(a), j = master.indexOf(b, i); if (i < 0 || j < 0) throw new Error("barney-master.svg isn't the drawing discord-scenes.mjs expects"); return master.slice(i, j); };
const LIP = '<path d="M33 50';
const shadow = cut('<ellipse cx="50" cy="85"', "<polygon");
const plates = cut('<polygon points="14,84', '<g class="bn-eye"');
const front = master.slice(master.indexOf(LIP)).replace(/\s*<\/svg>[\s\S]*$/, "");
const f = (n) => +n.toFixed(2);
const line = (d, w, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Value at u between [time, value] keys, eased in and out. */
const key = (u, ks) => {
  if (u <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) {
    const [a, x] = ks[i - 1], [b, y] = ks[i], t = (u - a) / (b - a), e = t * t * (3 - 2 * t);
    return x + (y - x) * e;
  }
  return ks.at(-1)[1];
};
const eyes = ({ dx = 0, dy = 0, open = 1, down = 0, big = 1 }) => `<g clip-path="url(#rim)"><g transform="translate(0 ${f(down)})">` + [42.5, 57.5].map((x) =>
  `<g transform="translate(${x} 45) scale(${f(big)} ${f(big * open)})"><circle r="6.8" fill="#fff" stroke="${INK}" stroke-width="2.4"/><g transform="translate(${f(dx)} ${f(dy)})"><circle r="3.3" fill="${INK}"/><circle cx="1" cy="-1.3" r="1" fill="#fff"/></g></g>`).join("") + "</g></g>";
const happy = [42.5, 57.5].map((x) => `<g transform="translate(${x} 42) scale(1.35)"><circle r="6.8" fill="#fff" stroke="${INK}" stroke-width="2.4"/>${line("M-4.2 2 Q0 -4.6 4.2 2", 2.4)}</g>`).join("");
/** `behind`: a prop between his shell and his eyes. */
const barney = (look, behind = "") => plates + behind + (look.happy ? happy : eyes(look)) + front;
const RIM = `<defs><clipPath id="rim"><rect x="-20" y="-20" width="140" height="71.5"/></clipPath><clipPath id="pic"><rect width="100" height="100"/></clipPath></defs>`;
const wrap = (s, view = "0 0 100 100") => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="${view}">${RIM}<g clip-path="url(#pic)">${s}</g></svg>`;
const spark = (x, y, r) => r <= 0.05 ? "" : `<path transform="translate(${x} ${y}) scale(${f(r)})" d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;

// ---------- Shoppe ----------
const RX = 11, RY = 3.6, TH = 5.2, SX = 119, FLOOR = 84; // the stack
const flat = (x, y) => `<path d="M${f(x - RX)} ${f(y - TH)} V${f(y)} A${RX} ${RY} 0 0 0 ${f(x + RX)} ${f(y)} V${f(y - TH)} Z" fill="${GOLD2}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><ellipse cx="${f(x)}" cy="${f(y - TH)}" rx="${RX}" ry="${RY}" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`;
const COINS = 4, BEAT = 0.19; // each coin's turn, as part of the loop
export function coins(u) {
  const k = Math.floor(u / BEAT), b = k < COINS ? (u - k * BEAT) / BEAT : -1;
  const done = u >= COINS * BEAT, cheer = u > COINS * BEAT + 0.015 && u < 0.94;
  // hand: dips in the bag, comes up, flicks
  let hx = 85, hy = 50, coin = "", stack = 0, dx = 1.2, dy = 1.5, open = 1;
  if (!done) {
    hx = key(b, [[0, 85], [0.2, 89], [0.42, 84], [0.5, 87], [1, 85]]);
    hy = key(b, [[0, 50], [0.2, 61], [0.42, 45], [0.5, 39], [0.7, 46], [1, 50]]);
    stack = k + (b >= 0.92 ? 1 : 0);
    if (b >= 0.24 && b < 0.92) {
      const t = Math.max(0, (b - 0.48) / 0.44), top = FLOOR - 1 - k * TH - TH / 2;
      const x0 = hx + 2, y0 = hy - 7;
      const x = b < 0.48 ? x0 : 89 + (SX - 89) * t, y = b < 0.48 ? y0 : 32 + (top - 32) * t - 4 * 17 * t * (1 - t);
      const sq = b < 0.48 ? 1 : t > 0.86 ? RY / 9 : Math.max(0.28, Math.abs(Math.cos(t * Math.PI * 2)));
      coin = `<g transform="translate(${f(x)} ${f(y)}) scale(${f(1 + 0.2 * t)} ${f(sq * (1 + 0.1 * t))})"><circle r="9" fill="${GOLD}" stroke="${INK}" stroke-width="2"/><circle r="5.4" fill="none" stroke="${INK}" stroke-width="1.2" opacity=".55"/></g>`;
      dx = key(b, [[0.24, 2.2], [0.5, 2.6], [0.7, 3], [0.92, 3]]); dy = key(b, [[0.24, 1], [0.5, -1.8], [0.68, -2.4], [0.92, 1.4]]);
    } else if (b < 0.24) { dx = key(b, [[0, 3], [0.2, 2.8]]); dy = key(b, [[0, 1.4], [0.2, 2.4]]); }
    else { dx = 3; dy = 1.4; }
    if (k === 0 && b < 0.2) open = key(b, [[0, 1], [0.08, 0.12], [0.18, 1]]);
  } else { stack = COINS; hy = key(u, [[0.76, 50], [0.82, 36], [0.87, 41], [0.92, 36], [1, 50]]); hx = 84; dx = 3; dy = 1.4; }
  // the finished stack slides away and the next one starts
  const slide = key(u, [[0.9, 0], [0.995, 46]]);
  const bounce = key(u, [[0.77, 0], [0.8, -4], [0.84, 0], [0.87, -3], [0.91, 0]]);
  let pile = ""; for (let i = 0; i < stack; i++) pile += flat(SX + slide, FLOOR - 1 - i * TH);
  const arm = `M62 47 Q${f(66 + (hx - 85) * 0.3)} ${f(Math.min(hy, 47) - 7)} ${f((62 + hx) / 2 + 3)} ${f((47 + hy) / 2 - 3)} T${f(hx)} ${f(hy)}`;
  const bag = `<path d="M81 63 Q72 84 80 85 H100 Q108 84 99 63 Z" fill="#8a5a2e" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M84 70 Q80 78 82 81" fill="none" stroke="#b07a45" stroke-width="2" stroke-linecap="round"/>`;
  const bagBack = `<ellipse cx="90" cy="62.5" rx="11" ry="4.4" fill="#3a2410" stroke="${INK}" stroke-width="2.4"/><g>${[[85, 62], [94.5, 62], [90, 60.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.2" fill="${GOLD}" stroke="${INK}" stroke-width="1.6"/>`).join("")}</g>`;
  const bagLip = `<path d="M79 63 Q90 69.5 101 63" fill="none" stroke="${INK}" stroke-width="5"/><path d="M79 63 Q90 69.5 101 63" fill="none" stroke="#b07a45" stroke-width="2"/>`;
  const s = cheer ? Math.max(0, key(u, [[0.775, 0], [0.82, 1.15], [0.86, 0.7], [0.9, 1.1], [0.94, 0]])) : 0;
  // the room: a wooden shelf wall, a striped awning, a counter
  const stripes = Array.from({ length: 7 }, (_, i) => { const x = -2.5 + i * 15; return `<path d="M${x} -2 H${x + 15} V13 A7.5 6 0 0 1 ${x} 13 Z" fill="${i % 2 ? "#ebead5" : GOLD2}" stroke="${INK}" stroke-width="1.6"/>`; }).join("");
  const room = `<rect width="100" height="100" fill="#1b3d4f"/><path d="M0 31 H100 M0 47 H100 M0 63 H100" stroke="#163443" stroke-width="1"/>${stripes}`;
  const counter = `<rect y="80" width="100" height="22" fill="#6b4320"/><rect y="80" width="100" height="4.6" fill="#8a5a2e"/><path d="M0 80 H100" stroke="${INK}" stroke-width="1.8"/><path d="M0 84.6 H100" stroke="${INK}" stroke-width="1.2"/><path d="M24 85 V100 M57 85 V100 M88 85 V100" stroke="#54341a" stroke-width="1.4"/>`;
  return wrap(`${room}${counter}<g transform="translate(-6 18.4) scale(.75)">${shadow}<g transform="translate(0 ${f(bounce)})">${barney({ happy: cheer, dx, dy, open })}</g><ellipse cx="90" cy="85" rx="15" ry="2.4" opacity=".25"/>${bagBack}${pile}${coin && b < 0.48 ? coin : ""}<g transform="translate(0 ${f(bounce)})">${line(arm, 5.2)}${line(arm, 3, SKIN)}<circle cx="${f(hx)}" cy="${f(hy)}" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width="1.5"/></g>${bag}${bagLip}${coin && b >= 0.48 ? coin : ""}${spark(103, 40, s)}${spark(131, 48, s * 0.75)}${spark(20, 34, s * 0.8)}</g>`);
}

// ---------- Kraken ----------
const ARM_C = "#8d5a9e", ARM_D = "#6f4380", SUCK = "#e3c3e6";
/** A tentacle from (x, y): `lean` its first angle (0 = up, + = right), `bend` how far it turns on the way, `curl` its tip. */
function tentacle(x, y, len, lean, bend, curl, w = 7.5, side = 1) {
  const N = 34, P = []; let px = x, py = y;
  for (let i = 0; i <= N; i++) {
    const s = i / N, a = lean + bend * s * s + curl * s ** 5;
    P.push([px, py, a, w * (1 - 0.8 * s ** 1.25)]);
    px += Math.sin(a) * len / N; py -= Math.cos(a) * len / N;
  }
  const L = P.map(([a, b, t, r]) => `${f(a - Math.cos(t) * r)} ${f(b - Math.sin(t) * r)}`), R = P.map(([a, b, t, r]) => `${f(a + Math.cos(t) * r)} ${f(b + Math.sin(t) * r)}`).reverse();
  const tip = P.at(-1)[3], d = `M${L.join(" L")} A${f(tip)} ${f(tip)} 0 0 1 ${R.join(" L")} Z`;
  const suck = [5, 9, 13, 17, 21, 24.5, 27.5].map((i) => { const [a, b, t, r] = P[Math.round(i)]; const o = r * 0.52 * side; return `<circle cx="${f(a + Math.cos(t) * o)}" cy="${f(b + Math.sin(t) * o)}" r="${f(r * 0.33)}" fill="${SUCK}" stroke="${ARM_D}" stroke-width=".8"/>`; }).join("");
  const dark = P.slice(0, 30).map(([a, b, t, r]) => `${f(a - Math.cos(t) * r * 0.55 * side)} ${f(b - Math.sin(t) * r * 0.55 * side)}`);
  return `<path d="${d}" fill="${ARM_C}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M${dark.join(" L")}" fill="none" stroke="${ARM_D}" stroke-width="2" stroke-linecap="round" opacity=".8"/>${suck}`;
}
const foam = (x, r) => r <= 0.1 ? "" : `<ellipse cx="${x}" cy="86" rx="${f(11 * r)}" ry="${f(2.6 * r)}" fill="#2b5670" stroke="#cfdde2" stroke-width="1.3"/>`;
const drops = (x, y, t) => t <= 0 || t >= 1 ? "" : [[-13, 15], [-6, 21], [2, 23], [9, 19], [15, 13]].map(([vx, vy]) => `<circle cx="${f(x + vx * t)}" cy="${f(y - 4 * vy * t * (1 - t))}" r="${f(1.7 * (1 - t * 0.5))}" fill="#cfdde2"/>`).join("");
export function tentacles(u) {
  const W = Math.sin(u * Math.PI * 4), bob = 0.8 * W;
  // left tentacle: rises, winds up, slams where he was; he hops right
  const aUp = key(u, [[0.02, 0], [0.16, 1], [0.44, 1], [0.54, 0]]);
  const aBend = key(u, [[0, 0.5], [0.16, 0.25], [0.265, -0.12], [0.335, 3.05], [0.36, 2.9], [0.385, 3.05], [0.43, 3.05], [0.54, 1.2]]);
  // right tentacle: rises, winds up, sweeps over his head; he ducks into his shell
  const bUp = key(u, [[0.46, 0], [0.6, 1], [0.85, 1], [0.94, 0]]);
  const bBend = key(u, [[0.46, -0.4], [0.6, -0.25], [0.68, 0.12], [0.75, -2.15], [0.835, -2.15], [0.9, -0.3], [0.97, 0]]);
  const x = key(u, [[0, 0], [0.27, -1], [0.345, 17], [0.52, 17], [0.63, -3], [0.9, -3], [1, 0]]);
  const hop = key(u, [[0.265, 0], [0.31, -11], [0.36, 0], [0.4, -1.5], [0.43, 0]]) + key(u, [[0.9, 0], [0.925, -4], [0.955, 0]]);
  const tilt = key(u, [[0.26, 0], [0.31, 9], [0.36, -3], [0.42, 0], [0.5, 0], [0.56, -3], [0.62, 0]]) + bob * 1.2;
  const down = key(u, [[0.685, 0], [0.725, 18], [0.845, 18], [0.875, 4.6], [0.9, 4.6], [0.925, 0]]);
  const dx = key(u, [[0, 0], [0.05, -4], [0.27, -4], [0.36, -3.4], [0.46, -3], [0.52, 3.4], [0.69, 3.6], [0.83, 3], [0.87, 3], [0.885, -3], [0.93, -2], [1, 0]]);
  const dy = key(u, [[0, 0], [0.06, -0.5], [0.18, -2.4], [0.28, -2.6], [0.36, 0.8], [0.46, 0], [0.62, -2.4], [0.69, -2.6], [0.87, -2.2], [0.93, 0], [1, 0]]);
  const big = key(u, [[0.1, 1], [0.18, 1.18], [0.34, 1.18], [0.42, 1], [0.56, 1], [0.63, 1.18], [0.7, 1.18], [0.74, 1], [1, 1]]);
  const open = key(u, [[0.42, 1], [0.435, 0.12], [0.455, 1], [0.955, 1], [0.97, 0.12], [0.985, 1]]);
  const wave = (y, a, ph, col) => `<path d="M-30 ${y} ${Array.from({ length: 7 }, () => `q6.25 ${-a} 12.5 0 t12.5 0`).join(" ")} V102 H-30 Z" transform="translate(${f(((u * 25 * 1 + ph) % 25))} 0)" fill="${col}"/>`;
  const raft = `<g><rect x="6" y="84" width="88" height="8" rx="3.4" fill="#8a5a2e" stroke="${INK}" stroke-width="2.6"/><path d="M35 85 V91 M65 85 V91" stroke="${INK}" stroke-width="1.6"/><path d="M12 87 H28 M41 87 H57 M71 87 H86" stroke="#b07a45" stroke-width="1.6" stroke-linecap="round"/></g>`;
  const tA = aUp < 0.02 ? "" : tentacle(10, 92 + (1 - aUp) * 78, 76, 0, aBend, key(u, [[0.16, 1.3], [0.27, -0.9], [0.335, 0.5], [0.54, 1.4]]), 7.5, 1);
  const tB = bUp < 0.02 ? "" : tentacle(90, 92 + (1 - bUp) * 84, 78, 0, bBend, key(u, [[0.6, -1.3], [0.685, 0.9], [0.75, 0.5], [0.835, 0.5], [0.97, -1.2]]), 7.5, -1);
  const sky = `<rect width="100" height="100" fill="#1b3d4f"/>`;
  return wrap(`${sky}${wave(66, 5, 0, "#2b5670")}<rect y="70" width="100" height="32" fill="#1f4659"/>${u < 0.3 ? tA : ""}${tB && u < 0.7 ? tB : ""}<g transform="translate(${f(18 + x)} ${f(29.5 + bob + hop)}) scale(.62) rotate(${f(tilt)} 50 88)">${raft}${shadow}${barney({ dx, dy, down, big, open })}</g>${u >= 0.3 ? tA : ""}${u >= 0.7 ? tB : ""}${wave(86, 3, 9, "#142f3d")}${foam(10, aUp)}${foam(90, bUp)}${drops(37, 84, (u - 0.335) / 0.13)}${drops(12, 86, (u - 0.04) / 0.13)}${drops(90, 86, (u - 0.48) / 0.13)}`, "4 8 92 92");
}

// ---------- New Year ----------
const YEAR = "2027"; // changed every year, with Daniel's okay
const DIGITS = {
  0: "M6.5 0 Q13 0 13 10 Q13 20 6.5 20 Q0 20 0 10 Q0 0 6.5 0 Z", 1: "M2.5 4 L8 0 V20", 2: "M0 5.5 Q0.5 0 6.5 0 Q13 0 13 5.5 Q13 10 0 20 H13",
  3: "M0.5 0 H12 L6 7.5 Q13 8 13 13.8 Q13 20 6.3 20 Q1.4 20 0 16", 4: "M9.5 20 V0 L0 14 H13", 5: "M12 0 H2 L1.2 8.6 Q4 7 6.8 7 Q13 7.4 13 13.4 Q13 20 6.2 20 Q1.6 20 0 17",
  6: "M10.5 0 Q0 5 0 13.6 Q0 20 6.5 20 Q13 20 13 13.8 Q13 8 6.8 8 Q2 8 0 13", 7: "M0 0 H13 L4.5 20", 8: "M6.5 9 Q0.8 8.6 0.8 4.5 Q0.8 0 6.5 0 Q12.2 0 12.2 4.5 Q12.2 8.6 6.5 9 Q0 9.4 0 14.6 Q0 20 6.5 20 Q13 20 13 14.6 Q13 9.4 6.5 9 Z", 9: "M2.5 20 Q13 15 13 6.4 Q13 0 6.5 0 Q0 0 0 6.2 Q0 12 6.2 12 Q11 12 13 7",
};
/** One firework: `t` from 0 (it bursts) to 1 (it's gone). */
const burst = (x, y, R, t, colors, n = 12) => t <= 0 || t >= 1 ? "" : colors.map((c, ring) => Array.from({ length: n }, (_, i) => {
  const a = ((i + ring / 2) / n) * Math.PI * 2, r = R * (ring ? 0.58 : 1), out = r * (1 - (1 - t) ** 3), tail = Math.max(0, out - r * 0.42 * (1 - t) - 0.6), fall = 7 * t * t, w = 2.3 * (1 - t) ** 0.6;
  const at = (d) => `${f(x + Math.cos(a) * d)} ${f(y + Math.sin(a) * d + fall)}`;
  return line(`M${at(tail)} L${at(out)}`, f(w), c);
}).join("")).join("");
const rocket = (x0, x, y, t) => {
  if (t <= 0 || t >= 1) return "";
  const at = (s) => [x0 + (x - x0) * s, 76 + (y - 76) * (1 - (1 - s) ** 2)], [a, b] = at(t), [c, d] = at(Math.max(0, t - 0.16));
  return line(`M${f(c)} ${f(d)} L${f(a)} ${f(b)}`, 1.8, GOLD2) + `<circle cx="${f(a)}" cy="${f(b)}" r="1.5" fill="#fff"/>`;
};
const CORAL = "#ef7f6b", TEAL = "#7ed3c4", CREAM = "#fff3c4";
/** Fireworks go up, he looks after them; then the year lights up and he hops. */
export function newyear(u) {
  const span = (a, b) => (u - a) / (b - a);
  const joy = u > 0.52 && u < 0.9;
  const hop = [0.54, 0.65, 0.76].reduce((s, at) => s + key(u, [[at, 0], [at + 0.045, -7], [at + 0.09, 0]]), 0);
  const tilt = key(u, [[0.52, 0], [0.57, -5], [0.68, 5], [0.79, -5], [0.88, 0]]);
  const dx = key(u, [[0, 0], [0.05, -3.2], [0.24, -3.2], [0.31, 3.2], [0.47, 3.2], [0.52, 0], [1, 0]]);
  const dy = key(u, [[0, 0.5], [0.05, 0.6], [0.13, -2.4], [0.24, -2.4], [0.29, 0.4], [0.37, -2.4], [0.47, -2.4], [0.52, -2.8], [0.93, -2.8], [1, 0.5]]);
  const open = key(u, [[0.93, 1], [0.95, 0.12], [0.975, 1]]), big = key(u, [[0.12, 1], [0.16, 1.15], [0.24, 1.15], [0.3, 1], [0.36, 1], [0.4, 1.15], [0.5, 1.15], [0.94, 1.15], [1, 1]]);
  // the sparkler, waved harder when he's happy
  const wave = Math.sin(u * Math.PI * 4) * 2 + (joy ? Math.sin((u - 0.52) / 0.38 * Math.PI * 6) * 6 : 0);
  const hx = 86 + wave * 0.5, hy = 47 - Math.abs(wave) * 0.3, sx = hx + 7 + wave * 0.7, sy = hy - 17, step = Math.round(u * 60) % 60;
  const arm = `M62 50 Q${f(74)} ${f(62)} ${f(hx)} ${f(hy)}`;
  const fizz = Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2 + (step % 3) * 0.23, r = 5.5 + ((i * 7 + step * 5) % 4) * 1.5; return `M${f(sx + Math.cos(a) * 2)} ${f(sy + Math.sin(a) * 2)} L${f(sx + Math.cos(a) * r)} ${f(sy + Math.sin(a) * r)}`; }).join(" ");
  const sparkler = line(`M${f(hx)} ${f(hy)} L${f(sx)} ${f(sy)}`, 2.2) + line(fizz, 1.7, GOLD) + `<circle cx="${f(sx)}" cy="${f(sy)}" r="2.8" fill="#fff"/>`;
  // the party hat sits behind his eyes, so they stay whole, and jumps a little after him
  const lift = (joy ? -4.6 : 0) + hop * 0.35 - (big - 1) * 8;
  const hat = `<g transform="translate(50 ${f(43 + lift)}) rotate(${f(6 + tilt * 0.6)})"><clipPath id="cone"><path d="M-10 0 L0 -25 L10 0 Q0 4 -10 0 Z"/></clipPath><g clip-path="url(#cone)"><rect x="-12" y="-26" width="24" height="32" fill="${CORAL}"/>${[-18, -8, 2].map((y) => `<path d="M-13 ${y + 5} L13 ${y - 3} V${y + 1.6} L-13 ${y + 9.6} Z" fill="${GOLD}"/>`).join("")}</g><path d="M-10 0 L0 -25 L10 0 Q0 4 -10 0 Z" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><circle cy="-25.5" r="3.9" fill="#ebead5" stroke="${INK}" stroke-width="1.8"/></g>`;
  const year = [...YEAR].map((d, i) => {
    const s = key(u, [[0.5 + i * 0.025, 0], [0.555 + i * 0.025, 1.22], [0.59 + i * 0.025, 1], [0.9, 1], [0.955, 0]]);
    if (s < 0.03) return "";
    const y = 23 + (joy ? Math.sin(((u - 0.6) * 10 - i * 0.5) * Math.PI) * 0.9 : 0);
    return `<g transform="translate(${f(21.5 + i * 19)} ${f(y)}) scale(${f(s)}) translate(-6.5 -10)">${line(DIGITS[d], 8.4)}${line(DIGITS[d], 4.6, GOLD)}</g>`;
  }).join("");
  const glow = Math.max(0, 1 - Math.abs(span(0.15, 0.27)), 1 - Math.abs(span(0.39, 0.51)), u > 0.5 && u < 0.95 ? 0.8 : 0);
  const stars = [[8, 12], [24, 7], [40, 14], [63, 6], [78, 13], [93, 8], [14, 38], [88, 40], [33, 33], [70, 34]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${(i + Math.floor(u * 6)) % 3 ? 0.55 : 0.95}" fill="#cfdde2"/>`).join("");
  const swell = (y, a, ph, col) => `<path d="M-30 ${y} ${Array.from({ length: 7 }, () => `q6.25 ${-a} 12.5 0 t12.5 0`).join(" ")} V102 H-30 Z" transform="translate(${f((u * 25 + ph) % 25)} 0)" fill="${col}"/>`;
  const shine = glow <= 0.05 ? "" : [[20, 76, 9], [79, 75, 9], [50, 73, 12], [10, 82, 6], [90, 83, 6]].map(([x, y, w]) => line(`M${f(x - w * glow / 2)} ${y} H${f(x + w * glow / 2)}`, 1.2, GOLD2)).join("");
  return wrap(`<rect width="100" height="100" fill="#132c3c"/>${stars}${rocket(30, 24, 22, span(0.02, 0.15))}${burst(24, 22, 20, span(0.15, 0.46), [GOLD, CORAL])}${rocket(70, 75, 24, span(0.26, 0.39))}${burst(75, 24, 20, span(0.39, 0.7), [TEAL, CREAM])}`
    + `${burst(50, 23, 42, span(0.51, 0.76), [CREAM], 18)}${burst(12, 46, 11, span(0.62, 0.86), [TEAL], 9)}${burst(89, 45, 11, span(0.7, 0.94), [CORAL], 9)}${year}${swell(70, 3, 0, "#22485d")}${shine}${swell(86, 3, 9, "#142f3d")}`
    + `<g transform="translate(14.5 36.5) scale(.68)">${shadow}<g transform="translate(0 ${f(hop)}) rotate(${f(tilt)} 50 84)">${barney({ happy: joy, dx, dy, open, big }, hat)}${sparkler}${line(arm, 5.2)}${line(arm, 3, SKIN)}<circle cx="${f(hx)}" cy="${f(hy)}" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width="1.5"/></g></g>`);
}
