// Barnacle for Business: limited edition ships and paints. Which ones can be ordered right now, and recipes newer than this
// version, come from barnacle.here (the admin page there) each time the window opens. Without it, the month decides.
import { invoke } from "@tauri-apps/api/core";
import { cleanList, LIMITED_ROWS, USUAL_MONTH, type LimitedList } from "../../worker/src/limited-data";
import { load, save } from "./util";

const KEY = "ivt_biz_limited";
interface Kept extends LimitedList { at: number }
const month = (d: Date | number) => { const t = new Date(d); return t.getFullYear() * 12 + t.getMonth(); };
const kept = (): Kept | null => { const k = load<Kept | null>(KEY, null), list = cleanList(k); return list && k && typeof k.at === "number" ? { ...list, at: k.at } : null; };
let list = kept();

/** The recipes that came with the list. */
export const newRecipes = () => list?.recipes ?? [];
const built = new Set(LIMITED_ROWS.map((r) => r[0]));
export const isLimited = (item: string) => built.has(item) || newRecipes().some((r) => r[0] === item);

/** Whether a limited edition can be ordered now. Null: it isn't one, so it always can. A list from another month doesn't
 *  count: they change every month, and then the months it knows are a better guess. */
export function orderable(item: string, now = new Date()): boolean | null {
  if (!isLimited(item)) return null;
  return list && month(list.at) === month(now) ? list.on.includes(item) : USUAL_MONTH[item] === now.getMonth() + 1;
}

/** Asks for the list. True when something changed. Without internet, or before the server has it, the last one stays. */
export async function freshLimited(): Promise<boolean> {
  try {
    const got = cleanList(JSON.parse(await invoke<string>("fetch_limited")));
    if (!got) return false;
    const before = list;
    list = { ...got, at: Date.now() };
    save(KEY, list);
    return !before || month(before.at) !== month(list.at) || JSON.stringify([before.on, before.recipes]) !== JSON.stringify([got.on, got.recipes]);
  } catch { return false; }
}
