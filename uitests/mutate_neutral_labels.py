#!/usr/bin/env python3
"""Deliberate breakages for tests/neutral-labels.test.js: the words «حلّلي», «جرّبي», «لخّصي», «رتّبي», «اختاري», «احفظي», «افتحي» are put back on a control,
one at a time, in a scratch copy of the folders the test reads; the test must fail on each and must name the file that was broken.

    python3 -I uitests/mutate_neutral_labels.py            the untouched copy must pass, then every breakage
    python3 -I uitests/mutate_neutral_labels.py 3 7        only these numbers
    python3 -I uitests/mutate_neutral_labels.py --check    only prove that every piece to break is found exactly once

Every file of the scratch copy is a link to the real one except the broken file (a copy with the one change), so the real files are never touched.
"""
import os, shutil, subprocess, sys

ROOT = '/home/claude/fayyad-app/work'
NODE = '/opt/node22/bin/node'
SCRATCH = '/tmp/mut-neutral'
READ = ['assets/www', 'tools', 'tools/share']        # the folders the test reads

# (what is put back, file, old text or None to add the new text at the end, new text)
APPEND = None
MUTANTS = [
    ('«حلّلي» on the bank-messages page', 'assets/www/sms.js', '<button class="bt g" id="smpa">تحليل</button>', '<button class="bt g" id="smpa">حلّلي</button>'),
    ('«حلّلي صرفي» on the analysis card of the page', 'assets/www/index.html', 'width:100%">تحليل صرفي بالذكاء الاصطناعي</button>', 'width:100%">حلّلي صرفي بالذكاء الاصطناعي</button>'),
    ('«حلّلي صرفي» in the source of the page', 'tools/save-plan-app.html', 'width:100%">تحليل صرفي بالذكاء الاصطناعي</button>', 'width:100%">حلّلي صرفي بالذكاء الاصطناعي</button>'),
    ('«جرّبي مرة ثانية» on the retry button of the assistant', 'assets/www/ai.js', "icon('refresh') + ' إعادة المحاولة'", "icon('refresh') + ' جرّبي مرة ثانية'"),
    ('«لخّصي لي الأخبار» on the news button of the assistant', 'assets/www/ai.js', "icon('news') + ' تلخيص الأخبار'", "icon('news') + ' لخّصي لي الأخبار'"),
    ('«رتّبي لي أولويات الدفع» as the title of a starter chip', 'assets/www/ai-core.js', "{ t: 'ترتيب أولويات الدفع', q:", "{ t: 'رتّبي لي أولويات الدفع', q:"),
    ('«اختاري» inside a label', 'assets/www/sms.js', '(مدة أطول للأشهر السابقة)', '(للأشهر السابقة اختاري مدة أطول)'),
    ('«جرّبيه» (a command with an object ending) on a service row of the assistant', 'assets/www/ai.js', "btn('data-ax=\"test\" data-axi=\"' + id + '\"', 'تجربته', 'g')", "btn('data-ax=\"test\" data-axi=\"' + id + '\"', 'جرّبيه', 'g')"),
    ('«جرّبيه» on the invitation button of the Month card', 'assets/www/ai.js', "btn('data-ax=\"open\"', 'تجربة المساعد')", "btn('data-ax=\"open\"', 'جرّبيه')"),
    ('«غيّريه» inside the date label of the review sheet', 'assets/www/sms.js', 'تاريخ العملية (تعديله لو الرسالة قديمة)', 'تاريخ العملية (غيّريه لو الرسالة قديمة)'),
    ('«احفظي» on a button of the friends\' edition', 'tools/share/onboard.js', APPEND, "\nvar _x = '<button class=\"bt\">احفظي</button>';\n"),
    ('«افتحي» on a button of the iPhone patch', 'tools/pwa_patch.py', APPEND, "\n_x = '<button class=\"bt\">افتحي</button>'\n"),
    ('«وافتحي» (with a prefix) in an aria-label of the page', 'assets/www/index.html', APPEND, '\n<span aria-label="وافتحي القائمة"></span>\n'),
]


def check():
    bad = 0
    for i, (what, f, old, new) in enumerate(MUTANTS, 1):
        p = os.path.join(ROOT, f)
        if not os.path.isfile(p):
            bad += 1
            print('%3d %-60s the file is missing: %s' % (i, what, f))
            continue
        if old is not None:
            c = open(p, encoding='utf-8').read().count(old)
            if c != 1:
                bad += 1
                print('%3d %-60s found %d times: %s' % (i, what, c, old[:80]))
            if old == new:
                bad += 1
                print('%3d %-60s the replacement is the same text' % (i, what))
    print('%d breakages, %d problems' % (len(MUTANTS), bad))
    return bad


def build(scratch, broken, old, new):
    if os.path.isdir(scratch):
        shutil.rmtree(scratch)
    for d in READ:
        os.makedirs(os.path.join(scratch, d), exist_ok=True)
        for name in os.listdir(os.path.join(ROOT, d)):
            src = os.path.join(ROOT, d, name)
            if os.path.isfile(src):
                os.symlink(src, os.path.join(scratch, d, name))
    if broken:
        dst = os.path.join(scratch, broken)
        text = open(os.path.join(ROOT, broken), encoding='utf-8').read()
        os.unlink(dst)
        with open(dst, 'w', encoding='utf-8') as f:
            f.write(text + new if old is None else text.replace(old, new))
    os.symlink(os.path.join(ROOT, 'tests'), os.path.join(scratch, 'tests'))


def run(scratch):
    env = dict(os.environ, FAYYAD_ROOT=scratch)
    r = subprocess.run([NODE, os.path.join(ROOT, 'tests', 'neutral-labels.test.js')], capture_output=True, text=True, env=env, timeout=120)
    return r.returncode, r.stdout + r.stderr


def main():
    args = [a for a in sys.argv[1:]]
    if '--check' in args:
        sys.exit(1 if check() else 0)
    if check():
        sys.exit(2)
    want = [int(a) for a in args if a.isdigit()] or list(range(1, len(MUTANTS) + 1))
    build(SCRATCH, None, None, None)
    rc, out = run(SCRATCH)
    print('untouched copy: exit %d  %s' % (rc, out.strip().splitlines()[-1][:110]))
    if rc != 0:
        sys.exit(1)
    alive = 0
    for i in want:
        what, f, old, new = MUTANTS[i - 1]
        build(SCRATCH, f, old, new)
        rc, out = run(SCRATCH)
        named = [l for l in out.splitlines() if l.startswith('FAIL') and os.path.basename(f) in l]
        verdict = 'killed' if rc == 1 and named else ('FAILED BUT NOT BY NAME' if rc == 1 else 'ALIVE')
        if verdict != 'killed':
            alive += 1
        print('%3d %-8s %s' % (i, verdict, what))
        if named:
            print('            ' + named[0][:150])
    shutil.rmtree(SCRATCH, ignore_errors=True)
    print('%d breakages, %d not caught' % (len(want), alive))
    sys.exit(1 if alive else 0)


main()
