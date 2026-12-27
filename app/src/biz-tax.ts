// Barnacle for Business: the game's sales tax. Every order pays the tax values of what goes in and of its hours of labor,
// also a shoppe's own orders. The values are on the ocean's public Tax Rates page, read again after an hour while you look at
// costs, because the game changes them without notice.
import { invoke } from "@tauri-apps/api/core";
import { LABORS, type Labor } from "./biz-types";
import { load, save } from "./util";
import { cheapest } from "./biz-colors";
import type { Recipe } from "./biz-tree";

/** Tax for one of each thing, by its name in small letters, and for an hour of each labor. */
export interface Taxes { at: number; goods: Record<string, number>; labor: Record<Labor, number> }

const KEY = "ivt_business_tax";
const strip = (html: string) => html.replace(/<[^>]*>/g, "|").replace(/&nbsp;/g, " ").replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, "&").split("|").map((x) => x.trim()).filter(Boolean);

/** The Tax Rates page: a table of goods and one of labor, each row a name and a number. Null when it's another page. */
export function parseTaxes(html: string, now: number): Taxes | null {
  const all: Record<string, number> = {};
  for (const row of html.split(/<tr\b[^>]*>/i).slice(1)) {
    const [name, tax] = strip(row);
    if (name && /^\d[\d,]*(\.\d+)?$/.test(tax ?? "")) all[name.toLowerCase()] = Number(tax.replace(/,/g, ""));
  }
  if (LABORS.some((l) => all[l] === undefined) || Object.keys(all).length < 20) return null;
  const { basic, skilled, expert, ...goods } = all;
  return { at: now, goods, labor: { basic, skilled, expert } };
}

/** The tax on one order. Something that isn't on the page isn't taxed; a color that isn't picked yet counts as the one with the least tax. */
export const orderTax = (r: Recipe, t: Taxes) => r.materials.reduce((s, [m, n]) => s + n * (t.goods[m.toLowerCase()] ?? cheapest(m, (o) => t.goods[o.toLowerCase()] ?? null)?.price ?? 0), 0) + LABORS.reduce((s, l) => s + r.hours[l] * t.labor[l], 0);

const saved = () => load<Record<string, Taxes>>(KEY, {});
/** The last values read for an ocean, however old. */
export const taxesOf = (ocean: string): Taxes | null => saved()[ocean] ?? null;

/** The game changes the values whenever it likes, so they're only good for an hour. */
const GOOD_MS = 3_600_000, GAP_MS = 60_000;
const tried = new Map<string, number>();
export type TaxNews = "new" | "same" | "failed" | "not yet";
/** Reads the page when the values are over an hour old; `asked`: also sooner, but never twice in a minute. */
export async function freshTaxes(ocean: string, asked = false): Promise<TaxNews> {
  const now = Date.now(), have = taxesOf(ocean), last = Math.max(tried.get(ocean) ?? 0, have?.at ?? 0);
  if (now - last < (asked ? GAP_MS : GOOD_MS)) return "not yet";
  tried.set(ocean, now);
  try {
    const t = parseTaxes(await invoke<string>("fetch_tax_page", { ocean }), now);
    if (!t) return "failed";
    save(KEY, { ...saved(), [ocean]: t });
    return have && JSON.stringify([have.goods, have.labor]) === JSON.stringify([t.goods, t.labor]) ? "same" : "new";
  } catch { return "failed"; }
}
