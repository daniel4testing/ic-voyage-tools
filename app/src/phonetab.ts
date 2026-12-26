// The main window's part of phone notifications (2.0): sends the dates when they change, and at least once a day, and what
// Barnacle notices while it's open. Nothing leaves this PC while it's switched off.
import { getToken } from "./auth";
import { BUSINESS_CHANNEL, loadAll } from "./biz-db";
import { PHONE_KEY, isQuiet, keepPhone, knocks, phoneApi, phoneData, phoneSettings, settingUp, type SetUp } from "./phone-data";
import { load, save } from "./util";

const SENT = "ivt_phone_sent", TOLD = "ivt_phone_told", SETUP = "ivt_phone_setup", DAY = 20 * 3_600_000;

export function setupPhone(o: { error: (what: string, why: string) => void }) {
  let timer = 0, busy = false;
  const soon = (wait = 5_000) => { clearTimeout(timer); timer = window.setTimeout(() => void look(), wait); };
  async function look() {
    const v = phoneSettings();
    if (!v.on || !getToken()) return;
    if (busy) return soon();
    busy = true;
    try {
      const { shoppes, staff } = await loadAll(), body = { data: phoneData(shoppes, staff, v), hour: v.hour, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
      const now = JSON.stringify(body), last = load(SENT, { body: "", at: 0 });
      if (now !== last.body || Date.now() - last.at > DAY) {
        const r = await phoneApi<{ ok?: true; gone?: true }>("POST", "/save", body);
        if (r.data.gone) { if (phoneSettings().on) keepPhone({ ...phoneSettings(), on: false }); return; } // switched off on another PC
        if (r.status !== 200) return o.error("phone", r.data.error ?? String(r.status));
        save(SENT, { body: now, at: Date.now() });
      }
      // The first time, what's already so is only remembered. The same while a shoppe is being set up: you're looking at it
      const up = settingUp(shoppes, staff, load<SetUp | null>(SETUP, null), Date.now());
      save(SETUP, up);
      const told = load<Record<string, number> | null>(TOLD, null), here = knocks(shoppes, staff, Date.now()), next: Record<string, number> = {};
      const fresh = told && v.now ? here.filter((k) => k.n > (told[k.key] ?? 0) && !isQuiet(up, k.shoppe, Date.now())) : [];
      for (const k of here) next[k.key] = k.n;
      save(TOLD, next); // before sending: one that fails isn't tried over and over
      if (fresh.length) {
        const r = await phoneApi("POST", "/tell", fresh.length === 1 ? { title: fresh[0].title, body: fresh[0].body } : { title: `${fresh.length} things at your shoppes`, body: fresh.slice(0, 4).map((k) => `${k.title}: ${k.body}`).join(" ") });
        if (r.status !== 200) o.error("phone", r.data.error ?? String(r.status));
      }
    } catch (e) { o.error("phone", String(e)); }
    finally { busy = false; }
  }
  new BroadcastChannel(BUSINESS_CHANNEL).addEventListener("message", () => soon());
  window.addEventListener("storage", (e) => { if (e.key === PHONE_KEY) soon(1_000); });
  setInterval(() => soon(0), 10 * 60_000); // orders get ready and days pass
  soon(30_000);
}
export const forgetPhone = () => { localStorage.removeItem(SENT); localStorage.removeItem(TOLD); localStorage.removeItem(SETUP); };
