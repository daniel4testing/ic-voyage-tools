#!/usr/bin/env python3
"""Makes src/ocean-maps.ts (where the islands are, the leagues between them and what spawns there) from YPPedia.
Run it with a folder that has these pages, saved as they are: Emerald.html, Meridian.html, Cerulean.html and Obsidian.html
(yppedia.puzzlepirates.com/Template:Map:<ocean>_Ocean) and spawns.html (/List_of_commodity_spawns)."""
import html
import json
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src"
OCEANS = ("Emerald", "Meridian", "Cerulean", "Obsidian")
folder = Path(sys.argv[1])
bare = lambda n: re.sub(r"\s+Island$", "", n.replace("’", "'").replace("*", "").replace("^", "").strip()).lower()

listed = {o: re.findall(r'"([^"]+)"', b) for o, b in re.findall(r"^  (\w+): \[(.*?)^  \],", (SRC / "islands.ts").read_text(), re.S | re.M)}

# What spawns where: "Name*: a, b, (c)" under each archipelago. In parentheses it isn't sure, so it's left out.
text = (folder / "spawns.html").read_text()
text = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"<(script|style).*?</\1>", "", text[text.find("mw-content-text"):], flags=re.S)))
spawns, group, ocean, arch = {}, {}, None, None
for line in (x.strip() for x in text.split("\n")):
    m = re.match(r"^(\w+) Ocean\s+commodity spawns$", line)
    if m:
        ocean, arch = m[1], None
    elif re.match(r"^[A-Z].* Archipelago$", line):
        arch = line
    elif ocean in OCEANS and arch and ":" in line:
        name, what = line.split(":", 1)
        clean = re.sub(r"\([^)]*\)", "", what.replace("*", ""))
        spawns[ocean, bare(name)] = [w.strip().capitalize().replace("Gold nugget", "Gold nuggets").replace("nuggetss", "nuggets") for w in clean.split(",") if w.strip() and w.strip().lower() not in ("none", "unknown", "uninhabited", "?")]
        group[ocean, bare(name)] = re.sub(r" Archipelago$", "", arch)

out = ["// Every island's place on its ocean's map, the leagues between them, and what spawns there. Made by scripts/ocean-maps.py from",
       "// YPPedia (December 2026): don't change it by hand. A square is 24 of the map's points. Each route is a line of steps, one league",
       "// each: A goes down to the right, S up to the right, V straight to the right (two squares).",
       "export interface OceanMap { /** Name, archipelago, x, y, what spawns. */ islands: [string, string, number, number, string][]; /** x,y of where each league starts, by its direction. */ A: string; S: string; V: string }",
       "export const OCEAN_MAPS: Record<string, OceanMap> = {"]
for ocean in OCEANS:
    page = (folder / f"{ocean}.html").read_text()
    islands, tiles = {}, set()
    for l, t, z, b in re.findall(r'<div style="position:absolute;left:(-?\d+)px;top:(-?\d+)px;z-index:(\d+)">(.*?)(?=<div style="position:absolute;left:-?\d+px;top:-?\d+px;z-index:\d+">|$)', page, re.S):
        x, y = int(l) / 24, int(t) / 24
        assert x == int(x) and y == int(y), (l, t)
        for k in re.findall(r"File:Map_([ASBTWV])\.gif", b):
            tiles.add(("A" if k in "AB" else "S" if k in "ST" else "V", int(x), int(y)))
        if z == "4":
            islands[int(x), int(y)] = html.unescape(re.search(r">([^<>]+)</a></b>", b)[1])
    x0, y0 = min(x for x, _ in islands) - 4, min(y for _, y in islands) - 4
    o = ocean.lower()
    out.append(f"  {o}: {{\n    islands: [")
    for (x, y), n in sorted(islands.items(), key=lambda i: i[1]):
        full = next(f for f in listed[o] if bare(f) == bare(n))
        if (ocean, bare(n)) not in spawns:
            print("no spawns known:", ocean, n)
        out.append("      " + json.dumps([full, group.get((ocean, bare(n)), ""), x - x0, y - y0, ", ".join(spawns.get((ocean, bare(n)), []))], ensure_ascii=False) + ",")
    out.append("    ],")
    for k in "ASV":
        out.append(f'    {k}: "{" ".join(f"{x - x0},{y - y0}" for kk, x, y in sorted(tiles) if kk == k)}",')
    out.append("  },")
    print(ocean, len(islands), "islands,", len(tiles), "leagues")
    left = [k for k in spawns if k[0] == ocean and k[1] not in {bare(n) for n in islands.values()}]
    if left:
        print("  spawns of islands that aren't on the map:", left)
out.append("};\n")
(SRC / "ocean-maps.ts").write_text("\n".join(out))
print(sorted({w for v in spawns.values() for w in v}))
