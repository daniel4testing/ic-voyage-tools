// Made-up shoppes and staff for the help pages' pictures and the "?" test. Runs inside the page.
export async function seedShoppes() {
  const noon = new Date(); noon.setHours(0, 0, 0, 0);
  const at = (d: number) => { const x = new Date(noon); x.setDate(x.getDate() + d); return x.getTime(); };
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 1); r.onupgradeneeded = () => { r.result.createObjectStore("shoppes", { keyPath: "id" }); r.result.createObjectStore("staff", { keyPath: "id" }); r.result.createObjectStore("usual", { keyPath: "item" }); }; r.onsuccess = () => ok(r.result); });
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
  const staff = [["Seaspray", "expert", 2, 20], ["Oakenrum", "skilled", 12, 5], ["Gullwing", "basic", 25, 28], ["Kettledrum", "skilled", 18, 11]].map(([pirate, level, badge, renew], i) => ({ id: `h${i}`, ocean: "emerald", pirate, deluxe: i === 1, badge: { dusts: at(badge as number) }, jobs: i % 2 ? [{ shoppe: "1" }, { shoppe: "3" }] : [{ shoppe: "1" }], levelsAt: Date.now(),
    crafts: { "Iron monger": { level, renewBy: at(renew as number) }, "Weavery": { level: "basic", renewBy: at((renew as number) + 3) } }, changedAt: 1 }));
  const t = db.transaction(["shoppes", "staff"], "readwrite");
  for (const s of shoppes) t.objectStore("shoppes").put(s);
  for (const h of staff) t.objectStore("staff").put(h);
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = no; });
  db.close();
}
