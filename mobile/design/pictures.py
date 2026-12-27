"""The product pictures of the app: flat 2D front views, drawn as SVG.  python design/pictures.py
Needs Pillow and resvg_py. They stand in until the client sends real photos (docs/info.md Q11).
"""
import io, math, os, re
import resvg_py
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/products')
INK, MID, STEEL, PALE, EDGE, CREAM, RED = '#26262A', '#45454B', '#9AA1A8', '#D5D9DD', '#B9B2A4', '#F6F2E9', '#C62026'


def rect(x, y, w, h, fill, r=0, more=''):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {more}/>'


def ring(x, y, r, fill='none', line=None, w=0, more=''):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" ' + (f'stroke="{line}" stroke-width="{w}" ' if line else '') + f'{more}/>'


def path(d, fill='none', line=None, w=0, more=''):
    return f'<path d="{d}" fill="{fill}" ' + (f'stroke="{line}" stroke-width="{w}" ' if line else '') + f'{more}/>'


def turned(what, n, x, y, start=0):
    return ''.join(f'<g transform="rotate({start + 360 * i / n} {x} {y})">{what}</g>' for i in range(n))


def coil(colour, dark, light):
    x, y = 310, 292
    tail = f'M{x + 238} {y + 40} C{x + 262} 470 {x + 236} 590 {x + 90} 592 L{x + 4} 592'
    s = path(tail, line=dark, w=30) + path(tail, line=colour, w=24)
    s += path(f'M{x + 6} 592 h-52', line='#A8602A', w=17) + path(f'M{x + 6} 588 h-52', line='#DB9254', w=6)
    s += ring(x, y, 180, line=dark, w=172)
    for i in range(9):
        r = 103 + i * 19.2
        s += ring(x, y, r, line=colour, w=15.6)
        s += path(f'M{x - r * .94:.1f} {y - r * .34:.1f} A{r} {r} 0 0 1 {x - r * .34:.1f} {y - r * .94:.1f}', line=light, w=4,
                  more='stroke-linecap="round"')
    return s + turned(rect(x - 21, y - 276, 42, 196, CREAM, 8, f'stroke="{EDGE}" stroke-width="3"')
                      + rect(x + 7, y - 273, 11, 190, '#E4DDCE', 4), 3, x, y)


def words(text, y, size, fill=INK):
    return f'<text x="310" y="{y}" font-family="DM Sans" font-weight="700" font-size="{size}" text-anchor="middle" fill="{fill}">{text}</text>'


def lsh(*colours):
    """Low smoke: the coil has a round paper label over its middle."""
    return coil(*colours) + ring(310, 292, 112, CREAM, EDGE, 4) + ring(310, 292, 96, line=colours[0], w=6) + words('FR-LSH', 304, 46) + words('LOW SMOKE', 334, 19, '#595958')


def hffr(*colours):
    """Halogen free: a wide paper band around the coil."""
    return coil(*colours) + rect(28, 226, 564, 132, CREAM, 10, f'stroke="{EDGE}" stroke-width="4"') + rect(28, 240, 564, 9, colours[0]) + rect(28, 335, 564, 9, colours[0]) + words('HFFR', 318, 74)


def solar(colour, dark, light):
    """Sold by the metre, so it comes on a drum, seen from the side."""
    s = path('M430 470 C520 500 566 520 566 596 L470 596', line=dark, w=28) + path('M430 470 C520 500 566 520 566 596 L470 596', line=colour, w=22) + path('M472 596 h-48', line='#DB9254', w=15)
    s += rect(150, 110, 340, 400, dark)
    for i in range(14):
        s += rect(150, 113 + i * 28.3, 340, 24, colour, 10) + rect(166, 118 + i * 28.3, 120, 4.5, light, 2)
    for x in (112, 470):
        s += rect(x, 44, 58, 532, '#D8B07A', 14, 'stroke="#A67C43" stroke-width="4"') + rect(x + 36, 50, 14, 520, '#C2965B', 6)
    return s + rect(214, 236, 212, 138, CREAM, 10, f'stroke="{EDGE}" stroke-width="4"') + f'<g transform="translate(10 0)">{words("SOLAR DC", 298, 35)}{words("per metre", 338, 24, "#595958")}</g>'


def grille(x, y, r, line, w, spokes, rings):
    s = turned(path(f'M{x} {y - 40} V{y - r}', line=line, w=w), spokes, x, y)
    return s + ''.join(ring(x, y, r * (i + 1) / (rings + 1) + 14, line=line, w=w) for i in range(rings))


def blades(x, y, r, n, fill, shade, start=0):
    b = f'M{x - 14} {y - 30} C{x - r * .55} {y - r * .5} {x - r * .42} {y - r} {x + r * .08} {y - r} C{x + r * .4} {y - r * .96} {x + r * .3} {y - r * .45} {x + 22} {y - 26} Z'
    fold = f'M{x + 22} {y - 26} C{x + r * .3} {y - r * .45} {x + r * .4} {y - r * .96} {x + r * .08} {y - r} C{x + r * .2} {y - r * .8} {x + r * .14} {y - r * .4} {x + 4} {y - 28} Z'
    return turned(path(b, fill) + path(fold, shade), n, x, y, start)


def circulator():
    x, y = 320, 232
    s = rect(304, 420, 32, 150, STEEL) + rect(322, 420, 14, 150, '#7E858C') + rect(290, 418, 60, 44, INK, 8)
    s += path('M176 612 C176 578 240 562 320 562 C400 562 464 578 464 612 Z', INK) + path('M196 600 C214 578 262 570 320 570', line=MID, w=5)
    s += ring(x, y, 200, '#F1F3F4') + blades(x, y, 178, 3, '#B4BAC0', '#939AA1', 20)
    s += grille(x, y, 200, '#5B6168', 2.6, 24, 6) + ring(x, y, 201, line=INK, w=13)
    return s + ring(x, y, 46, RED) + ring(x, y, 46, line='#8E1319', w=5) + ring(x, y, 17, '#E45A5F')


def exhaust():
    s = rect(60, 60, 520, 520, '#C4C9CE', 14) + rect(60, 60, 520, 520, 'none', 14, 'stroke="#8B9299" stroke-width="6"')
    s += ring(320, 320, 226, '#8B9299') + ring(320, 320, 214, '#34383D') + blades(320, 320, 196, 5, '#C9CED3', '#A5ACB3', 12)
    s += grille(320, 320, 214, '#EEF0F2', 3.2, 12, 5)
    s += ring(320, 320, 44, INK) + ring(320, 320, 16, MID)
    return s + ''.join(ring(a, b, 13, '#5B6168') + path(f'M{a - 7} {b} h14', line='#C4C9CE', w=3) for a in (92, 548) for b in (92, 548))


def cooler():
    line = f'stroke="{EDGE}" stroke-width="5"'
    s = ''.join(rect(a, 576, 26, 20, MID, 4) + ring(a + 13, 602, 17, INK) + ring(a + 13, 602, 6, STEEL) for a in (166, 448))
    s += rect(136, 34, 368, 546, CREAM, 22, line) + rect(136, 414, 368, 5, EDGE)
    s += rect(160, 58, 320, 74, INK, 12) + rect(178, 76, 104, 38, '#A9E3F2', 5)
    s += ''.join(ring(a, 95, 24, PALE) + rect(a - 3.5, 74, 7, 24, INK, 3) for a in (358, 432))
    s += rect(160, 148, 320, 250, INK, 12)
    s += ''.join(rect(174, 162 + i * 25.4, 292, 14, '#A7ADB4', 4) for i in range(9)) + ''.join(rect(174 + 73 * i - 3, 160, 6, 226, INK) for i in (1, 2, 3))
    return s + rect(168, 444, 116, 24, RED, 5) + rect(440, 440, 22, 112, '#DCEFF6', 6, f'stroke="{EDGE}" stroke-width="3"') + rect(443, 486, 16, 63, '#5DB4DC', 4)


def leds(x, y, w, h, cols, rows):
    s = rect(x, y, w, h, '#FFF6DC', 10)
    a, b = w / cols, h / rows
    return s + ''.join(rect(x + i * a + a / 2 - 10, y + j * b + b / 2 - 10, 20, 20, '#FFD777', 5) + rect(x + i * a + a / 2 - 5, y + j * b + b / 2 - 5, 10, 10, '#FFF9EA', 2)
                       for i in range(cols) for j in range(rows))


def flood():
    s = path('M58 300 V520 a24 24 0 0 0 24 24 H558 a24 24 0 0 0 24 -24 V300', line=STEEL, w=22) + rect(286, 533, 68, 22, '#7E858C', 4)
    s += rect(84, 118, 472, 356, INK, 26) + rect(98, 132, 444, 328, 'none', 18, f'stroke="{MID}" stroke-width="5"') + leds(124, 158, 392, 276, 8, 6)
    return s + ''.join(ring(a, 300, 26, INK) + ring(a, 300, 26, line=STEEL, w=5) + rect(a - 13, 296, 26, 8, STEEL, 3) for a in (58, 582))


def street(two=False):
    # Seen from below, at an angle so it fills the square. The 100 W light has two parts with LEDs.
    s = rect(470, 288, 150, 64, STEEL, 8) + rect(470, 326, 150, 26, '#7E858C', 8)
    s += rect(396, 262, 128, 116, INK, 16) + ''.join(ring(a, b, 8, STEEL) for a in (430, 490) for b in (290, 350))
    s += path('M60 226 H372 a40 40 0 0 1 40 40 V374 a40 40 0 0 1 -40 40 H60 a40 40 0 0 1 -40 -40 V266 a40 40 0 0 1 40 -40 Z', INK)
    s += rect(34, 240, 364, 160, 'none', 28, f'stroke="{MID}" stroke-width="5"')
    s += leds(54, 260, 152, 120, 4, 3) + leds(226, 260, 152, 120, 4, 3) if two else leds(56, 262, 318, 116, 8, 3)
    return f'<g transform="rotate(-24 320 320)">{s}</g>'


def sensor():
    s = ring(320, 320, 262, '#EAE5DA', EDGE, 6) + ring(320, 320, 206, CREAM, EDGE, 4)
    s += ''.join(ring(320, 320, r, line='#D6CFC0', w=5) for r in (160, 120, 80)) + ring(320, 320, 30, INK) + ring(320, 320, 11, MID)
    return s + ''.join(ring(a, 320, 13, '#C9C2B3') + path(f'M{a - 7} 320 h14', line='#8E8778', w=3) for a in (86, 554)) + ring(320, 554, 11, '#E5484D')


def panel():
    line = f'stroke="{EDGE}" stroke-width="5"'
    s = rect(132, 566, 376, 40, INK, 6) + rect(120, 34, 400, 536, '#EDEAE2', 12, line) + rect(144, 58, 352, 488, CREAM, 8, 'stroke="#D6CFC0" stroke-width="4"')
    s += ''.join(ring(a, 98, 19, c, '#6B6B6B', 5) for a, c in ((254, '#E5484D'), (320, '#F2C230'), (386, '#3E9BDC')))
    for a in (184, 340):
        s += rect(a, 138, 116, 104, INK, 8) + rect(a + 9, 147, 98, 86, '#FFFFFF', 4)
        s += path(f'M{a + 26} 206 A34 34 0 0 1 {a + 90} 206', line=MID, w=5) + path(f'M{a + 58} 220 L{a + 72} 176', line=RED, w=5) + ring(a + 58, 220, 6, INK)
    s += rect(256, 278, 128, 136, INK, 14) + rect(292, 300, 56, 92, RED, 8) + rect(292, 300, 56, 40, '#E5484D', 8)
    s += ''.join(rect(232, 446 + i * 20, 176, 9, '#8E8778', 4) for i in range(4))
    return s + rect(462, 288, 18, 68, INK, 7) + path('M196 318 L222 364 H170 Z', '#F2C230', INK, 5, 'stroke-linejoin="round"') + path('M199 330 l-8 16 h9 l-3 11', line=INK, w=4)


WIRES = {
    'red': ('#C62026', '#861016', '#E9666B'), 'black': ('#38383C', '#141416', '#75757C'),
    'blue': ('#1F5FAE', '#113B70', '#6BA0DE'), 'yellow': ('#EDBC13', '#AB8200', '#FCE488'),
    'green': ('#23824A', '#12522C', '#68BC8A'),
}
PICTURES = {
    **{f'coil_{c}': coil(*v) for c, v in WIRES.items()},
    **{f'lsh_{c}': lsh(*WIRES[c]) for c in ('red', 'black', 'blue')},
    **{f'hffr_{c}': hffr(*WIRES[c]) for c in ('black', 'blue')},
    **{f'solar_{c}': solar(*WIRES[c]) for c in ('red', 'black')},
    'street2': street(True),
    'circulator': circulator(), 'exhaust': exhaust(), 'cooler': cooler(), 'flood': flood(), 'street': street(),
    'sensor': sensor(), 'panel': panel(),
}
# The same wires without their loose end: on a stage the app draws that end itself, down to the next step.
PICTURES |= {f'{n}_bare': re.sub(r'^(<path[^>]*/>){%d}' % (3 if n.startswith('solar') else 4), '', b)
             for n, b in PICTURES.items() if n.split('_')[0] in ('coil', 'lsh', 'hffr', 'solar')}
for name, body in PICTURES.items():
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640" width="640" height="640">{body}</svg>'
    Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=svg, font_files=[f'{OUT}/../fonts/DMSans-Bold.ttf'])))).convert('RGBA').save(f'{OUT}/{name}.webp', lossless=True, method=6)
