// How many doubloons one order takes to deliver, on the doubloon oceans. From YPPedia, the game's wiki
// (yppedia.puzzlepirates.com), under CC BY 2.5, read on Dec 26, 2026. What isn't in here takes none, or isn't known (biz-doubloons.ts).

/** Doubloons for an order, and what takes that many. The paints are for an order of 12. Made to order and free: under 0. */
export const DOUBLOONS: Record<number, string[]> = {
  0: [
    "Tan paint", "Goblet", "Carpet catalog", "Foil", "Gaff", "Bandana (female)", "Bandana (male)", "Calavera mask (male, unrackable)",
    "Catrina mask (female, unrackable)", "Freebooter's hat (female)", "Freebooter's hat (male)", "Patched pants (female)", "Patched pants (male)",
    "Plain shirt (female)", "Plain shirt (male)", "Shirt with belt (female)", "Striped shirt (female)", "Striped shirt (male)",
    "Stripy knickers (female)", "Stripy knickers (male)", "Bamboo sleeping mat", "Bar segment (left end)", "Bar segment (right end)", "Bedroll",
    "Broken barrel", "Broken crate", "Dark Bilge Pump", "Dark Carpentry Box", "Dark Helm", "Dark Large Cannon", "Dark Medium Cannon",
    "Dark Small Cannon", "Driftwood", "Fine bludgeon trunk", "Fish skeleton", "Framed portrait", "Jeweled sword rack", "Lycanthropic calendar",
    "Lycanthropic chair", "Lycanthropic summoning site", "Meat (tabletop)", "Mounted deer skull", "Slatted crate", "Small driftwood", "Stool",
    "Wall hanging wolfsbane", "Werewolf banner", "Woodpile",
  ],
  1: [
    "Aqua paint", "Blue paint", "Brown paint", "Green paint", "Grey paint", "Lavender paint", "Lemon paint", "Light blue paint", "Light green paint",
    "Lime paint", "Magenta paint", "Maroon paint", "Mint paint", "Navy paint", "Orange paint", "Peach paint", "Persimmon paint", "Pink paint",
    "Red paint", "Rose paint", "Violet paint", "White paint", "Yellow paint", "Paint brush", "Whisking potion", "Belaying pin", "Rope coils",
    "Shirt with sash (male)", "Short dress bottom (female)", "Bag", "Bar segment (middle)", "Basic meal", "Bushel of Apples", "Crate", "Dye barrel",
    "Fancy bar segment (left end)", "Fancy bar segment (right end)", "Haystack", "Lumber stack", "Mortar and pestle", "Notebooks",
    "Patterned pillow", "Plain chair", "Posters", "Rumjug", "Shabby table", "Small pumpkin", "Spools", "Striped pillow", "Trough", "Banana paint",
    "Chocolate paint", "Cranberry paint", "Periwinkle paint", "Plum paint", "Sea green paint",
  ],
  2: [
    "Black paint", "Gold paint", "Purple paint", "Tankard", "Starfish stain", "Hook design kit", "Curled boots (male)",
    "Frilly shirt with sash (female)", "Frilly shirt with sash (male)", "Long dress bottom (female)", "Plain knickers (female)", "Scarf (female)",
    "Sleeping hat (female)", "Sleeping hat (male)", "Striped shirt with vest (female)", "Striped shirt with vest (male)",
    "Vampirate overcoat (female)", "Vampirate overcoat (male)", "Veil (female)", "Wrap (female)", "Bar segment (inward curve)",
    "Bar segment (outward curve)", "Barrel", "Barrel o'sugarcane", "Blotter", "Broken chest", "Broken wheel", "Bronze small cannon",
    "Cursed small cannon", "Desktop map", "Drinks", "Dyer", "Fancy bar segment (middle)", "Jars", "Large pumpkin", "Painted Small Cannon",
    "Paper and quill", "Pile of pillows", "Place setting", "Rumjugs", "Scroll and quill", "Small cannon balls (furniture)", "Upright rum barrel",
  ],
  3: [
    "Flagon", "Pitcher", "Hand regrowth salve", "Leg regenerating draught", "Patch-eye remedy", "Starfish repellent", "Cutlass", "Dirk",
    "Short sword", "Brass knuckles", "Apron (female)", "Apron (male)", "Boots (female)", "Boots (male)", "Boots with gaiters (male)",
    "Buckle shoes (female)", "Buckle shoes (male)", "Dress top (female)", "Feathered hat (female)", "Pants (male)", "Tudor bodice (female)",
    "Turban (male)", "Barrel o'rocks", "Books", "Bowl of fruit", "Box of bonbons", "Bronze medium cannon", "Bulletin board", "Cannon balls",
    "Chocolate cake", "Chocolate covered strawberries", "Chocolate hearts", "Crate o'herbs", "Crate o'limes", "Crate o'spices", "Eastern loot",
    "Fancy bar segment (inward curve)", "Fancy bar segment (outward curve)", "Fancy meal", "Fireworks (desktop)", "Fish barrel",
    "Gilded small cannon", "Gingerbread", "Hammock", "Haunted medium cannon", "Hemp stack", "Jack-o'-lantern", "Large pile of pillows",
    "Lucky poster", "Meal with wine", "Mixing skull", "Painted Bilge Pump", "Painted Carpentry Box", "Painted Medium Cannon", "Pie",
    "Plate of gingerpirates", "Powder bag", "Rice barrel", "Scrolls", "Shark jaws", "Sink", "Small painting", "Table", "Tall lumber stack", "Tools",
    "Wine glasses",
  ],
  4: [
    "Beard control wax", "Figure elixir", "Hair control tonic", "Universal hair dye", "Stiletto", "Cape (male)", "Fez (male)",
    "Vest with sash (male)", "Viking helmet (female)", "Viking helmet (male)", "Alchemicals", "Atlantean large cannon", "Blue urn", "Bonsai",
    "Bronze large cannon", "Cot", "Crate o'hemp", "Crossed axes", "Crossed candy canes", "Crossed heart", "Dart board", "Decorative cannon (small)",
    "Drinks with skull", "Festive stockings", "Fireworks barrel (colored)", "Gilded medium cannon", "Large desktop map", "Little chest",
    "Painted Large Cannon", "Painting of woman", "Pick and shovel", "Pile o' loot", "Pile of bones", "Plain dresser", "Potted palm", "Potted plant",
    "Pyramid of barrels", "Scales", "Ship plans", "Small chest", "Square table (fancy)", "Table with runner (plain)", "Tall hemp stack", "Tap",
    "Tombstone", "Torn wall map", "Vase with plant", "Vase with wildflowers",
  ],
  5: [
    "Chalice", "Horn", "Skull", "Stein", "Whisking potion (large)", "Poniard", "Cane", "Leather gloves", "Berserker pelt (female)",
    "Berserker pelt (male)", "Bodice (female)", "Chainmail (female)", "Chainmail (male)", "Cockade hat (female)", "Cockade hat (male)",
    "Conquistador armor (male)", "Fancy boots (female)", "Fancy boots (male)", "Feathered hat (male)", "Flare pants (female)", "Jerkin (male)",
    "Laurel (female)", "Muffin hat (female)", "Pantaloons (male)", "Shako (female)", "Shako (male)", "Vest and scarf (female)", "Anvil",
    "Atlantean banner", "Bar shelf", "Bench with back", "Bench with jugs", "Broken round table", "Broken square table", "Bunk", "Candles", "Chest",
    "Coat rack", "Cornucopia", "Eastern bench", "Exhibit base", "Fancy end table", "Fancy sink", "Female pirate bust", "Festive holly",
    "Garden shed", "Gilded large cannon", "Hanging eastern carpet", "Holiday wreath", "Imperial banner", "Jars and skull", "Large table",
    "Lit candles (colored)", "Male pirate bust", "Mannequin", "Model frigate", "Painting of captain", "Pedestal", "Pet bed (small)", "Pet food",
    "Plain book desk", "Planter of wildflowers", "Portrait easel", "Potted tropical plant", "Rum barrel", "Scarecrow", "Shamrock planter",
    "Shipside painting", "Skeletal small cannon", "Skull (furniture)", "Spinning wheel", "Tea set", "Yellow urn",
  ],
  6: [
    "Long sword", "Rapier", "Chain", "Curled slippers (female)", "Loose pants with sash (male)", "Ornate headdress (female)",
    "Wide-brimmed hat (female)", "Anchor", "Baroque painting", "Brigand King collection case", "Bundle of cloth", "Celtic crewman's chair",
    "Celtic tapestry", "Cherry blossom banner", "Crossed swords", "Decorative cannon (medium)", "Display case", "Dragon statue", "Eastern vase",
    "Enamelled skull", "Fancy desk", "Fancy dresser", "Firecrackers", "Floor anchor", "Heart tapestry", "Large table (colored)", "Loom",
    "Notorious corsair's small cannon", "Painting of admiral", "Painting of monarch", "Painting of ship", "Paper lantern", "Rocking pony",
    "Rowboat bed", "Ship in a bottle", "Ship's wheel", "Short fetish", "Skeletal medium cannon", "Table with runner (fancy)", "Toy imperial soldier",
    "Verdant tapestry", "Wall lamp", "Wall-mounted anchor",
  ],
  7: [
    "Skintone elixir", "Conquistador (female)", "Conquistador (male)", "Musketeer hat (male)", "Tricorne (female)", "Tricorne (male)",
    "Wig (female)", "Wig (male)", "Atlantean helm", "Autumn Tapestry", "Bronze helm", "Carven bench", "Celtic drum", "Cursed helm", "Curvy shelf",
    "Eastern scroll", "Fancy chair", "Fancy chest", "Feast", "Flag tapestry", "Globe", "Gold candles", "Hanging fan", "Haunted helm",
    "Marble end table", "Painted Booty Chest", "Painted Helm", "Painting of palace", "Skeletal large cannon", "Small cannonball stack", "Still",
    "Wall map",
  ],
  8: [
    "Blackjack", "Skull rings", "Bandolier jacket (male)", "Kilt (male)", "Kraken tattoo (female)", "Kraken tattoo (male)", "Bludgeon trunk",
    "Celtic captain's chair", "Cherry tree", "Chroma crate", "Decorative cannon (large)", "Dragon medallion", "Fancy book desk", "Fancy wall lamp",
    "Festive candelabra", "Fiddle", "Iron lantern", "Marble table", "Mess table with runner (plain)", "Pet bed (large)", "Potbelly stove",
    "Potion cabinet", "Round table", "Sake set", "Skeleton in shackles", "Sofa", "Square table", "Striped chair", "Sword rack", "Taiko drum",
    "Upholstered chair",
  ],
  9: [
    "Skull dagger", "Gauntlets", "Buccaneer jacket (female)", "Captain's jacket (female)", "Captain's jacket (male)", "Corset (female)",
    "Epaulet jacket (female)", "Tabard (female)", "Bird cage", "Celtic harp", "Crest tapestry", "Notorious corsair's medium cannon", "Tall fetish",
    "Tree tapestry", "Wardrobe",
  ],
  10: [
    "Dadao", "Katana", "Saber", "Hammer", "Belt and bracers (male)", "Captain's hat (female)", "Captain's hat (male)", "Crown (male)",
    "Gown (female)", "Qing hat (female)", "Qing hat (male)", "Tiara (female)", "Banner - Crab", "Banner - Cross", "Banner - Crossed swords",
    "Banner - Dolphin", "Banner - Fish bones", "Banner - Fleur-de-Lis", "Banner - Heart and swords", "Banner - Helm", "Banner - Lion rampant",
    "Banner - Monkey", "Banner - Nautilus", "Banner - Sea dragon", "Banner - Skull n' swords", "Banner - Squid", "Banner - Trident",
    "Banner - Trophy", "Banner - Winged sword", "Banner - Winking jolly roger", "Byobu folding screen", "Cashbox", "Clawfoot tub", "Color wall lamp",
    "Drinking table", "Exotic carpet", "Fancy bed", "Fancy bookcase", "Female rumble dummy", "Female swordfight dummy", "Festive fir", "Gilded helm",
    "Hearts table", "Lacquered chest", "Male rumble dummy", "Male swordfight dummy", "Mess table with runner (fancy)", "Poker table", "Qing chair",
    "Rumbling pit", "Ship's bell", "Skeleton chair", "Skelly chest", "Skelly council chair", "Small display sign", "Spades table", "Stone lantern",
    "Swordfighting table", "Yoke-back chair",
  ],
  11: [
    "Cleaver", "Falchion", "Scimitar", "Captain's bandana hat (female)", "Captain's bandana hat (male)", "Overlord helmet (male)",
    "Swashbuckler's jacket (male)", "Valkyrie helmet (female)", "Carven chair", "Notorious corsair's large cannon", "Oil lamp",
  ],
  12: [
    "Bloomers (female)", "Buccaneer hat (female)", "Buccaneer hat (male)", "Crown of Chaos (female)", "Crown of Chaos (male)",
    "Midriff blouse with scarf (female)", "Notorious corsair's hat (female)", "Notorious corsair's hat (male)", "Samurai helmet (female)",
    "Samurai helmet (male)", "Armor with spear", "Armor with sword", "Fancy wardrobe", "Frosty fir", "Jade dragon", "Large display case",
    "Large display stand", "Pirate flag", "Skeleton table", "Skelly sword rack", "Tournament board", "Trophy case", "Viking bed", "Wintergreen fir",
  ],
  13: [
    "Gibbet", "Pirate flag (wide)",
  ],
  14: [
    "Notorious corsair's coat (female)", "Notorious corsair's coat (male)", "Carven table", "Drum", "Fireplace", "Harpsichord",
    "Treasure Drop table",
  ],
  15: [
    "Aquarium", "Explorer's shelf", "Giant imperial nutcracker", "Giant pirate nutcracker", "Globe table", "Guest book", "Katana display",
    "Lacquered table", "Mounted sailfish", "Notorious corsair's helm", "Skeletal helm",
  ],
  16: [
    "Skelly throne",
  ],
  20: [
    "Sloop", "Sloop (Rogue Class)", "Sloop (Cursed Class)", "Sloop (Dark Class)", "Sloop (Gold Class)", "Sloop (Vampirate Class)",
    "Diving helmet (female)", "Diving helmet (male)", "Captain's clock", "Dragon figurehead (broad)", "Dragon figurehead (medium)",
    "Dragon figurehead (narrow)", "Exotic canopy bed", "Guardian lion", "Haunted figurehead (narrow)", "Mermaid figurehead (medium)", "Ming vase",
    "Poseidon figurehead (broad)", "Raven figurehead (broad)", "Raven figurehead (medium)", "Raven figurehead (narrow)",
    "Sea serpent figurehead (medium)", "Triketos figurehead (medium)",
  ],
  21: [
    "Conqueror's sword rack", "Gryphon figurehead (narrow)",
  ],
  23: [
    "Valkyrie statue",
  ],
  24: [
    "Patron's card table", "Skelly parlor game table",
  ],
  25: [
    "Shark tank", "Throne", "Treasure chest",
  ],
  27: [
    "Mounted hammerhead", "Mounted tigershark",
  ],
  30: [
    "Sloop Mark II", "Cutter", "Magnate's treasure chest", "Skelly cap'n figurehead (narrow)",
  ],
  32: [
    "Dhow", "Fanchuan", "Dhow (Rogue Class)",
  ],
  36: [
    "Longship", "Longship (Frost Class)",
  ],
  37: [
    "Notorious corsair's throne",
  ],
  38: [
    "Baghlah", "Junk",
  ],
  40: [
    "Merchant Brig", "Sloop (Werewolf Class)", "Narwhal figurehead (narrow)", "Skelly mermaid figurehead (medium)",
    "Limited Edition: Sloop (Alice Class)", "Limited Edition: Sloop (Ancient Class)", "Limited Edition: Sloop (Arctic Class)",
    "Limited Edition: Sloop (Bardic Class)", "Limited Edition: Sloop (Blizzard Class)", "Limited Edition: Sloop (Casino Class)",
    "Limited Edition: Sloop (Celestial Class)", "Limited Edition: Sloop (Chocolate Class)", "Limited Edition: Sloop (Crimson Class)",
    "Limited Edition: Sloop (Cupid Class)", "Limited Edition: Sloop (Defiant Class)", "Limited Edition: Sloop (Emerald Class)",
    "Limited Edition: Sloop (Explorer Class)", "Limited Edition: Sloop (Frost Class)", "Limited Edition: Sloop (Funhouse Class)",
    "Limited Edition: Sloop (Gingerbread Class)", "Limited Edition: Sloop (Gunpowder Class)", "Limited Edition: Sloop (Harvest Class)",
    "Limited Edition: Sloop (Howl Class)", "Limited Edition: Sloop (Hunter Class)", "Limited Edition: Sloop (Inferno Class)",
    "Limited Edition: Sloop (Jungle Class)", "Limited Edition: Sloop (Lagoon Class)", "Limited Edition: Sloop (Legendary Class)",
    "Limited Edition: Sloop (Lovestruck Class)", "Limited Edition: Sloop (Mermaid Class)", "Limited Edition: Sloop (Midas Class)",
    "Limited Edition: Sloop (Olympus Class)", "Limited Edition: Sloop (Phantom Class)", "Limited Edition: Sloop (Rainbow Class)",
    "Limited Edition: Sloop (Roister Class)", "Limited Edition: Sloop (Scrooge Class)", "Limited Edition: Sloop (Serpent Class)",
    "Limited Edition: Sloop (Shadow Class)", "Limited Edition: Sloop (Skelly Class)", "Limited Edition: Sloop (Smuggler Class)",
    "Limited Edition: Sloop (Steam Class)", "Limited Edition: Sloop (Tiburon Class)", "Limited Edition: Sloop (Torrid Class)",
    "Limited Edition: Sloop (Tropic Class)", "Limited Edition: Sloop (Undead Class)", "Limited Edition: Sloop (Valkyrie Class)",
    "Limited Edition: Sloop (Vampire Class)", "Limited Edition: Sloop (Verdant Class)", "Limited Edition: Sloop (Yuletide Class)",
  ],
  50: [
    "War Brig", "War Brig (Rogue Class)", "War Brig (Haunted Class)", "War Brig (Dark Class)", "War Brig (Gold Class)",
    "Limited Edition: Sloop (Dream Class)",
  ],
  55: [
    "Xebec",
  ],
  60: [
    "Merchant Galleon", "War Galleon", "Limited Edition: Cutter (Calamity Class)", "Limited Edition: Cutter (Harvest Class)",
    "Limited Edition: Cutter (Rainbow Class)", "Limited Edition: Cutter (Verdant Class)",
  ],
  64: [
    "Limited Edition: Fanchuan (Dragon Class)",
  ],
  75: [
    "War Frigate", "War Frigate (Rogue Class)", "War Frigate (Atlantean Class)", "War Frigate (Dark Class)", "War Frigate (Gold Class)",
  ],
  76: [
    "Limited Edition: Junk (Fortune Class)", "Limited Edition: Baghlah (Verdant Class)",
  ],
  80: [
    "Limited Edition: War Brig (Skelly Class)", "Limited Edition: War Brig (Smuggler Class)",
  ],
  100: [
    "Grand Frigate", "Grand Frigate (Rogue Class)", "Limited Edition: War Brig (Cupid Class)", "Limited Edition: War Brig (Gingerbread Class)",
    "Limited Edition: War Brig (Imperial Class)", "Limited Edition: War Brig (Inferno Class)",
  ],
  110: [
    "Limited Edition: Xebec (Wondrous Class)",
  ],
  120: [
    "Limited Edition: War Galleon (Quest Class)",
  ],
  150: [
    "Limited Edition: War Frigate (Casino Class)", "Limited Edition: War Frigate (Imperial Class)", "Limited Edition: War Frigate (Phantom Class)",
  ],
  250: [
    "Limited Edition: Grand Frigate (Midas Class)",
  ],
};
/** Fewer or more on the Dark Seas (Obsidian), where the wiki says so. */
export const DARK_SEAS: Record<string, number> = {
  "Sloop": 15, "Sloop Mark II": 15, "Cutter": 18, "Dhow": 20,
  "Fanchuan": 20, "Longship": 24, "Baghlah": 25, "Merchant Brig": 26,
  "Junk": 25, "War Brig": 38, "Merchant Galleon": 40, "Xebec": 40,
  "War Galleon": 40, "War Frigate": 45, "Grand Frigate": 50, "Falchion": 9,
  "Long sword": 7, "Dhow (Rogue Class)": 20, "Longship (Frost Class)": 24, "Limited Edition: Sloop (Alice Class)": 30,
  "Limited Edition: War Frigate (Casino Class)": 90, "Limited Edition: War Brig (Inferno Class)": 76, "Limited Edition: War Galleon (Quest Class)": 80, "Limited Edition: Sloop (Scrooge Class)": 30,
  "Limited Edition: Sloop (Smuggler Class)": 30, "Limited Edition: Sloop (Steam Class)": 30, "Limited Edition: Sloop (Tiburon Class)": 30, "Limited Edition: Sloop (Vampire Class)": 30,
};
/** The wiki has no number for these, or says they can't be bought. */
export const NOT_KNOWN = [
  "Eyepatch design kit", "Enlightened figurehead (narrow)", "Imperial nutcracker", "Pirate nutcracker", "Vampirate Bilge Pump",
  "Vampirate Booty Chest", "Vampirate calendar", "Vampirate Carpentry Box", "Vampirate Helm", "Vampirate Small Cannon", "Vampirate summoning table",
];
/** What some colors add to a sword: one black, both black, one purple, both purple, one of each. */
export const SWORD_COLORS: Record<string, [number, number, number, number, number]> = {
  "Cleaver": [2, 4, 1, 2, 3],
  "Cutlass": [1, 3, 1, 2, 2],
  "Dadao": [2, 4, 1, 2, 3],
  "Dirk": [1, 1, 0, 1, 1],
  "Falchion": [2, 4, 1, 2, 3],
  "Foil": [1, 1, 0, 1, 1],
  "Katana": [1, 3, 1, 2, 2],
  "Long sword": [1, 3, 1, 2, 2],
  "Poniard": [1, 3, 1, 2, 2],
  "Rapier": [1, 3, 1, 2, 2],
  "Saber": [2, 4, 1, 2, 3],
  "Scimitar": [2, 4, 1, 2, 3],
  "Short sword": [1, 1, 0, 1, 1],
  "Skull dagger": [2, 4, 1, 2, 3],
  "Stiletto": [1, 1, 0, 1, 1],
};
