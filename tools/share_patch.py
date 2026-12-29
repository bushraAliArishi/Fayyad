#!/usr/bin/env python3
"""The friends' edition of the page.

   python3 -I tools/patch_app.py          # first: the owner's page, assets/www/index.html
   python3 -I tools/share_patch.py [OUT]  # then: a copy of assets/ in OUT (default build/share/assets) that is the same app, but empty

   What changes, and nothing else:
   - no data of the owner's: the sheet's first-run data (seed, the items table, "return the sheet's data"), the 2024/2025 archive, her labels;
     the first start is the empty database (freshState) and the "Dad transfer" card, which only exists for her budget, is gone
   - a welcome on the first start (tools/share/onboard.js): how the app talks (feminine or masculine), then the salary and the day it arrives
   - the "start again" button in Settings brings the welcome back
   - no news: Google News RSS is for personal, non-commercial use (see the README), so a build that is handed to other people does not
     carry it. The gold page keeps its prices, the assistant keeps chat and lessons. (The code stays in the file; no screen reaches it.)
   The code is the same as the owner's build, so a fix made once is in both. Every replacement below must match exactly the expected number
   of times, so a change in tools/patch_app.py that moves one of these places stops the build instead of silently shipping her data.
   At the end tools/share_check.py reads every file written here for her names and figures; one hit stops the build."""
import os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets')
OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'share', 'assets')
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import share_check, csp

if not (OUT + os.sep).startswith(os.path.join(ROOT, 'build') + os.sep):
    sys.exit('refusing to write outside build/: ' + OUT)
if os.path.isdir(OUT):
    shutil.rmtree(OUT)
shutil.copytree(SRC, OUT)
WWW = os.path.join(OUT, 'www')


def edit(name, steps):
    p = os.path.join(WWW, name)
    s = open(p, encoding='utf-8').read()
    for kind, old, new, n in steps:
        if kind == 'rep':
            c = s.count(old)
            assert c == n, (name, 'expected %d, found %d' % (n, c), old[:90])
            s = s.replace(old, new)
        else:
            s, c = re.subn(old, lambda m: new, s, flags=re.S)
            assert c == n, (name, 'expected %d, found %d' % (n, c), old[:90])
    open(p, 'w', encoding='utf-8').write(s)


def rep(old, new, n=1): return ('rep', old, new, n)
def rx(old, new, n=1): return ('rx', old, new, n)


edit('index.html', [
    # the welcome script, right after the one that decides how the app talks
    rep('<script src="gender.js"></script>', '<script src="gender.js"></script>\n<script src="onboard.js"></script>'),

    # her items table, her sheet (seed) and the function that gives it back
    rx(r"const IT=\[\[[^\n]*\]\];", "const IT=[];"),
    rx(r"function seed\(\)\{.*?\n 12:O\([^\n]*\)\}\}\}\n", "function seed(){return emptyYear()}\n"),
    rx(r"function herState\(\)\{[^\n]*\}\n", ""),
    rep("if(!D||!D.yrs){D=herState()}", "if(!D||!D.yrs){D=freshState()}"),
    rx(r'<div class="rw"><button class="bt g" id="rh">[^<]*</button></div>', ""),
    rx(r"let c2=0;\$\('rh'\)\.onclick=function\(\)\{.*?go\('m',M\)\};\n", ""),
    # the old migrations carry her labels; a new database starts at version 5, so they never ran for it
    rx(r"function migrate5\(\)\{[^\n]*\}\n", "function migrate5(){}\n"),

    # the Dad transfer card (it shows only when item 0 exists, which is her budget) and the name rule for it
    rx(r"\$\{dad>0\?'<div class=\"card\"><h3>تحويل بابا</h3>.*?':''\}", ""),
    rep("/^dad$|بابا/i.test(n)?'بابا':", ""),

    # the archive of 2024 and 2025 and the page that compares years: only the years in the database
    rx(r"const H=\{2024:`.*?`\},SAL=\{[^}]*\};", "const H={},SAL={};"),
    rep("const ys=[...new Set([2024,2025,...Object.keys(D.yrs).map(Number)])].sort(),sa=y=>SAL[y]||fxYS(y),all=[2023,...ys]",
        "const ys=[...new Set(Object.keys(D.yrs).map(Number))].sort(),sa=y=>SAL[y]||fxYS(y),all=[...ys]"),

    # the gold page is prices only
    rep("k:'أسعار مباشرة بالريال والأخبار'", "k:'أسعار مباشرة بالريال'"),

    # the welcome opens on the first start and again after "start again"
    rep("evInit();fxInit();smsInit();", "evInit();fxInit();smsInit();if(window.ONB)ONB.start();"),
    rep("D=freshState();fxBoot();M=curBlock().m;save();evSync();go('m',M)}", "D=freshState();fxBoot();M=curBlock().m;save();evSync();go('m',M);if(window.ONB)ONB.start()}"),
])

# no news (see the header): the gold page without its tab bar, the assistant without its news tab and without the words about news
edit('markets.js', [
    rep("""    var tabs = '<div class="mk-tabs" role="group" aria-label="القسم">' + [['p', 'الأسعار'], ['n', 'الأخبار']].map(function (t) {
      return '<button type="button" data-mk-tab="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';""", "    var tabs = '';"),
    rep("الأسعار المباشرة والأخبار تشتغل داخل تطبيق الجوال.", "الأسعار المباشرة تشتغل داخل تطبيق الجوال."),
])
edit('ai.js', [
    rep("var TABS = [['chat', 'محادثة', 'chat'], ['learn', 'التعلّم', 'learn'], ['news', 'الأخبار', 'news']];",
        "var TABS = [['chat', 'محادثة', 'chat'], ['learn', 'التعلّم', 'learn']];"),
    rep("var VIEWS = ['chat', 'learn', 'news'];", "var VIEWS = ['chat', 'learn'];"),
    rep("'اسألي عن صرفك، تعلّمي، أو اعرفي أخبار اليوم.'", "'اسألي عن صرفك أو تعلّمي.'"),
    rep("'مساعد ذكي يشرح لك صرفك ويعلّمك ويلخّص الأخبار. يشتغل بمفتاحك أنتِ من Claude أو ChatGPT أو Gemini.'", "'مساعد ذكي يشرح لك صرفك ويعلّمك. يشتغل بمفتاحك أنتِ من Claude أو ChatGPT أو Gemini.'"),
])

# the empty month page: once the salary is set, the first step is the fixed items
edit('events.js', [
    rep("1. إضافة راتبك وثوابتك</button>",
        "' + ((D.fxs && D.fxs.length) ? '1. إضافة ثوابتك الشهرية (إيجار، فواتير، اشتراكات)' : '1. إضافة راتبك وثوابتك') + '</button>"),
])

shutil.copy(os.path.join(ROOT, 'tools', 'share', 'onboard.js'), os.path.join(WWW, 'onboard.js'))
# the policy carries the hash of the page's one inline script, and this edition changed that script: seal it again, last
csp.seal(os.path.join(WWW, 'index.html'), 'app')

n, hits = share_check.check(OUT)
for h in hits[:20]:
    print('FOUND', h[0], '|', h[1], '|', h[2])
if hits:
    shutil.rmtree(OUT)
    sys.exit('STOPPED: %d personal hit(s) in the friends\' edition; nothing was kept' % len(hits))
print('friends edition written to', OUT, '(%d files, nothing personal found)' % n)
