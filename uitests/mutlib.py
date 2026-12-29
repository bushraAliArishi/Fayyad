#!/usr/bin/env python3
"""The engine of the deliberate-breakage scripts (mutate_sms_auto.py, mutate_sms_links.py).

A scratch copy of assets/www is built for each breakage (every file linked, never copied, except the one that is broken), exactly one piece of the
code is broken, and the tests run against the broken copy, cheapest first. A breakage no test notices is reported ALIVE and the script exits 1.

Test names:  N:sms  N:auto  N:links      node tests/*.test.js run against the broken copy (pure functions)
             U:auto  U:links[:filter]    browser tests in the real page (the filter is the ONLY= text of the section that should catch it;
                                         when that section does not, the whole file runs before the breakage is called alive)
"""
import os, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

ROOT = '/home/claude/fayyad-app'
WWW = ROOT + '/work/assets/www'
TESTS = ROOT + '/work/tests'
NODE = '/opt/node22/bin/node'
sys.path.insert(0, ROOT + '/work/tools')
import csp  # noqa: E402

NODE_TESTS = {'sms': 'sms.test.js', 'auto': 'sms-auto.test.js', 'links': 'sms-links.test.js', 'debts': 'debts.test.js'}
UI_TESTS = {'auto': 'sms-auto.ui.test.js', 'links': 'sms-links.ui.test.js', 'live': 'sms-live.ui.test.js'}


def check(mutants):
    """every piece to break must be found exactly once in its file"""
    bad = 0
    for i, m in enumerate(mutants, 1):
        base = open(WWW + '/' + m[1], encoding='utf-8').read()
        for old, new in m[2]:
            c = base.count(old)
            if c != 1:
                bad += 1
                print('%3d %-60s found %d times: %s' % (i, m[0], c, old[:100].replace('\n', '\\n')))
            if old == new:
                bad += 1
                print('%3d %-60s the replacement is the same text' % (i, m[0]))
    print('%d breakages, %d problems' % (len(mutants), bad))
    return bad


def prepare(scratch, target, pairs):
    if os.path.isdir(scratch):
        shutil.rmtree(scratch)
    os.makedirs(scratch + '/assets/www')
    os.makedirs(scratch + '/tests')
    base = open(WWW + '/' + target, encoding='utf-8').read()
    for old, _ in pairs:
        if base.count(old) != 1:
            raise SystemExit('the piece to break is not found exactly once (%d): %s' % (base.count(old), old[:100]))
    for old, new in pairs:
        base = base.replace(old, new)
    for name in os.listdir(WWW):
        if name != target:
            os.symlink(os.path.join(WWW, name), os.path.join(scratch, 'assets/www', name))
    with open(scratch + '/assets/www/' + target, 'w', encoding='utf-8') as f:
        f.write(base)
    if target == 'index.html':
        csp.seal(scratch + '/assets/www/index.html', 'app')   # the sealed policy carries the script's hash: a stale seal would fail everything and prove nothing
    for f in NODE_TESTS.values():
        shutil.copy(TESTS + '/' + f, scratch + '/tests/' + f)


def failing(r):
    lines = (r.stdout + r.stderr).splitlines()
    return [l for l in lines if l.startswith('FAIL') or l.startswith('CRASH') or l.startswith('HARNESS') or 'Error:' in l]


def run_spec(spec, scratch, env):
    parts = spec.split(':')
    kind, name, flt = parts[0], parts[1], (parts[2] if len(parts) > 2 else None)
    if kind == 'N':
        return subprocess.run([NODE, scratch + '/tests/' + NODE_TESTS[name]], capture_output=True, text=True, timeout=240)
    e = dict(env, FAYYAD_PAGE='file://' + scratch + '/assets/www/index.html')
    if flt:
        e['ONLY'] = flt
    return subprocess.run([NODE, ROOT + '/uitests/' + UI_TESTS[name]], cwd=ROOT + '/uitests', env=e, capture_output=True, text=True, timeout=900)


def one(n, m, default_tests, tag):
    name, target, pairs = m[0], m[1], m[2]
    tests = m[3] if len(m) > 3 else default_tests
    scratch = '/tmp/mut-%s-%d' % (tag, n)
    t = time.time()
    prepare(scratch, target, pairs)
    syn = subprocess.run([NODE, '--check', scratch + '/assets/www/' + target], capture_output=True, text=True) if target.endswith('.js') else None
    if syn is not None and syn.returncode != 0:
        shutil.rmtree(scratch, ignore_errors=True)
        return n, name, 'INVALID', 0, 'the broken file does not even parse: ' + syn.stderr.splitlines()[0][:80], time.time() - t
    env = dict(os.environ, NODE_PATH='/home/claude/.npm-global/lib/node_modules', PLAYWRIGHT_BROWSERS_PATH='/opt/pw-browsers')
    plan = list(tests)
    # a narrow browser filter that misses is followed by the whole file
    full = []
    for s in plan:
        full.append(s)
        if s.startswith('U:') and s.count(':') == 2:
            full.append(s.rsplit(':', 1)[0])
    last = None
    for s in full:
        r = run_spec(s, scratch, env)
        f = failing(r)
        last = (s, r)
        if r.returncode != 0 and f:
            shutil.rmtree(scratch, ignore_errors=True)
            return n, name, 'killed', len(f), '%s: %s' % (s, f[0][:110]), time.time() - t
    shutil.rmtree(scratch, ignore_errors=True)
    return n, name, 'ALIVE', 0, 'exit %s' % (last[1].returncode if last else '-'), time.time() - t


def run_all(mutants, default_tests, tag, jobs=2):
    args = sys.argv[1:]
    if args and args[0] == '--check':
        sys.exit(1 if check(mutants) else 0)
    pick = [int(a) for a in args] or list(range(1, len(mutants) + 1))
    alive, invalid, killed = [], [], 0
    with ThreadPoolExecutor(max_workers=jobs) as ex:
        futs = [ex.submit(one, n, mutants[n - 1], default_tests, tag) for n in pick]
        for f in futs:
            n, name, st, cnt, why, secs = f.result()
            if st == 'killed':
                killed += 1
                print('killed  %3d %-62s %s  (%ds)' % (n, name, why, secs), flush=True)
            elif st == 'INVALID':
                invalid.append((n, name))
                print('INVALID %3d %-62s %s' % (n, name, why), flush=True)
            else:
                alive.append((n, name))
                print('ALIVE   %3d %-62s %s  (%ds)' % (n, name, why, secs), flush=True)
    print('\n%d of %d deliberate breakages caught' % (killed, len(pick)))
    if invalid:
        print('INVALID (fix the breakage): ' + ', '.join('%d %s' % a for a in invalid))
    if alive:
        print('NOT CAUGHT: ' + ', '.join('%d %s' % a for a in alive))
    sys.exit(1 if (alive or invalid) else 0)
