/** Made-up prices around Scrimshaw for the Supply run. */
const HOME = "Scrimshaw Island", NEAR = "Admiral Island", SPAWN = "Bowditch Island", FAR = "Armstrong Island";
const sell = (island: string, item: string, price: number, qty = 1001, store = "Half a Horseshoe") => `${island},${item},${store},0,0,${price},${qty}`;
export const SUPPLY_MARKET = ["island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity",
  sell(HOME, "Nettle", 184), sell(HOME, "Hemp", 6), sell(HOME, "Iron", 14), sell(HOME, "Nettle", 90, 1001, "Vat's Up"), `${HOME},Lobelia,Half a Horseshoe,742,300,0,0`,
  sell(NEAR, "Nettle", 122), sell(NEAR, "Tellurium", 30), sell(NEAR, "Madder", 265), sell(NEAR, "Weld", 95), sell(NEAR, "Yellow dye", 390), sell(NEAR, "Red dye", 1400),
  sell(SPAWN, "Nettle", 135), sell(FAR, "Nettle", 80), sell(FAR, "Tellurium", 12),
  ...Array.from({ length: 60 }, (_, i) => `Barbary Island,Sugar cane,Rum Stall ${i},${3 + (i % 5)},1001,0,0`)].join("\r\n");
