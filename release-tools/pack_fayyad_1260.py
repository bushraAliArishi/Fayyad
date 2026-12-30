#!/usr/bin/env python3
"""Package Fayyad 1.26.0 into NEW files in the outputs folder. Nothing that was delivered before is touched:
the script refuses to write any file whose name does not start with "Fayyad-", and it never deletes anything.

  Fayyad-1.26.0.apk                the owner's Android app (no READ_SMS), copied from build/Fayyad.apk
  Fayyad-Friends-1.26.0.apk        the friends' edition, copied from build/Fayyad-Friends.apk
  Fayyad-iPhone-1.26.0.zip         Fayyad-iPhone-1.26.0/HOSTING.md + Fayyad-iPhone-1.26.0/site/ (every file of build/pwa/site, dotfiles included)

There is no source zip any more. Since 1.26.0 the source lives in the GitHub repository, one branch and one pull request for each update.

The iPhone zip is deterministic (sorted names, fixed time stamps), so packaging twice gives the same bytes.
Every file is built in a staging folder first and goes into the outputs folder only after the release gates pass:
  - each APK: signer digest, package/version, manifest audit (tools/apk_audit.py), secret scan (tools/secret_scan.py);
  - the iPhone site: secret scan and the public-folder check (only the file types a static page needs, no hidden files except .nojekyll, no source maps or key files).
Run:  python3 -I /home/claude/fayyad-app/pack_fayyad_1260.py
"""
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile

ROOT = '/home/claude/fayyad-app/work'
OUT = '/mnt/user-data/outputs'
VERSION = '1.26.0'
VCODE = 38
STAGE = '/tmp/fayyad-stage-' + VERSION
STAMP = (2026, 12, 29, 14, 0, 0)
SITE = ROOT + '/build/pwa/site'
HOSTING = ROOT + '/build/pwa/HOSTING.md'
DIGEST = '67656625bf2fe38369b4ff260551cd4d57e9a656ff1cb89748df25fc2ef32104'


def guard(path):
    if not os.path.basename(path).startswith('Fayyad-'):
        sys.exit('refusing to write ' + path + ': only files named Fayyad-... may be written here')
    if os.path.realpath(os.path.dirname(path)) != os.path.realpath(OUT) and not os.path.realpath(path).startswith(os.path.realpath(OUT) + os.sep):
        sys.exit('refusing to write outside the outputs folder: ' + path)


def put(z, arc, path):
    with open(path, 'rb') as f:
        data = f.read()
    zi = zipfile.ZipInfo(arc, date_time=STAMP)
    zi.compress_type = zipfile.ZIP_DEFLATED
    zi.external_attr = (0o644 << 16)
    zi.create_system = 3
    z.writestr(zi, data, compresslevel=9)


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def gate(tool, *args):
    """one release gate (a script in tools/): packaging stops here when it fails"""
    r = subprocess.run([sys.executable, '-I', ROOT + '/tools/' + tool] + list(args), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=ROOT)
    if r.returncode != 0:
        sys.exit('RELEASE GATE FAILED: %s %s\n%s' % (tool, ' '.join(args), r.stdout))
    print('  gate ok:', r.stdout.strip().splitlines()[-1][:170])


def staged(name):
    os.makedirs(STAGE, exist_ok=True)
    return STAGE + '/' + name


def publish(src, dst):
    """copy a staged file into the outputs folder (only a file named Fayyad-<this version>...; nothing from another version can be replaced)"""
    guard(dst)
    if VERSION not in os.path.basename(dst):
        sys.exit('refusing: ' + dst + ' is not named for version ' + VERSION)
    if os.path.exists(dst):
        sys.exit('refusing: ' + dst + ' already exists')
    shutil.copyfile(src, dst)
    if sha(src) != sha(dst):
        sys.exit('copy differs from the staged file: ' + dst)


def verify_apk(p, package):
    r = subprocess.run(['apksigner', 'verify', '--print-certs', p], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0 or DIGEST not in r.stdout:
        sys.exit('signature check failed for ' + p + '\n' + r.stdout + r.stderr)
    b = subprocess.run(['aapt2', 'dump', 'badging', p], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True).stdout
    want = "package: name='%s' versionCode='%d' versionName='%s'" % (package, VCODE, VERSION)
    if want not in b:
        sys.exit('badging of %s does not say %s' % (p, want))
    gate('apk_audit.py', p, '--package', package, '--version-code', str(VCODE), '--version-name', VERSION)
    gate('secret_scan.py', p)


def tree_all(base):
    """every file of the site (dotfiles included) with no folder skipped"""
    out = []
    for d, _, fs in os.walk(base):
        for n in fs:
            out.append(os.path.relpath(os.path.join(d, n), base).replace(os.sep, '/'))
    return sorted(out)


def main():
    for p in (SITE + '/index.html', SITE + '/sw.js', SITE + '/manifest.webmanifest', HOSTING, ROOT + '/build/Fayyad.apk', ROOT + '/build/Fayyad-Friends.apk'):
        if not os.path.isfile(p):
            sys.exit('missing: ' + p)

    # ---- 1. the two APKs
    verify_apk(ROOT + '/build/Fayyad.apk', 'app.saveplan.budget')
    verify_apk(ROOT + '/build/Fayyad-Friends.apk', 'app.saveplan.budget.friends')
    for src, name in ((ROOT + '/build/Fayyad.apk', 'Fayyad-%s.apk' % VERSION), (ROOT + '/build/Fayyad-Friends.apk', 'Fayyad-Friends-%s.apk' % VERSION)):
        dst = OUT + '/' + name
        publish(src, dst)
        verify_apk(dst, 'app.saveplan.budget.friends' if 'Friends' in name else 'app.saveplan.budget')
        print('wrote', dst, os.path.getsize(dst), 'bytes (signature, version, manifest and secrets checked)')

    # ---- 2. the iPhone / web edition
    site_files = tree_all(SITE)
    for must in ('.nojekyll', '_headers', 'sw.js', 'index.html', 'manifest.webmanifest'):
        if must not in site_files:
            sys.exit('the site folder lacks ' + must)
    gate('secret_scan.py', SITE, '--public', SITE)
    a = OUT + '/Fayyad-iPhone-%s.zip' % VERSION
    guard(a)
    top = 'Fayyad-iPhone-%s/' % VERSION
    a_stage = staged(os.path.basename(a))
    with zipfile.ZipFile(a_stage, 'w') as z:
        put(z, top + 'HOSTING.md', HOSTING)
        for rel in site_files:
            put(z, top + 'site/' + rel, SITE + '/' + rel)
    gate('secret_scan.py', a_stage)
    publish(a_stage, a)
    print('wrote', a, os.path.getsize(a), 'bytes,', len(site_files), 'site files')

    for p in (OUT + '/Fayyad-%s.apk' % VERSION, OUT + '/Fayyad-Friends-%s.apk' % VERSION, a):
        print(sha(p), os.path.basename(p))


main()
