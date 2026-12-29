#!/usr/bin/env python3
"""skin_art.py: builds the style sheets of the looks in assets/www from the templates in tools/: skin.css («مرسوم», 1.18.0) from skin.tpl.css,
skin-glass.css («زجاج») from skin-glass.tpl.css and, since 1.21.0, skin-console.css («كونسول») and skin-arcade.css («أركيد»), each from the shared
skin-pixel.tpl.css (the structure, all colours and widths read from variables) followed by the look's own template (its variables and decoration).

The look is drawn with plain CSS plus a few tiled SVG strips (the regional bands of the header and the trims of the summary card).
Those strips are made here, from the same geometry as the approved design previews, and pasted into the stylesheet as data
URIs (the page's CSP allows img-src data:). Nothing here runs on the phone; run it again after editing the template:

    python3 tools/skin_art.py            # writes assets/www/skin.css, skin-glass.css, skin-console.css and skin-arcade.css
    python3 tools/skin_art.py --check    # exits 1 when a file is not what its template(s) + art give

Three regions: n (نجدي: terracotta band, gold diamonds, cream crenellations), a (عسيري: Qatt stripes), j (جيزاني: waves and a jasmine garland).
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
WWW = os.path.join(ROOT, 'assets', 'www')
SKINS = [('drawn', ['skin.tpl.css'], 'skin.css'), ('glass', ['skin-glass.tpl.css'], 'skin-glass.css'),
         ('console', ['skin-pixel.tpl.css', 'skin-console.tpl.css'], 'skin-console.css'),
         ('arcade', ['skin-pixel.tpl.css', 'skin-arcade.tpl.css'], 'skin-arcade.css')]

INK, INKD, PAPER, PAPER2 = '#2C3E6B', '#172044', '#FFF7E0', '#FFFDF3'


def f(n):
    s = ('%.2f' % n).rstrip('0').rstrip('.')
    return s if s else '0'


def uri(svg):
    """A data URI for CSS url(): single quotes only inside the svg, the few unsafe characters escaped."""
    assert '"' not in svg, 'use single quotes inside the svg'
    s = svg.replace('\n', '').replace('%', '%25').replace('<', '%3C').replace('>', '%3E').replace('#', '%23')
    return 'url("data:image/svg+xml,' + s + '")'


def svg(w, h, body):
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 %s %s' width='%s' height='%s'>%s</svg>" % (f(w), f(h), f(w), f(h), body)


# ---------------------------------------------------------------- Najdi (n): terracotta band, gold diamonds, cream crenellations
def najdi_merlons():
    """26 x 30 tile, the crenellation (cream triangle with an ink outline) sitting on the ink base line."""
    b = (
        "<path d='M0 27 L13 1.6 L26 27 Z' fill='%s' stroke='%s' stroke-width='2.6' stroke-linejoin='round'/>" % (PAPER, INKD) +
        "<circle cx='13' cy='19' r='2.6' fill='#B5532F'/>" +
        "<path d='M0 28.25 H26' stroke='%s' stroke-width='3.5'/>" % INKD
    )
    return svg(26, 30, b)


def najdi_diamonds():
    """30 x 26 tile: a gold diamond outline over a gold line."""
    b = (
        "<path d='M0 12 l15 -9 l15 9 l-15 9 Z' fill='none' stroke='#F0B24A' stroke-width='2.2' stroke-linejoin='round' opacity='.9'/>" +
        "<path d='M0 24.5 H30' stroke='#F0B24A' stroke-width='3'/>"
    )
    return svg(30, 26, b)


def najdi_trim():
    """22 x 14: cream crenellations along the top edge of the summary panel."""
    return svg(22, 14, "<path d='M0 14 L11 1.5 L22 14 Z' fill='%s' opacity='.95'/>" % PAPER)


# ---------------------------------------------------------------- Asiri (a): Qatt stripes
def asiri_stripes():
    """240 x 52 tile: four stripes (red, gold, green, blue) with their small motifs, ink lines between, a heavy line at the foot."""
    w = 240
    st = [('#D9453A', 12), ('#F2B73B', 10), ('#3E9A68', 12), ('#3569B0', 12)]
    o = ''
    y = 2.0
    ys = []
    for i, (col, hh) in enumerate(st):
        o += "<rect x='0' y='%s' width='%d' height='%s' fill='%s'/>" % (f(y), w, f(hh), col)
        if i == 0:
            for x in range(0, w + 20, 20):
                o += "<path d='M%d %s l10 -9 l10 9 Z' fill='%s'/>" % (x, f(y + 12), PAPER2)
        if i == 1:
            for x in range(5, w + 20, 20):
                o += "<path d='M%d %s l5 -3.6 l5 3.6 l-5 3.6 Z' fill='%s'/>" % (x, f(y + 5), INKD)
        if i == 2:
            d = 'M0 %s' % f(y + 6)
            for x in range(0, w + 16, 16):
                d += ' l8 -4.5 l8 4.5'
            o += "<path d='%s' fill='none' stroke='%s' stroke-width='2.4' stroke-linejoin='round'/>" % (d, PAPER2)
        if i == 3:
            for x in range(0, w + 24, 24):
                o += "<path d='M%d %s l12 11 l12 -11 Z' fill='%s'/>" % (x, f(y), PAPER2)
        ys.append(y)
        y += hh
    for yy in ys:
        o += "<path d='M0 %s H%d' stroke='%s' stroke-width='2.2'/>" % (f(yy), w, INKD)
    o += "<path d='M0 %s H%d' stroke='%s' stroke-width='3.5'/>" % (f(y), w, INKD)
    return svg(w, y + 2, o), y + 2


def asiri_trim():
    """48 x 14 tile (three periods of 16): red, gold, green stripes with cream triangles."""
    w = 48
    o = "<rect x='0' y='0' width='%d' height='5' fill='#D9453A'/><rect x='0' y='5' width='%d' height='4' fill='#F2B73B'/><rect x='0' y='9' width='%d' height='5' fill='#3E9A68'/>" % (w, w, w)
    for x in range(0, w, 16):
        o += "<path d='M%d 5 l8 -5 l8 5 Z' fill='%s'/>" % (x, PAPER)
    return svg(w, 14, o)


# ---------------------------------------------------------------- Jizani (j): waves and a garland of jasmine
def jasmine(x, y, s, rot):
    o = "<g transform='translate(%s %s) rotate(%s) scale(%s)'>" % (f(x), f(y), f(rot), f(s))
    for i in range(5):
        o += "<ellipse cx='0' cy='-6.2' rx='3.6' ry='5.6' transform='rotate(%d)' fill='%s' stroke='%s' stroke-width='1.8'/>" % (i * 72, PAPER2, INKD)
    return o + "<circle r='2.8' fill='#EDBB4B' stroke='%s' stroke-width='1.6'/></g>" % INKD


def leaf(x, y, s, rot):
    return "<path transform='translate(%s %s) rotate(%s) scale(%s)' d='M0 0 C4 -3 10 -3 13 0 C10 3 4 3 0 0 Z' fill='#3E9A68' stroke='%s' stroke-width='1.8' stroke-linejoin='round'/>" % (f(x), f(y), rot, s, INKD)


def jizani_waves():
    """40 x 42 tile: two rows of wave line in light blue (the second one fainter), sitting above the band's foot."""
    d1 = 'M0 12'
    for _ in range(1):
        d1 += ' q10 -10 20 0 t20 0'
    d2 = 'M-20 28'
    for _ in range(2):
        d2 += ' q10 -10 20 0 t20 0'
    b = (
        "<path d='%s' fill='none' stroke='#86C5F2' stroke-width='3.4' stroke-linecap='round' opacity='.95'/>" % d1 +
        "<path d='%s' fill='none' stroke='#86C5F2' stroke-width='2.6' stroke-linecap='round' opacity='.6'/>" % d2
    )
    return svg(40, 42, b)


def jizani_garland():
    """96 x 44 tile: the swag of leaves and jasmine that hangs from the band's lower edge (ink line on top). Four flowers per swag, one on each seam."""
    sw, dip = 96.0, 30.0
    e = 3.0          # the edge sits 3 px from the top of the tile (the ink line lives there)
    def P(t):
        return (2 * (1 - t) * t * (sw / 2) + t * t * sw, (1 - t) * (1 - t) * e + 2 * (1 - t) * t * (e + dip) + t * t * e)
    stem = "M0 %s Q%s %s %s %s" % (f(e), f(sw / 2), f(e + dip), f(sw), f(e))
    leaves, flowers = '', ''
    for t in (0.1, 0.3, 0.5, 0.7, 0.9):
        p = P(t)
        leaves += leaf(p[0], p[1] + 3, 1.5, 62) + leaf(p[0], p[1] + 3, 1.5, 118)
    for k, t in enumerate((0.25, 0.5, 0.75)):
        p = P(t)
        flowers += jasmine(p[0], p[1] + 2, 0.8, k * 29 + 9)
    for xx in (0, sw):
        flowers += jasmine(xx, e + 1, 0.86, 0)
    b = "<path d='M0 %s H%s' stroke='%s' stroke-width='3.5'/>" % (f(e - 1.25), f(sw), INKD)
    b += "<path d='%s' fill='none' stroke='#2F7D52' stroke-width='3.2' stroke-linecap='round'/>" % stem + leaves + flowers
    return svg(sw, 46, b)


def jizani_trim():
    """24 x 14: light-blue scallops along the top edge of the summary panel."""
    return svg(24, 14, "<path d='M0 0 a12 12 0 0 0 24 0 Z' fill='#86C5F2' opacity='.9'/>")


# ---------------------------------------------------------------- the pixel camel (1.21.0): the one character of the two arcade looks, drawn here on a 24 x 18 grid
CAMEL_W, CAMEL_H = 24, 18
CAMEL_PAL = {'b': '#E8B25C', 's': '#C4843A', 'e': '#1E1432', 'o': '#2A1B3D'}


def _fill(g, x0, y0, x1, y1, c):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            g[(x, y)] = c


def camel_grid(frame):
    """A dromedary facing left (the reading direction): body, one hump, a neck that rises to a small head, a tail and four legs.
    Frame 0 stands, frame 1 takes a step (the feet swap sides); the outline is added around whatever is drawn."""
    g = {}
    _fill(g, 8, 8, 19, 11, 'b')
    _fill(g, 12, 6, 16, 7, 'b')
    _fill(g, 13, 5, 15, 5, 'b')
    for i, (x0, x1) in enumerate([(6, 9), (5, 8), (4, 7), (4, 6)]):
        _fill(g, x0, 8 - i, x1, 8 - i, 'b')
    _fill(g, 2, 3, 5, 5, 'b')
    g[(1, 5)] = 'b'
    g[(1, 4)] = 'b'
    _fill(g, 8, 11, 19, 11, 's')
    _fill(g, 12, 7, 16, 7, 's')
    g[(20, 9)] = 'b'
    g[(21, 10)] = 'b'
    for i, x in enumerate([9, 12, 16, 19]):
        far = (i % 2 == 1) != (frame == 1)
        c = 's' if far else 'b'
        _fill(g, x, 12, x, 14, c)
        g[(x + (1 if far else -1) if frame == 1 else x, 15)] = c
    g[(3, 4)] = 'e'
    out = dict(g)
    for (x, y) in list(g):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in g:
                out[(x + dx, y + dy)] = 'o'
    return out


def pixels_svg(cells, pal, w, h, ox=0):
    """One path per colour: a run of cells in a row is one rectangle. shape-rendering crispEdges keeps every pixel sharp."""
    paths = {}
    rows = {}
    for (x, y), c in cells.items():
        rows.setdefault((y, c), []).append(x)
    for (y, c), xs in sorted(rows.items()):
        xs.sort()
        i = 0
        while i < len(xs):
            j = i
            while j + 1 < len(xs) and xs[j + 1] == xs[j] + 1:
                j += 1
            paths.setdefault(c, []).append('M%d %dh%dv1h-%dz' % (xs[i] + ox, y, j - i + 1, j - i + 1))
            i = j + 1
    body = ''.join("<path fill='%s' d='%s'/>" % (pal[c], ''.join(d)) for c, d in sorted(paths.items()))
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 %d %d' width='%d' height='%d' shape-rendering='crispEdges'>%s</svg>" % (w, h, w, h, body)


def camel_sheet():
    """Both frames side by side (48 x 18): the header walks the camel by moving this strip in two steps."""
    cells = {}
    for k in (0, 1):
        for (x, y), c in camel_grid(k).items():
            cells[(x + k * CAMEL_W, y)] = c
    return pixels_svg(cells, CAMEL_PAL, CAMEL_W * 2, CAMEL_H)


def camel_path(frame=0):
    """The same camel as bare path data per colour, for the tiny pictures in the look picker (skin.js)."""
    cells = camel_grid(frame)
    rows = {}
    for (x, y), c in cells.items():
        rows.setdefault((y, c), []).append(x)
    paths = {}
    for (y, c), xs in sorted(rows.items()):
        xs.sort()
        i = 0
        while i < len(xs):
            j = i
            while j + 1 < len(xs) and xs[j + 1] == xs[j] + 1:
                j += 1
            paths.setdefault(c, []).append('M%d %dh%dv1h-%dz' % (xs[i], y, j - i + 1, j - i + 1))
            i = j + 1
    return {c: ''.join(d) for c, d in paths.items()}


def expand_dark(css, skin='drawn'):
    """A block between /*DARK*/ and /*END*/ is written once with the prefix ~N and comes out twice: for an explicit dark theme and,
    inside prefers-color-scheme:dark, for every page that did not ask for the light theme (the same two routes the page's own tokens take)."""
    def one(m):
        body = m.group(1)
        a = body.replace('~N', 'html[data-skin="%s"][data-theme="dark"]' % skin)
        b = body.replace('~N', 'html[data-skin="%s"]:not([data-theme="light"])' % skin)
        return a + '@media (prefers-color-scheme:dark){' + b + '}\n'
    out = re.sub(r'/\*DARK\*/(.*?)/\*END\*/\n?', one, css, flags=re.S)
    assert '~N' not in out and 'DARK' not in out
    return out


def build(skin, tpls):
    stripes, stripes_h = asiri_stripes()
    art = {
        'CAMEL_SHEET': uri(camel_sheet()),
        'N_MERLONS': uri(najdi_merlons()), 'N_DIAMONDS': uri(najdi_diamonds()), 'N_TRIM': uri(najdi_trim()),
        'A_STRIPES': uri(stripes), 'A_STRIPES_H': f(stripes_h), 'A_TRIM': uri(asiri_trim()),
        'J_WAVES': uri(jizani_waves()), 'J_GARLAND': uri(jizani_garland()), 'J_TRIM': uri(jizani_trim()),
    }
    css = ''
    for tpl in tpls:
        with open(os.path.join(HERE, tpl), encoding='utf8') as fh:
            css += fh.read().rstrip('\n') + '\n'
    css = expand_dark(css, skin)
    css = css.replace('~~', 'html[data-skin="%s"]' % skin)
    for k, v in art.items():
        css = css.replace('@@' + k + '@@', v)
    assert '@@' not in css, 'unfilled placeholder in %s' % ', '.join(tpls)
    assert '~' not in css.replace('url("data:', ''), 'unexpanded prefix in %s' % ', '.join(tpls)
    return css


def main():
    bad = 0
    for skin, tpls, out in SKINS:
        css = build(skin, tpls)
        path = os.path.join(WWW, out)
        if '--check' in sys.argv:
            cur = open(path, encoding='utf8').read() if os.path.exists(path) else ''
            if cur != css:
                print('%s is out of date: run python3 tools/skin_art.py' % out)
                bad = 1
            else:
                print('%s is up to date (%d bytes)' % (out, len(css.encode('utf8'))))
            continue
        with open(path, 'w', encoding='utf8') as fh:
            fh.write(css)
        print('wrote %s (%d bytes)' % (path, len(css.encode('utf8'))))
    sys.exit(bad)


if __name__ == '__main__':
    main()
