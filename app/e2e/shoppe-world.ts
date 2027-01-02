// Made-up shoppes and staff for the help pages' pictures and the "?" test. Runs inside the page.
export async function seedShoppes() {
  const noon = new Date(); noon.setHours(0, 0, 0, 0);
  const at = (d: number) => { const x = new Date(noon); x.setDate(x.getDate() + d); return x.getTime(); };
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onupgradeneeded = () => { r.result.createObjectStore("shared", { keyPath: "id" }); r.result.createObjectStore("goals", { keyPath: "id" }); r.result.createObjectStore("ledger", { keyPath: "id" }); r.result.createObjectStore("shoppes", { keyPath: "id" }); r.result.createObjectStore("staff", { keyPath: "id" }); r.result.createObjectStore("usual", { keyPath: "item" }); }; r.onsuccess = () => ok(r.result); });
  const line = (item: string, have: number, min: number, max: number, buy: number | null, sell: number | null, use: number | null = null) => ({ item, have, min, max, buy, sell, use });
  const shoppe = (id: string, name: string, trade: string, more: object) => ({ id, ocean: "emerald", name, trade, size: "shoppe", island: "Admiral Island", role: "owner", owner: "Pengybr", managers: [], notes: "", wages: { basic: 10, skilled: 18, expert: 28 }, throughput: null, rent: 5000, rentDue: at(4),
    stock: [], stockAt: Date.now() - 3_600_000, coffers: 64_200, orders: [], ordersAt: Date.now() - 1_800_000, ordersTotal: 0, reminders: [], needs: [], changedAt: 1, ...more });
  const order = (buyer: string, item: string, qty: number, ready: string, last = "Worked on today", escrow = 400) => ({ buyer, item, qty, last, ready, escrow });
  const shoppes = [
    shoppe("1", "The Stubborn Anvil", "Iron monger", { rentDue: at(1), notes: "Keep 500 large balls for the flag.", coffers: 81_300,
      stock: [line("Large cannon balls", 340, 500, 2000, null, 48), line("Medium cannon balls", 1210, 300, 1500, null, 31), line("Small cannon balls", 900, 300, 1500, null, 19), line("Iron", 420, 600, 3000, 11, null, 12), line("Wood", 1800, 400, 2000, 5, null, 6)],
      orders: [order("Marrowind", "Large cannon balls", 40, "Ready"), order("Marrowind", "Large cannon balls", 40, "Ready"), order("Tidewell", "Medium cannon balls", 60, "8 hours"), order("Pengybr", "Large cannon balls", 200, "1 day"), order("Brinehart", "Small cannon balls", 100, "2 days", "Not started")], ordersTotal: 5,
      reminders: [{ id: "r", item: "Medium cannon balls", qty: 200, why: "For the shelves", at: Date.now() }] }),
    shoppe("2", "Kelp and Colour", "Apothecary", { island: "Alpha Island", role: "manager", owner: "Quillfin", rentDue: at(6), stock: [line("Kraken's blood", 2, 0, 0, 900, null), line("Iris root", 300, 100, 800, 12, null), line("Madder", 220, 200, 900, 9, null), line("Hemp oil", 340, 100, 900, 14, null), line("Pokeweed berries", 25, 10, 80, 160, null), line("Purple paint", 48, 24, 240, null, 68), line("Red dye", 60, 40, 200, null, 95)] }),
    shoppe("3", "The Loose Thread", "Weavery", { rentDue: at(3), size: "deluxe", rent: 2100, coffers: 9_900, stock: [line("Hemp", 260, 400, 1500, 14, null)] }),
  ];
  const staff = [["Seaspray", "expert", 2, 20], ["Oakenrum", "skilled", 12, 5], ["Gullwing", "basic", 25, 28], ["Kettledrum", "skilled", 18, 11]].map(([pirate, level, badge, renew], i) => ({ id: `h${i}`, ocean: "emerald", pirate, deluxe: i === 1, badge: { dusts: at(badge as number) }, jobs: i % 2 ? [{ shoppe: "1", ...(i === 1 ? { pay: { basic: null, skilled: 15, expert: null } } : {}) }, { shoppe: "3" }] : [{ shoppe: "1" }], ...(i < 2 ? { notes: i ? "Marrowind's alt" : "My alt, second account" } : {}), levelsAt: Date.now(),
    crafts: { "Iron monger": { level, renewBy: at(renew as number) }, "Weavery": { level: "basic", renewBy: at((renew as number) + 3) } }, changedAt: 1 }));
  // Eight weeks of records for the first two, with a rent every week and one kind of line Barnacle doesn't know
  const lines = (id: string) => { const out: { at: number; poe: number; text: string }[] = [], put = (d: number, h: number, poe: number, text: string) => { const x = at(d) + h * 3_600_000; if (x < Date.now()) out.push({ at: x, poe, text }); };
    for (let w = -56, i = 0; w <= 0; w += 7, i++) {
      if (id === "1") {
        put(w, 9, -4400 - i * 220, `Bought ${400 + i * 20} units of Iron from Tidewell at Gallant Perch.`); put(w, 10, -900, "Bought 180 units of Wood from Tidewell at Gallant Perch.");
        put(w + 1, 11, 0, "Pengybr placed an order for 200 units of Large cannon balls."); put(w + 1, 11, -7000, "Pengybr placed a shoppe order at The Stubborn Anvil for 200 units of Large cannon balls."); put(w + 1, 11, 4100, "Work completed on Pengybr's order for 200 units of Large cannon balls.");
        put(w + 2, 14, 48 * (150 + i * 14), `Sold ${150 + i * 14} units of Large cannon balls to Marrowind at Merry Haddock.`); put(w + 3, 18, 31 * (120 + (i % 3) * 40), `Sold ${120 + (i % 3) * 40} units of Medium cannon balls to Brinehart at Sleepy Sole.`);
        put(w + 2, 8, 0, "Quillfin placed an order for 100 units of Small cannon balls."); put(w + 4, 8, 1500, "Work completed on Quillfin's order for 100 units of Small cannon balls."); put(w + 4, 16, -340, "Paid for labor in reserve or not covered by escrow.");
        put(w + 5, 10, 0, "Pengybr transferred away 40 units of Large cannon balls to Merry Haddock"); put(w + 1, 7, -5000, "Weekly tax collected.");
      } else { put(w, 13, -1300, "Bought 140 units of Madder from Tidewell at Gallant Perch."); put(w + 2, 19, 95 * (170 + i * 6), `Sold ${170 + i * 6} units of Red dye to Oakenrum at Gallant Perch.`); put(w + 6, 9, -5000, "Weekly tax collected."); }
    }
    return { id, lines: out.sort((a, b) => a.at - b.at), spans: [[out[0].at, Date.now() - 3_600_000]] }; };
  const t = db.transaction(["shoppes", "staff", "ledger"], "readwrite");
  for (const id of ["1", "2"]) t.objectStore("ledger").put(lines(id));
  for (const s of shoppes) t.objectStore("shoppes").put(s);
  for (const h of staff) t.objectStore("staff").put(h);
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = no; });
  db.close();
}
/** The first shoppe, shared with two made-up managers. */
export const seedSharing = async () => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
  const now = Date.now(), ago = (h: number) => now - h * 3_600_000, person = (name: string, days: number, more = {}) => ({ id: name, name, owner: false, you: false, joinedAt: (now - days * 86_400_000) / 1000, ...more });
  const told = [["Quillfin", "read the orders", 0.4], ["Pengybr", "changed the wages", 3], ["Oakenrum", "added Building Records", 9], ["Quillfin", "added Kettledrum to the staff", 27], ["Pengybr", "shared the shoppe", 50]].map(([who, what, h]) => ({ who, what, at: ago(h as number) }));
  const t = db.transaction("shared", "readwrite");
  t.objectStore("shared").put({ id: "1", shared: "s1", key: "", account: "x", owner: true, versions: {}, base: { told, choices: {} }, records: null, checkedAt: now - 20_000, trouble: "", people: [person("Pengybr", 12, { owner: true, you: true }), person("Quillfin", 11), person("Oakenrum", 4)] });
  await new Promise((ok) => { t.oncomplete = ok; });
  db.close();
};
/** Two goals: one that two shoppes work on, and PoE to save. */
export const seedGoals = async () => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 20);
  const t = db.transaction("goals", "readwrite"), put = (g: object) => t.objectStore("goals").put({ ocean: "emerald", changedAt: 1, ...g });
  put({ id: "g1", name: "Blockading", by: d.getTime(), items: [{ item: "Large cannon balls", qty: 1000 }, { item: "Red dye", qty: 400 }], poe: null, shoppes: ["1", "2"] });
  put({ id: "g2", name: "Save for an upgrade", by: null, items: [], poe: 150_000, shoppes: ["1"] });
  await new Promise((ok) => { t.oncomplete = ok; });
  db.close();
};
/** Dye the second shoppe sent to the third on a ship, and what the third sold of it. */
export const seedMoves = async () => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
  const now = Math.floor(Date.now() / 60_000) * 60_000, ago = (h: number) => now - h * 3_600_000, t = db.transaction("ledger", "readwrite").objectStore("ledger");
  const old = await new Promise<{ lines: { at: number }[] }>((ok) => { const r = t.get("2"); r.onsuccess = () => ok(r.result); });
  t.put({ ...old, lines: [...old.lines, { at: ago(30), poe: 0, text: "Quillfin transferred away 200 units of Red dye to Merry Haddock" }].sort((a, b) => a.at - b.at) });
  const lines = [{ at: ago(26), poe: 0, text: "Quillfin transferred in 160 units of Red dye from Merry Haddock." }, { at: ago(20), poe: 5500, text: "Sold 50 units of Red dye to Marrowind at Marrowind's Villa." }, { at: ago(4), poe: -2100, text: "Weekly tax collected." }];
  await new Promise((ok) => { t.put({ id: "3", lines, spans: [[ago(40), ago(1)]] }).onsuccess = ok; });
  db.close();
};
/** An apothecary and a weavery on one island, short of a few things, for the Supply run. */
export async function seedSupply() {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
  const line = (item: string, have: number, max: number, buy: number | null = null, min = 50) => ({ item, have, min, max, buy, sell: null, use: null });
  const shoppe = (id: string, name: string, trade: string, stock: object[]) => ({ id, ocean: "emerald", name, trade, size: "shoppe", island: "Scrimshaw Island", role: "owner", owner: "Pengybr", managers: [], notes: "", wages: { basic: 10, skilled: 18, expert: 30 }, rent: 1000, rentDue: null, own: {}, needs: [], reminders: [],
    stock, stockAt: Date.now(), coffers: 64_200, orders: [], ordersAt: null, ordersTotal: 0, recordsAt: null, changedAt: 1 });
  const t = db.transaction("shoppes", "readwrite"), all = t.objectStore("shoppes");
  all.put(shoppe("s1", "Vat's Up", "Apothecary", [line("Nettle", 40, 240, 110), line("Tellurium", 20, 220), line("Lobelia", 10, 60, 700), line("Iron", 100, 600, 12, 100), line("Elderberries", 310, 400)]));
  all.put(shoppe("s2", "Sew What", "Weavery", [line("Red dye", 0, 100), line("Yellow dye", 20, 120), line("Hemp", 500, 1500, null, 500)]));
  await new Promise((ok) => { t.oncomplete = ok; });
  db.close();
}
