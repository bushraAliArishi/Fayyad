#!/usr/bin/env python3
"""Draws every icon of the app (v1.10.0, Fayyad) from the brand SVGs in tools/brand/.

    python3 -I tools/make_icons_fayyad.py          (from anywhere; it finds the project folder from its own place)

Writes
  res/mipmap-*/ic_launcher_foreground.png   adaptive icon, foreground layer (108dp: 108 / 162 / 216 / 324 / 432 px)
  res/mipmap-*/ic_launcher.png              legacy icon for Android 7.x (48dp: 48 / 72 / 96 / 144 / 192 px), rounded square
  res/mipmap-*/ic_launcher_round.png        legacy round icon, same sizes
  res/drawable/ic_launcher_background.xml   adaptive icon, background layer (the brand's ink gradient, top to bottom)
  res/drawable/ic_launcher_monochrome.xml   adaptive icon, layer for themed icons (Android 13+): the mark in one colour
  res/drawable/ic_stat.xml                  the small white mark of notifications (24dp), the "micro" cut of the mark
  res/mipmap-anydpi-v26/ic_launcher*.xml    the adaptive icons (background + foreground + monochrome)
  res/values/colors.xml                     the two ink colours of the background
  tools/pwa/icons/*.png                     the iPhone / web edition: home-screen icon, 192, 512, maskable 512, favicon

Needs rsvg-convert (librsvg). Nothing here reads or writes the app's data.
"""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BRAND = os.path.join(HERE, 'brand')
RES = os.path.join(ROOT, 'res')
PWA = os.path.join(HERE, 'pwa', 'icons')

DENS = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}


def read(name):
    with open(os.path.join(BRAND, name), encoding='utf-8') as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def raster(svg_text, px, out):
    """svg text -> a square PNG of px by px pixels"""
    os.makedirs(os.path.dirname(out), exist_ok=True)
    p = subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), '-f', 'png', '-o', out, '-'],
                       input=svg_text.encode('utf-8'), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode != 0:
        sys.exit('rsvg-convert failed for %s: %s' % (out, p.stderr.decode('utf-8', 'replace')))


def paths_of(svg_text):
    """the d="..." of every <path> of a brand SVG, in order"""
    ds = re.findall(r'<path[^>]*\sd="([^"]+)"', svg_text)
    if not ds:
        sys.exit('no <path> found in a brand SVG')
    return ds


def viewbox(svg_text):
    m = re.search(r'viewBox="([\d.\s-]+)"', svg_text)
    x, y, w, h = [float(v) for v in m.group(1).split()]
    return w, h


def stops_of(svg_text):
    return re.findall(r'<stop[^>]*offset="([\d.]+)"[^>]*stop-color="(#[0-9A-Fa-f]{6})"', svg_text)


def num(v):
    s = ('%.6f' % v).rstrip('0').rstrip('.')
    return s if s else '0'


# ---------------- Android: the adaptive icon ----------------
fg = read('fayyad-android-adaptive-foreground-432.svg')
for d, f in DENS.items():
    raster(fg, int(round(108 * f)), os.path.join(RES, 'mipmap-' + d, 'ic_launcher_foreground.png'))

# the legacy icons (Android 7.x only): the rounded square of the brand, and the same drawing cut to a circle
sq = read('fayyad-pwa-any-512.svg')
mk = read('fayyad-pwa-maskable-512.svg')
inner = re.search(r'</title>(.*)</svg>', mk, re.S).group(1)
rnd = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">'
       '<defs><clipPath id="rc"><circle cx="256" cy="256" r="256"/></clipPath></defs>'
       '<g clip-path="url(#rc)">' + inner + '</g></svg>')
for d, f in DENS.items():
    px = int(round(48 * f))
    raster(sq, px, os.path.join(RES, 'mipmap-' + d, 'ic_launcher.png'))
    raster(rnd, px, os.path.join(RES, 'mipmap-' + d, 'ic_launcher_round.png'))

# background layer: the brand's vertical ink gradient, as a drawable (sharp at any size, nothing to scale)
st = stops_of(read('fayyad-android-adaptive-background-432.svg'))
top, bottom = st[0][1].upper(), st[-1][1].upper()
write(os.path.join(RES, 'values', 'colors.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
      '    <color name="ic_bg">%s</color>\n    <color name="ic_bg_top">%s</color>\n</resources>\n' % (bottom, top))
write(os.path.join(RES, 'drawable', 'ic_launcher_background.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n'
      '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n'
      '    <gradient\n        android:type="linear"\n        android:angle="270"\n'
      '        android:startColor="@color/ic_bg_top"\n        android:endColor="@color/ic_bg" />\n</shape>\n')

# themed icons (Android 13+): the mark alone, the system colours it
mono = read('fayyad-android-adaptive-monochrome-432.svg')
write(os.path.join(RES, 'drawable', 'ic_launcher_monochrome.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n'
      '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
      '    android:width="108dp"\n    android:height="108dp"\n    android:viewportWidth="432"\n    android:viewportHeight="432">\n'
      + ''.join('    <path\n        android:fillColor="#FF000000"\n        android:pathData="%s" />\n' % d for d in paths_of(mono))
      + '</vector>\n')

ADAPTIVE = ('<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@drawable/ic_launcher_background" />\n'
            '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
            '    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />\n'
            '</adaptive-icon>\n')
write(os.path.join(RES, 'mipmap-anydpi-v26', 'ic_launcher.xml'), ADAPTIVE)
write(os.path.join(RES, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'), ADAPTIVE)

# notifications: the small white mark (micro cut), centred in the 24dp grid with 2dp of air above and below
micro = read('fayyad-mark-micro-mono-white.svg')
w, h = viewbox(micro)
s = 20.0 / h
tx, ty = (24.0 - w * s) / 2.0, 2.0
write(os.path.join(RES, 'drawable', 'ic_stat.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n'
      '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
      '    android:width="24dp"\n    android:height="24dp"\n    android:viewportWidth="24"\n    android:viewportHeight="24">\n'
      '    <group\n        android:translateX="%s"\n        android:translateY="%s"\n        android:scaleX="%s"\n        android:scaleY="%s">\n'
      % (num(tx), num(ty), num(s), num(s))
      + ''.join('        <path\n            android:fillColor="#FFFFFFFF"\n            android:pathData="%s" />\n' % d for d in paths_of(micro))
      + '    </group>\n</vector>\n')

# ---------------- iPhone / web edition ----------------
raster(read('fayyad-apple-touch-icon-180.svg'), 180, os.path.join(PWA, 'apple-touch-icon.png'))
raster(sq, 192, os.path.join(PWA, 'icon-192.png'))
raster(sq, 512, os.path.join(PWA, 'icon-512.png'))
raster(mk, 512, os.path.join(PWA, 'icon-maskable-512.png'))
raster(read('favicon-compact-source.svg'), 32, os.path.join(PWA, 'favicon-32.png'))

print('icons written: Android res/ (adaptive, legacy, round, themed, notification) and tools/pwa/icons/')
