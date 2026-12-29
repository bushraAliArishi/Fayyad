#!/usr/bin/env python3
"""Deliberate breakages of the 1.18.0 arrangement (bar, switch, Settings pages, stacking): each one must make uitests/more.ui.test.js fail.

A scratch copy of assets/www is built for each breakage (every file linked, never copied, except the one that is broken), exactly one piece of
the code is broken, the page is sealed again when it is the page itself (so its content-security policy still lets the script run: a broken seal
would make every test fail and prove nothing) and the test runs against the broken copy. A breakage that no check notices is reported ALIVE.

    python3 -I uitests/mutate_more_ui.py            all breakages
    python3 -I uitests/mutate_more_ui.py 3 7        only these numbers

Left out on purpose (the result is the same with or without the piece):
  - «y: 's'» in the table of which place is lit (NAVG in more.js): the router sends the old link #y to the analysis screen, so the screen is never 'y' and nothing reads that entry.
"""
import os, shutil, subprocess, sys, time

ROOT = '/home/claude/fayyad-app'
WWW = ROOT + '/work/assets/www'
SCRATCH = '/tmp/mut-more'
sys.path.insert(0, ROOT + '/work/tools')
import csp  # noqa: E402

# (name, file, [(old, new), ...])  each old piece must be found exactly once in its file
MUTANTS = [
    ('the bar has no stacking level', 'look.css', [('html nav{z-index:5}', 'html nav{}')]),
    ('the + button has no stacking level', 'look.css', [('.fab{z-index:6;width:58px;', '.fab{width:58px;')]),
    ('the switch, back bar and lists are not positioned', 'skin.css', [('.seg,.sgb,.ml{position:relative}', '.seg,.sgb,.ml{}')]),
    ('leaving the Month does not forget the folds', 'more.js', [("function leave() { FOLD.k = ''; }", 'function leave() { }')]),
    ('the commitments page of instalments lights the plan place', 'more.js', [("p: 'f', o: 'o'", "p: 'o', o: 'o'")]),
    ('a Settings page that is not offered can be opened', 'more.js',
        [('function valid(id) { for (var i = 0; i < SEC.length; i++) if (SEC[i].id === id) return offered(SEC[i]); return false; }',
          'function valid(id) { for (var i = 0; i < SEC.length; i++) if (SEC[i].id === id) return true; return false; }')]),
    ('the iPhone edition shows the occasions switch', 'more.js',
        [("      if ((v === 'o' || v === 'e') && W.WEB) return '';\n", '')]),
    ('every Settings page is open at once', 'index.html', [("(SG===id?'':' hidden')", "''")]),
    ('any text that is part of the word is a place', 'index.html', [("else if(h.length==1&&'psgoefk'.includes(h))V=h;", "else if(h&&'psgoefk'.includes(h))V=h;")]),
    ('any page id is accepted', 'index.html', [('SG=MORE.valid(h.slice(2))?h.slice(2):\'\'', 'SG=h.slice(2)')]),
    ('a toggled group is not remembered as hers', 'more.js', [("    FOLD.u[id] = 1;\n    var host = foldHost(); if (host) paint(host);", "    var host = foldHost(); if (host) paint(host);")]),
    ('folding every group is not remembered as hers', 'more.js', [("else FOLD.s[id] = 1; FOLD.u[id] = 1; });", "else FOLD.s[id] = 1; });")]),
    ('the switch lists no second screen', 'more.js', [("PAIR.p = PAIR.f; PAIR.e = PAIR.o;", "")]),
    ('the reminders page is listed in the iPhone edition, where it would open empty', 'more.js',
        [("on: function () { return typeof evSettingsHtml === 'function' && evSettingsHtml().length > 0; } },", "on: function () { return typeof evSettingsHtml === 'function'; } },")]),
    ('a cream card keeps the night background and red of the page', 'skin.css',
        [('--bg:var(--paper);--ac:var(--navy);--ac2:var(--gold);--ok:var(--green);--bad:var(--cbad);', '')]),
    ('the second-choice button at night is a bright fill under light text', 'skin-glass.css',
        [('html[data-skin="glass"][data-theme="dark"] .bt.g{background:rgba(255,255,255,.12);border-color:var(--hair)}', '')]),
]


def prepare(target, pairs):
    base = open(WWW + '/' + target, encoding='utf-8').read()
    for old, _ in pairs:
        if base.count(old) != 1:
            raise SystemExit('the piece to break is not found exactly once (%d) in %s: %s' % (base.count(old), target, old[:90]))
    for old, new in pairs:
        if old == new:
            raise SystemExit('the replacement is the same text: ' + old[:90])
        base = base.replace(old, new)
    if os.path.isdir(SCRATCH):
        shutil.rmtree(SCRATCH)
    os.makedirs(SCRATCH)
    for name in os.listdir(WWW):
        if name != target:
            os.symlink(os.path.join(WWW, name), os.path.join(SCRATCH, name))
    with open(SCRATCH + '/' + target, 'w', encoding='utf-8') as f:
        f.write(base)
    if target == 'index.html':
        csp.seal(SCRATCH + '/index.html', 'app')


def main():
    args = sys.argv[1:]
    if args == ['check']:
        bad = 0
        for i, (name, target, pairs) in enumerate(MUTANTS, 1):
            base = open(WWW + '/' + target, encoding='utf-8').read()
            for old, new in pairs:
                c = base.count(old)
                if c != 1 or old == new:
                    bad += 1
                    print('%2d %-60s found %d times' % (i, name, c))
        print('%d breakages, %d problems' % (len(MUTANTS), bad))
        sys.exit(1 if bad else 0)
    pick = [int(a) for a in args] or list(range(1, len(MUTANTS) + 1))
    env = dict(os.environ, NODE_PATH='/home/claude/.npm-global/lib/node_modules', PLAYWRIGHT_BROWSERS_PATH='/opt/pw-browsers',
               FAYYAD_PAGE='file://' + SCRATCH + '/index.html')
    alive, killed = [], 0
    for n in pick:
        name, target, pairs = MUTANTS[n - 1]
        prepare(target, pairs)
        t = time.time()
        r = subprocess.run(['/opt/node22/bin/node', ROOT + '/uitests/more.ui.test.js'], cwd=ROOT + '/uitests', env=env,
                           capture_output=True, text=True, timeout=600)
        lines = (r.stdout + r.stderr).splitlines()
        fails = [l for l in lines if l.startswith('FAIL') or l.startswith('CRASH') or 'Error:' in l]
        if r.returncode == 2 and not fails:
            fails = [l for l in lines if 'Timeout' in l][:1] or fails      # the test stopped on a click or a wait that the broken page no longer answers
        if r.returncode != 0 and fails:
            killed += 1
            print('killed  %2d %-58s %2d failing  e.g. %s  (%ds)' % (n, name, len(fails), fails[0][:100], time.time() - t), flush=True)
        else:
            alive.append((n, name))
            print('ALIVE   %2d %-58s exit %s' % (n, name, r.returncode), flush=True)
    shutil.rmtree(SCRATCH, ignore_errors=True)
    print('\n%d of %d deliberate breakages caught' % (killed, len(pick)))
    if alive:
        print('NOT CAUGHT: ' + ', '.join('%d %s' % a for a in alive))
    sys.exit(1 if alive else 0)


main()
