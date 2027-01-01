// The drawings of barnacle.here/market: the harbor where gulls lift what got dearer and anchors sink what got cheaper, the sea
// chart with a good's price on each island, and the line of its days. Classes instead of style attributes (the page's rules
// forbid those). Every drawing comes in a wide and a narrow version; docs/site/market/market.css shows the one that fits.
import { MAPS } from "./market-maps";
import type { IslePrice, Move } from "./market";
import { esc } from "./moderation";
import type { Ocean } from "./names";

const n0 = (x: number) => x.toLocaleString("en-US");
const INK = 'stroke="#2a2208" stroke-width="3" stroke-linejoin="round"';
const TINT: Record<string, string> = { red: "#c0392b", tan: "#cfae7c", white: "#f6f6f2", black: "#3a3d44", grey: "#9aa3a8", yellow: "#f3da3f", pink: "#f19ac0", violet: "#8d4fc4", purple: "#6c3a9c", navy: "#2c3f7d", blue: "#3b78c4", aqua: "#4cc3cf", lime: "#9fd62c", green: "#3a9446", orange: "#ee8a2c", maroon: "#7c2436", brown: "#8a5a33", gold: "#e3b53a", rose: "#e0607e", lavender: "#b49ae0", mint: "#a4e3c0", "light green": "#9bd88c", magenta: "#c8349b", lemon: "#f7ea6a", peach: "#f8bd92", "light blue": "#9cc9ee", persimmon: "#e8643a", "ice blue": "#cdeaf5", "spring green": "#58d68a", banana: "#f5e28c", wine: "#6e1f38", plum: "#7a3b69", chocolate: "#5a3825", "sea green": "#3fae8e", emerald: "#1fa36b", "hot pink": "#f0529c", cranberry: "#a3203f", periwinkle: "#8f97e8", pumpkin: "#e5822e", sail: "#ebead5", "kraken's": "#3b2a55" };
const MINERALS = /^(iron|stone|tellurium|gold nuggets|.*ite)$/, HERBS = /^(hemp|sugar cane|madder|old man's beard|yarrow|sassafras|iris root|weld|broom flower|lobelia|pokeweed berries|indigo|elderberries|cowslip|lily of the valley|nettle|butterfly weed|allspice|rum spice)$/;

/** What hangs under a gull or sinks with an anchor, drawn around 0,0: a roll of cloth, a pot of paint, logs, a rock, a herb, balls, a barrel, or a crate. */
function thing(item: string): string {
  const k = item.toLowerCase(), c = TINT[k.replace(/^fine /, "").replace(/ (cloth|paint|enamel|dye|ink|blood)$/, "")] ?? "#9aa3a8";
  if (k.endsWith(" cloth")) return `<path d="M-24 -11H18V15H-24Z" fill="${c}" ${INK}/><path d="M-24 15V21L-17 17L-10 21L-3 17L4 21L11 17L18 21V15" fill="${c}" ${INK}/><ellipse cx="18" cy="2" rx="7" ry="13" fill="${c}" ${INK}/><path d="M18 -4a3 6 0 1 1 -2 9" fill="none" stroke="#2a2208" stroke-width="2"/><path d="M-19 -5H8" stroke="#fff" stroke-width="3" opacity=".5"/>`;
  if (/ (paint|enamel|dye|ink|blood|oil)$|^(varnish|lacquer)$/.test(k)) return `<path d="M-18 -10L-14 18H14L18 -10Z" fill="#b9c3c8" ${INK}/><ellipse cy="-10" rx="18" ry="6" fill="${c}" ${INK}/><path d="M-13 -6C-13 6 -6 8 -5 -4L0 -4C1 4 6 3 6 -5" fill="${c}" ${INK}/><path d="M-13 -8C-8 -5 4 -5 9 -6" stroke="${c}" stroke-width="5" fill="none"/>`;
  if (k === "wood") return [[-12, 9], [12, 9], [0, -9]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11.5" fill="#c99a5b" ${INK}/><circle cx="${x}" cy="${y}" r="5.5" fill="none" stroke="#7d5526" stroke-width="2"/>`).join("");
  if (MINERALS.test(k)) return `<path d="M-22 16L-15 -8L-3 -18L12 -12L22 6L18 16Z" fill="${k === "gold nuggets" ? "#e3b53a" : k === "stone" || k === "iron" ? "#8d979c" : "#8f86b5"}" ${INK}/><path d="M-15 -8L-2 -2L12 -12M-2 -2L2 16" fill="none" stroke="#2a2208" stroke-width="2"/>`;
  if (HERBS.test(k)) return `<path d="M0 18V-4" ${INK} fill="none"/><path d="M0 8C-20 8 -24 -6 -22 -10C-8 -12 0 -4 0 8ZM0 2C18 2 24 -10 21 -15C8 -16 0 -8 0 2Z" fill="#6fae4a" ${INK}/><circle cy="-10" r="6" fill="#f0d64a" ${INK}/>`;
  if (k.endsWith("cannon balls")) return [[-11, 9], [11, 9], [0, -9]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#4a5560" ${INK}/><path d="M${x - 5} ${y - 3}a6 6 0 0 1 5 -4" stroke="#cdd6da" stroke-width="2.5" fill="none"/>`).join("");
  if (/^(swill|grog|fine rum)$/.test(k)) return `<path d="M-15 -17H15Q21 0 15 17H-15Q-21 0 -15 -17Z" fill="#a9793f" ${INK}/><path d="M-18 -8H18M-18 8H18" stroke="#d1a868" stroke-width="4"/>`;
  return `<rect x="-21" y="-17" width="42" height="34" rx="3" fill="#a9793f" ${INK}/><path d="M-20 -6H20M-20 6H20" stroke="#7d5526" stroke-width="2.5"/><path d="M-13 -16V16M13 -16V16" stroke="#d1a868" stroke-width="5"/>`;
}
const GULL = '<g stroke="#2a2208" stroke-width="2.5" stroke-linejoin="round"><path d="M-5 0C-18 -20 -32 -18 -42 -7C-30 -9 -19 -4 -8 7Z" fill="#dfe6e8"/><path d="M5 0C18 -20 32 -18 42 -7C30 -9 19 -4 8 7Z" fill="#dfe6e8"/><ellipse cy="4" rx="12" ry="8" fill="#fff"/><circle cx="11" cy="-3" r="7" fill="#fff"/><path d="M17 -4l10 3l-9 3Z" fill="#f0a33a"/></g><circle cx="13" cy="-4" r="1.8" fill="#2a2208"/>';
const ANCHOR = '<g fill="none" stroke="#9fb3bb" stroke-width="3.5" stroke-linecap="round"><circle cy="-14" r="4"/><path d="M0 -10V12M-7 -5H7M-11 4C-10 13 10 13 11 4"/></g>';

/** A long name goes on two lines, at the space nearest to its middle. */
function lines(name: string, most: number): string[] {
  if (name.length <= most || !name.includes(" ")) return [name];
  const spaces = [...name.matchAll(/ /g)].map((m) => m.index), at = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}
/** `link`: a good's page. */
export function harbor(moves: Move[], link: (item: string) => string, narrow: boolean): string {
  const W = narrow ? 372 : 900, H = narrow ? 590 : 510, sea = narrow ? 300 : 262, most = narrow ? 3 : 5, gap = W / most, n = narrow ? "n" : "w";
  const ups = moves.filter((m) => m.up).slice(0, most), downs = moves.filter((m) => !m.up).slice(0, most), size = (m: Move) => Math.abs(m.now / m.was - 1), top = Math.max(0.0001, ...moves.map(size));
  const label = (x: number, y: number, m: Move) => `<text class="hd" x="${x}" y="${y}" text-anchor="middle" fill="#fff262" font-size="21">${m.pct}% ${m.up ? "up" : "down"}</text>${lines(m.item, narrow ? 14 : 22).map((l, i) => `<text x="${x}" y="${y + 20 + i * 17}" text-anchor="middle" fill="#e6ecee" font-size="15">${esc(l)}</text>`).join("")}`;
  const one = (m: Move, inside: string) => `<a href="${esc(link(m.item))}" tabindex="-1">${inside}</a>`;
  const up = ups.map((m, i) => { const x = gap * (i + 0.5), y = Math.round(sea - 98 - (size(m) / top) * (sea - 180)); return one(m, `<path d="M${x - 9} ${y - 32}L${x - 15} ${y - 14}M${x + 9} ${y - 32}L${x + 15} ${y - 14}" stroke="#ebead5" stroke-width="2"/><g transform="translate(${x} ${y - 38})">${GULL}</g><g transform="translate(${x} ${y})">${thing(m.item)}</g>${label(x, y + 41, m)}`); });
  const down = downs.map((m, i) => { const x = gap * (i + 0.5), y = Math.round(sea + 48 + (size(m) / top) * (H - sea - (narrow ? 152 : 136))); return one(m, `<circle cx="${x + 30}" cy="${y - 22}" r="4" fill="none" stroke="#9fd0dd" stroke-width="1.5"/><circle cx="${x + 36}" cy="${y - 36}" r="2.5" fill="none" stroke="#9fd0dd" stroke-width="1.5"/><g transform="translate(${x} ${y})">${thing(m.item)}</g><g transform="translate(${x - 34} ${y + 6})">${ANCHOR}</g>${label(x, y + 41, m)}`); });
  // Barney rides the line between the two biggest movers, where the gulls fly highest
  const bw = narrow ? 52 : 74, bh = (bw * 54) / 78, bx = gap - bw / 2;
  const waves = Array.from({ length: Math.ceil(W / 30) }, () => "q7.5 -5 15 0t15 0").join("");
  return `<svg class="${narrow ? "narrow" : "wide"}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs><linearGradient id="sky-${n}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1b3d4f"/><stop offset="1" stop-color="#4d7c8d"/></linearGradient><linearGradient id="sea-${n}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1d5468"/><stop offset="1" stop-color="#0c2230"/></linearGradient></defs><rect width="${W}" height="${sea + 4}" fill="url(#sky-${n})"/><rect y="${sea}" width="${W}" height="${H - sea}" fill="url(#sea-${n})"/>${up.join("")}<path d="M0 ${sea}${waves}" fill="none" stroke="#9fd0dd" stroke-width="3"/>${down.join("")}<rect x="${bx - 6}" y="${sea - 4}" width="${bw + 12}" height="9" rx="3" fill="#a9793f" stroke="#2a2208" stroke-width="2.5"/><image href="/market/barney.svg" x="${bx}" y="${(sea - bh + 3).toFixed(1)}" width="${bw}" height="${bh.toFixed(1)}"/>${moves.length ? "" : `<text class="hd" x="${W / 2}" y="${sea / 2}" text-anchor="middle" fill="#fff262" font-size="26">Flat calm. Nothing moved.</text>`}</svg>`;
}

const shortIsle = (s: string) => s.replace(/^Isle of (?=\w)/, "").replace(/^The (?=\w+ \w)/, "").replace(/ (Island|Isle)$/, "");
/** The ocean with a price on each island: the best three in gold with their names, the others as numbers where there's room and as
 *  dots where there isn't (the full list is under the map). `list`: the best first. */
export function seaChart(ocean: Ocean, list: IslePrice[], narrow: boolean): string {
  const { box, isles } = MAPS[ocean], [x0, y0, W, H] = box, scale = narrow ? Math.min(330 / W, 300 / H) : Math.min(850 / W, 520 / H), fs = (narrow ? 12 : 13.5) / scale, h = fs * 1.42;
  type Spot = [number, number, number, number];
  const taken: Spot[] = [], hit = (q: Spot) => taken.some((t) => q[0] < t[2] && q[2] > t[0] && q[1] < t[3] && q[3] > t[1]), pill = (x: number, y: number, p: number): Spot => { const w = n0(p).length * fs * 0.58 + fs * 0.9; return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; };
  const at = list.filter((r) => isles[r.isle]), best = at.slice(0, 3), R = (v: number) => Math.round(v * 10) / 10;
  const tag = (r: IslePrice, q: Spot, gold: boolean) => `<rect x="${R(q[0])}" y="${R(q[1])}" width="${R(q[2] - q[0])}" height="${R(h)}" rx="${R(h / 2)}" fill="${gold ? "#d1b82a" : "#1b3d4f"}" stroke="${gold ? "#3a2f0c" : "#4a6878"}" stroke-width="${R(fs / 12)}"/><text x="${R((q[0] + q[2]) / 2)}" y="${R((q[1] + q[3]) / 2 + fs * 0.36)}" text-anchor="middle" fill="${gold ? "#022158" : "#e6ecee"}" font-size="${R(fs)}"${gold ? ' font-weight="700"' : ""}>${n0(r.price)}</text>`;
  const said = (r: IslePrice) => `<title>${esc(r.isle)}: ${n0(r.price)} PoE</title>`;
  for (const r of best) taken.push(pill(...isles[r.isle], r.price));
  const names = best.map((r) => {
    const q = pill(...isles[r.isle], r.price), nm = shortIsle(r.isle), L = nm.length * fs * 0.62, mid = (q[1] + q[3]) / 2, cx = (q[0] + q[2]) / 2, o = fs * 0.25;
    const tries: [string, number, number, number][] = [["start", q[2] + o, mid, q[2] + o], ["end", q[0] - o, mid, q[0] - o - L], ["middle", cx, mid + h * 0.95, cx - L / 2], ["middle", cx, mid - h * 0.95, cx - L / 2], ["end", q[2], mid - h * 0.95, q[2] - L], ["start", q[0], mid - h * 0.95, q[0]], ["end", q[2], mid + h * 0.95, q[2] - L], ["start", q[0], mid + h * 0.95, q[0]]];
    const spot = (t: (typeof tries)[number]): Spot => [t[3], t[2] - fs * 0.55, t[3] + L, t[2] + fs * 0.55], inside = (s: Spot) => s[0] >= x0 && s[2] <= x0 + W && s[1] >= y0 && s[3] <= y0 + H;
    const t = tries.find((t) => inside(spot(t)) && !hit(spot(t))) ?? tries.find((t) => inside(spot(t))) ?? tries[0];
    taken.push(spot(t));
    return `<g>${said(r)}${tag(r, q, true)}<text class="hd" x="${R(t[1])}" y="${R(t[2] + fs * 0.34)}" text-anchor="${t[0]}" fill="#fff262" font-size="${R(fs * 1.12)}" stroke="#0f2633" stroke-width="${R(fs * 0.3)}" paint-order="stroke">${esc(nm)}</text></g>`;
  });
  const dot = (x: number, y: number, r: number, fill: string, inside = "") => `<circle cx="${x}" cy="${y}" r="${R(r)}" fill="${fill}">${inside}</circle>`;
  const others = at.slice(3).map((r) => { const [x, y] = isles[r.isle], q = pill(x, y, r.price); if (narrow || hit(q)) return dot(x, y, fs * 0.26, "#8fa9b6", said(r)); taken.push(q); return `<g>${said(r)}${tag(r, q, false)}</g>`; });
  return `<svg class="chart ${narrow ? "narrow" : "wide"}" viewBox="${box.join(" ")}" aria-hidden="true"><image href="/market/${ocean.toLowerCase()}.svg" x="${x0}" y="${y0}" width="${W}" height="${H}"/>${others.join("")}${names.join("")}</svg>`;
}

/** The usual price, day by day. The handle shows one day; market.js moves it with the slider that lies over the drawing. */
export function daysLine(points: { day: string; price: number }[], at: string, narrow: boolean, say: (day: string) => string): string {
  const W = narrow ? 360 : 880, H = narrow ? 150 : 140, L = 46, R = W - 26, T = 34, B = H - 30, ms = (d: string) => Date.parse(d) / 86_400_000, start = ms(points[0].day), span = Math.max(1, ms(points[points.length - 1].day) - start);
  const prices = points.map((p) => p.price), lo = Math.min(...prices), hi = Math.max(...prices), pad = Math.max((hi - lo || 1) * 0.15, (hi * 0.06 - (hi - lo)) / 2), x = (d: string) => Math.round((L + ((ms(d) - start) / span) * (R - L)) * 10) / 10, y = (p: number) => Math.round((B - ((p - lo + pad) / (hi - lo + 2 * pad)) * (B - T)) * 10) / 10;
  const rule = (p: number) => `<path d="M${L} ${y(p)}H${R}" stroke="#2b5670"/><text x="${L - 8}" y="${y(p) + 5}" text-anchor="end" font-size="${n0(p).length > 5 ? 12 : 14}" fill="#9fb3bb">${n0(p)}</text>`;
  const line = points.slice(1).map((p, i) => `<path d="M${x(points[i].day)} ${y(points[i].price)}L${x(p.day)} ${y(p.price)}"${ms(p.day) - ms(points[i].day) > 1 ? ' stroke-dasharray="2 7"' : ""}/>`).join("");
  const marks = [points[0], ...(points.length > 8 ? [points[points.length >> 1]] : []), ...(points.length > 1 ? [points[points.length - 1]] : [])];
  const now = points.find((p) => p.day === at) ?? points[points.length - 1], X = x(now.day), Y = y(now.price);
  return `<svg class="days ${narrow ? "narrow" : "wide"}" viewBox="0 0 ${W} ${H}" aria-hidden="true" data-at="${esc(JSON.stringify(points.map((p) => [x(p.day), y(p.price)])))}">${(y(lo) - y(hi) < 18 ? [hi] : [lo, hi]).map(rule).join("")}<g stroke="#e6ecee" stroke-width="2.5" stroke-linecap="round">${line}</g>${points.length < 15 ? points.map((p) => `<circle cx="${x(p.day)}" cy="${y(p.price)}" r="4.5" fill="#e6ecee"/>`).join("") : ""}${marks.map((p, i) => `<text x="${x(p.day)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === marks.length - 1 ? "end" : "middle"}" font-size="14" fill="#9fb3bb">${say(p.day)}</text>`).join("")}<g class="hand" transform="translate(${X} 0)"><path d="M0 ${T - 12}V${B + 6}" stroke="#d1b82a" stroke-width="2"/><g class="knob" transform="translate(0 ${Y})"><circle r="11" fill="#d1b82a" stroke="#3a2f0c" stroke-width="2"/><path d="M-3.5 -4v8M3.5 -4v8" stroke="#022158" stroke-width="2"/></g></g></svg>`;
}
export const sparkLine = (v: number[]) => {
  const lo = Math.min(...v), hi = Math.max(...v), mid = (lo + hi) / 2, range = Math.max(hi - lo, mid * 0.1), x = (i: number) => Math.round(4 + (i / Math.max(1, v.length - 1)) * 84), y = (p: number) => Math.round((13 - ((p - mid) / range) * 18) * 10) / 10;
  return `<svg class="spark" viewBox="0 0 92 26" width="92" height="26" aria-hidden="true"><polyline points="${v.map((p, i) => `${x(i)},${y(p)}`).join(" ")}"/><circle cx="${x(v.length - 1)}" cy="${y(v[v.length - 1])}" r="3.5"/></svg>`;
};
export { shortIsle };
