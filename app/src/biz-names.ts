// Barnacle for Business: a shoppe can get another name in the game. What was written before then (its records, its orders until
// the next reboot, the market list) still has the old one, so a shoppe remembers what it was called.
import type { Shoppe } from "./biz-types";

const low = (t: string) => t.trim().toLowerCase();
/** How many old names are kept. */
const MOST = 8;
type Named = Pick<Shoppe, "name" | "was">;

/** Its name now, and then the old ones. Not one that another of your shoppes (`all`) has now. */
export const namesOf = (s: Named, all: Named[] = []): string[] => [s.name, ...(s.was ?? []).filter((n) => !all.some((x) => x !== s && low(x.name) === low(n)))];
/** Its new name, with the one it had among the old ones. */
export function renamed(s: Named, name: string, was = s.was ?? []): Pick<Shoppe, "name" | "was"> {
  const old = low(s.name) === low(name) ? was : [s.name, ...was];
  const list = old.map((n) => n.trim()).filter((n, i, l) => n && low(n) !== low(name) && l.findIndex((x) => low(x) === low(n)) === i).slice(0, MOST);
  return { name, was: list.length || s.was ? list : undefined }; // emptied by hand is something else than never having had one
}
/** One of your shoppes under an old name gets its name of now. Everything else stays as it's written. */
export function nameNow(name: string, all: Named[]): string {
  if (all.some((s) => low(s.name) === low(name))) return name;
  return all.find((s) => s.was?.some((n) => low(n) === low(name)))?.name ?? name;
}

/** What was seen in the game or on a pirate's page. */
interface Seen { trade: string; owner: string | null; managers: string[]; rent?: number | null; rentDue?: number | null }
/** Your shoppes that this one, with a name Barnacle doesn't know, could be: the same type and the same people. The likeliest first. */
export function couldBe(p: Seen, shoppes: Shoppe[], me: string): Shoppe[] {
  const here = [p.owner ?? "", ...p.managers].filter(Boolean).map(low);
  const fits = (s: Shoppe) => {
    if (s.trade !== p.trade) return false;
    // The rent is taken on the same day every week, whatever the shoppe is called
    const days = p.rentDue && s.rentDue ? Math.abs(Math.round((p.rentDue - s.rentDue) / 86_400_000)) % 7 : 0;
    if (days > 1 && days < 6) return false;
    const owner = low(s.owner || (s.role === "owner" ? me : ""));
    return owner && p.owner ? owner === low(p.owner) : [low(me), owner, ...s.managers.map(low)].some((n) => n && here.includes(n));
  };
  const rent = (s: Shoppe) => (p.rent && s.rent === p.rent ? 0 : 1);
  return shoppes.filter(fits).sort((a, b) => rent(a) - rent(b));
}
