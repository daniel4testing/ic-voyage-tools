"""Draws the inside of each kind of shoppe for Barnacle for Business (2.0): our own pixel art, with pixel Barney
keeping shop. Every picture is a strip of 8 frames side by side (fire, bubbles, a pendulum, Barney blinking).
The window's glass is left clear: the app puts the sky behind it, by day or by night.

    pip install pillow && python scripts/shoppe-scenes.py      (from app/)

Writes src/shoppe-pics/*.png. Barney's pixels are the ones Pengybr approved on the ship pictures: don't redraw him."""
import math, os, random
from PIL import Image, ImageDraw

W, H, F, FLOOR = 176, 76, 8, 58
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "shoppe-pics")
O = (42, 26, 14)
WOOD = [(84, 46, 24), (120, 70, 36), (158, 98, 52), (196, 136, 78)]
PALE = [(124, 88, 52), (170, 128, 80), (206, 166, 110), (232, 200, 148)]
STONE = [(70, 72, 82), (98, 101, 112), (128, 132, 142), (164, 168, 176)]
IRON = [(38, 42, 50), (62, 68, 80), (96, 104, 118), (150, 160, 174)]
COPPER = [(112, 48, 26), (166, 82, 42), (210, 124, 66), (246, 188, 122)]
GOLD = [(140, 96, 24), (200, 150, 40), (240, 214, 74), (255, 242, 150)]
CLOTH = [(178, 172, 150), (214, 208, 186), (240, 235, 214), (255, 252, 240)]
RED = [(110, 34, 30), (158, 52, 42), (204, 82, 60), (236, 130, 96)]
BLUE = [(30, 52, 92), (46, 82, 136), (76, 124, 184), (134, 178, 222)]
GREEN = [(34, 70, 42), (54, 104, 58), (92, 148, 78), (150, 194, 116)]
PURPLE = [(62, 36, 84), (94, 56, 124), (134, 86, 168), (180, 136, 208)]
YELLOW = [(150, 112, 20), (202, 158, 36), (238, 204, 70), (255, 236, 140)]
FIRE = [(200, 60, 24), (240, 124, 36), (252, 196, 60), (255, 246, 180)]
BARNEY = ["....ooooo.ooooo....", "...owwwwwowwwwwo...", "...owwwwwowwwwwo...", "...owwppwowwppwo...", "...owwppwowwppwo...", "...owwwwwowwwwwo...",
          "..oLoooooLoooooLo..", "..oLLLLoLLLoLLLLo..", ".oabbsccwccccsddeo.", ".oabbsccwccccsddeo.", ".oabbsccwccccsddeo.", "oaabbsccwccccsddeeo",
          "oaabbscwcccccsddeeo", "oaabbscwcccccsddeeo", "ooooooooooooooooooo"]
BP = {"o": (42, 34, 8), "w": (255, 255, 255), "p": (42, 34, 8), "L": (235, 234, 213), "a": (167, 170, 142), "b": (201, 202, 175), "c": (235, 234, 213),
      "d": (217, 217, 193), "e": (179, 181, 154), "s": (141, 143, 116)}


class Scene:
    def __init__(s, f):
        s.f, s.im = f, Image.new("RGBA", (W, H))
        s.d = ImageDraw.Draw(s.im)

    def px(s, x, y, c):
        if 0 <= x < W and 0 <= y < H: s.im.putpixel((int(x), int(y)), tuple(c) + (255,))

    def flat(s, x, y, w, h, c):
        if w > 0 and h > 0: s.d.rectangle([x, y, x + w - 1, y + h - 1], fill=tuple(c) + (255,))

    def box(s, x, y, w, h, r, grain=False):
        """A block with a dark edge, lit from the top left."""
        s.flat(x - 1, y - 1, w + 2, h + 2, O); s.flat(x, y, w, h, r[2]); s.flat(x, y, w, 1, r[3]); s.flat(x, y + h - 1, w, 1, r[1]); s.flat(x + w - 1, y, 1, h, r[1])
        if grain:
            for i in range(x + 2, x + w - 2, 5): s.px(i, y + 2 + (i * 7) % max(1, h - 3), r[1]); s.px(i + 1, y + 2 + (i * 7) % max(1, h - 3), r[1])

    def round(s, x, y, w, h, r):
        s.d.ellipse([x - 1, y - 1, x + w, y + h], fill=O + (255,)); s.d.ellipse([x, y, x + w - 1, y + h - 1], fill=r[1] + (255,))
        s.d.ellipse([x, y, x + w - 1 - w // 6, y + h - 1 - h // 6], fill=r[2] + (255,)); s.d.ellipse([x + w // 5, y + h // 6, x + w // 5 + max(1, w // 5), y + h // 6 + max(1, h // 6)], fill=r[3] + (255,))

    def poly(s, pts, c, edge=O): s.d.polygon(pts, fill=tuple(c) + (255,), outline=tuple(edge) + (255,))
    def line(s, a, b, c, w=1): s.d.line([a, b], fill=tuple(c) + (255,), width=w)
    def pole(s, x, y, w, h, r=WOOD): s.flat(x - 1, y - 1, w + 2, h + 2, O); s.flat(x, y, w, h, r[2]); s.flat(x + w - 1, y, 1, h, r[1])

    # ----- the room -----
    def room(s, wall, kind="plank", floor=WOOD):
        s.flat(0, 0, W, FLOOR, wall[2])
        if kind == "plank":
            for y in range(0, FLOOR, 7):
                s.flat(0, y, W, 1, wall[1])
                for x in range((y * 5) % 37, W, 37): s.flat(x, y, 1, 7, wall[1])
        elif kind == "stone":
            for y in range(0, FLOOR, 8):
                s.flat(0, y, W, 1, wall[1])
                for x in range((y // 8 % 2) * 8, W, 16): s.flat(x, y, 1, 8, wall[1]); s.flat(x + 1, y + 1, 5, 1, wall[3])
        else:  # wallpaper
            for y in range(4, FLOOR, 8):
                for x in range(3 + (y // 8 % 2) * 6, W, 12): s.px(x, y, wall[3]); s.px(x - 1, y + 1, wall[1]); s.px(x + 1, y + 1, wall[1]); s.px(x, y + 2, wall[1])
        s.flat(0, 0, W, 4, WOOD[1]); s.flat(0, 4, W, 1, O)
        for x in range(10, W, 40): s.flat(x, 4, 5, 3, WOOD[1]); s.flat(x, 7, 5, 1, O)
        s.flat(0, FLOOR - 3, W, 3, WOOD[1]); s.flat(0, FLOOR - 4, W, 1, wall[0]); s.flat(0, FLOOR, W, 1, O)
        s.flat(0, FLOOR + 1, W, H - FLOOR - 1, floor[1])
        for i, y in enumerate((FLOOR + 1, FLOOR + 5, FLOOR + 11)):
            s.flat(0, y, W, 1, floor[2])
            for x in range(9 + i * 13, W, 34): s.flat(x, y, 1, (4, 6, 8)[i], floor[0])

    def window(s, x, y, w=26, h=20):
        s.flat(x - 2, y - 2, w + 4, h + 4, O); s.flat(x - 1, y - 1, w + 2, h + 2, WOOD[2])
        s.d.rectangle([x + 1, y + 1, x + w - 2, y + h - 2], fill=(0, 0, 0, 0))
        s.flat(x + w // 2 - 1, y, 2, h, WOOD[2]); s.flat(x, y + h // 2, w, 1, WOOD[1]); s.flat(x - 4, y + h + 1, w + 8, 2, WOOD[3]); s.flat(x - 4, y + h + 3, w + 8, 1, O)

    def lantern(s, x, y=5):
        s.flat(x, y, 1, 4, O); s.flat(x - 3, y + 4, 7, 2, IRON[1]); s.flat(x - 3, y + 6, 7, 6, O); s.flat(x - 2, y + 6, 5, 6, FIRE[2] if s.f % 3 else FIRE[1]); s.flat(x - 1, y + 7 + s.f % 2, 3, 4 - s.f % 2, FIRE[3]); s.flat(x - 3, y + 12, 7, 1, IRON[1])

    def counter(s, x, w, r=WOOD):
        s.box(x, FLOOR - 7, w, 17, r, True)
        for i in range(x + 5, x + w - 7, 13): s.d.rectangle([i, FLOOR - 1, i + 8, FLOOR + 6], outline=tuple(r[1]) + (255,))
        s.flat(x - 3, FLOOR - 10, w + 6, 3, r[3]); s.flat(x - 3, FLOOR - 11, w + 6, 1, O); s.flat(x - 3, FLOOR - 7, w + 6, 1, O); s.px(x - 4, FLOOR - 9, O); s.px(x + w + 3, FLOOR - 9, O)

    def barney(s, x, y=FLOOR - 25):
        """He blinks in one frame and glances aside in two."""
        for j, r in enumerate(BARNEY):
            if s.f == 5 and 1 <= j <= 5: r = "...oLLLLLoLLLLLo..." if j != 3 else "...ooooooooooooo..."
            elif s.f in (2, 3) and j in (3, 4): r = "...oppwwwoppwwwo..."
            for i, ch in enumerate(r):
                if ch != ".": s.px(x + i, y + j, BP[ch])

    # ----- things -----
    def shelf(s, x, y, w): s.flat(x - 1, y, w + 2, 3, O); s.flat(x, y, w, 2, WOOD[3]); s.flat(x + 2, y + 3, 2, 3, O); s.flat(x + w - 4, y + 3, 2, 3, O)

    def bottle(s, x, y, r, kind=0):
        """Stands on y."""
        if kind == 0: s.flat(x, y - 8, 5, 8, O); s.flat(x + 1, y - 10, 3, 3, O); s.flat(x + 1, y - 7, 3, 6, r[2]); s.flat(x + 2, y - 9, 1, 2, CLOTH[2]); s.px(x + 1, y - 6, r[3]); s.px(x + 1, y - 5, r[3])
        elif kind == 1: s.flat(x, y - 5, 7, 5, O); s.flat(x + 2, y - 9, 3, 5, O); s.flat(x + 1, y - 4, 5, 3, r[2]); s.px(x + 3, y - 8, WOOD[3]); s.flat(x + 3, y - 7, 1, 3, r[3]); s.px(x + 1, y - 4, r[3])
        else: s.flat(x, y - 6, 6, 6, O); s.flat(x + 1, y - 5, 4, 4, CLOTH[2]); s.flat(x + 1, y - 4, 4, 2, r[2]); s.flat(x + 1, y - 7, 4, 1, WOOD[2])

    def barrel(s, x, y, w=14, h=17):
        s.flat(x - 1, y - h, w + 2, h, O); s.flat(x - 2, y - h + 4, w + 4, h - 8, O); s.flat(x, y - h + 1, w, h - 2, WOOD[2]); s.flat(x - 1, y - h + 5, w + 2, h - 10, WOOD[2])
        for i in range(x + 3, x + w, 4): s.flat(i, y - h + 1, 1, h - 2, WOOD[1])
        s.flat(x + 1, y - h + 1, 1, h - 2, WOOD[3])
        for k in (4, h - 6): s.flat(x - 1, y - h + k, w + 2, 2, IRON[2]); s.flat(x - 1, y - h + k + 1, w + 2, 1, IRON[1])

    def cask(s, x, y, n=13):
        s.round(x, y - n, n, n, WOOD); s.d.ellipse([x + 2, y - n + 2, x + n - 3, y - 3], outline=WOOD[1] + (255,)); s.flat(x + n // 2, y - 5, 1, 3, IRON[3])

    def fire(s, x, y, w):
        for i in range(w):
            h = 3 + (i * 5 + s.f * 3 + (i * s.f) % 4) % 6 - abs(i - w // 2) // 3
            for k in range(max(1, h)): s.px(x + i, y - k, FIRE[min(3, 1 + (h - k) // 2)] if k < h - 1 else FIRE[0])

    def roll(s, x, y, h, r): s.flat(x - 1, y - h, 8, h, O); s.flat(x, y - h + 1, 6, h - 2, r[2]); s.flat(x + 1, y - h + 1, 1, h - 2, r[3]); s.flat(x + 5, y - h + 1, 1, h - 2, r[1]); s.flat(x + 2, y - h + 1, 2, 2, WOOD[3])

    def shirt(s, x, y, r):
        s.poly([(x + 3, y), (x + 9, y), (x + 13, y + 3), (x + 11, y + 6), (x + 9, y + 5), (x + 9, y + 13), (x + 3, y + 13), (x + 3, y + 5), (x + 1, y + 6), (x - 1, y + 3)], r[2]); s.flat(x + 4, y + 2, 1, 10, r[3]); s.flat(x + 8, y + 5, 1, 7, r[1]); s.flat(x + 6, y + 2, 1, 6, CLOTH[3])

    def balls(s, x, y, n):
        for row in range(n):
            for i in range(n - row): s.round(x + i * 7 + row * 3, y - 6 - row * 5, 5, 5, IRON)

    def crate(s, x, y, w=15, h=12): s.box(x, y - h, w, h, PALE); s.line((x + 1, y - h + 1), (x + w - 2, y - 2), PALE[0]); s.d.rectangle([x, y - h, x + w - 1, y - 1], outline=PALE[1] + (255,))
    def plant(s, x, y):
        s.flat(x - 1, y - 6, 9, 6, O); s.flat(x, y - 5, 7, 4, RED[2]); s.flat(x, y - 5, 7, 1, RED[3])
        for i, (a, b) in enumerate([(-3, -13), (0, -16), (3, -18), (7, -16), (10, -12)]): s.line((x + 3, y - 6), (x + a, y + b), GREEN[1 + i % 2], 2); s.px(x + a, y + b, GREEN[3])


def apothecary(s):
    s.room([(66, 82, 56), (100, 122, 82), (128, 150, 104), (156, 176, 128)], "plank")
    s.window(126, 14); s.lantern(66)
    for x, r in ((14, GREEN), (24, PURPLE), (34, YELLOW)):  # herbs drying
        s.line((x, 5), (x, 9), PALE[2]); s.poly([(x - 1, 9), (x + 1, 9), (x + 4, 17), (x, 19), (x - 4, 17)], GREEN[1]); [s.px(x + a, b, r[3]) for a, b in ((-2, 16), (0, 17), (2, 15), (1, 13), (-1, 14))]
    s.shelf(78, 18, 40); s.shelf(78, 33, 40)
    for i, (r, k) in enumerate([(RED, 0), (BLUE, 1), (YELLOW, 0), (PURPLE, 2), (GREEN, 1)]): s.bottle(79 + i * 8, 18, r, k)
    for i, (r, k) in enumerate([(GREEN, 2), (YELLOW, 1), (RED, 2)]): s.bottle((79, 87, 113)[i], 33, r, k)
    # the cauldron, always bubbling
    s.flat(22, FLOOR + 7, 30, 2, O); s.fire(27, FLOOR + 6, 20); s.line((24, FLOOR + 8), (30, FLOOR), O, 2); s.line((50, FLOOR + 8), (44, FLOOR), O, 2)
    s.round(20, FLOOR - 19, 34, 24, IRON); s.flat(19, FLOOR - 19, 36, 4, O); s.flat(20, FLOOR - 18, 34, 2, IRON[3]); s.flat(23, FLOOR - 20, 28, 2, GREEN[3])
    for i in range(5):
        t = (s.f + i * 3) % 8; r = 1 if t > 4 else 2
        s.d.ellipse([25 + i * 5 - r, FLOOR - 22 - t * 2 - r, 25 + i * 5 + r, FLOOR - 22 - t * 2 + r], fill=GREEN[3] + (255,), outline=GREEN[1] + (255,))
    s.counter(84, 44); s.barney(97); s.bottle(120, FLOOR - 11, PURPLE, 1); s.bottle(86, FLOOR - 11, RED)
    s.plant(146, FLOOR + 10); s.crate(158, FLOOR + 12); s.flat(160, FLOOR - 4, 11, 4, GREEN[1]); [s.px(161 + i, FLOOR - 4 + i % 3, RED[2]) for i in range(0, 10, 2)]


def distillery(s):
    s.room([(96, 62, 40), (140, 98, 62), (172, 126, 82), (200, 156, 108)], "stone", STONE)
    s.window(132, 13); s.lantern(74)
    # the still, over a fire, dripping into a barrel
    s.box(12, FLOOR - 2, 36, 10, STONE); s.flat(19, FLOOR, 22, 8, O); s.fire(20, FLOOR + 7, 20)
    s.round(12, FLOOR - 32, 36, 32, COPPER); s.flat(11, FLOOR - 12, 38, 2, COPPER[0]); [s.px(x, FLOOR - 12, COPPER[3]) for x in range(13, 48, 4)]
    s.poly([(24, FLOOR - 32), (36, FLOOR - 32), (33, FLOOR - 42), (27, FLOOR - 42)], COPPER[2]); s.line((30, FLOOR - 44), (52, FLOOR - 40), O, 5); s.line((30, FLOOR - 44), (52, FLOOR - 40), COPPER[2], 3); s.line((53, FLOOR - 40), (59, FLOOR - 17), O, 5); s.line((53, FLOOR - 40), (59, FLOOR - 17), COPPER[2], 3)
    s.barrel(54, FLOOR + 8, 12, 15); s.px(59, FLOOR - 15 + (s.f * 2) % 8, FIRE[3]); s.px(59, FLOOR - 14 + (s.f * 2) % 8, FIRE[2])
    s.shelf(84, 24, 40)
    for i in range(4):  # jugs of the strong stuff
        x = 85 + i * 10; s.round(x, 14, 8, 9, PALE if i % 2 else STONE); s.flat(x + 2, 11, 4, 4, O); s.flat(x + 3, 11, 2, 3, WOOD[3]); [s.px(x + 2 + a, 19, O) for a in (0, 2, 4)]
    s.counter(80, 44); s.barney(92); s.flat(114, FLOOR - 18, 6, 7, O); s.flat(115, FLOOR - 17, 4, 5, YELLOW[2]); s.flat(115, FLOOR - 18, 4, 1, CLOTH[3]); s.flat(120, FLOOR - 16, 2, 3, O)
    for x, y in ((134, 0), (148, 0), (162, 0), (141, -12), (155, -12)): s.cask(x, FLOOR + 10 + y)


def furnisher(s):
    s.room([(104, 74, 96), (142, 106, 128), (170, 132, 152), (198, 164, 180)], "paper")
    s.window(130, 13); s.lantern(120)
    # a clock that really swings
    s.box(10, 12, 16, 54, WOOD); s.round(12, 14, 11, 11, CLOTH); s.line((17, 19), (17, 16), O); s.line((17, 19), (20, 20), O); s.flat(13, 30, 10, 24, O); a = [0, 2, 3, 2, 0, -2, -3, -2][s.f]; s.line((18, 31), (18 + a, 46), GOLD[2]); s.round(16 + a, 45, 4, 4, GOLD)
    # a cabinet with plates
    s.box(34, 16, 32, 50, PALE); s.flat(37, 20, 26, 18, O); s.flat(37, 28, 26, 1, PALE[2])
    for i in range(3): s.round(38 + i * 8, 21, 6, 6, (BLUE, CLOTH, RED)[i]); s.round(40 + i * 8, 31, 4, 5, (CLOTH, GREEN, CLOTH)[i])
    s.d.rectangle([37, 42, 49, 62], outline=PALE[0] + (255,)); s.d.rectangle([51, 42, 63, 62], outline=PALE[0] + (255,)); s.px(48, 52, GOLD[2]); s.px(52, 52, GOLD[2])
    s.flat(84, 11, 28, 18, O); s.flat(85, 12, 26, 16, GOLD[2]); s.flat(87, 14, 22, 12, BLUE[3]); s.flat(87, 21, 22, 5, BLUE[1]); s.poly([(94, 21), (104, 21), (102, 24), (96, 24)], WOOD[2]); s.poly([(99, 15), (99, 20), (94, 20)], CLOTH[3])
    s.counter(80, 40, PALE); s.barney(88); s.flat(110, FLOOR - 15, 8, 4, O); s.flat(111, FLOOR - 14, 6, 2, RED[2]); s.flat(108, FLOOR - 13, 3, 1, WOOD[3])
    s.box(132, FLOOR - 16, 3, 27, WOOD); s.box(132, FLOOR - 2, 17, 4, RED); s.pole(146, FLOOR + 3, 2, 8); s.box(133, FLOOR - 14, 1, 10, RED)  # a chair
    s.box(155, FLOOR - 3, 20, 3, WOOD); s.pole(157, FLOOR + 1, 2, 10); s.pole(171, FLOOR + 1, 2, 10); s.bottle(162, FLOOR - 4, BLUE, 1)


def iron_monger(s):
    s.room([(54, 56, 66), (76, 79, 90), (98, 102, 113), (122, 127, 138)], "stone", STONE)
    s.window(134, 13); s.lantern(122)
    # the forge
    s.box(12, 0, 20, 26, STONE); s.poly([(6, 40), (12, 24), (32, 24), (40, 40)], STONE[2]); s.box(6, 40, 34, 28, STONE); s.flat(11, 44, 24, 14, O); g = FIRE[0] if s.f % 2 else (170, 48, 20); s.flat(12, 53, 22, 5, g); s.fire(13, 56, 20); [s.flat(x, 57, 3, 2, IRON[0]) for x in range(12, 33, 5)]
    for x in range(8, 38, 8): s.flat(x, 62, 6, 1, STONE[1])
    for i in range(4): t = (s.f * 2 + i * 5) % 16; s.px(15 + i * 5 + t % 3, 42 - t, FIRE[2 if t < 9 else 0])
    # the anvil and its hammer
    s.barrel(50, FLOOR + 10, 13, 10); y = FLOOR - 9; s.poly([(44, y), (68, y), (66, y + 3), (60, y + 4), (60, y + 7), (63, y + 9), (51, y + 9), (54, y + 7), (54, y + 4), (48, y + 3)], IRON[2]); s.flat(47, y + 1, 19, 1, IRON[3])
    up = 6 if s.f in (6, 7) else 0; s.line((60, y - 5 - up), (71, y - 8 - up), WOOD[3], 2); s.box(56, y - 6 - up, 5, 4, IRON)
    if s.f == 0: [s.px(58 + a, y - 2 + b, FIRE[3]) for a, b in ((-5, -2), (-3, -4), (4, -5), (7, -1), (-7, 0))]
    for i in range(3):  # swords on the wall
        x = 84 + i * 11; s.flat(x, 12, 3, 17, O); s.flat(x + 1, 12, 1, 16, IRON[3]); s.flat(x - 2, 28, 7, 2, GOLD[1]); s.flat(x + 1, 30, 1, 4, WOOD[2])
    s.counter(80, 42); s.barney(90); s.balls(112, FLOOR - 11, 2)
    s.balls(132, FLOOR + 11, 4); s.box(163, FLOOR - 1, 11, 12, WOOD); [s.line((164 + i * 3, FLOOR - 2), (162 + i * 4, FLOOR - 15), IRON[3]) for i in range(4)]


def shipyard(s):
    s.room([(88, 78, 66), (124, 112, 94), (152, 138, 116), (178, 164, 140)], "plank", PALE)
    s.window(136, 12, 28, 18); s.lantern(124)
    # a hull on the slip, still showing its ribs
    s.poly([(4, 30), (74, 24), (66, 58), (22, 62)], WOOD[0]); [s.line((12 + i * 8, 29 - i // 2), (24 + i * 6, 60), PALE[2], 2) for i in range(8)]
    s.poly([(12, 45), (70, 42), (66, 58), (22, 62)], WOOD[2]); [s.line((16 + k * 2, 49 + k * 4), (69 - k, 46 + k * 4), WOOD[1]) for k in range(3)]; s.line((4, 30), (74, 24), O, 3); s.line((4, 30), (74, 24), WOOD[3]); s.pole(30, 62, 3, 9); s.pole(58, 60, 3, 11)
    # the crane
    s.pole(74, 8, 3, 60, PALE); s.line((75, 10), (44, 9), O, 4); s.line((75, 10), (44, 9), PALE[2], 2); a = [0, 1, 1, 1, 0, -1, -1, -1][s.f]; s.line((47, 11), (47 + a, 20), O); s.box(42 + a, 20, 11, 5, PALE)
    s.round(87, 11, 22, 22, WOOD); s.d.ellipse([91, 15, 104, 28], fill=(152, 138, 116, 255), outline=O + (255,)); s.line((98, 9), (98, 34), WOOD[3]); s.line((85, 22), (111, 22), WOOD[3]); s.line((89, 13), (107, 31), WOOD[3]); s.line((107, 13), (89, 31), WOOD[3]); s.round(96, 20, 4, 4, GOLD)
    s.counter(84, 42, PALE); s.barney(94); s.flat(116, FLOOR - 13, 11, 2, CLOTH[2]); s.flat(117, FLOOR - 13, 4, 1, BLUE[2])
    for i in range(4): s.box(134 + (i % 2) * 2, FLOOR + 8 - i * 4, 36, 2, PALE)
    s.line((150, FLOOR - 7), (166, FLOOR - 9), IRON[3], 2); s.box(165, FLOOR - 11, 4, 5, WOOD)


def tailor(s):
    s.room([(150, 104, 52), (190, 142, 78), (216, 172, 104), (236, 200, 140)], "paper")
    s.window(134, 13); s.lantern(120)
    # shirts on a rail, stirring a little
    s.flat(6, 13, 62, 2, O); s.flat(6, 12, 62, 1, GOLD[2]); s.pole(6, 12, 1, 55); s.pole(67, 12, 1, 55)
    for i, r in enumerate((RED, BLUE, GREEN, PURPLE)): a = 1 if (s.f + i * 2) % 8 < 3 else 0; s.line((16 + i * 13, 13), (16 + i * 13, 17), IRON[3]); s.shirt(10 + i * 13 + a, 17, r)
    s.crate(12, FLOOR + 11, 18, 11); s.roll(36, FLOOR + 11, 24, RED); s.roll(45, FLOOR + 11, 28, BLUE); s.roll(54, FLOOR + 11, 22, YELLOW)
    s.shelf(82, 21, 32); s.poly([(84, 20), (100, 20), (97, 15), (95, 11), (89, 11), (87, 15)], IRON[1]); s.flat(87, 16, 11, 2, GOLD[2]); s.poly([(101, 20), (113, 20), (111, 15), (107, 13), (103, 15)], RED[2])  # hats
    s.counter(80, 42, PALE); s.barney(90); s.flat(112, FLOOR - 16, 9, 5, O); s.flat(113, FLOOR - 15, 7, 3, PURPLE[2]); s.line((82, FLOOR - 13), (88, FLOOR - 12), IRON[3])
    # the captain's coat on its stand
    x = 150; s.pole(x + 1, FLOOR - 2, 2, 13); s.flat(x - 4, FLOOR + 10, 12, 2, O); s.poly([(x - 6, FLOOR - 24), (x + 9, FLOOR - 24), (x + 12, FLOOR - 18), (x + 9, FLOOR - 9), (x + 12, FLOOR + 4), (x - 9, FLOOR + 4), (x - 6, FLOOR - 9), (x - 9, FLOOR - 18)], BLUE[1]); s.flat(x, FLOOR - 22, 3, 25, CLOTH[2]); [s.px(x - 2, y, GOLD[2]) or s.px(x + 4, y, GOLD[2]) for y in range(FLOOR - 20, FLOOR + 2, 4)]; s.flat(x - 6, FLOOR - 11, 16, 2, RED[2]); s.round(x - 1, FLOOR - 31, 5, 6, PALE)


def weavery(s):
    s.room([(74, 104, 100), (106, 142, 134), (134, 170, 160), (166, 198, 188)], "plank")
    s.window(134, 13); s.lantern(122)
    # the loom
    s.pole(8, 12, 3, 58); s.pole(44, 12, 3, 58); s.box(6, 14, 43, 3, WOOD); s.box(8, 50, 39, 4, WOOD); [s.flat(x, 18, 1, 31, CLOTH[3]) for x in range(13, 43, 3)]
    n = [0, 1, 2, 3, 4, 5, 6, 7][s.f]; s.flat(12, 34, 31, 15, RED[2]); [s.flat(12, y, 31, 1, YELLOW[2]) for y in (37, 43)]; [s.px(x, 40, CLOTH[3]) for x in range(13, 43, 3)]; s.flat(12 + n * 3, 32, 8, 2, O); s.flat(13 + n * 3, 32, 6, 1, WOOD[3])
    # the spinning wheel
    cx, cy = 66, 42; s.d.ellipse([cx - 11, cy - 11, cx + 11, cy + 11], outline=O + (255,), width=4); s.d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], outline=WOOD[3] + (255,), width=2)
    for k in range(4): t = math.pi / 4 * k + s.f * math.pi / 32; s.line((round(cx - 9 * math.cos(t)), round(cy - 9 * math.sin(t))), (round(cx + 9 * math.cos(t)), round(cy + 9 * math.sin(t))), WOOD[2])
    s.round(cx - 2, cy - 2, 4, 4, GOLD); s.line((cx, cy + 3), (cx - 6, FLOOR + 10), WOOD[1], 2); s.line((cx, cy + 3), (cx + 7, FLOOR + 10), WOOD[1], 2)
    s.shelf(86, 24, 32); [s.round(87 + i * 8, 17, 6, 6, r) for i, r in enumerate((YELLOW, PURPLE, CLOTH, GREEN))]
    s.counter(84, 42); s.barney(94); s.roll(118, FLOOR - 11, 10, BLUE)
    for i, r in enumerate((CLOTH, RED, GREEN, YELLOW, PURPLE)): s.roll(134 + i * 8, FLOOR + 11, 20 + (i * 7) % 11, r)


def estate_agent(s):
    s.room([(56, 78, 104), (84, 112, 144), (110, 140, 172), (144, 172, 200)], "paper")
    s.window(136, 13); s.lantern(124)
    # the chart of the islands, with what's for sale
    s.flat(8, 10, 62, 36, O); s.flat(9, 11, 60, 34, WOOD[2]); s.flat(11, 13, 56, 30, BLUE[3]); [s.flat(12 + (i * 17) % 50, 15 + (i * 7) % 26, 3, 1, CLOTH[3]) for i in range(8)]
    for x, y, w, h in ((16, 17, 14, 8), (38, 15, 20, 10), (24, 30, 16, 9), (48, 30, 14, 9)): s.d.ellipse([x, y, x + w, y + h], fill=PALE[3] + (255,), outline=PALE[1] + (255,)); s.d.ellipse([x + 3, y + 2, x + w - 3, y + h - 3], fill=GREEN[2] + (255,))
    for i, (x, y) in enumerate(((22, 18), (47, 16), (31, 31), (54, 31))): up = 1 if s.f // 2 == i else 0; s.flat(x, y - up, 1, 4, O); s.flat(x - 1, y - 2 - up, 3, 3, RED[2])
    s.crate(10, FLOOR + 11, 18, 13)
    s.poly([(34, FLOOR + 1), (44, FLOOR - 8), (54, FLOOR + 1)], RED[2]); s.box(37, FLOOR + 1, 14, 10, CLOTH); s.flat(42, FLOOR + 5, 4, 6, WOOD[1]); s.flat(38, FLOOR + 3, 3, 3, BLUE[2])  # a model house
    s.poly([(58, FLOOR + 3), (66, FLOOR - 4), (74, FLOOR + 3)], GREEN[1]); s.box(60, FLOOR + 3, 12, 8, PALE); s.flat(64, FLOOR + 6, 4, 5, WOOD[0])
    s.flat(86, 11, 1, 5, O); s.flat(106, 11, 1, 5, O); s.box(83, 16, 27, 15, PALE); s.poly([(90, 23), (96, 18), (103, 23)], RED[2]); s.flat(92, 23, 9, 6, CLOTH[3]); s.flat(95, 25, 3, 4, WOOD[1])
    s.counter(82, 44); s.barney(92); s.flat(114, FLOOR - 14, 10, 3, CLOTH[2]); s.flat(115, FLOOR - 13, 7, 1, CLOTH[0]); s.line((122, FLOOR - 12), (126, FLOOR - 20), CLOTH[3])
    s.round(142, FLOOR - 14, 17, 17, BLUE); [s.d.ellipse([144 + (a + s.f) % 10, FLOOR - 12 + b, 148 + (a + s.f) % 10, FLOOR - 9 + b], fill=GREEN[2] + (255,)) for a, b in ((0, 1), (5, 6))]; s.d.arc([139, FLOOR - 17, 161, FLOOR + 5], 40, 230, fill=GOLD[2] + (255,)); s.pole(150, FLOOR + 5, 2, 5); s.flat(145, FLOOR + 10, 12, 2, O)  # a globe
    s.plant(166, FLOOR + 11)


def boat():
    im = Image.new("RGBA", (11, 9)); d = ImageDraw.Draw(im)
    d.line([(5, 0), (5, 6)], fill=O + (255,)); d.polygon([(6, 1), (9, 5), (6, 5)], fill=CLOTH[3] + (255,)); d.polygon([(4, 1), (4, 5), (1, 5)], fill=RED[2] + (255,)); d.rectangle([1, 6, 9, 6], fill=WOOD[3] + (255,)); d.rectangle([2, 7, 8, 7], fill=WOOD[1] + (255,))
    return im


os.makedirs(OUT, exist_ok=True)
for draw in (apothecary, distillery, furnisher, iron_monger, shipyard, tailor, weavery, estate_agent):
    strip = Image.new("RGBA", (W * F, H))
    for f in range(F): s = Scene(f); draw(s); strip.paste(s.im, (f * W, 0))
    strip.quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(os.path.join(OUT, draw.__name__.replace("_", "-") + ".png"))
boat().save(os.path.join(OUT, "boat.png"))
