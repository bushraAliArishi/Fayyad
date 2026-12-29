#!/usr/bin/env python3
"""Art and CSS for the "identity" (الطابع) setting: Najdi, Jazani, or a mix of both.
Everything is drawn here as small SVGs and inlined as data URIs, so nothing is downloaded and nothing needs a licence.
patch_app.py runs this file (runpy) and takes SPRIG, THEME and KZS from it.

What is drawn
- Najdi (n): the lavender "khuzama" sprig, the gold triangle band, white diamond lattice (as before)
- Jazani (j): basil, rose, marigold and jasmine sprigs, the flower-men garland ("عصابة الورد") as a braided band,
  and a brighter lattice borrowed from the colour of Asiri wall painting (Al-Qatt Al-Asiri)
- mix (m): lavender next to flowers, a band that alternates a gold triangle with a garland piece, the white lattice with warm accents
The page picks one with <html data-id="n|j|m"> (identity.js). Without the attribute the Najdi look shows."""
import math


def _u(svg):
    return 'url("data:image/svg+xml,' + svg.replace('%', '%25').replace('#', '%23').replace('<', '%3C').replace('>', '%3E') + '")'


def _mix(a, b, t):
    return '#%02X%02X%02X' % tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def _sprig():
    p = ["<path d='M32 127C31 104 33 76 32 22' fill='none' stroke='#3DAA72' stroke-width='2.4' stroke-linecap='round'/>",
         "<path d='M32 124C22 116 15 103 13 88C23 96 30 108 32 124Z' fill='#2E9B67'/>",
         "<path d='M32 124C42 118 49 106 52 93C42 99 34 110 32 124Z' fill='#35A874'/>"]
    n = 9
    for i in range(n):
        t = i / (n - 1); y = 84 - t * 62; sc = 1 - .38 * t; d = 4.6 * sc + 1.6
        col = _mix((133, 104, 210), (207, 192, 248), t); mid = _mix((160, 134, 226), (224, 214, 252), t)
        for sd in (-1, 1):
            cx = 32 + sd * d
            p.append("<ellipse cx='%.1f' cy='%.1f' rx='%.2f' ry='%.2f' transform='rotate(%d %.1f %.1f)' fill='%s'/>" % (cx, y, 4.3 * sc, 6.2 * sc, sd * 30, cx, y, col))
        p.append("<ellipse cx='32' cy='%.1f' rx='%.2f' ry='%.2f' fill='%s'/>" % (y + 3.4 * sc, 3.4 * sc, 5.2 * sc, mid))
    p.append("<ellipse cx='32' cy='19.5' rx='2' ry='3.4' fill='#DCD2FB'/>")
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 128'>" + ''.join(p) + "</svg>"


# ---------------------------------------------------------------- small drawing helpers
G1, G2, G3 = '#2E9B67', '#35A874', '#3DAA72'      # greens (the same three the lavender sprig uses)
ROSE, ROSE2, ROSE3 = '#E4506E', '#F27C95', '#B8304E'
GOLD, GOLD2, GOLD3 = '#F2B134', '#F8D060', '#DE8A1C'
WHITE, CREAM = '#FFFFFF', '#FFF6DC'


def _ell(x, y, rx, ry, rot, col):
    return "<ellipse cx='%.2f' cy='%.2f' rx='%.2f' ry='%.2f' transform='rotate(%.0f %.2f %.2f)' fill='%s'/>" % (x, y, rx, ry, rot, x, y, col)


def _circ(x, y, r, col):
    return "<circle cx='%.2f' cy='%.2f' r='%.2f' fill='%s'/>" % (x, y, r, col)


def _leaf(sd, x, y, rx, ry, a, col):
    """A leaf whose base touches a stem at x, at height y: it leans away to side sd (-1 or +1) by angle a."""
    cx = x + sd * ry * math.sin(math.radians(a)); cy = y - ry * math.cos(math.radians(a))
    return _ell(cx, cy, rx, ry, sd * a, col)


def _bloom(cx, cy, r, n, c1, c2, core, rot=-90, hi=True):
    """Round-petalled flower (rose, marigold): an outer ring, a lighter inner ring, a dark core and a little highlight."""
    p = []
    for i in range(n):
        a = math.radians(rot + i * 360.0 / n)
        p.append(_circ(cx + math.cos(a) * r * .62, cy + math.sin(a) * r * .62, r * (.5 if n <= 6 else .38), c1))
    for i in range(n):
        a = math.radians(rot + 180.0 / n + i * 360.0 / n)
        p.append(_circ(cx + math.cos(a) * r * .34, cy + math.sin(a) * r * .34, r * .3, c2))
    p.append(_circ(cx, cy, r * .2, core))
    if hi:
        p.append(_circ(cx - r * .22, cy - r * .26, r * .1, '#FFD9E0'))
    return ''.join(p)


def _star(cx, cy, r, n, col, core, rot=-90):
    """Pointed-petal flower (jasmine): n petals around a small core."""
    p = []
    for i in range(n):
        a = rot + i * 360.0 / n
        ex, ey = cx + math.cos(math.radians(a)) * r * .5, cy + math.sin(math.radians(a)) * r * .5
        p.append(_ell(ex, ey, r * .5, r * .27, a, col))
    p.append(_circ(cx, cy, r * .2, core))
    return ''.join(p)


def _stem(d, w=2.4, col=G3):
    return "<path d='%s' fill='none' stroke='%s' stroke-width='%s' stroke-linecap='round'/>" % (d, col, w)


def _svg(parts, vb='0 0 64 128'):
    return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='%s'>" % vb + ''.join(parts) + "</svg>"


# ---------------------------------------------------------------- the sprigs (all on a 64 x 128 grid, base at the bottom centre)
def basil():
    """ريحان: pairs of broad pointed leaves climbing a stem, ending in a spike of small white-lilac flowers."""
    p = [_stem('M32 127C31 106 33 80 32 32')]
    pairs = [(112, 8.6, 13.5, 58), (95, 8.0, 12.5, 55), (79, 7.2, 11.0, 52), (64, 6.2, 9.4, 50), (51, 5.2, 7.8, 48)]
    for k, (y, rx, ry, a) in enumerate(pairs):
        col = _mix((36, 134, 88), (92, 192, 132), k / 4.0)
        for sd in (-1, 1):
            p.append(_leaf(sd, 32, y, rx, ry, a, col))
    for k, y in enumerate((38, 30, 22, 14)):
        s = 1 - k * .12
        for sd in (-1, 1):
            p.append(_ell(32 + sd * 3.6 * s, y, 3.6 * s, 2.3 * s, sd * 28, '#F4EEFF'))
        p.append(_ell(32, y + 1.2, 2.2 * s, 2.6 * s, 0, '#DCD2FB'))
    p.append(_ell(32, 6.5, 2.1, 3.4, 0, '#DCD2FB'))
    return _svg(p)


def rose():
    """ورد: one full red rose on a leafy stem with a side bud."""
    p = [_stem('M32 127C31 110 33 90 32 54'), _stem('M32 100C39 94 44 88 46 80', 2)]
    for sd, y, a, col in ((-1, 112, 60, G1), (1, 100, 58, G2), (-1, 86, 54, G3)):
        p.append(_leaf(sd, 32, y, 5.0, 10.5, a, col))
    p.append(_bloom(32, 36, 17.5, 5, ROSE, ROSE2, ROSE3))
    for sd in (-1, 1):
        p.append(_leaf(sd, 32, 55, 2.6, 7.5, 62, G1))
    p.append(_bloom(46, 74, 7.2, 5, ROSE, ROSE2, ROSE3, hi=False))
    p.append(_leaf(-1, 46, 83, 1.9, 5, 60, G1)); p.append(_leaf(1, 46, 83, 1.9, 5, 60, G2))
    return _svg(p)


def marigold():
    """A ruffled golden flower on a stem with feathery leaves."""
    p = [_stem('M32 127C33 108 31 88 32 56'), _stem('M32 96C26 90 21 84 19 76', 2)]
    for sd, y, a, col in ((-1, 114, 62, G1), (1, 104, 60, G2), (-1, 92, 56, G3), (1, 80, 54, G1)):
        p.append(_leaf(sd, 32, y, 2.6, 11, a, col))
    p.append(_bloom(32, 38, 17, 9, GOLD, GOLD2, GOLD3, hi=False))
    p.append(_bloom(19, 70, 7, 7, GOLD, GOLD2, GOLD3, hi=False))
    for sd in (-1, 1):
        p.append(_leaf(sd, 32, 56, 2.4, 7, 60, G1))
    return _svg(p)


def jasmine():
    """فل: a thin branch carrying three small white flowers with golden hearts."""
    p = [_stem('M32 127C30 108 35 90 32 70C30 56 34 44 32 32', 2.2), _stem('M32 94C40 90 44 86 47 80', 1.8), _stem('M32 62C25 58 21 54 19 49', 1.8)]
    for sd, y, a, col in ((-1, 112, 60, G1), (1, 104, 58, G2), (-1, 84, 52, G3)):
        p.append(_leaf(sd, 32, y, 3.6, 8.2, a, col))
    p.append(_star(32, 26, 11, 5, WHITE, GOLD))
    p.append(_star(19, 44, 8.5, 5, WHITE, GOLD, -70))
    p.append(_star(47, 74, 8, 5, WHITE, GOLD, -110))
    p.append(_circ(32, 12, 3, '#F4EEFF')); p.append(_circ(37, 17, 2.1, '#F4EEFF'))
    return _svg(p)


# ---------------------------------------------------------------- the garland ("عصابة الورد") as a repeating band
def _rope(x0, x1, y, w=1.3, col=G1):
    """Two green strands twisting round each other (they cross every 12 units and meet again at both ends of a tile)."""
    segs = []
    for sgn in (1, -1):
        d = 'M%g %g' % (x0, y)
        n = int(round((x1 - x0) / 12.0))
        for i in range(n):
            d += ('Q%g %g %g %g' % (x0 + 12 * i + 6, y - 4 * sgn, x0 + 12 * i + 12, y)) if i == 0 else ('T%g %g' % (x0 + 12 * i + 12, y))
        segs.append("<path d='%s' fill='none' stroke='%s' stroke-width='%s' stroke-linecap='round'/>" % (d, col, w))
    return ''.join(segs)


def _gar_piece(x0, x1, y, flowers, leaves):
    p = [_rope(x0, x1, y)]
    for x, rot in leaves:
        p.append(_ell(x, y - 2.6, 1.6, 3.5, rot, G2)); p.append(_ell(x, y + 2.6, 1.6, 3.5, -rot, G1))
    for kind, x in flowers:
        if kind == 'r': p.append(_bloom(x, y - .3, 4.7, 5, ROSE, ROSE2, ROSE3, hi=False))
        elif kind == 'w': p.append(_star(x, y - .3, 4.7, 5, WHITE, GOLD))
        elif kind == 'y': p.append(_bloom(x, y - .3, 4.5, 8, GOLD, GOLD2, GOLD3, hi=False))
        elif kind == 'p': p.append(_bloom(x, y - .3, 4.2, 5, ROSE2, '#FFB3C1', ROSE, hi=False))
    return ''.join(p)


def garland():
    """48 x 14 tile: rose, jasmine, marigold, pink flower on a braided green rope with leaves between."""
    y = 7.5
    parts = _gar_piece(0, 48, y, [('r', 6), ('w', 18), ('y', 30), ('p', 42)], [(12, 38), (24, 38), (36, 38), (0, 38), (48, 38)])
    return _svg([parts], '0 0 48 14')


def najdi_gold():
    return ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 14'><path fill='#D8B66A' fill-rule='evenodd' d='M0 14L12 .5L24 14ZM9.2 7.4L14.8 7.4L12 12.2Z'/>"
            "<rect y='12.9' width='24' height='1.1' fill='#D8B66A'/></svg>")


def mixband():
    """60 x 14 tile: a gold Najdi triangle, then a piece of garland, then the triangle again."""
    y = 8
    tri = ("<path fill='#D8B66A' fill-rule='evenodd' d='M0 14L12 .5L24 14ZM9.2 7.4L14.8 7.4L12 12.2Z'/><rect y='12.9' width='24' height='1.1' fill='#D8B66A'/>")
    gar = _gar_piece(24, 60, y, [('r', 33), ('w', 51)], [(27, 38), (42, 38), (57, 38)])
    return _svg([tri, gar], '0 0 60 14')


# ---------------------------------------------------------------- lattices (32 x 32 tiles)
def lat_najdi():
    return ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><g fill='none' stroke='white' stroke-opacity='.11'><path d='M16 2L30 16L16 30L2 16Z'/><path d='M16 9L23 16L16 23L9 16Z'/></g>"
            "<path d='M16 14L18 16L16 18L14 16Z' fill='white' fill-opacity='.16'/></svg>")


def lat_qatt(k=1.0):
    """Colour borrowed from Asiri wall painting: nested diamonds in red, gold and blue, green corner triangles, white dots.
    k scales every opacity: the header shows it faded (the .lat layer also fades out to one side), the lock screen shows it fainter still."""
    o = lambda v: ('%.2f' % (v * k)).lstrip('0')
    return ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'>"
            "<g fill='none' stroke-width='1.3'><path d='M16 2L30 16L16 30L2 16Z' stroke='#F0615A' stroke-opacity='%s'/><path d='M16 8L24 16L16 24L8 16Z' stroke='#F5B93E' stroke-opacity='%s'/></g>"
            "<path d='M16 12.4L19.6 16L16 19.6L12.4 16Z' fill='#4F9BE8' fill-opacity='%s'/>"
            "<g fill='#43C08A' fill-opacity='%s'><path d='M0 0H6L0 6Z'/><path d='M32 0H26L32 6Z'/><path d='M0 32H6L0 26Z'/><path d='M32 32H26L32 26Z'/></g>"
            "<g fill='white' fill-opacity='%s'><circle cx='16' cy='2.6' r='1'/><circle cx='16' cy='29.4' r='1'/><circle cx='2.6' cy='16' r='1'/><circle cx='29.4' cy='16' r='1'/></g></svg>"
            % (o(.4), o(.38), o(.38), o(.3), o(.3)))


def lat_mix(k=1.0):
    o = lambda v: ('%.2f' % (v * k)).lstrip('0')
    return ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><g fill='none' stroke='white' stroke-opacity='.11'><path d='M16 2L30 16L16 30L2 16Z'/><path d='M16 9L23 16L16 23L9 16Z'/></g>"
            "<path d='M16 12.6L19.4 16L16 19.4L12.6 16Z' fill='#F5B93E' fill-opacity='%s'/>"
            "<g fill='#F0615A' fill-opacity='%s'><path d='M0 0H4.5L0 4.5Z'/><path d='M32 0H27.5L32 4.5Z'/><path d='M0 32H4.5L0 27.5Z'/><path d='M32 32H27.5L32 27.5Z'/></g></svg>"
            % (o(.5), o(.4)))


NAJDI_MASK = _u("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 12'><path fill-rule='evenodd' d='M0 12L12 0L24 12ZM9.2 6.2L14.8 6.2L12 10.6Z'/><rect y='10.9' width='24' height='1.1'/></svg>")

SPRIG = _u(_sprig())
URL = {k: _u(v) for k, v in dict(L=_sprig(), B=basil(), R=rose(), Y=marigold(), W=jasmine(), GAR=garland(), MIX=mixband(), NG=najdi_gold(),
                                  LN=lat_najdi(), LQ=lat_qatt(.62), LQK=lat_qatt(.4), LM=lat_mix(.72), LMK=lat_mix(.5)).items()}

# ---------------------------------------------------------------- CSS
THEME = """
:root{--sL:@L@;--sB:@B@;--sR:@R@;--sY:@Y@;--sW:@W@;--gar:@GAR@;--mixb:@MIX@;--ng:@NG@;--lN:@LN@;--lQ:@LQ@;--lQK:@LQK@;--lM:@LM@;--lMK:@LMK@;
--sp:var(--sL);--lat:var(--lN);--latk:var(--lN);--l1:var(--sL);--l2:var(--sL);--l3:var(--sL);--l4:var(--sL)}
html[data-id="j"]{--lat:var(--lQ);--latk:var(--lQK);--l1:var(--sB);--l2:var(--sR);--l3:var(--sY);--l4:var(--sW)}
html[data-id="m"]{--lat:var(--lM);--latk:var(--lMK);--l1:var(--sL);--l2:var(--sR);--l3:var(--sL);--l4:var(--sY)}
html[data-id="j"] .kz{--sp:var(--sB)}
html[data-id="j"] .kz:nth-of-type(4n+2){--sp:var(--sR)}
html[data-id="j"] .kz:nth-of-type(4n+3){--sp:var(--sW)}
html[data-id="j"] .kz:nth-of-type(4n){--sp:var(--sY)}
html[data-id="m"] .kz:nth-of-type(6n+2){--sp:var(--sR)}
html[data-id="m"] .kz:nth-of-type(6n+4){--sp:var(--sY)}
html[data-id="m"] .kz:nth-of-type(6n){--sp:var(--sW)}
.hd>.kzs{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.kzs .lat{position:absolute;inset:0;background:var(--lat) 0 0/32px 32px;-webkit-mask-image:linear-gradient(to right,#000,transparent 70%);mask-image:linear-gradient(to right,#000,transparent 70%)}
.kzs .nj{position:absolute;inset-inline:14px;bottom:53px;height:9px;background:#D8B66A;opacity:.55;-webkit-mask:@NAJDI@ repeat-x 0 100%/18px 9px;mask:@NAJDI@ repeat-x 0 100%/18px 9px}
html[data-id="j"] .kzs .nj,html[data-id="m"] .kzs .nj{bottom:50px;height:14px;opacity:.96;-webkit-mask:none;mask:none}
html[data-id="j"] .kzs .nj{background:var(--gar) repeat-x 0 100%/48px 14px}
html[data-id="m"] .kzs .nj{background:var(--mixb) repeat-x 0 100%/60px 14px}
.hd{padding-bottom:100px}
.kz{position:absolute;bottom:42px;inset-inline-start:var(--x);width:calc(var(--h)/2);height:var(--h);margin-inline-start:calc(var(--h)/-4);background:var(--sp) center bottom/contain no-repeat;transform-origin:50% 100%;animation:kzs var(--t,6s) ease-in-out var(--d,0s) infinite alternate;opacity:var(--o,.9)}
@keyframes kzs{from{transform:rotate(-3.5deg)}to{transform:rotate(4deg)}}
@media (prefers-reduced-motion:reduce){.kz{animation:none}}
#app::after{content:"";display:block;height:12px;margin:20px 8px 4px;background:var(--ac2);opacity:.45;-webkit-mask:@NAJDI@ repeat-x 0 100%/24px 12px;mask:@NAJDI@ repeat-x 0 100%/24px 12px}
html[data-id="j"] #app::after,html[data-id="m"] #app::after{height:14px;opacity:.85;-webkit-mask:none;mask:none}
html[data-id="j"] #app::after{background:var(--gar) repeat-x center/48px 14px}
html[data-id="m"] #app::after{background:var(--mixb) repeat-x center/60px 14px}
.lk{background:var(--latk) 0 0/32px 32px,linear-gradient(160deg,#1E1536,#4B2F86)!important}
.lk::before{content:"";position:absolute;inset-inline:0;bottom:0;height:170px;background:var(--l1) 6% 100%/80px 160px no-repeat,var(--l2) 22% 100%/58px 116px no-repeat,var(--l3) 94% 100%/84px 168px no-repeat,var(--l4) 78% 100%/60px 120px no-repeat;opacity:.7;pointer-events:none}
.lkb{position:relative;z-index:1}
.kp{justify-items:center}.kp button{width:68px;height:68px}
.idn{display:grid;gap:8px;margin:10px 0 4px}
.idn button{display:grid;grid-template-columns:1fr auto;grid-template-areas:"t p" "d p";align-items:center;gap:2px 12px;text-align:start;min-height:60px;padding:10px 14px;border:1.5px solid var(--ln);background:var(--card);color:var(--ink);border-radius:14px;font:inherit;cursor:pointer}
.idn button b{grid-area:t;font-size:15px;display:flex;align-items:center;gap:6px}
.idn button small{grid-area:d;color:var(--mut);font-size:12.5px;line-height:1.45}
.idn button[aria-pressed="true"]{border-color:var(--ac);box-shadow:inset 0 0 0 1px var(--ac)}
.idn .ck{width:18px;height:18px;display:none;color:var(--ac)}.idn .ck svg{width:18px;height:18px}
.idn button[aria-pressed="true"] .ck{display:inline-flex}
.idn-pv{grid-area:p;width:96px;height:38px;border-radius:10px;background:#3B2570 repeat-x center/auto 14px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.idn-pv.n{background-image:var(--ng);background-size:auto 14px}
.idn-pv.j{background-image:var(--gar)}
.idn-pv.m{background-image:var(--mixb)}
.idn button:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
""".replace('@NAJDI@', NAJDI_MASK)
for _k, _v in URL.items():
    THEME = THEME.replace('@%s@' % _k, _v)
