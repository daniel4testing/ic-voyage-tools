// Every island of each ocean, from YPPedia's ocean pages (December 2026), for the start and finish of a route.
// A name that isn't here can still be typed.
export const ISLANDS: Record<string, string[]> = {
  emerald: [
    "Accompong Island", "Admiral Island", "Aimuari Island", "Albatross Island", "Alkaid Island", "Ambush Island", "Amity Island", "Ancoraggio Island",
    "Anegada Island", "Arakoua Island", "Armstrong Island", "Ashkelon Arch", "Atchafalaya Island", "Aten Island", "Auk Island", "Barbary Island",
    "Barnard Island", "Basset Island", "Blackthorpe Island", "Bowditch Island", "Bryher Island", "Cambium Island", "Caravanserai Island",
    "Chachapoya Island", "Cook Island", "Cromwell Island", "Cryo Island", "Deadlight Dunes", "Descartes Isle", "Doyle Island", "Edgar's Choice",
    "Fluke Island", "Fowler Island", "Gallows Island", "Gauntlet Island", "Greenwich Island", "Halley Island", "Hinga Island", "Hoarfrost Island",
    "Hook Shelf", "Hubble's Eye", "Ilha da Aguia", "Immokalee Island", "Iocane Island", "Isle of Kent", "Isle of Keris", "Ix Chel",
    "Jack's Last Gift", "Kakraphoon Island", "Kashgar Island", "Kasidim Island", "Kiwara Island", "Lincoln Island", "Lyonesse Island", "Maia Island",
    "Manu Island", "Marlowe Island", "Matariki Island", "McGuffin's Isle", "Messier's Crown", "Mirage Island", "Morannon Island", "Morgana Island",
    "Moultrie Island", "Myvatn Island", "Nunataq Island", "Paihia Island", "Paollu Island", "Penobscot Island", "Pukru Island", "Qaniit Island",
    "Quetzal Island", "Rowes Island", "Saiph Island", "Sayers Rock", "Scrimshaw Island", "Scurvy Reef", "Sho-ke Island", "Sirius Island",
    "Spaniel Island", "Squibnocket Island", "Starfish Island", "Terjit Island", "The Beaufort Islands", "The Lowland Hundred", "Tichka Plateau",
    "Toba Island", "Tumult Island", "Umbarten Island", "Ventress Island", "Wensleydale", "Wissahickon Island",
  ],
  meridian: [
    "Acanthaster Spits", "Adder Ridge", "Akhlys Island", "Alicorn Island", "Ansel Island", "Arcadia Island", "Barracuda Island", "Black Ogopogo",
    "Brunneria Borealis", "Buyan's Vortice", "Cabo de Hornos", "Carmine Island", "Celesta Isle", "Cenote Island", "Cetus Island", "Charcoal Island",
    "Chelydra Cove", "Chrysalis Island", "Cinnabarite Island", "Cochineal Island", "Conglin Island", "Cormorant Island", "Cornet Island",
    "Corona Reef", "Crimson Island", "Dendrite Island", "Diastrophe Island", "Dragon's Nest", "Drogeo Island", "Duat Island", "Ebony Serpent",
    "Echo Island", "Eitr Glacier", "Emerald Ocarina", "Erh Island", "Fintan Island", "Flyaway Island", "Fugu Island", "Garden Cradle", "Granuaile",
    "Hadrian Island", "Harmattan Island", "Havoc Island", "Hunter's Point", "Ichor Island", "Ivorite Island", "Jubilee Island", "Kirin Island",
    "Kithara Koro", "Kuhio Island", "Labyrinth Moors", "Last Stand Hill", "Lilac Island", "Lima Island", "Lonelywood Lagoon", "Marmara Odonata",
    "Mermaid's Purse", "Midgard Island", "Mirovia Island", "Moab Island", "Morgan Island", "Mu Abtu", "Mu Tambu", "Murex Island", "Napi Peak",
    "Nightshade Island", "Nova Island", "Oasis Island", "Olin's Brow", "Olive Island", "Polaris Point", "Pranayama Island", "Prolix Purlieu",
    "Radix Island", "Raven's Roost", "Rheic Island", "Sakejima Island", "Saltstraum Rock", "Sapling Island", "Sargasso Island", "Sconce Isle",
    "Scorpion Island", "Seirene Island", "Spectre Island", "Spizzwink Island", "Stalwart Reef", "Stormy Fell", "Striga Cay", "Surtsey Island",
    "Swampfen Island", "Taniwha Island", "Tasman Reef", "Terra Island", "Tethys Island", "Threewood Island", "Tigerleaf Mountain", "Typhoon Island",
    "Viper's Drop", "Viridis Island", "Whistler Island", "Windward Vale", "Woad Island", "Wyvern Island", "Xana's Trummet", "Xian Rock", "Yax Mutal",
    "Yemaya", "Zechstein Island", "Zuyua Mist",
  ],
  cerulean: [
    "Adder Ridge", "Alpha Island", "Angelfish Island", "Ansel Island", "Beta Island", "Boyle Island", "Byrne Island", "Cabo de Hornos",
    "Carmine Island", "Chaparral Island", "Charcoal Island", "Cleopatra's Pearls", "Cnossos Island", "Cochineal Island", "Conglin Island",
    "Cormorant Island", "Corona Reef", "Cranberry Island", "Crimson Island", "Delta Island", "Dendrite Island", "Diastrophe Island", "Dragon's Nest",
    "Dugong Island", "Durian Island", "Echo Island", "Eclipse Island", "Emperor Island", "Endurance Island", "Epsilon Island", "Erh Island",
    "Eta Island", "Fintan Island", "Flow", "Frond Island", "Gaea Island", "Garden Cradle", "Guava Island", "Hadrian Island", "Harmattan Island",
    "Havoc Island", "Hephaestus' Forge", "Hunter's Point", "Iris Island", "Islay of Luthien", "Jorvik Island", "Jubilee Island", "Kirin Island",
    "Kuhio Island", "Labyrinth Moors", "Lagniappe Island", "Last Stand Hill", "Lima Island", "Lonelywood Lagoon", "Lynx Island", "Macaw Island",
    "Meke Island", "Mermaid's Purse", "Midsummer", "Moab Island", "Monsoon Island", "Namath Island", "Napi Peak", "Norse Island", "Nova Island",
    "Nu Island", "Nuptial Island", "O'Reilly Island", "Oasis Island", "Olin's Brow", "Olive Island", "Olivia Isle", "Orca Island", "Oseberg Island",
    "Ostreum Island", "Oyster Island", "Papaya Island", "Park Island", "Polaris Point", "Pranayama Island", "Prolix Purlieu", "Radix Island",
    "Raven's Roost", "Remora Island", "Rhinoceros Ridge", "Sakejima Island", "Sapling Island", "Spectre Island", "Spring Island", "Stormy Fell",
    "Surtsey Island", "Swampfen Island", "Tadpole Isle", "Terra Island", "The Horseshoe Crabs", "Tigerleaf Mountain", "Tinga Island",
    "Turongo Island", "Turtle Island", "Typhoon Island", "Uxmal Island", "Verdant Atoll", "Vernal Equinox", "Viridis Island", "Waterberry",
    "Whistler Island", "Windward Vale", "Winter Solstice", "Wrasse Island", "Xi Island", "Xian Rock", "Yax Mutal", "Zeta Island",
  ],
  obsidian: [
    "Anole Garden", "Bogong Cove", "Cavum Ridge", "Devil's Heart", "Dingwall Island", "Ember Eye", "Flatback Rift", "Green Oasis", "Hawksbill Island",
    "Holloway Isle", "Huracan Island", "Kingfisher Island", "Krakentoa Island", "Kreis Island", "Leatherback Island", "Lionhaven",
    "Loggerhead Island", "Magpie Island", "Melanaster Island", "Mitjana Island", "Moonlight Cove", "Nevermore Island", "Night Harbour", "Pele Island",
    "Picklepine Ridge", "Point Petrify", "Port Venture", "Pride Island", "Ridley's Valor", "Traveler's Rest", "Triplet's Treasure", "Triumph Island",
    "Whisper Island", "Wind Combs Island", "Woodtick Island",
  ],
};

/** Islands matching what's typed: names with a word that starts with it first, then the rest. */
export function findIslands(ocean: string, typed: string, max = 6): string[] {
  const t = typed.trim().toLowerCase();
  if (!t) return [];
  const all = ISLANDS[ocean.toLowerCase()] ?? [];
  const starts = all.filter((x) => x.toLowerCase().startsWith(t) || x.toLowerCase().split(/[ -]/).some((w) => w.startsWith(t)));
  return [...starts, ...all.filter((x) => x.toLowerCase().includes(t) && !starts.includes(x))].slice(0, max);
}
/** "Cromwell Island" → "Cromwell": enough on a line of its own. */
export const shortIsland = (name: string) => name.replace(/ Island$/, "");
