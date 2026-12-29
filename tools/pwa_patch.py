#!/usr/bin/env python3
"""The iPhone / web edition of the page: the friends' edition (empty, no news, no SMS) as a web app that is added to the Home Screen.

   python3 -I tools/patch_app.py          # 1. the owner's page, assets/www/index.html
   python3 -I tools/share_patch.py        # 2. the friends' edition, build/share/assets
   python3 -I tools/pwa_patch.py [OUT]    # 3. this: build/pwa/site (a folder of static files; any HTTPS host serves it as it is)

   What is added, and nothing else:
   - head tags for iOS and the manifest (name, icons, standalone display), the icons, web.css and web.js (tools/pwa/)
   - sw.js: a service worker that keeps every file of the app on the phone, so it opens without a connection.
     Its cache name carries a hash of all the files; a new build is a new worker, which takes over at the next launch.
   - the texts that say "inside the Android app" now say what is true here: the iPhone edition has no live prices, no assistant and no reminders,
     and does not read messages (the bank-message box where the message is pasted stays). The occasions tab and the gold button are hidden (web.css):
     the first is all about reminders, the second is a page that needs the Android app for its prices.
   Nothing else in the page is touched, so a fix made once is in the Android builds and here. Every replacement below must match exactly the expected
   number of times, so a change in the page that moves one of these places stops the build instead of shipping wrong text.
   At the end tools/share_check.py reads every file for the owner's names and figures; one hit stops the build."""
import hashlib, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'build', 'share', 'assets', 'www')
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'pwa', 'site')
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import share_check, csp

if not (OUT + os.sep).startswith(os.path.join(ROOT, 'build') + os.sep):
    sys.exit('refusing to write outside build/: ' + OUT)
if not os.path.isfile(os.path.join(SRC, 'index.html')) or not os.path.isfile(os.path.join(SRC, 'onboard.js')):
    sys.exit('the friends\' edition is not there: run tools/patch_app.py and then tools/share_patch.py first')

m = re.search(r'android:versionName="([^"]+)"', open(os.path.join(ROOT, 'AndroidManifest.xml'), encoding='utf-8').read())
VERSION = m.group(1) if m else '0'

if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)


def edit(name, steps):
    p = os.path.join(OUT, name)
    s = open(p, encoding='utf-8').read()
    for old, new, n in steps:
        c = s.count(old)
        assert c == n, (name, 'expected %d, found %d' % (n, c), old[:90])
        s = s.replace(old, new)
    open(p, 'w', encoding='utf-8').write(s)


HEAD = (
    '<meta name="theme-color" content="#4B2F86">\n'
    '<meta name="robots" content="noindex,nofollow">\n'
    '<meta name="referrer" content="no-referrer">\n'
    '<link rel="manifest" href="manifest.webmanifest">\n'
    '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png">\n'
    '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n'
    '<meta name="apple-mobile-web-app-capable" content="yes">\n'
    '<meta name="mobile-web-app-capable" content="yes">\n'
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">\n'
    '<meta name="apple-mobile-web-app-title" content="فيّاض">\n'
    '<meta name="format-detection" content="telephone=no">\n'
    '<link rel="stylesheet" href="fonts.css"><link rel="stylesheet" href="web.css">'
)

edit('index.html', [
    ('<meta name="theme-color" content="#4B2F86"><link rel="stylesheet" href="fonts.css">', HEAD, 1),
    ('<script src="onboard.js"></script>', '<script src="onboard.js"></script>\n<script src="web.js"></script>', 1),
])

# the policy (hash of the inline script) is written after the page's last edit, here, and checked again at the end of this script
csp.seal(os.path.join(OUT, 'index.html'), 'pwa')

NO_REM = 'ما تتوفر في نسخة الآيفون'
# The occasions tab is all about reminders (follow an occasion, "remind me", the next alert), and an iPhone web app cannot show a reminder
# while it is closed. So the tab is hidden (web.css) and its settings block is empty; the page itself stays in the file, unreachable.
edit('events.js', [
    ("'التحديث من الإنترنت يشتغل داخل تطبيق الأندرويد.'", "'التحديث من الإنترنت ما يتوفر في نسخة الآيفون.'", 1),
    ('<b>التنبيهات تشتغل داخل تطبيق الأندرويد</b>', '<b>التنبيهات %s</b>' % NO_REM, 1),
    ("function evSettingsHtml() {\n  var e = EV(), st = NAT.notif(), hrs = '';",
     "function evSettingsHtml() {\n  if (!NAT.ok) return '';\n  var e = EV(), st = NAT.notif(), hrs = '';", 1),
])
edit('markets.js', [
    ('الأسعار المباشرة تشتغل داخل تطبيق الجوال.', 'الأسعار المباشرة %s.' % NO_REM, 1),
])
edit('ai.js', [
    ('المساعد يشتغل داخل تطبيق الجوال بس.', 'المساعد ما يتوفر في نسخة الآيفون.', 1),
])
edit('sms.js', [
    # 1.19.1: the lead clause of the state line is bold now (smsSettingsHtml); the sentence itself is the same
    ("'<b>قراءة الرسائل تلقائياً تشتغل داخل تطبيق الأندرويد فقط.</b> هنا تقدرين تلصقين رسائل البنك بنفسك.'",
     "'<b>قراءة الرسائل تلقائياً ما تتوفر في الآيفون.</b> انسخي رسالة البنك والصقيها في الخانة تحت.'", 1),
    # 1.19.1: the opening of the privacy paragraph is the variable `keeps` now
    ("var keeps = noPerm ? 'يوصل التطبيق رسائل البنك",
     "var keeps = !NAT.ok ? 'تلصقين رسالة البنك بنفسك، ويحتفظ التطبيق بس بالعملية المالية: المبلغ والتاجر والتاريخ.' : noPerm ? 'يوصل التطبيق رسائل البنك", 1),
])

# ---- files of this edition
TOOLS = os.path.join(ROOT, 'tools', 'pwa')
for f in ('web.js', 'web.css'):
    shutil.copyfile(os.path.join(TOOLS, f), os.path.join(OUT, f))
for f in sorted(os.listdir(os.path.join(TOOLS, 'icons'))):
    shutil.copyfile(os.path.join(TOOLS, 'icons', f), os.path.join(OUT, f))
open(os.path.join(OUT, '.nojekyll'), 'w').close()

manifest = {
    'id': './', 'name': 'فيّاض', 'short_name': 'فيّاض', 'description': 'ميزانيتك الشخصية. بياناتك تبقى على جوالك بس.',
    'lang': 'ar', 'dir': 'rtl', 'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'portrait',
    'background_color': '#F6F2FB', 'theme_color': '#4B2F86',
    'icons': [
        {'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
        {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
        {'src': 'icon-maskable-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
    ],
}
with open(os.path.join(OUT, 'manifest.webmanifest'), 'w', encoding='utf-8') as fh:
    json.dump(manifest, fh, ensure_ascii=False, indent=2)
    fh.write('\n')

# Netlify and Cloudflare Pages read this; the other hosts just serve it as a file (GitHub Pages cannot send headers: the page then relies on the policy
# written into it, see tools/csp.py and HOSTING.md). The two pages that decide the version are never kept by the browser's own cache.
# Security headers for every file: the same content security policy as the page (plus frame-ancestors, which only a header can carry), HTTPS only for a year,
# no guessing of file types, no framing, no referrer, and none of the phone's sensors that this app never uses.
_page = open(os.path.join(OUT, 'index.html'), encoding='utf-8').read()
SECURITY_HEADERS = (
    '  Content-Security-Policy: %s\n'
    '  Strict-Transport-Security: max-age=31536000\n'
    '  X-Content-Type-Options: nosniff\n'
    '  X-Frame-Options: DENY\n'
    '  Referrer-Policy: no-referrer\n'
    '  Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()\n'
    '  Cross-Origin-Opener-Policy: same-origin\n'
    '  Cross-Origin-Resource-Policy: same-origin\n'
) % csp.header_value('pwa', csp.inline_hashes(_page))
with open(os.path.join(OUT, '_headers'), 'w', encoding='utf-8') as fh:
    fh.write('/*\n' + SECURITY_HEADERS +
             '/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n'
             '/manifest.webmanifest\n  Content-Type: application/manifest+json\n')

# ---- the service worker (last, so that its name is the hash of everything else)
names = sorted(os.path.relpath(os.path.join(d, f), OUT).replace(os.sep, '/')
               for d, _, fs in os.walk(OUT) for f in fs if f not in ('sw.js', '.nojekyll', '_headers'))
h = hashlib.sha256()
for n in names:
    h.update(n.encode('utf-8') + b'\0' + open(os.path.join(OUT, n), 'rb').read() + b'\0')
TAG = '%s-%s' % (VERSION, h.hexdigest()[:10])
files = ['./'] + ['./' + n for n in names]
SW = """/* sw.js (written by tools/pwa_patch.py): keeps the whole app on the phone so it opens without a connection.
   The cache name is the version plus a hash of every file, so a new build is a new worker. It installs in the background,
   and takes over at the next launch (the page says so); the old cache is deleted then. Only files of this site are answered here. */
'use strict';
var CACHE = 'fayyad-pwa-%(tag)s';
var FILES = %(files)s;

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return (k.indexOf('fayyad-pwa-') === 0 || k.indexOf('wafra-pwa-') === 0) && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var r = e.request, u;
  if (r.method !== 'GET') return;
  u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(r, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (r.mode === 'navigate') return c.match('./index.html', { ignoreSearch: true });
      return fetch(r);
    });
  }));
});
""" % {'tag': TAG, 'files': json.dumps(files, ensure_ascii=False, indent=1)}
with open(os.path.join(OUT, 'sw.js'), 'w', encoding='utf-8') as fh:
    fh.write(SW)

# the hosting notes sit next to the site folder, not in it (they are not served)
hosting = open(os.path.join(TOOLS, 'HOSTING.md'), encoding='utf-8').read().replace('@VERSION@', VERSION)
with open(os.path.join(os.path.dirname(OUT), 'HOSTING.md'), 'w', encoding='utf-8') as fh:
    fh.write(hosting)

csp.check(os.path.join(OUT, 'index.html'), 'pwa')   # the sealed page still matches its policy after everything above
n, hits = share_check.check(OUT)
if hits:
    shutil.rmtree(OUT)
    for x in hits:
        print('HIT', x)
    sys.exit('her names or figures are in the iPhone edition: build deleted')
total = sum(len(fs) for _, _, fs in os.walk(OUT))
print('iPhone edition written to', OUT, '(%d files, version %s, cache fayyad-pwa-%s, nothing personal found)' % (total, VERSION, TAG))
