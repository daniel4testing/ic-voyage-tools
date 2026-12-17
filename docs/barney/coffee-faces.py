# Barney coffee faces (9.19). Body copied exactly from the header Barney (docs/barney/barney-master.svg);
# only eyes, expression and small props change (docs/BARNEY.md). Scene coordinates = the Dec 15 coffee artboard.
import re, json
import os
HERE = os.path.dirname(os.path.abspath(__file__))
master = open(os.path.join(HERE, 'barney-master.svg')).read()
body_parts = [m for m in re.findall(r'<(?:ellipse|polygon|line|path)[^>]*/>', master)]
# body without eyes (eyes are <g class="bn-eye">, not matched above); lip and outline must sit above the eyes
under = [p for p in body_parts if not p.startswith('<path d="M33 50') and not p.startswith('<path d="M14 84') and not p.startswith('<path d="M45 56')]
over = [p for p in body_parts if p.startswith('<path d="M33 50') or p.startswith('<path d="M14 84') or p.startswith('<path d="M45 56')]
OUT, WHITE, TEAR, STEAM = "#2a2208", "#ffffff", "#7fb4e8", "#9fb3bb"

def eye(cx, cy=45, dx=2.4, dy=0.5, lid=None, cls="bn-eye"):
    s = f'<g class="{cls}"><circle cx="{cx}" cy="{cy}" r="6.8" fill="{WHITE}" stroke="{OUT}" stroke-width="2.4"/>'
    s += f'<g class="bn-pupil"><circle cx="{cx+dx}" cy="{cy+dy}" r="3.3" fill="{OUT}"/><circle cx="{cx+dx+1}" cy="{cy+dy-1.3}" r="1" fill="{WHITE}"/></g>'
    if lid == "droop":   # upper lid down to the middle: sad and sleepy
        s += f'<path d="M{cx-7.4} {cy-0.6} A7 7 0 0 1 {cx+7.4} {cy-0.6} Z" fill="#c9caaf" stroke="{OUT}" stroke-width="2.2" stroke-linejoin="round"/>'
    if lid == "flat":    # flat lid, top third: grumpy
        s += f'<path d="M{cx-7.2} {cy-2.2} L{cx+7.2} {cy-2.2} A7.3 7.3 0 0 0 {cx-7.2} {cy-2.2} Z" fill="#c9caaf" stroke="{OUT}" stroke-width="2.2" stroke-linejoin="round"/>'
    return s + '</g>'

def barney(eyes, extra_over=""):
    return ('<g transform="translate(-4 6)">' + "".join(under) + eyes + "".join(over) + extra_over + '</g>')

ARM = (f'<path d="M58 47 Q66 40 72 45 Q76 49 80 50" fill="none" stroke="{OUT}" stroke-width="5.2" stroke-linecap="round"/>'
       f'<path d="M58 47 Q66 40 72 45 Q76 49 80 50" fill="none" stroke="#e8c9a0" stroke-width="3" stroke-linecap="round"/>')
def mug(x=78, y=46, full=False, steam=False):
    dx, dy = x - 78, y - 46
    t = lambda s: f'<g transform="translate({dx} {dy})">{s}</g>'
    s = (f'<path d="M96 54 q8 0 8 6 q0 6 -8 6" fill="none" stroke="{OUT}" stroke-width="5"/>'
         f'<path d="M96 54 q8 0 8 6 q0 6 -8 6" fill="none" stroke="#e6ecee" stroke-width="2.6"/>'
         f'<rect x="78" y="46" width="19" height="25" rx="3.5" fill="#e6ecee" stroke="{OUT}" stroke-width="2.6"/>'
         f'<rect x="78" y="56" width="19" height="5" fill="#d1b82a"/>'
         f'<rect x="78" y="46" width="19" height="25" rx="3.5" fill="none" stroke="{OUT}" stroke-width="2.6"/>')
    s += (f'<ellipse cx="87.5" cy="47.5" rx="8" ry="2" fill="#6b4320"/>' if full else
          f'<ellipse cx="87.5" cy="47.5" rx="8" ry="2" fill="#9fb3bb" opacity=".55"/>')   # empty: you see the bottom
    if steam:
        s += (f'<path d="M84 41 q-3 -4 0 -8 q3 -4 0 -8" fill="none" stroke="{STEAM}" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>'
              f'<path d="M91 41 q-3 -4 0 -8 q3 -4 0 -8" fill="none" stroke="{STEAM}" stroke-width="2.2" stroke-linecap="round" opacity="0.6"/>')
    return t(s)
HAND = f'<path d="M80 50 Q78 52 81 53" fill="#e8c9a0" stroke="{OUT}" stroke-width="1.6"/>'

VB = 'viewBox="2 14 108 84"'
faces = {}
# 1 Hungry: eyes locked on an empty mug held out, a little rumble beside the shell
faces["hungry"] = barney(eye(42.5, dx=4.6) + eye(57.5, dx=4.6)) + ARM + mug() + HAND
# 2 Sad: droopy lids, eyes down at the empty mug on the sand
faces["sad"] = barney(eye(42.5, dx=1.8, dy=2.4, lid="droop") + eye(57.5, dx=1.8, dy=2.4, lid="droop"),
    f'<path d="M35.5 38.5 L46.5 35" stroke="{OUT}" stroke-width="2.4" stroke-linecap="round"/><path d="M64.5 38.5 L53.5 35" stroke="{OUT}" stroke-width="2.4" stroke-linecap="round"/>') + mug(x=82, y=67)
# 3 Crying: eyes up and wet, one big tear running down the shell
faces["crying"] = barney(eye(42.5, dx=0.6, dy=-1.6) + eye(57.5, dx=0.6, dy=-1.6),
    f'<path class="bn-tear" d="M37.5 51 q-3.4 6 0 8 q3.4 -2 0 -8 Z" fill="{TEAR}" stroke="{OUT}" stroke-width="1.4" stroke-linejoin="round"/>') + mug(x=82, y=67)
# 4 Grumpy: flat lids, brows down, a puff of steam, holding the empty mug like a complaint
faces["grumpy"] = (barney(eye(42.5, dx=3.2, dy=0.8, lid="flat") + eye(57.5, dx=3.2, dy=0.8, lid="flat"),
    f'<path d="M35 35.5 L47.5 38.5" stroke="{OUT}" stroke-width="2.6" stroke-linecap="round"/><path d="M65 35.5 L52.5 38.5" stroke="{OUT}" stroke-width="2.6" stroke-linecap="round"/>') +
    ARM + mug() + HAND +
    f'<g class="bn-puff" fill="#e6ecee" stroke="{OUT}" stroke-width="1.4"><circle cx="66" cy="24" r="4"/><circle cx="72" cy="21" r="5"/><circle cx="78" cy="24" r="4"/></g>')
svgs = {k: f'<svg class="bn bn-coffee bn-{k}" {VB} aria-hidden="true">{v}</svg>' for k, v in faces.items()}
# Writes the BARNEY_COFFEE_* block of app/src/barney-faces.ts (between the markers). Approved by Pengybr, Dec 17.
ts = os.path.join(HERE, '..', '..', 'app', 'src', 'barney-faces.ts')
code = open(ts, encoding='utf-8').read()
start, end = '// --- coffee faces (generated by docs/barney/coffee-faces.py) ---', '// --- end coffee faces ---'
block = start + '\n' + '\n'.join(f'export const BARNEY_COFFEE_{k.upper()} = {json.dumps(v)};' for k, v in svgs.items()) + '\n' + end
code = code[:code.index(start)] + block + code[code.index(end) + len(end):] if start in code else code.rstrip('\n') + '\n\n// Barney coffee notes (1.6.0): hungry, sad, crying, grumpy. Body is the locked header Barney.\n' + block + '\n'
open(ts, 'w', encoding='utf-8').write(code)
print({k: len(v) for k, v in svgs.items()})
