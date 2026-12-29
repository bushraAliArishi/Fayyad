#!/usr/bin/env python3
"""Add ONE new file to the outputs folder: Fayyad-SMS-1.26.0.apk
(the 1.26.0 owner app WITH the READ_SMS permission, built by `WITH_SMS=1 ./build.sh`).

It never overwrites or deletes anything: the target is opened with mode 'xb', so an existing file stops the script.
Before copying it checks the signer, the version, that READ_SMS is declared, the whole manifest (tools/apk_audit.py --sms: permissions, exported parts,
no debugging, no backups, no clear text) and that no key or secret sits inside the file (tools/secret_scan.py).
Run:  python3 -I /home/claude/fayyad-app/pack_sms_1260.py
"""
import hashlib
import os
import subprocess
import sys

ROOT = '/home/claude/fayyad-app/work'
SRC = ROOT + '/build/Fayyad-SMS.apk'
OUT = '/mnt/user-data/outputs'
DST = OUT + '/Fayyad-SMS-1.26.0.apk'
DIGEST = '67656625bf2fe38369b4ff260551cd4d57e9a656ff1cb89748df25fc2ef32104'


def run(*args):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def gate(tool, *args):
    r = run(sys.executable, '-I', ROOT + '/tools/' + tool, *args)
    if r.returncode != 0:
        sys.exit('RELEASE GATE FAILED: %s %s\n%s%s' % (tool, ' '.join(args), r.stdout, r.stderr))
    print('  gate ok:', r.stdout.strip().splitlines()[-1][:170])


def sha(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    if not os.path.basename(DST).startswith('Fayyad-'):
        sys.exit('refusing: name must start with Fayyad-')
    if os.path.exists(DST):
        sys.exit('refusing: ' + DST + ' already exists')

    r = run('apksigner', 'verify', '--print-certs', SRC)
    if r.returncode != 0 or DIGEST not in r.stdout:
        sys.exit('signature check failed\n' + r.stdout + r.stderr)

    badging = run('aapt2', 'dump', 'badging', SRC).stdout
    if "package: name='app.saveplan.budget' versionCode='38' versionName='1.26.0'" not in badging:
        sys.exit('version check failed')
    if "uses-permission: name='android.permission.READ_SMS'" not in badging:
        sys.exit('READ_SMS is not declared in the SMS build')

    gate('apk_audit.py', SRC, '--package', 'app.saveplan.budget', '--version-code', '38', '--version-name', '1.26.0', '--sms')
    gate('secret_scan.py', SRC)

    with open(SRC, 'rb') as s, open(DST, 'xb') as d:   # 'xb': fails if the file exists, so nothing can be overwritten
        d.write(s.read())

    a, b = sha(SRC), sha(DST)
    if a != b:
        sys.exit('copy differs from the source')
    print('wrote', DST, os.path.getsize(DST), 'bytes')
    print('sha256', b)


main()
