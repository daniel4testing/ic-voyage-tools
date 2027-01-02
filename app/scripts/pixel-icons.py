"""Writes src/icons.css: the 2.0 look's pixel icons, drawn on a 12x12 grid (one letter per pixel).
Run: python3 scripts/pixel-icons.py  (only needed after changing a drawing below)."""
from pathlib import Path
from urllib.parse import quote

PAL = {'k': '#0d0d0d', 'g': '#6e7478', 'm': '#9aa1a5', 'l': '#cfd5d8', 'w': '#f4f1e0', 'y': '#f0d64a',
       'o': '#b4842a', 'b': '#6b4a24', 'r': '#c8452f', 's': '#8c989c', 'd': '#55616a', 'n': '#022158',
       'c': '#d7d7be', 'u': '#e6ecee', 't': '#7a3f8f', 'p': '#c78bd6', 'e': '#e9e2c6', 'x': '#2b5670'}
ICONS = {
 'shot1': ["............", "....kkkk....", "...kmmmgk...", "..kmllmmgk..", "..kmlmmmgk..", "..kmmmmggk..",
           "..kgmmgggk..", "...kgggggk..", "....kkkk....", "............", "............", "............"],
 'shot2': ["......kkkk..", ".....kmlmgk.", ".....kllmgk.", ".....kmmggk.", "..kkkkkggk..", ".kmmmgk.kk..",
           "kmllmmgk....", "kmlmmmgk....", "kmmmmggk....", "kgmmgggk....", ".kggggk.....", "..kkkk......"],
 'rock': ["............", "............", "....dddd....", "...dssmsd...", "..dsmmssdd..", ".dssmssssd..",
          ".dsssddsssd.", "dsssdsssssd.", "dddddddddddd", "............", "............", "............"],
 'ram': [".....y......", ".y...y...y..", "..y..r..y...", "...yrrry....", "....rwr.....", "yyrrwwwrryy.",
         "....rwr.....", "...yrrry....", "..y..r..y...", ".y...y...y..", ".....y......", "............"],
 'anchor': ["....kkk.....", "...k...k....", "....kkk.....", "..kkkkkkk...", ".....k......", ".....k......",
            "k....k....k.", "kk...k...kk.", ".kk..k..kk..", "..kkkkkkk...", "............", "............"],
 'anchorlight': ["....uuu.....", "...u...u....", "....uuu.....", "..uuuuuuu...", ".....u......", ".....u......",
                 "u....u....u.", "uu...u...uu.", ".uu..u..uu..", "..uuuuuuu...", "............", "............"],
 'skull': ["..wwwwwww...", ".wwwwwwwww..", "wwwwwwwwwww.", "wkkkwwwkkkw.", "wkkkwwwkkkw.", "wwwwwkwwwww.",
           ".wwwwwwwww..", "..wkwkwkw...", "..wwwwwww...", "............", "............", "............"],
 'coin': ["...oooooo...", "..oyyyyyyo..", ".oyyooooyyo.", ".oyoyyyyyyo.", ".oyyooooyyo.", ".oyyyyyyoyo.",
          ".oyyooooyyo.", "..oyyyyyyo..", "...oooooo...", "............", "............", "............"],
 'bottle': [".....bb.....", ".....cc.....", ".....cc.....", "....cccc....", "...cnnnnc...", "...cnccnc...",
            "...cnnnnc...", "...cnccnc...", "...cnnnnc...", "....cccc....", "............", "............"],
 'scroll': ["............", ".oyyyyyyyyo.", "..ccccccccc.", "..cnnnnnnnc.", "..ccccccccc.", "..cnnnnnc.c.",
            "..ccccccccc.", ".oyyyyyyyyo.", "............", "............", "............", "............"],
 'chest': ["............", "..bbbbbbbb..", ".boooooooob.", ".bobbbbbbob.", "bbbbbbbbbbbb", "boooyyyooob.",
           "boooykyooob.", "booooooooob.", "bbbbbbbbbbb.", "............", "............", "............"],
 'flag': [".k..........", ".kkkkkkkk...", ".kwwkwwwk...", ".kwkkkwwk...", ".kwwkwwwk...", ".kkkkkkkk...",
          ".k..........", ".k..........", ".k..........", ".k..........", "kkk.........", "............"],
 'gear': ["....mm......", ".m.mmmm.m...", "..mmmmmmm...", ".mmmkkmmm...", "mmmk..kmmm..", "mmmk..kmmm..",
          ".mmmkkmmm...", "..mmmmmmm...", ".m.mmmm.m...", "....mm......", "............", "............"],
 'pirate': ["...rrrrr....", "..rrrrrrr...", ".kkkkkkkkk..", "..eeeeeee...", "..ekkeeke...", "..eeeeeee...",
            "...eekee....", "..bbbbbbb...", ".bbbbbbbbb..", "............", "............", "............"],
 'hourglass': ["kkkkkkkk....", ".keeeeek....", "..keyyk.....", "...kyk......", "...kek......", "..keyek.....",
               ".keyyyek....", "kkkkkkkk....", "............", "............", "............", "............"],
 'swords': ["ul........lu", "uul......luu", ".uul....luu.", "..uul..luu..", "...uulluu...", "....uuuu....", "....luul....", "yy.luulul.yy",
            ".yyul..luyy.", "..yy....yy..", ".bbyy..yybb.", "bb........bb"],
 'compass': [".....oo.....", "...ooeeoo...", "..oeerreeo..", ".oeeerreeeo.", ".oeeerreeeo.", "oeeeerreeeeo",
             "oeeeekkeeeeo", ".oeeekkeeeo.", ".oeeekkeeeo.", "..oeekkeeo..", "...ooeeoo...", ".....oo....."],
 'bell': [".....yy.....", "....yyyy....", "...yyyyyy...", "...yyyyyy...", "...yyyyyy...", "..yyyyyyyy..",
          ".yyyyyyyyyy.", ".oooooooooo.", ".....oo.....", "............", "............", "............"],
 'kraken': ["........tt..", ".......tppt.", "......tpt...", ".....tpt....", "....tpt.....", "...tppt.....",
            "..tpptt.....", ".tpt.tt.....", "tpt.........", "tt..........", "............", "............"],
 'keg': ["......y.....", ".....k......", "...bbkbbb...", "..boooooob..", "..kkkkkkkk..", "..boooooob..",
         "..boooooob..", "..kkkkkkkk..", "..boooooob..", "...bbbbbb...", "............", "............"],
 'book': ["............", "..rrrrrrrrr.", ".rrrrrrrrrr.", ".rryyyyyrrr.", ".rrrrrrrrrr.", ".rryyyrrrrr.",
          ".rrrrrrrrrr.", ".rrrrrrrrrr.", ".reeeeeeeee.", ".rrrrrrrrrr.", "............", "............"],
 'star': [".....yy.....", ".....yy.....", "....yyyy....", "oyyyyyyyyyyo", ".oyyywwyyyo.", "..oyywwyyo..", "...yyyyyy...", "...yyyyyy...",
          "..yyyooyyy..", "..yyo..oyy..", "..oo....oo..", "............"],
 'note': ["............", "....yyyyyyy.", "....yyyyyyy.", "....y.....y.", "....y.....y.", "....y.....y.", "....y.....y.",
          "..yyy...yyy.", ".yyyy..yyyy.", ".yyy...yyy..", "............", "............"],
 # lighter than the shot icon, so it shows on the dark background behind headings
 'ball': ["............", "....mmmm....", "...mlllsm...", "..mlwwllsm..", "..mlwlllsm..", "..mllllssm..",
          "..msllsssm..", "...mssssm...", "....mmmm....", "............", "............", "............"],
}

def svg(rows):
    rects = ''.join(f"<rect x='{x}' y='{y}' width='1' height='1' fill='{PAL[c]}'/>"
                    for y, row in enumerate(rows) for x, c in enumerate(row) if c != '.')
    s = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' shape-rendering='crispEdges'>{rects}</svg>"
    return 'url("data:image/svg+xml,' + quote(s, safe="/:=' ") + '")'

out = ["/* Generated by scripts/pixel-icons.py: the 2.0 look's pixel icons (our own drawings). */",
       ":root {"] + [f"  --icon-{k}: {svg(v)};" for k, v in ICONS.items()] + ["}"]
Path(__file__).resolve().parent.parent.joinpath("src/icons.css").write_text("\n".join(out) + "\n")
print("icons:", len(ICONS))
