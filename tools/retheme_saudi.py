#!/usr/bin/env python3
"""One-time rewrite of the app palette: navy/gold -> khuzama violet, Saudi green and gold.
Kept in the repo for the record; it is not part of the build. Run with: python3 -I tools/retheme_saudi.py"""
import re, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
def rd(p): return open(os.path.join(ROOT, p), encoding='utf-8').read()
def wr(p, s): open(os.path.join(ROOT, p), 'w', encoding='utf-8').write(s)

def exact(s, old, new, n):
    c = s.count(old)
    assert c == n, 'expected %d for %r, got %d' % (n, old[:70], c)
    return s.replace(old, new)

GLOBAL = {  # old -> new (case-insensitive, applied last)
 '#0B1F3A': '#1E1536', '#14305C': '#4B2F86', '#102A4F': '#34205F', '#EAF0FA': '#EDE6F8',
 '#FAF7F0': '#F6F2FB', '#5B6B82': '#645A7E', '#ECE6D8': '#E6E0F1', '#C9D6EA': '#D9CCF2',
 '#070F1D': '#120C22', '#0F1C33': '#1B1432', '#F4EFE2': '#F2EDFB', '#A5B3C8': '#B7ACD0',
 '#1E3050': '#2C2347', '#3E6FB0': '#2E9B67', '#8A93A6': '#9A92B5', '#2F80ED': '#B9A2F0',
 '#33445F': '#4A3F6B', '#DBE6F7': '#E6DDF6',
}
def glob(s):
    for o, n in GLOBAL.items():
        s = re.sub(re.escape(o), n, s, flags=re.I)
    return s

# ---- template ----
t = rd('tools/save-plan-app.html')
t = exact(t, 'linear-gradient(135deg,#14305C,#0B1F3A)', 'linear-gradient(135deg,#5B3CA3,#3A2370)', 4) if t.count('linear-gradient(135deg,#14305C,#0B1F3A)') == 4 else t.replace('linear-gradient(135deg,#14305C,#0B1F3A)', 'linear-gradient(135deg,#5B3CA3,#3A2370)')
t = exact(t, '--ok:#102A4F;--okb:#EAF0FA', '--ok:#0E6B42;--okb:#E1F2E8', 1)
t = exact(t, '--ac:#D8B66A;--ac2:#D8B66A;--ok:#D8B66A;--okb:#13284A', '--ac:#B9A2F0;--ac2:#D8B66A;--ok:#62D19A;--okb:#15302A', 2)
t = t.replace('linear-gradient(135deg,#D8B66A,#B8934A)', 'linear-gradient(135deg,#B9A2F0,#8D70D4)')
t = exact(t, "const CC=['#14305C','#D8B66A','#3E6FB0','#B8826B','#8A93A6']", "const CC=['#7A55C9','#D8B66A','#2E9B67','#C77B63','#9A92B5']", 1)
t = exact(t, 'stop-color="#14305C"/><stop offset="1" stop-color="#D8B66A"', 'stop-color="#7A55C9"/><stop offset="1" stop-color="#D8B66A"', 2)
t = exact(t, "const C=['#14305C','#D8B66A','#EBD49A','#B8826B','#2f80ed']", "const C=['#7A55C9','#D8B66A','#EBD49A','#2E9B67','#B9A2F0']", 1)
t = t.replace('rgba(20,48,92,.4)', 'rgba(75,47,134,.4)')
t = glob(t)
wr('tools/save-plan-app.html', t)

# ---- patch_app.py (css block) and events.js ----
p = glob(rd('tools/patch_app.py')); wr('tools/patch_app.py', p)

# ---- native side ----
j = rd('src/app/saveplan/budget/MainActivity.java')
j = exact(j, 'w.setStatusBarColor(dark ? 0xFF070F1D : 0xFF0B1F3A);', 'w.setStatusBarColor(dark ? 0xFF120C22 : 0xFF1E1536);', 1)
j = exact(j, 'w.setNavigationBarColor(dark ? 0xFF0F1C33 : 0xFFFFFFFF);', 'w.setNavigationBarColor(dark ? 0xFF1B1432 : 0xFFFFFFFF);', 1)
j = exact(j, 'web.setBackgroundColor(dark ? 0xFF070F1D : 0xFFFAF7F0);', 'web.setBackgroundColor(dark ? 0xFF120C22 : 0xFFF6F2FB);', 1)
wr('src/app/saveplan/budget/MainActivity.java', j)
c = rd('res/values/colors.xml'); c = exact(c, '#0F2747', '#2D1B5A', 1); wr('res/values/colors.xml', c)
print('retheme done')
