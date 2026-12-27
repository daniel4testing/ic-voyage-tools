// 2.0: what the shoppe notifications say. Nothing here talks to anything: dates and lists in, words out.

export interface Watch { ocean: string; island: string; shoppe: string; items: string[] }
export interface PhoneData {
  /** Days are "2026-12-24", as they are where the player lives. */
  rent: { shoppe: string; day: string }[];
  staff: { pirate: string; what: "badge" | "labor"; /** The puzzle to do. */ puzzle: string; day: string }[];
  watch: Watch[];
  sold: boolean;
  cheaper: boolean;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown, most: number): Raw[] => (Array.isArray(v) ? v.slice(0, most).map(obj) : []);
const name = (v: unknown, most = 60) => String(v ?? "").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);
const isDay = (v: unknown): v is string => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v));
export const MOST_WATCHED = 200;

/** Only what a notification needs is kept, whatever is sent. */
export function cleanData(raw: unknown): PhoneData {
  const r = obj(raw);
  let left = MOST_WATCHED;
  return {
    rent: list(r.rent, 60).flatMap((x) => (name(x.shoppe) && isDay(x.day) ? [{ shoppe: name(x.shoppe), day: x.day }] : [])),
    staff: list(r.staff, 400).flatMap((x) => (name(x.pirate, 40) && isDay(x.day) ? [{ pirate: name(x.pirate, 40), what: x.what === "badge" ? "badge" as const : "labor" as const, puzzle: name(x.puzzle, 30), day: x.day }] : [])),
    watch: list(r.watch, 60).flatMap((x) => {
      const items = (Array.isArray(x.items) ? x.items : []).map((i) => name(i)).filter(Boolean).slice(0, left);
      left -= items.length;
      return items.length && name(x.shoppe) && name(x.island) && /^[a-z]{3,20}$/.test(String(x.ocean)) ? [{ ocean: String(x.ocean), island: name(x.island), shoppe: name(x.shoppe), items }] : [];
    }),
    sold: r.sold === true, cheaper: r.cheaper === true,
  };
}

// ---------- Days ----------

/** The day and the minute of the day somewhere. */
export function there(now: number, tz: string): { day: string; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(now * 1000).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}
export const isZone = (tz: string) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return tz.length < 60; } catch { return false; } };
/** The next time it's `hour` o'clock there. Around a clock change it can be an hour off; whoever sends checks. */
export function nextAt(now: number, hour: number, tz: string): number {
  const { minute } = there(now, tz), wait = (hour * 60 - minute + 1440) % 1440 || 1440;
  return now - (now % 60) + wait * 60;
}
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const all = (names: string[]) => { const n = [...new Set(names)]; return n.length > 4 ? `${n.slice(0, 3).join(", ")} and ${n.length - 3} more` : n.join(", "); };

const BARNEY = ["I'd go myself, but I'm stuck to the counter.", "I'll keep the door open. I can't close it anyway.", "I counted twice. I had time.", "I wrote it on my shell, so I won't forget.", "The counter's safe with me. I've got nowhere else to be."];

/** The day's notification: rent the day before and on the day, badges and labor three days before and on the day. Null: nothing today. */
export function dayNews(d: PhoneData, today: string): { title: string; body: string } | null {
  const lines: { head: string; who: string }[] = [], add = (head: string, who: string[]) => { if (who.length) lines.push({ head, who: all(who) }); };
  // The rent comes every week: a day that has passed stands for the same weekday, also when the PC has been off since
  const rentIn = (n: number) => d.rent.filter((r) => { const x = daysBetween(today, r.day); return (x < 0 ? ((x % 7) + 7) % 7 : x) === n; }).map((r) => r.shoppe);
  const staffIn = (what: "badge" | "labor", n: number) => d.staff.filter((s) => s.what === what && daysBetween(today, s.day) === n).map((s) => (what === "labor" && s.puzzle ? `${s.pirate} (${s.puzzle})` : s.pirate));
  add("Rent today", rentIn(0)); add("Rent tomorrow", rentIn(1));
  add("Badge dusts today", staffIn("badge", 0)); add("Labor stops today", staffIn("labor", 0));
  add("Badge dusts in 3 days", staffIn("badge", 3)); add("Labor to renew within 3 days", staffIn("labor", 3));
  if (!lines.length) return null;
  const quip = BARNEY[Math.abs(daysBetween("2026-01-01", today)) % BARNEY.length];
  return lines.length === 1 ? { title: lines[0].head, body: `${lines[0].who}. ${quip}` } : { title: `${lines[0].head}, and more`, body: `${lines.map((l) => `${l.head}: ${l.who}`).join("\n")}\n${quip}` };
}

// ---------- The market ----------

export interface Offer { island: string; item: string; store: string; price: number }
const HEAD = "island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity";
const plain = (s: string) => s.toLowerCase().replace(/ island$/, "").trim();
export const sameIsland = (a: string, b: string) => plain(a) === plain(b);
/** A line of the list. A name with a comma in it stands in quotes. */
function cells(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]));
}

/** What's for sale on some islands. It goes from island to island in the list, so the other 40,000 lines aren't taken apart. Null: this isn't the list. */
export function offersOn(text: string, islands: string[]): Offer[] | null {
  if (!text.startsWith(HEAD) || text.length < 50_000) return null;
  const out: Offer[] = [], names = new Set(islands.flatMap((i) => [i, i.replace(/ Island$/, ""), `${i.replace(/ Island$/, "")} Island`]));
  for (const island of names) {
    const start = `\n${island},`;
    let at = text.indexOf(start);
    while (at >= 0) {
      let end = at;
      while (text.startsWith(start, end)) {
        const next = text.indexOf("\n", end + 1), stop = next < 0 ? text.length : next, c = cells(text.slice(end + 1, stop).replace(/\r$/, ""));
        const price = Number(c[5]);
        if (c.length === 7 && Number(c[6]) > 0 && price > 0) out.push({ island, item: c[1], store: c[2], price });
        end = stop;
        if (next < 0) break;
      }
      at = text.indexOf(start, end);
    }
  }
  return out;
}

/** For each thing watched: was it for sale, was somebody cheaper, and the day of the last notice about it. */
export type Seen = Record<string, [selling: 0 | 1, cheaper: 0 | 1, told: string]>;
const thingKey = (w: Watch, item: string) => `${w.ocean}|${w.shoppe}|${item}`;

/** What changed on one ocean since the last look. The first look at something only remembers it; each thing is told at most once a day. */
export function marketNews(d: PhoneData, ocean: string, offers: Offer[], seen: Seen, today: string): { lines: string[]; seen: Seen } {
  const mine = d.watch.filter((w) => w.ocean === ocean), next: Seen = {}, lines: string[] = [];
  for (const [k, v] of Object.entries(seen)) if (!k.startsWith(`${ocean}|`)) next[k] = v;
  for (const w of mine) {
    const own = new Set(mine.filter((x) => sameIsland(x.island, w.island)).map((x) => x.shoppe.toLowerCase())), here = offers.filter((o) => sameIsland(o.island, w.island));
    const out: string[] = [];
    for (const item of w.items) {
      const k = thingKey(w, item), was = seen[k], same = here.filter((o) => o.item.toLowerCase() === item.toLowerCase()), us = same.find((o) => o.store.toLowerCase() === w.shoppe.toLowerCase());
      const low = us ? same.filter((o) => !own.has(o.store.toLowerCase()) && o.price < us.price).sort((a, b) => a.price - b.price)[0] : undefined;
      let told = was?.[2] ?? "";
      if (was && told !== today) {
        if (d.sold && was[0] && !us) { out.push(item); told = today; }
        else if (d.cheaper && us && low && !was[1]) { lines.push(`${low.store} sells ${item} for ${low.price}, and ${w.shoppe} for ${us.price}.`); told = today; }
      }
      next[k] = [us ? 1 : 0, us ? (low ? 1 : 0) : was?.[1] ?? 0, told];
    }
    if (out.length) lines.unshift(`${w.shoppe} doesn't sell ${all(out)} any more: sold out, or taken off sale.`);
  }
  return { lines, seen: next };
}
