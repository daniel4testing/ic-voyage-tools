// Made-up Building Records, laid out as the game copies them: date, PoE and text with tabs between, the newest first.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const stamp = (t: number) => { const d = new Date(t), h = d.getHours(); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export type Record = [at: number, poe: number, text: string];
export const copied = (list: Record[]) => list.map(([at, poe, text]) => `${stamp(at)}\t${poe ? poe.toLocaleString("en-US") : ""}\t${text}`).join("\n");

/** The lines the game writes when a shoppe orders from itself with labor in reserve, the newest first. */
export const ownOrder = (at: number, who: string, shoppe: string, qty: number, item: string, placed: number, done: number, reserve: number): Record[] => [
  [at, done, `Work completed on ${who}'s order for ${qty} units of ${item}.`], [at, reserve, `Reserve labor used for ${who}'s order for ${qty} units of ${item}.`],
  [at, -placed, `${who} placed a shoppe order at ${shoppe} for ${qty} units of ${item}.`], [at, 0, `${who} placed an order for ${qty} units of ${item}.`],
];
