// Made-up pillages for testing the full history window with far more history than anyone has.
// Runs inside the page (page.evaluate), so it can't use anything outside itself.
export async function seedPillages({ count, who }: { count: number; who: string }) {
  let s = 7;
  const rnd = (n: number) => { s = (s * 48271) % 2147483647; return s % n; };
  const pick = <T,>(a: T[]) => a[rnd(a.length)];
  const parts = ["Mar", "row", "wind", "sic", "ksf", "brin", "hart", "quill", "fin", "tide", "well", "oak", "rum", "sea", "spray", "gull", "ket", "dor"];
  const names = Array.from({ length: 400 }, () => { const n = pick(parts) + pick(parts) + pick(parts); return n[0].toUpperCase() + n.slice(1).toLowerCase(); });
  const islands = ["Sirius", "Sho-ke", "Paollu", "Qaniit", "Aimuari", "Jorvik", "Admiral", "Gaea"];
  const ships = ["Sloop", "Cutter", "War brig", "War frigate", "Dhow", "Xebec"];
  const now = Date.now();
  const all = Array.from({ length: count }, (_, i) => ({
    who, endedAt: now - i * 7 * 3_600_000 - rnd(3_000_000), minutes: 40 + rnd(120), vessel: "Hot Carp", ship: pick(ships), from: pick(islands), to: pick(islands), paid: rnd(9000),
    battles: Array.from({ length: 4 + rnd(12) }, (_, b) => ({ at: `${18 + (b >> 3)}:${10 + b}:00`, enemy: `${pick(names)} ${pick(["Goby", "Tarpon", "Snook", "Cod"])}`, won: rnd(5) > 0, plunder: rnd(90_000), kb: rnd(8) ? 0 : 1,
      greedies: Object.fromEntries(Array.from({ length: rnd(6) }, () => [pick(names), 1 + rnd(3)])) })),
    aboard: Array.from({ length: 5 + rnd(25) }, () => pick(names)),
  }));
  const db = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("barnacle-history", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("pillages", { keyPath: "id", autoIncrement: true }).createIndex("who", "who");
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  await new Promise<void>((ok, no) => {
    const t = db.transaction("pillages", "readwrite");
    for (const p of all) t.objectStore("pillages").add(p);
    t.oncomplete = () => ok(); t.onerror = () => no(t.error);
  });
  db.close();
  return JSON.stringify(all).length;
}
