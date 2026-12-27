// Made-up shoppes and staff for the Barnacle for Business tests, and a drawn copy of the game's shoppe pages in the
// game's own colours. No real shoppe is in here.
import type { Page } from "@playwright/test";

export const PRICES = `key,Commodity,On hand,Enabled: Buy/price,Buy/price,Enabled: Sell/price,Sell/price,"Enabled: Use/""cost"" ","Use/""cost"" ",Min stock,Max stock
iron,Iron,400,1,10,0,0,1,12,500,1000
wood,Wood,900,1,5,0,0,1,6,100,1000
large_cannon_balls,Large cannon balls,2000,0,0,1,60,0,0,0,5000`;
export const INVENTORY = `{"volumeCapacity":113000,"contents":[{"Iron":650},{"Wood":900},{"Kraken\\u0027s blood":2}],"inventoryOid":1,"massCapacity":226000,"coffers":120500}`;

/** The game's Tax Rates page, laid out like the real one, with made-up values. */
export const TAXES = (() => {
  const table = (head: string, rows: [string, string][]) => `<table border="1"><tr><th>${head}</th><th>Tax</th></tr>${rows.map(([n, t]) => `<tr><td>${n}</td>\n<td align="right">${t}</td></tr>`).join("")}</table>`;
  const more = Array.from({ length: 20 }, (_, i): [string, string] => [`Thing ${i}`, "1.0"]);
  return `<html><body><table><tr valign="top"><td>${table("Commodity", [["Iron", "1.5"], ["Wood", "2.0"], ["Hemp", "0.5"], ["Kraken's ink", "1,058.1"], ...more])}</td><td>&nbsp;</td><td>${table("Labor type", [["basic", "3.0"], ["skilled", "4.0"], ["expert", "5.0"]])}</td></tr></table></body></html>`;
})();

/** The ocean's public market list, laid out like the real one, with made-up shoppes. It goes with the shoppes of shoppe-world.ts. */
export const MARKET = ["island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity",
  "Admiral Island,Large cannon balls,The Stubborn Anvil,0,0,48,340", "Admiral Island,Large cannon balls,Barnacle Bill's Forge ,0,0,41,1001", "Admiral Island,Large cannon balls,Half a Horseshoe,0,0,39,0",
  "Admiral Island,Medium cannon balls,The Stubborn Anvil,0,0,31,910", "Admiral Island,Medium cannon balls,\"Hammer, Tongs and Co\",0,0,24,220", "Admiral Island,Small cannon balls,The Stubborn Anvil,0,0,19,600", "Admiral Island,Small cannon balls,Half a Horseshoe,0,0,19,75",
  "Admiral Island,Iron,The Stubborn Anvil,11,1001,0,0", "Admiral Island,Iron,Half a Horseshoe,13,1001,0,0", "Admiral Island,Wood,The Stubborn Anvil,5,200,0,0", "Admiral Island,Wood,Knotty Business,4,1001,9,300",
  "Alpha Island,Red dye,Kelp and Colour,0,0,28,90", "Alpha Island,Red dye,Vat's That,0,0,31,400",
  ...Array.from({ length: 60 }, (_, i) => `Barbary Island,Sugar cane,Rum Stall ${i},${3 + (i % 5)},1001,0,0`)].join("\r\n");

export interface Row { buyer: string; item: string; qty: string; last: string; ready: string; escrow: string }
export interface Drawn { /** A small game window: its panel is this wide, and a long name goes on two lines. */ narrow?: number; /** The black frame of the island's picture at the top of the panel, as big as it is in a middle-sized window. */ island?: boolean; shoppe: string; trade: string; owner: string; managers: string[]; tax: string[]; rows?: Row[]; /** The other tab of Manage Orders: what the shoppe ordered elsewhere. No escrow, and a shoppe in the place of a buyer. */ forShoppe?: true; first?: number; total?: string; staff?: { names: string[]; open: string; wages: [string, string, string]; can: [boolean, boolean, boolean]; throughput: number }; wages?: { pay: string[]; charge: string[] }; /** The tabs of a page the game can copy, instead of a page Barnacle reads. */ tabs?: string[]; /** Walking around in the shoppe, with no page open. */ scene?: true; /** Your crew is on the game's wheel, so the shoppe's panel isn't in view. */ crew?: true; /** The Building Records, open. */ records?: string[]; /** The buttons under the panel. */ buttons?: string[] }

/** Draws the game's window with a shoppe page open and puts it where the app would find it. */
export const drawGame = (page: Page, d: Drawn) => page.evaluate((d) => {
  const W = 1430, H = 940, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const box = (x: number, y: number, w: number, h: number, f: string) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const say = (t: string, x: number, y: number, f = "#000", font = "16px Arial, Liberation Sans, sans-serif", align: CanvasTextAlign = "left") => { g.fillStyle = f; g.font = font; g.textAlign = align; g.fillText(t, x, y); };
  box(0, 0, W, H, "#2c5f7a"); box(3, 50, 1142, 820, "#c5c7ae");
  if (d.scene) box(0, 0, 1160, H, "#8a6a42");
  if (d.records) {
    box(15, 76, 1118, 1, "#475a5e"); box(15, 76, 1, 700, "#475a5e"); box(15, 775, 1118, 1, "#475a5e"); box(1132, 76, 1, 700, "#475a5e");
    say("Time", 30, 109, "#000", "bold 16px Arial, Liberation Sans, sans-serif"); say("Message", 726, 109, "#000", "bold 16px Arial, Liberation Sans, sans-serif");
    d.records.forEach((t, i) => { if (i % 2) box(24, 118 + i * 31, 1100, 29, "#b5b686"); say(t, 30, 139 + i * 31); });
  }
  if (d.tabs) {
    box(3, 50, 1142, 25, "#2c5f7a");
    let x = 12;
    for (const t of d.tabs) {
      say(t, 0, -50); // only to set the letters
      const w = Math.round(g.measureText(t).width) + 14;
      box(x, 50, w, 25, "#475a5e"); box(x + 1, 51, w - 2, 24, x === 12 ? "#c5c7ae" : "#b5b79e"); if (x === 12) box(x + 1, 51, w - 2, 1, "#ffffff");
      say(t, x + 7, 69); x += w + 5;
    }
  }
  if (d.rows) {
    const cols: [keyof Row, string, number, number][] = d.forShoppe ? [["buyer", "Shoppe", 10, 210], ["item", "Description", 210, 446], ["qty", "Quantity:", 446, 611], ["last", "Last worked on", 611, 837], ["ready", "Available", 837, 993]] : [["buyer", "Buyer", 10, 198], ["item", "Description", 198, 401], ["qty", "Quantity:", 401, 533], ["last", "Last worked on", 533, 725], ["ready", "Available", 725, 872], ["escrow", "Escrow", 872, 993]];
    const top = 83, high = 22, view = 34, bottom = top + view * high + 1;
    box(10, 56, 995, 1, "#475a5e");
    for (const [, name, a, b] of cols) { box(a, 57, 1, 26, "#475a5e"); box(a + 1, 57, 1, 26, "#ffffff"); box(a + 2, 58, b - a - 2, 24, "#2c5f7a"); say(name, (a + b) / 2, 76, "#d7c94f", undefined, "center"); }
    box(993, 57, 12, 26, "#2c5f7a"); box(993, 57, 1, 26, "#475a5e"); box(10, 82, 995, 1, "#475a5e");
    if (d.rows.length) box(10, top, 983, bottom - top, "#e0e1d3"); // an empty table has no rows drawn at all
    const first = d.first ?? 0;
    for (let i = 0; i < (d.rows.length ? view : 0); i++) {
      const r = d.rows[first + i], y = top + i * high;
      box(10, y + 21, 983, 1, "#7d9094");
      if (r) for (const [k, , a, b] of cols) say(r[k], k === "qty" || k === "escrow" ? b - 6 : a + 2, y + 16, "#000", undefined, k === "qty" || k === "escrow" ? "right" : "left");
    }
    if (d.rows.length) for (const [, , a] of cols) box(a, top, 1, bottom - top, "#475a5e");
    box(10, bottom, 995, 1, "#475a5e"); box(993, top, 1, bottom - top, "#475a5e"); box(994, top, 11, bottom - top, "#c5c7ae");
    if (d.rows.length > view) {
      const start = top + 10, track = bottom - 1 - 10 - start, at = start + Math.round((track * first) / d.rows.length), handle = start + Math.round((track * (first + view)) / d.rows.length) - at;
      box(994, top, 11, 10, "#ffffff"); box(994, start, 11, track, "#7d9094"); box(995, at + 1, 10, handle - 2, "#b1c3c7"); box(995, at, 10, 1, "#475a5e"); box(995, at + handle - 1, 10, 1, "#475a5e"); box(994, bottom - 10, 11, 9, "#ffffff"); box(993, top, 1, bottom - top, "#475a5e");
    }
    if (d.total) { say("Total funds in escrow:", 750, bottom + 24); say(d.total, 916, bottom + 24, "#000", "bold 16px Arial, Liberation Sans, sans-serif"); }
  }
  if (d.staff) {
    const s = d.staff;
    box(15, 55, 1, 782, "#475a5e"); box(153, 55, 1, 782, "#475a5e"); box(15, 55, 139, 1, "#475a5e"); box(15, 836, 139, 1, "#475a5e");
    s.names.forEach((n, i) => { if (n === s.open) box(17, 57 + i * 24, 135, 22, "#2c5f7a"); say(n, 17, 74 + i * 24, n === s.open ? "#d7c94f" : "#000"); });
    say(s.open, 160, 80, "#000", "25px Arial, Liberation Sans, sans-serif"); say("Employee since November 25, 2026", 160, 108, "#000", "14px Arial, Liberation Sans, sans-serif");
    ["Basic", "Skilled", "Expert"].forEach((l, i) => say(`${l} labor: ${s.wages[i]} per hour`, 160, 134 + i * 27, s.can[i] ? "#000" : "#888876"));
    say(`Employees: ${s.names.length}`, 15, 860); say(`Maximum labor throughput: ${s.throughput}/hr`, 129, 860);
  }
  if (d.wages) {
    ["Configure the wages you will pay to", "people that take jobs at your refinery."].forEach((t, i) => say(t, 414, 408 + i * 21, "#000", undefined, "center"));
    ["Configure the price you charge for", "each unit of labor that is used to", "produce an order."].forEach((t, i) => say(t, 713, 397 + i * 21, "#000", undefined, "center"));
    const frame = (x: number, y: number, w: number, h: number, c: string) => { box(x, y, w, 1, c); box(x, y + h - 1, w, 1, c); box(x, y, 1, h, c); box(x + w - 1, y, 1, h, c); };
    for (const [x, y, hours, tick] of [[279, 486, d.wages.pay, "Now hiring"], [579, 496, d.wages.charge, "Open for business"]] as const) {
      say(tick, x + 32, y - 15); frame(x, y, 270, 107, "#000000");
      ["Basic", "Skilled", "Expert"].forEach((l, i) => { const at = y + 11 + i * 30; say(`${l} labor:`, x + 12, at + 18); box(x + 110, at, 49, 25, "#ebf0f2"); frame(x + 110, at, 49, 25, "#080a0c"); say(hours[i], x + 154, at + 18, "#000", undefined, "right"); say("per hour", x + 196, at + 18); });
    }
  }
  // The panel on the right
  const wide = d.narrow ?? 252, mid = 1170 + wide / 2, bold = "bold 16px Arial, Liberation Sans, sans-serif", name = [""];
  g.font = bold;
  for (const w of d.shoppe.split(" ")) { const last = name[name.length - 1], next = last ? `${last} ${w}` : w; if (last && g.measureText(next).width > wide - 8) name.push(w); else name[name.length - 1] = next; }
  const more = (name.length - 1) * 20;
  box(1160, 0, 270, H, "#c5c7ae"); box(1170, 354 - more, wide, 71 + more, "#022158"); box(1171, 355 - more, wide - 2, 69 + more, "#b5b686");
  name.forEach((l, i) => say(l, mid, 374 - more + i * 20, "#000", bold, "center")); say(d.trade, mid, 396, "#000", "14px Arial, Liberation Sans, sans-serif", "center"); say("Since April 2023", mid, 417, "#000", "14px Arial, Liberation Sans, sans-serif", "center");
  if (d.island) { box(1172, 60, 209, 226, "#000000"); box(1173, 61, 207, 224, "#3a6f8f"); }
  say(`Owner: ${d.owner}`, 1171, 445); say("Managers:", 1171, 468);
  d.managers.forEach((m, i) => { say(m, 1171, 491 + i * 23); box(1171, 493 + i * 23, g.measureText(m).width, 1, "#000"); });
  d.tax.forEach((t, i) => say(t, 1296, 637 + i * 27, "#000", undefined, "center"));
  (d.buttons ?? []).forEach((t, i) => { const y = 700 + i * 27; box(1226, y, 137, 23, "#040000"); box(1227, y + 1, 135, 21, "#5081a8"); box(1228, y + 1, 134, 1, "#87b0d0"); box(1228, y + 2, 133, 18, "#5b93bf"); say(t, 1295, y + 17, "#4a5d84", undefined, "center"); say(t, 1294, y + 16, "#d7c94f", undefined, "center"); });
  if (d.crew) { box(1160, 0, 270, H, "#c5c7ae"); ["Marrowind", "Quillfin", "Testmate"].forEach((n, i) => say(n, 1200, 380 + i * 30)); }
  const px = g.getImageData(0, 0, W, H).data, out = new Uint8Array(8 + px.length), v = new DataView(out.buffer);
  v.setUint32(0, W, true); v.setUint32(4, H, true); out.set(px, 8);
  (window as any).__picture = out.buffer;
  return c.toDataURL("image/png");
}, d);

/** The shoppes on a public pirate page, laid out like the real one. Nobody's real shoppes. */
export const MY_SHOPPES = `<table>
<tr valign="middle"><td><img src="/i/shop-apothecary.png" width="28"></td><td align="left"><font size="-1"><b>Owns:</b> Test Potions on Admiral Island    </font></td></tr>
<tr valign="middle"><td><img src="/i/shop-managed-ironmonger.png" width="28"></td><td align="left"><font size="-1"><b>Manages:</b>     Test Forge on Barbary Island
,     Fire on Ice &amp; Steel on Sayers Rock
    </font></td></tr>
<tr valign="middle"><td><img src="/i/shop-managed-inn.png" width="28"></td><td align="left"><font size="-1"><b>Manages:</b> Sleepy Gull on Barbary Island</font></td></tr></table>
<p><b>Stalls</b></p><p><img src="/i/shop-managed-tailor.png" title="Test's Tailoring Stall on Admiral Island" alt="Test's Tailoring Stall on Admiral Island"></p>
<p><b>Houses</b></p><p><img src="/i/shack.png" title="Gull House on Admiral Island" alt="Gull House on Admiral Island"></p>`;
