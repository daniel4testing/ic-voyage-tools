// 2.0: which limited edition ships and paints can be ordered right now. Switched on the admin page; the app asks for the
// list when Barnacle for Business opens (GET /api/limited: no sign-in, and nothing about who asks is kept).
import type { Db } from "./db";
import { cleanRow, LIMITED_ROWS, limitedKind, NO_RECIPE_YET, type LimitedKind, type LimitedList, type LimitedRow } from "./limited-data";

interface Row { item: string; available: number; recipe: string | null }
const noTable = (err: unknown) => /no such table/i.test(err instanceof Error ? err.message : String(err));
const rowsOf = async (db: Db) => (await db.prepare("SELECT item, available, recipe FROM limited_items ORDER BY item").all<Row>()).results;
const written = (r: Row): LimitedRow | null => { try { return r.recipe ? cleanRow(JSON.parse(r.recipe)) : null; } catch { return null; } };

export async function handleLimited(request: Request, db: Db): Promise<Response> {
  if (request.method !== "GET") return new Response("Not allowed", { status: 405 });
  let rows: Row[];
  try { rows = await rowsOf(db); }
  catch (err) { if (noTable(err)) return new Response("Not set up yet", { status: 503 }); throw err; }
  const list: LimitedList = { on: rows.filter((r) => r.available).map((r) => r.item), recipes: rows.map(written).filter((r) => r !== null) };
  return new Response(JSON.stringify(list), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

// ---------- The admin page's section ----------

const BUILT_IN = new Map(LIMITED_ROWS.map((r) => [r[0], r]));
const GOODS = new Set(LIMITED_ROWS.flatMap((r) => Object.keys(r[1])));
/** "40 White paint, 3 Lorandite", with commas or one to a line. */
export function parseMaterials(text: string): Record<string, number> | string {
  const out: Record<string, number> = {};
  for (const part of text.split(/[,\n]/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)\s*x?\s+([A-Za-z][A-Za-z' -]*)$/.exec(part);
    if (!m) return `"${part}" isn't written like "40 White paint".`;
    const name = m[2].trim().toLowerCase(), item = name.charAt(0).toUpperCase() + name.slice(1);
    if (!Number(m[1])) return `How many ${item}?`;
    out[item] = (out[item] ?? 0) + Number(m[1]);
  }
  return Object.keys(out).length ? out : "Write down what goes in.";
}

export async function limitedAction(db: Db, action: string, form: FormData, now: number): Promise<{ done?: string; error?: string }> {
  const rows = await rowsOf(db), have = new Map(rows.map((r) => [r.item, r]));
  const known = (item: string) => BUILT_IN.has(item) || !!written(have.get(item) ?? { item, available: 0, recipe: null });
  if (action === "limited-save") {
    const on = new Set(form.getAll("on").map(String)), kind = String(form.get("kind"));
    const all = [...new Set([...BUILT_IN.keys(), ...have.keys()])].filter((i) => limitedKind(i) === kind);
    const changed = all.filter((i) => known(i) && on.has(i) !== !!have.get(i)?.available);
    if (changed.length) await db.batch(changed.map((i) => db.prepare("INSERT INTO limited_items (item, available, changed_at) VALUES (?, ?, ?) ON CONFLICT (item) DO UPDATE SET available = excluded.available, changed_at = excluded.changed_at").bind(i, on.has(i) ? 1 : 0, now)));
    return { done: changed.length ? `Saved. ${changed.map((i) => `${i}: ${on.has(i) ? "available" : "not available"}`).join(". ")}.` : "Nothing changed." };
  }
  if (action === "limited-recipe") {
    const item = String(form.get("item") ?? "").trim().replace(/\s+/g, " ");
    if (!limitedKind(item)) return { error: "Write the name the way the game does: \"Limited Edition: Sloop (Yuletide Class)\" or \"Cranberry paint\"." };
    const materials = parseMaterials(String(form.get("materials") ?? ""));
    if (typeof materials === "string") return { error: materials };
    const strange = Object.keys(materials).filter((m) => !GOODS.has(m));
    if (strange.length && form.get("anyway") !== "1") return { error: `No other limited edition uses ${strange.join(" or ")}. Check the spelling, or tick "The spelling is right" and save again.` };
    const labor = ["basic", "skilled", "expert"].map((l) => { const v = String(form.get(l) ?? "").trim(); return /^\d+$/.test(v) ? Number(v) : NaN; });
    const row = cleanRow([item, materials, ...labor]);
    if (!row) return { error: "Fill in the hours of labor with whole numbers, and 0 for none." };
    await db.prepare("INSERT INTO limited_items (item, available, recipe, changed_at) VALUES (?, 0, ?, ?) ON CONFLICT (item) DO UPDATE SET recipe = excluded.recipe, changed_at = excluded.changed_at").bind(item, JSON.stringify(row), now).run();
    return { done: `The recipe of ${item} is saved.${have.get(item)?.available ? "" : " Tick it when it can be ordered."}` };
  }
  if (action === "limited-forget") {
    const item = String(form.get("item") ?? "");
    if (BUILT_IN.has(item)) await db.prepare("UPDATE limited_items SET recipe = NULL, changed_at = ? WHERE item = ?").bind(now, item).run();
    else await db.prepare("DELETE FROM limited_items WHERE item = ?").bind(item).run();
    return { done: BUILT_IN.has(item) ? `${item} is back to Barnacle's own recipe.` : `${item} is gone.` };
  }
  return { error: "Unknown action." };
}

export const LIMITED_CSS = `
.lim{columns:3 260px;margin:8px 0}.lim>div{break-inside:avoid;padding:2px 0}.lim label{white-space:normal;margin:0}.lim .on{font-weight:700}
textarea.mats{box-sizing:border-box;width:100%;max-width:420px;font:inherit;padding:6px 8px;border-radius:6px;border:1px solid #2b4a5a;background:#16384a;color:#e6ecee}input.hours{width:70px}
#bugle~* input,#bugle~* textarea{max-width:100%;box-sizing:border-box}label.wide{white-space:normal}label.wide input{width:100%;max-width:520px}table.stack details{max-width:560px}textarea{font:inherit;padding:6px 8px;border-radius:6px;border:1px solid #2b4a5a;background:#16384a;color:#e6ecee}fieldset{border:1px solid #2b4a5a;border-radius:8px;margin:12px 0}summary{cursor:pointer;color:#7cc0ea;padding:4px 0}
@media(max-width:700px){main{padding:16px}table.stack,table.stack tbody,table.stack tr,table.stack td{display:block;width:auto}table.stack th{display:none}table.stack tr{border-bottom:1px solid #2b4a5a;padding:8px 0}table.stack td{border:0;padding:3px 0}}
`;

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;
/** `fix`: the one whose recipe is being written. */
export async function limitedSection(db: Db, token: string, btn: Button, esc: (s: unknown) => string, fix = ""): Promise<string> {
  let rows: Row[];
  try { rows = await rowsOf(db); }
  catch (err) { if (!noTable(err)) throw err; return `<h2 id="limited">Limited edition ships and paints</h2><p>Not set up yet: the database needs <code>migrations/0016_limited.sql</code>.</p>`; }
  const have = new Map(rows.map((r) => [r.item, r])), on = (i: string) => !!have.get(i)?.available;
  const recipe = (i: string) => written(have.get(i) ?? { item: i, available: 0, recipe: null }) ?? BUILT_IN.get(i) ?? null;
  const short = (i: string) => i.replace(/^Limited Edition: (.+) \((.+) Class\)$/, "$2 $1");
  const list = (kind: LimitedKind) => {
    const all = [...new Set([...BUILT_IN.keys(), ...have.keys(), ...NO_RECIPE_YET])].filter((i) => limitedKind(i) === kind);
    const rank = (i: string) => (on(i) ? 0 : recipe(i) ? 1 : 2);
    all.sort((a, b) => rank(a) - rank(b) || short(a).localeCompare(short(b)));
    return `<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="limited-save"><input type="hidden" name="kind" value="${kind}"><input type="hidden" name="back" value="/admin">
<div class="lim">${all.map((i) => `<div><label${on(i) ? ` class="on"` : ""}><input type="checkbox" name="on" value="${esc(i)}"${on(i) ? " checked" : ""}${recipe(i) ? "" : " disabled"}> ${esc(short(i))}</label> <a class="small" href="/admin?fix=${encodeURIComponent(i)}#limited-recipe">${recipe(i) ? "Recipe" : "Add its recipe"}</a></div>`).join("")}</div>
<p><button>Save ${kind}s</button></p></form>`;
  };
  const r = fix ? recipe(fix) : null, own = !!(fix && have.get(fix)?.recipe), v = (n: number) => (r ? String(r[n]) : "");
  return `<h2 id="limited">Limited edition ships and paints</h2>
<p>Tick what can be ordered in the game this month. Barnacle for Business shows it the next time somebody opens it, with no update.</p>
<h3>Ships</h3>${list("ship")}
<h3>Paints</h3>${list("paint")}
<h3 id="limited-recipe">${fix ? `Recipe of ${esc(fix)}` : "Add or fix a recipe"}</h3>
<p class="quiet small">The game's Recipes screen shows what one order takes. A ship is written "Limited Edition: Sloop (Yuletide Class)", and a paint "Cranberry paint".</p>
<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="action" value="limited-recipe">
<p><label>Name <input name="item" size="42" maxlength="80" value="${esc(fix)}" required></label></p>
<p><label for="mats" style="display:block">What goes in, one to a line, like "40 White paint"</label><textarea class="mats" id="mats" name="materials" rows="12" required>${esc(r ? Object.entries(r[1]).map(([m, n]) => `${n} ${m}`).join("\n") : "")}</textarea></p>
<p>Hours of labor: <label>basic <input class="hours" name="basic" inputmode="numeric" value="${v(2)}" required></label><label>skilled <input class="hours" name="skilled" inputmode="numeric" value="${v(3)}" required></label><label>expert <input class="hours" name="expert" inputmode="numeric" value="${v(4)}" required></label></p>
<p><label><input type="checkbox" name="anyway" value="1"> The spelling is right</label> <button>Save the recipe</button></p></form>
${own ? `<p>${btn(BUILT_IN.has(fix) ? "Use Barnacle's own recipe again" : "Delete it", { action: "limited-forget", item: fix }, "danger")}</p>` : ""}`;
}
