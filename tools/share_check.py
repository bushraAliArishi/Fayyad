#!/usr/bin/env python3
"""The guard for the friends' edition: none of the owner's own data may be in it.
   python3 -I tools/share_check.py <apk | directory> [--expect-found]
   - a directory (the share assets) or an APK (every entry is read; text files as text, the dex and resources as bytes)
   - exit 0 when nothing personal is found, 1 when something is (each hit is printed with its file)
   - --expect-found turns it around: it must find the tokens (used on the owner's own build to prove that this check can see them)."""
import os, re, sys, zipfile

AR = 'ء-ي'
def ar(w):  return r'(?<![' + AR + r'])' + re.escape(w) + r'(?![' + AR + r'])'
def lat(w): return r'(?<![A-Za-z])' + re.escape(w) + r'(?![A-Za-z])'
def num(n): return r'(?<![\d.])' + re.escape(n) + r'(?![\d])'

# her names, her items, her notes, her archive and her figures (the page's seed data and the 2024/2025 archive)
WORDS = [ar(w) for w in ['بابا', 'قدرية', 'الياسمين', 'الزهراني', 'اسما', 'نوفه', 'نوفي', 'شوقه', 'امل', 'ندى', 'عزيمة', 'كروشية', 'عاملة المنزل',
                          'ميلاد نوف', 'ميلاد شوق', 'هدية امل', 'هدية وداع', 'تجهيز لمليلاد', 'تجهيزات العيد', 'عبد الاله', 'اغراض الغدا', 'ادخار لهدايا',
                          'تجديد رخصتي', 'تقويم اسنان', 'صالون الشعر', 'علاج الأسنان']] + \
        [lat(w) for w in ['Tappy', 'tappy', 'Pembe', 'Muf', 'muf', 'aziz', 'abod', 'asma', 'She in', 'St C']]
NUMBERS = [num(n) for n in ['7650', '23600', '7823.61', '6712.5', '12824', '7012.5']]
TEXT_EXT = ('.html', '.js', '.css', '.json', '.xml', '.txt', '.md')

def scan_text(name, text, hits):
    for p in WORDS + NUMBERS:
        m = re.search(p, text)
        if m: hits.append((name, p, text[max(0, m.start() - 20):m.end() + 20].replace('\n', ' ')))

def scan_bytes(name, data, hits):
    # strings in the dex are UTF-8; in resources.arsc they can be UTF-16 as well. Only the words (the numbers are too short to mean anything in binary).
    for p in WORDS:
        for enc in ('utf-8', 'utf-16-le'):
            try: t = data.decode(enc, errors='ignore')
            except Exception: continue
            m = re.search(p, t)
            if m: hits.append((name, p + ' (' + enc + ')', t[max(0, m.start() - 20):m.end() + 20].replace('\n', ' ')))

def check(path):
    hits, n = [], 0
    if os.path.isdir(path):
        for d, _, fs in os.walk(path):
            for f in fs:
                fp = os.path.join(d, f); n += 1
                if f.lower().endswith(TEXT_EXT):
                    scan_text(os.path.relpath(fp, path), open(fp, encoding='utf-8', errors='ignore').read(), hits)
    else:
        with zipfile.ZipFile(path) as z:
            for i in z.infolist():
                n += 1
                data = z.read(i.filename)
                if i.filename.lower().endswith(TEXT_EXT): scan_text(i.filename, data.decode('utf-8', errors='ignore'), hits)
                elif i.filename.endswith('.dex') or i.filename.endswith('.arsc'): scan_bytes(i.filename, data, hits)
    return n, hits

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    expect = '--expect-found' in sys.argv
    if len(args) != 1: sys.exit('usage: share_check.py <apk|dir> [--expect-found]')
    n, hits = check(args[0])
    for h in hits[:40]: print('FOUND', h[0], '|', h[1], '|', h[2])
    if expect:
        print('checked', n, 'files;', len(set(h[1] for h in hits)), 'different personal tokens found (expected: many)')
        sys.exit(0 if hits else 1)
    print('checked', n, 'files;', 'NOTHING PERSONAL FOUND' if not hits else str(len(hits)) + ' hit(s)')
    sys.exit(1 if hits else 0)
