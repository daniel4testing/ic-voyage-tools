// Barnacle for Business: keeping a shared shoppe the same on everybody's PC. The main window does it by itself (setupSharing);
// the Sharing page uses the rest. Nothing leaves this PC for a shoppe that isn't shared.
import { invoke } from "@tauri-apps/api/core";
import { getToken } from "./auth";
import { BUSINESS_CHANNEL, loadAll, loadLedgers, loadLinks, removeLink, saveLink, within } from "./biz-db";
import type { Choices } from "./biz-ledger";
import { namesOf } from "./biz-names";
import { checkDoc, checkRecords, codeKey, codePrint, docOf, lock, mergeDocs, mergeRecords, moreSeen, newCode, newKey, news, putDoc, recordsOf, sameDoc, sameSeen, tell, unlock, words, type Doc, type Link, type Person, type Records } from "./biz-share";
import { newShoppe, type Shoppe } from "./biz-types";
import { WORKER_URL } from "./config";
import { load, save } from "./util";

interface Reply<T> { status: number; data: T & { error?: string; gone?: true; again?: true } }
async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<Reply<T>> {
  const token = getToken();
  if (!token) return { status: 401, data: { error: "Sign in with Discord first." } as never };
  const ask = () => invoke<{ status: number; body: string }>("lists_api", { base: WORKER_URL, path: `/api/shoppes${path}`, method, token, json: body === undefined ? null : JSON.stringify(body), etag: null });
  let res = await ask();
  // Many shoppes at once can be more than the server takes in a minute. It did nothing with this one yet, so it can be asked again
  for (let i = 0; res.status === 429 && i < 8; i++) { await new Promise((ok) => setTimeout(ok, 10_000)); res = await ask(); }
  let data = null;
  try { data = JSON.parse(res.body); } catch { /* not JSON */ }
  return { status: res.status, data: data ?? { error: `The server answered ${res.status}.` } };
}
/** What went wrong, in words to show. */
class Wrong extends Error {}
const good = <T>(r: Reply<T>): T => { if (r.status !== 200) throw new Wrong(r.data.error ?? `The server answered ${r.status}.`); return r.data; };
/** It never got an answer, so the next one won't either. */
export const lostTouch = (e: unknown) => !(e instanceof Wrong);
export const whyNot = (e: unknown) => (e instanceof Wrong ? e.message : `The server can't be reached (${e instanceof Error ? e.message : String(e)}).`);

interface Row { id: string; owner: boolean; versions: Record<string, number>; people: Person[] }
interface Listed { account: string; shoppes: Row[] }
const CHOICES = "ivt_ledger_lines", choices = () => load<Choices>(CHOICES, {});
/** Only one window at a time talks to the server about it. */
const alone = <T>(work: () => Promise<T>): Promise<T> => navigator.locks.request("barnacle-sharing", work) as Promise<T>;
const place = (l: Pick<Link, "shared">, part: string) => `${l.shared}/${part}`;
/** Nobody's app can lock their name but their own; one that can't be read is still somebody. */
const named = (l: Pick<Link, "shared" | "key">, people: Person[]) => Promise.all(people.map(async (p) => ({ ...p, name: await unlock<string>(l.key, place(l, "name"), p.name).then((n) => String(n).slice(0, 30)).catch(() => "Somebody") })));

class Trouble extends Error { constructor(readonly what: Link["trouble"], /** Which part of the shoppe couldn't be read. */ readonly part = "") { super(part ? `${what}: ${part}` : what); } }
async function fetchPart(l: Link, part: "shoppe" | "ledger"): Promise<{ version: number; value: Doc | Records | null }> {
  const { version, data } = good(await api<{ version: number; data: string | null }>("GET", `/${l.shared}/${part}`));
  if (!data) return { version, value: null };
  let open: unknown;
  try { open = await unlock(l.key, place(l, part), data); } catch { throw new Trouble("key"); }
  if (part === "ledger") { const r = checkRecords(open); if (!r) throw new Trouble("key"); return { version, value: r }; }
  let wrong = "";
  const d = checkDoc(open, (p) => { wrong = p; });
  if (!d || d === "newer") throw new Trouble(d ? "newer" : "key", wrong);
  return { version, value: d };
}

/** One shoppe: takes in what others changed, and sends what changed here. */
async function level(id: string, row: Row): Promise<void> {
  for (let round = 0; round < 5; round++) {
    const l = (await loadLinks()).get(id);
    if (!l || l.ended) return;
    const me = l.people.find((p) => p.you)?.name ?? "";
    let doc = l.base, records = l.records;
    const versions = { ...l.versions }, fresh = !l.base;
    if (fresh || row.versions.shoppe !== versions.shoppe) { const got = await fetchPart(l, "shoppe"); doc = got.value as Doc; versions.shoppe = got.version; }
    if ((fresh || row.versions.ledger !== versions.ledger) && row.versions.ledger) { const got = await fetchPart(l, "ledger"); records = got.value as Records; versions.ledger = got.version; }
    if (!doc) throw new Trouble("key");
    const theirs = doc, theirRecords = records ?? { lines: [], spans: [] };
    let send: Doc | null = null, sendRecords: Records | null = null;
    await within(id, (now) => {
      if (!now.shoppe || !now.link) return {};
      const base = now.link.base, mine = docOf(now.shoppe, now, choices(), base?.told ?? [], me), next = mergeDocs(base, mine, theirs), had = recordsOf(now.ledger), lines = mergeRecords(now.link.records, had, theirRecords);
      send = sameDoc(next, theirs) && !moreSeen(next, theirs, now.link.checkedAt) ? null : { ...next, at: Math.max(next.at, Date.now()), told: tell(theirs.told, me, news(theirs, next), Date.now()) };
      sendRecords = words(lines) === words(theirRecords) ? null : lines;
      if (words(next.choices) !== words(mine.choices)) save(CHOICES, { ...choices(), ...next.choices });
      return { link: { ...now.link, base: theirs, records: theirRecords, versions, checkedAt: Date.now(), trouble: "" }, ...(sameDoc(next, mine) && sameSeen(next, mine) ? {} : { put: putDoc(next, mine, now.shoppe, now, me) }), ...(words(lines) === words(had) ? {} : { ledger: { id, ...lines } }) };
    });
    let again = false;
    for (const [part, value] of [["shoppe", send], ["ledger", sendRecords]] as ["shoppe" | "ledger", Doc | Records | null][]) {
      if (!value) continue;
      const data = await lock(l.key, place(l, part), value), r = await api<{ version: number }>("POST", `/${l.shared}/save`, { part, version: versions[part] ?? 0, data });
      if (r.status === 413) throw new Trouble("big");
      if (r.data.again) { again = true; continue; }
      const { version } = good(r);
      await within(id, (now) => (now.link ? { link: { ...now.link, versions: { ...now.link.versions, [part]: version }, ...(part === "shoppe" ? { base: value as Doc } : { records: value as Records }) } } : {}));
      row = { ...row, versions: { ...row.versions, [part]: version } };
    }
    if (!again) return;
    row = good(await api<Listed>("GET", "")).shoppes.find((x) => x.id === l.shared) ?? row;
  }
}

/** Every shared shoppe. */
export const syncAll = (error: (what: string, why: string) => void = () => {}) => alone(async () => {
  const links = [...(await loadLinks()).values()].filter((l) => !l.ended);
  if (!links.length) return;
  const mark = async (l: Link, trouble: Link["trouble"]) => { if (l.trouble !== trouble) await within(l.id, (now) => (now.link ? { link: { ...now.link, trouble } } : {})); };
  if (!getToken()) { for (const l of links) await mark(l, "signin"); return; }
  let list: Listed;
  try {
    const r = await api<Listed>("GET", "");
    if (r.status === 401) { for (const l of links) await mark(l, "signin"); return; }
    list = good(r);
  } catch (e) { for (const l of links) await mark(l, "offline"); error("shared shoppes", String(e)); return; }
  for (const l of links) {
    if (l.account !== list.account) { await mark(l, "account"); continue; }
    const row = list.shoppes.find((x) => x.id === l.shared);
    if (!row) { await within(l.id, (now) => (now.link ? { link: { ...now.link, ended: true, people: [], base: null, records: null } } : {})); continue; }
    try {
      const people = await named(l, row.people);
      if (words(people) !== words(l.people) || l.owner !== row.owner) await within(l.id, (now) => (now.link ? { link: { ...now.link, people, owner: row.owner } } : {}));
      await level(l.id, row);
    } catch (e) { await mark(l, e instanceof Trouble ? e.what : "offline"); error("shared shoppe", e instanceof Trouble ? e.message : String(e)); }
  }
});

/** Whether something changed here since it was last the same everywhere. */
async function changedHere(): Promise<boolean> {
  const links = [...(await loadLinks()).values()].filter((l) => !l.ended && l.base);
  if (!links.length) return false;
  const all = await loadAll(), ledgers = await loadLedgers();
  return links.some((l) => { const s = all.shoppes.find((x) => x.id === l.id); if (!s) return false; const mine = docOf(s, all, { ...l.base!.choices, ...choices() }, []); return (!sameDoc(mine, l.base!) || moreSeen(mine, l.base!, l.checkedAt) || words(recordsOf(ledgers.get(l.id))) !== words(l.records ?? { lines: [], spans: [] })); });
}

/** From the Sharing page to the main window: look now. */
export const SHARE_CHANNEL = "barnacle-sharing";
export const askSync = () => { const c = new BroadcastChannel(SHARE_CHANNEL); c.postMessage("look"); c.close(); };

/** The main window's part: sends what changes here a few seconds later, and looks for the others' changes when the shoppe
 *  window asks (while it's in front), or every half hour. */
export function setupSharing(o: { error: (what: string, why: string) => void }) {
  let timer = 0, last = 0, must = false;
  const soon = (wait: number, sure = false) => { must ||= sure; clearTimeout(timer); timer = window.setTimeout(() => void run(), Math.max(wait, last + 5_000 - Date.now())); };
  async function run() {
    const sure = must;
    must = false; last = Date.now();
    try { if (sure || (await changedHere())) await syncAll(o.error); } catch (e) { o.error("shared shoppes", String(e)); }
  }
  new BroadcastChannel(BUSINESS_CHANNEL).addEventListener("message", () => soon(3_000));
  new BroadcastChannel(SHARE_CHANNEL).addEventListener("message", () => soon(0, true));
  setInterval(() => soon(0, true), 30 * 60_000);
  soon(20_000, true);
}

// ---------- What the Sharing page does ----------

export async function share(s: Shoppe, name: string): Promise<void> {
  const l: Link = { id: s.id, shared: "", key: newKey(), account: "", owner: true, people: [], versions: {}, base: null, records: null, checkedAt: Date.now(), trouble: "" };
  await alone(async () => {
    // The place isn't known before it's made, so the first copy is locked for "new" and sent again right after
    const all = await loadAll(), doc = docOf(s, all, choices(), [{ at: Date.now(), who: name, what: "shared the shoppe" }], name);
    l.shared = good(await api<{ id: string }>("POST", "/new", { name: await lock(l.key, "new", name), data: await lock(l.key, "new", doc) })).id;
    try {
      good(await api("POST", `/${l.shared}/name`, { name: await lock(l.key, place(l, "name"), name) }));
      l.versions.shoppe = good(await api<{ version: number }>("POST", `/${l.shared}/save`, { part: "shoppe", version: 1, data: await lock(l.key, place(l, "shoppe"), doc) })).version;
      const records = recordsOf((await loadLedgers()).get(s.id));
      if (records.lines.length) l.versions.ledger = good(await api<{ version: number }>("POST", `/${l.shared}/save`, { part: "ledger", version: 0, data: await lock(l.key, place(l, "ledger"), records) })).version;
      const list = good(await api<Listed>("GET", "")), row = list.shoppes.find((x) => x.id === l.shared)!;
      await saveLink({ ...l, account: list.account, people: await named(l, row.people), base: doc, records });
    } catch (e) { await api("POST", `/${l.shared}/leave`, {}).catch(() => undefined); throw e; }
  });
}
/** A new invite: its code, and when it runs out. The one before stops working. */
export async function invite(l: Link): Promise<{ code: string; until: number }> {
  const code = newCode(), r = good(await api<{ until: number }>("POST", `/${l.shared}/invite`, { code: await codePrint(code), key: await lock(await codeKey(code), "key", l.key) }));
  return { code, until: r.until * 1000 };
}
export interface Joined { id: string; name: string; ocean: string; /** It became one with a copy that was here. */ met: boolean }
export const join = (code: string, name: string): Promise<Joined> => alone(async () => {
  const print = await codePrint(code), look = good(await api<{ id: string; key: string }>("POST", "/join", { code: print }));
  let key: string;
  try { key = await unlock<string>(await codeKey(code), "key", look.key); } catch { throw new Wrong("That invite couldn't be opened. Ask for a new one."); }
  const links = [...(await loadLinks()).values()], had = links.find((x) => x.shared === look.id && !x.ended);
  if (had) throw new Wrong("You're in this shoppe already, on this PC.");
  const l: Link = { id: "", shared: look.id, key, account: "", owner: false, people: [], versions: {}, base: null, records: null, checkedAt: Date.now(), trouble: "" };
  const before = good(await api<Listed>("GET", "")).shoppes.some((x) => x.id === look.id); // your own, from another PC
  good(await api("POST", "/join", { code: print, name: await lock(key, place(l, "name"), name) }));
  const out = async (why: string): Promise<never> => { if (!before) await api("POST", `/${l.shared}/leave`, {}).catch(() => undefined); throw new Wrong(why); };
  let doc: Doc;
  try { doc = (await fetchPart(l, "shoppe")).value as Doc; } catch (e) { return out(e instanceof Trouble && e.what === "newer" ? "This shoppe was shared from a newer Barnacle. Update yours, then ask for a new invite."
    : e instanceof Trouble && e.part ? `Barnacle couldn't read this shoppe's ${e.part}. A new invite won't help until that's fixed: please tell us on Discord.`
    : e instanceof Trouble ? "That shoppe couldn't be opened. Ask for a new invite." : `${whyNot(e)} The invite is used up, so ask for a new one.`); }
  // One island can't have two shoppes with the same name, so the same name there is the same shoppe
  const about = doc.about as unknown as Shoppe, low = (t: string) => t.trim().toLowerCase(), all = await loadAll();
  const mine = all.shoppes.find((s) => s.ocean === about.ocean && namesOf(s).some((n) => namesOf(about).some((x) => low(x) === low(n))) && (!s.island || !about.island || low(s.island) === low(about.island)));
  if (mine && links.some((x) => x.id === mine.id && !x.ended)) return out(`You already share ${mine.name} yourself. One of you has to stop sharing it first, on its Sharing tab.`);
  const list = good(await api<Listed>("GET", "")), row = list.shoppes.find((x) => x.id === l.shared);
  if (!row) return out("That didn't work. Ask for a new invite.");
  const id = mine?.id ?? crypto.randomUUID();
  if (!mine) await (await import("./biz-db")).saveAll({ shoppes: [newShoppe({ id, ocean: about.ocean, name: about.name, trade: about.trade, role: low(about.owner) === low(name) || before ? "owner" : "manager", changedAt: 0 })] });
  await saveLink({ ...l, id, account: list.account, owner: row.owner, people: await named(l, row.people) });
  await level(id, row);
  return { id, name: about.name, ocean: about.ocean, met: !!mine };
});
/** Stops sharing it, or leaves it. The shoppe stays on this PC as it is. */
export const leave = (l: Link): Promise<void> => alone(async () => { const r = await api("POST", `/${l.shared}/leave`, {}); if (!r.data.gone) good(r); await removeLink(l.id); });
export const removePerson = async (l: Link, id: string) => { good(await api("POST", `/${l.shared}/remove`, { id })); };
