// Made-up runs for the history window's tests. Runs inside the page.
export interface Seed { count: number; who: string; days?: number }
export function seedRuns({ count, who, days = 1.5 }: Seed) {
  let s = 7;
  const rnd = (n: number) => { s = (s * 48271) % 2147483647; return s % n; };
  const crew = ["Marrowind", "Sickbilge", "Brinehart", "Tidewell", "Oakenrum", "Quillfin", "Seaspray", "Gullwing", "Kettledrum", "Saltbilge"];
  const fish = ["Hot Mummichog", "Shy Tarpon", "Grumpy Goby", "Salty Snook", "Dire Dorado", "Quiet Cod", "Bold Bream", "Lucky Ling"];
  const ships = ["sloop", "baghlah", "fanchuan"], enemies = ["Longship", "Xebec", "War Brig", "Dhow", "Cutter", "Merchant Brig"];
  const me = who.charAt(0).toUpperCase() + who.slice(1, who.indexOf("@"));
  const runs: any[] = [], edits: any[] = [];
  const base = (i: number, kind: string, minutes: number) => {
    const endedAt = Date.now() - 3_600_000 - i * days * 86_400_000;
    return { id: `${who}-${kind}-${i}`, v: 1, who, kind, startedAt: endedAt - minutes * 60_000, endedAt, minutes, vessel: "Hot Carp", ship: ships[i % 3], runBy: i % 5 === 2 ? "Marrowind" : i % 11 === 6 ? null : me, divided: i % 11 !== 6,
      aboard: [...crew.slice(i % 4, (i % 4) + 6)], jobbers: [crew[i % 4]], share: 0, chests: null as any, chestPoe: 0 };
  };
  for (let i = 0; i < count; i++) {
    const n = 4 + rnd(4);
    const battles = Array.from({ length: n }, (_, b) => {
      const won = rnd(9) > 0, plunder = won ? 18_000 + b * 3000 + rnd(14_000) : 4000;
      return { at: `2${b % 4}:0${b}:00`, enemy: fish[(i + b) % 8], ship: enemies[rnd(6)], result: won ? "won" : "lost", plunder, cut: won ? (rnd(20) ? Math.round((plunder * 0.4) / 7) : null) : null, greedies: { [crew[(i % 4) + (b % 6)]]: 1 + rnd(6) } };
    });
    runs.push({ ...base(i, "pillage", 15 * n + rnd(20)), share: battles.reduce((t, b) => t + (b.cut ?? 0), 0), paid: 0, battles });
    if (i % 7 !== 5) edits.push({ id: `${who}-pillage-${i}`, who, route: i % 2 ? "Osprey" : "Wissa", from: i % 2 ? "Scurvy Reef" : "Wissahickon Island", to: i % 2 ? "Gauntlet Island" : "Cromwell Island", kb: Object.fromEntries(battles.map((_, b) => [b, rnd(3) === 0]).slice(0, n - 1)) });
    if (i < count / 2 && i < 200) {
      const segments = 10 + rnd(13), opened = segments * (230 + rnd(50));
      runs.push({ ...base(i, "atlantis", segments * 12 + 14), place: "the Distant Monastery of Proteus", segments, treasure: segments * 1050, share: segments * 1000, gunnerPay: 0, citadels: 3 + (i % 3), citadel: { sunken: 919, ancient: 445, antediluvian: 432 }, mercenaries: { sunken: 56, ancient: 35, antediluvian: 19 }, chests: { opened, items: 40, poe: opened * 1700, aside: 381 }, chestPoe: opened * 12 });
      if (i % 3) edits.push({ id: `${who}-atlantis-${i}`, who, booty: { sunken: 2355, ancient: 1738, antediluvian: 1514, poe: 1_442_988 } });
      const entries = 2 + rnd(5), r = base(i, "kraken", entries * 34);
      runs.push({ ...r, share: null, lair: "the Ink-spewing Fiend of the Salty Abyss", lairMinutes: entries * 30, bombs: rnd(4), entries: Array.from({ length: entries }, (_, e) => ({ startedAt: r.startedAt + e * 2e6, endedAt: r.startedAt + e * 2e6 + 18e5 })),
        loot: Object.fromEntries([me, ...r.aboard.slice(0, 4)].map((p: string) => [p, { eggs: rnd(6) ? 0 : 1, pods: rnd(3), ink: entries * (2 + rnd(5)), other: rnd(3) }])), lostSunk: { eggs: 0, pods: 0, ink: 1, other: 0 }, lostTime: { eggs: 0, pods: 0, ink: 0, other: 0 }, chests: { opened: 10, items: 1, poe: 22_080, aside: 1 }, chestPoe: 3500 });
    }
  }
  const put = (name: string, store: string, list: unknown[]) => new Promise<void>((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(store, { keyPath: "id" }).createIndex("who", "who");
    r.onerror = () => reject(r.error);
    r.onsuccess = () => { const t = r.result.transaction(store, "readwrite"); for (const x of list) t.objectStore(store).put(x); t.oncomplete = () => { r.result.close(); resolve(); }; };
  });
  return put("barnacle-history", "runs", runs).then(() => put("barnacle-history-edits", "edits", edits));
}
