#!/usr/bin/env python3
"""Icons of the iPhone / web edition, drawn with the same Sadu-diamond motif and colours as the Android launcher icon (tools/make_icons.py).

   python3 -I tools/make_pwa_icons.py        # writes tools/pwa/icons/*.png (they are committed; pwa_patch.py only copies them)

   apple-touch-icon.png   180x180, full bleed and opaque: iOS draws the rounded corners itself, and a transparent corner would turn black
   icon-192.png / icon-512.png   "any": the rounded square of the Android launcher icon
   icon-maskable-512.png  full bleed with the motif inside the central safe zone (Android and desktop cut it to a circle or a squircle)
   favicon-32.png         browser tab
"""
import os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_icons as mi          # its main block only runs when it is the script, so importing is safe

OUT = os.path.join(HERE, 'pwa', 'icons')


def flat(size):
    """the vertical navy gradient, no mask, no transparency"""
    g = Image.new('RGB', (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        g.putpixel((0, y), tuple(int(mi.NAVY1[k] * (1 - t) + mi.NAVY2[k] * t) for k in range(3)))
    return g.resize((size, size)).convert('RGBA')


def full_bleed(size, half):
    im = flat(size)
    im.alpha_composite(mi.motif(size, half))
    return im


def rounded(size, half):
    im = mi.bg(size, 'sq')
    im.alpha_composite(mi.motif(size, half))
    return im


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    full_bleed(180, 0.33).convert('RGB').save(os.path.join(OUT, 'apple-touch-icon.png'), optimize=True)
    rounded(192, 0.31).save(os.path.join(OUT, 'icon-192.png'), optimize=True)
    rounded(512, 0.31).save(os.path.join(OUT, 'icon-512.png'), optimize=True)
    full_bleed(512, 0.27).convert('RGB').save(os.path.join(OUT, 'icon-maskable-512.png'), optimize=True)
    rounded(32, 0.34).save(os.path.join(OUT, 'favicon-32.png'), optimize=True)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)), 'bytes')
