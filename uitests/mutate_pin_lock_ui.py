#!/usr/bin/env python3
"""Deliberate breakages of the lock code in the GENERATED page: each one must make uitests/pin-lock.ui.test.js fail.

The page is copied to a scratch folder (every other file of assets/www is linked there, never copied or changed), one
piece of its script is broken, the page is sealed again (so its content-security policy still lets the script run: a
broken seal would make every test fail and prove nothing) and the lock test is run against the broken copy.

    python3 -I uitests/mutate_pin_lock_ui.py            all breakages
    python3 -I uitests/mutate_pin_lock_ui.py 3 7        only these numbers
"""
import os, shutil, subprocess, sys, time

ROOT = '/home/claude/fayyad-app'
WWW = ROOT + '/work/assets/www'
SCRATCH = '/tmp/mut-www'
sys.path.insert(0, ROOT + '/work/tools')
import csp  # noqa: E402

MUTANTS = [
    ('export keeps the lock', "const o=Object.assign({},D);delete o.pin;delete o.pinf;", "const o=Object.assign({},D);"),
    ('restore imports the pin of the file', "D=o;delete D.pin;delete D.pinf;if(lock.pin)", "D=o;if(lock.pin)"),
    ('restore drops the phone\'s own lock', "if(lock.pin)D.pin=lock.pin;if(lock.pinf)D.pinf=lock.pinf;", ""),
    ('wrong codes are not saved', "D.pinf=PINLOCK.failed(D.pinf,Date.now());save();v='';draw()", "D.pinf=PINLOCK.failed(D.pinf,Date.now());v='';draw()"),
    ('keys stay enabled while waiting', "${w||busy?' disabled':''}", "${busy?' disabled':''}"),
    ('keys enabled and the guard removed', [("${w||busy?' disabled':''}", "${busy?' disabled':''}"), ("if(busy||left())return;const k=b.dataset.k", "if(busy)return;const k=b.dataset.k")]),
    ('any 4-digit shape is not checked', "if(!PINLOCK.valid(v)){NAT.toast('الرمز لازم يكون 4 أرقام');return}", ""),
    ('the old reversible code is saved', "PINLOCK.create(v).then(r=>{D.pin=r;", "Promise.resolve(PINLOCK.legacyHash(v)).then(r=>{D.pin=r;"),
    ('the right code keeps the count', "if(r.upgrade||D.pinf){delete D.pinf;save()}", "if(r.upgrade){save()}"),
    ('remove keeps the count', "$('prm').onclick=()=>{delete D.pin;delete D.pinf;save();render()}", "$('prm').onclick=()=>{delete D.pin;save();render()}"),
    ('an old code is not upgraded', "if(r.upgrade)D.pin=r.upgrade;", ""),
    ('the message is not an alert', 'id="lke" role="alert"', 'id="lke"'),
    ('Arabic digits are not converted', "const v=PINLOCK.normalize($('pn').value);", "const v=$('pn').value;"),
    ('no lock after the background', "else if(D.pin&&hiddenAt&&Date.now()-hiddenAt>LOCK_AFTER_HIDDEN_MS)showLock()", "else if(false)showLock()"),
    ('any wait is ignored', "const left=()=>PINLOCK.remaining(D.pinf,Date.now());", "const left=()=>0;"),
]


def prepare(pairs):
    base = open(WWW + '/index.html', encoding='utf-8').read()
    for old, _ in pairs:
        if base.count(old) != 1:
            raise SystemExit('the piece to break is not found exactly once (%d): %s' % (base.count(old), old[:70]))
    for old, new in pairs:
        base = base.replace(old, new)
    if os.path.isdir(SCRATCH):
        shutil.rmtree(SCRATCH)
    os.makedirs(SCRATCH)
    for name in os.listdir(WWW):
        if name != 'index.html':
            os.symlink(os.path.join(WWW, name), os.path.join(SCRATCH, name))
    with open(SCRATCH + '/index.html', 'w', encoding='utf-8') as f:
        f.write(base)
    csp.seal(SCRATCH + '/index.html', 'app')


def main():
    pick = [int(a) for a in sys.argv[1:]] or list(range(1, len(MUTANTS) + 1))
    env = dict(os.environ, NODE_PATH='/home/claude/.npm-global/lib/node_modules', PLAYWRIGHT_BROWSERS_PATH='/opt/pw-browsers',
               FAYYAD_PAGE='file://' + SCRATCH + '/index.html')
    alive, killed = [], 0
    for n in pick:
        name, *rest = MUTANTS[n - 1]
        prepare(rest[0] if isinstance(rest[0], list) else [(rest[0], rest[1])])
        t = time.time()
        r = subprocess.run(['/opt/node22/bin/node', ROOT + '/uitests/pin-lock.ui.test.js'], cwd=ROOT + '/uitests', env=env,
                           capture_output=True, text=True, timeout=400)
        lines = (r.stdout + r.stderr).splitlines()
        fails = [l for l in lines if l.startswith('FAIL') or l.startswith('CRASH')]
        if r.returncode != 0 and fails:
            killed += 1
            print('killed  %2d %-40s %2d failing  e.g. %s  (%ds)' % (n, name, len(fails), fails[0][:110], time.time() - t), flush=True)
        else:
            alive.append((n, name))
            print('ALIVE   %2d %-40s exit %s' % (n, name, r.returncode), flush=True)
    shutil.rmtree(SCRATCH)
    print('\n%d of %d deliberate breakages caught' % (killed, len(pick)))
    if alive:
        print('NOT CAUGHT: ' + ', '.join('%d %s' % a for a in alive))
    sys.exit(1 if alive else 0)


main()
