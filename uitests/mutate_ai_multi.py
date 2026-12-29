#!/usr/bin/env python3
"""Deliberate breakages of the 1.17.0 assistant code that decides which AI service is asked, with which key, in which order, and what a failure means
(AiRouter.java, AiProviders.java, AiKeyBook.java and the page-side rules in assets/www/ai-core.js). Each one must make a test fail.

The tests: J = node tests/ai-java.test.js (compiles the phone-side classes and runs them against mock servers), C = node tests/ai-core.test.js.
Each breakage runs in its own scratch copy of the sources and the tests; nothing in the working copy is touched.

    python3 -I uitests/mutate_ai_multi.py            all breakages
    python3 -I uitests/mutate_ai_multi.py 3 7        only these numbers
    python3 -I uitests/mutate_ai_multi.py --check    only prove that every piece to break is found exactly once

Left out on purpose (the result is the same with or without the piece, so no test can tell):
  - the Locale in the lower-casing of the kind in errorJson (the kinds are plain ASCII);
  - the guard against a cancel right after a switch (the guard at the top of the model loop ends the run before anything is asked or said);
  - Math.max(0, ...) on the token counts handed to onDone (the JSON the page receives is cleaned again by count());
  - the guard «fail == null || last == null» for the last service (a list of models is never empty, and a call that ends without done or error cannot come from AiClient);
  - the same silent-end guard that turns it into a lost connection (AiClient always ends with done or error);
  - the cap of three on the list she sends (there are only three known services and a repeat is dropped, so the list can never be longer).
"""
import os, shutil, subprocess, sys, time
import signal
from concurrent.futures import ThreadPoolExecutor

ROOT = '/home/claude/fayyad-app/work'
JAVA = 'src/app/saveplan/budget/'
WWW = 'assets/www/'
NODE = '/opt/node22/bin/node'
TESTS = {'J': 'tests/ai-java.test.js', 'C': 'tests/ai-core.test.js'}
TEST_FILES = ['ai-java.test.js', 'ai-core.test.js', 'AiJavaTest.java', 'AiProvidersJavaTest.java']

R = JAVA + 'AiRouter.java'
P = JAVA + 'AiProviders.java'
K = JAVA + 'AiKeyBook.java'
C = WWW + 'ai-core.js'

# (name, file, [(old, new)], test)
M = [
    # ---- the router: who is asked next, and what the page is told ----
    ('router: a failure after some text is no longer final', R, [('if (cap.chars > 0) {\n                    out.onError(', 'if (cap.chars > 1000000) {\n                    out.onError(')], 'J'),
    ('router: a model the service does not know is not replaced by the next one', R, [('if (kind.equals("model") && m + 1 < models.size()) {', 'if (false && m + 1 < models.size()) {')], 'J'),
    ('router: any failure kind tries the next model', R, [('if (kind.equals("model") && m + 1 < models.size()) {', 'if (m + 1 < models.size()) {')], 'J'),
    ('router: a refusal from the last service is an error', R, [('if ("refusal".equals(cap.stop) && cap.chars == 0 && hasNext) {', 'if ("refusal".equals(cap.stop) && cap.chars == 0) {')], 'J'),
    ('router: a refusal after some text moves on', R, [('if ("refusal".equals(cap.stop) && cap.chars == 0 && hasNext) {', 'if ("refusal".equals(cap.stop) && hasNext) {')], 'J'),
    ('router: a refusal never moves on', R, [('if ("refusal".equals(cap.stop) && cap.chars == 0 && hasNext) {', 'if (false) {')], 'J'),
    ('router: the page is not told about the switch', R, [('out.onSwitch(s.p.id, slots.get(i + 1).p.id, fail);', '')], 'J'),
    ('router: the switch names the same service twice', R, [('out.onSwitch(s.p.id, slots.get(i + 1).p.id, fail);', 'out.onSwitch(s.p.id, s.p.id, fail);')], 'J'),
    ('router: the failed services are not remembered for the answer', R, [('fell.add(fail);', '')], 'J'),
    ('router: a message keeps the key inside it', R, [('String msg = scrub(cap.message, keys);', 'String msg = cap.message == null ? "" : cap.message;')], 'J'),
    ('router: the final error keeps the key inside it', R, [('cut(scrub(last.message, keys), ERROR_CHARS)', 'cut(last.message, ERROR_CHARS)')], 'J'),
    ('router: the line about a failed service is not cut', R, [('cut(msg, FAIL_CHARS));', 'msg);')], 'J'),
    ('router: the error after some text is not cut', R, [('out.onError(cap.status, cap.type, cut(msg, ERROR_CHARS), cap.rid, kind, s.p.id, listWith(fell, fail));', 'out.onError(cap.status, cap.type, msg, cap.rid, kind, s.p.id, listWith(fell, fail));')], 'J'),
    ('router: a cancel after the call is not noticed', R, [('client.ask(s.key, models.get(m), req, cap, cancel);\n                if (cancel.isOn()) {\n                    return;\n                }', 'client.ask(s.key, models.get(m), req, cap, cancel);')], 'J'),
    ('router: a cancel before the start is not noticed', R, [('static void run(List<Slot> slots, AiPolicy.Request req, Out out, AiClient.Cancel cancel, Clients clients) {\n        if (cancel.isOn()) {\n            return;\n        }', 'static void run(List<Slot> slots, AiPolicy.Request req, Out out, AiClient.Cancel cancel, Clients clients) {')], 'J'),
    ('router: no key at all gives another name', R, [('out.onError(0, "no_key", "", null, "other", "", new ArrayList<Fail>());', 'out.onError(0, "none", "", null, "other", "", new ArrayList<Fail>());')], 'J'),
    ('router: only the first key is taken out of messages', R, [('keys.add(s.key);', 'if (keys.isEmpty()) keys.add(s.key);')], 'J'),
    ('router: the key is not replaced', R, [('t = t.replace(k, "[key]");', 't = t.replace(k, k);')], 'J'),
    ('router: a short text is not cut', R, [('return t.length() > max ? t.substring(0, max) : t;', 'return t;')], 'J'),
    ('router: a negative count is shown as it is', R, [('return Math.max(0, n);', 'return n;')], 'J'),
    ('router: the last failed service is missing from the list', R, [('last.rid, fail.kind, s.p.id, listWith(fell, fail));', 'last.rid, fail.kind, s.p.id, fell);')], 'J'),
    ('router: the answer does not say who gave it', R, [('+ ",\\"pv\\":" + q(provider) + ",\\"md\\":" + q(model)', '+ ",\\"pv\\":\\"\\",\\"md\\":" + q(model)')], 'J'),
    # ---- the providers: key shapes, order, models, what an error means ----
    ('providers: a Claude key is taken as a ChatGPT key', P, [('"^sk-(?!ant-)(?!or-)[A-Za-z0-9_-]{20,400}$"', '"^sk-(?!or-)[A-Za-z0-9_-]{20,400}$"')], 'J'),
    ('providers: an OpenRouter key is taken as a ChatGPT key', P, [('"^sk-(?!ant-)(?!or-)[A-Za-z0-9_-]{20,400}$"', '"^sk-(?!ant-)[A-Za-z0-9_-]{20,400}$"')], 'J'),
    ('providers: a short text is taken as a Gemini key', P, [('AIza[0-9A-Za-z_-]{30,60}', 'AIza[0-9A-Za-z_-]{3,60}')], 'J'),
    ('providers: a short text is taken as a Claude key', P, [('"^sk-ant-[A-Za-z0-9_-]{16,400}$"', '"^sk-ant-[A-Za-z0-9_-]{1,400}$"')], 'J'),
    ('providers: every key is accepted', P, [('return s != null && p.accepts(s) ? s : null;', 'return s;')], 'J'),
    ('providers: the whitespace in a pasted key is kept', P, [('if (Character.isWhitespace(c) || c == \'"\'', 'if (false || c == \'"\'')], 'J'),
    ('providers: a key with a quote around it is refused', P, [("|| c == '\\''", '|| false')], 'J'),
    ('providers: the hint shows five characters', P, [('key.substring(key.length() - 4)', 'key.substring(key.length() - 5)')], 'J'),
    ('providers: a service named twice is kept twice', P, [('if (p != null && !out.contains(p.id) && out.size() < MAX) {', 'if (p != null && out.size() < MAX) {')], 'J'),
    ('providers: no order means no service', P, [('if (!o.containsKey("prov")) {\n            out.add(ANTHROPIC);\n            return out;\n        }', 'if (!o.containsKey("prov")) {\n            return out;\n        }')], 'J'),
    ('providers: the fast and smart model lists are swapped', P, [('"smart".equals(tier) ? p.smart : p.fast', '"smart".equals(tier) ? p.fast : p.smart')], 'J'),
    ('providers: the test request gets the full answer limit', P, [('if ("ping".equals(tier)) {\n            return 256;\n        }', '')], 'J'),
    ('providers: any text is a model name', P, [('if (model == null || !MODEL_ID.matcher(model).matches()) {', 'if (model == null) {')], 'J'),
    ('providers: a missing balance is not told from a bad key', P, [('status == 402 || t.equals("billing_error")', 'status == 4020 || t.equals("billing_error")')], 'J'),
    ('providers: the low-balance text is not known', P, [('m.contains("credit balance is too low")', 'm.contains("credit balance is too high")')], 'J'),
    ('providers: a country limit is not told from a bad key', P, [('m.contains("free tier is not available")', 'm.contains("free tier is available")')], 'J'),
    ('providers: a refused key is not known', P, [('if (status == 401 || status == 403 ||', 'if (status == 4010 || status == 403 ||')], 'J'),
    ('providers: a Gemini key that is not valid is not known', P, [('m.contains("api key not valid")', 'm.contains("api key is valid")')], 'J'),
    ('providers: a model that is not there is not known', P, [('if (status == 404 || (status == 400', 'if (status == 4040 || (status == 400')], 'J'),
    ('providers: a limit is not known', P, [('if (status == 429 || t.equals("rate_limit_error")', 'if (status == 4290 || t.equals("rate_limit_error")')], 'J'),
    ('providers: a busy service is not known', P, [('if (status >= 500 || t.equals("overloaded_error")', 'if (status >= 600 || t.equals("overloaded_error")')], 'J'),
    ('providers: a lost connection is not known', P, [('if (t.equals("network") || t.equals("timeout")', 'if (t.equals("networkx") || t.equals("timeout")')], 'J'),
    ('providers: a refusal is not known', P, [('if (t.equals("refusal")) {\n            return "refusal";', 'if (t.equals("refusalx")) {\n            return "refusal";')], 'J'),
    ('providers: ChatGPT reasons the same on both sizes', P, [('return "smart".equals(tier) ? "medium" : "low";', 'return "low";')], 'J'),
    ('providers: Claude gets a Gemini limit', P, [('if (p == null || p == ANTHROPIC_P) {\n            return 0;', 'if (p == null) {\n            return 0;')], 'J'),
    # ---- the key book: one slot per service ----
    ('keys: taking out one key always takes out the vault key', K, [('for (AiProviders.Provider q : AiProviders.all()) {\n            if (disk.get(q.slot) != null) {\n                return;\n            }\n        }\n        try {', 'try {')], 'J'),
    ('keys: taking out one key leaves it in the sealed storage', K, [('session.remove(p.id);\n        disk.remove(p.slot);\n        for (', 'session.remove(p.id);\n        for (')], 'J'),
    ('keys: taking out one key leaves it in memory', K, [('session.remove(p.id);\n        disk.remove(p.slot);\n        for (', 'disk.remove(p.slot);\n        for (')], 'J'),
    ('keys: a memory-only key is not the one used first', K, [('String s = session.get(p.id);\n        if (s != null) {\n            return s;\n        }\n        try {\n            String sealed', 'String s = null;\n        try {\n            String sealed')], 'J'),
    ('keys: a key saved in memory stays on the disk too', K, [('session.put(p.id, key);\n        disk.remove(p.slot);', 'session.put(p.id, key);')], 'J'),
    ('keys: a key saved for good stays in memory too', K, [('if (disk.put(p.slot, vault.seal(key))) {\n                session.remove(p.id);', 'if (disk.put(p.slot, vault.seal(key))) {')], 'J'),
    ('keys: an empty key is saved', K, [('if (p == null || key == null || key.length() == 0) {', 'if (p == null || key == null) {')], 'J'),
    ('keys: a key that cannot be opened counts as saved', K, [('return plain == null || plain.length() == 0 ? null : plain;', 'return plain;')], 'J'),
    # ---- the page-side rules ----
    ('core: a service she did not agree to is asked', C, [('c.okp.indexOf(c.pv[i]) >= 0 && keys[c.pv[i]] === true', 'keys[c.pv[i]] === true')], 'C'),
    ('core: a service with no key on the phone is asked', C, [('c.okp.indexOf(c.pv[i]) >= 0 && keys[c.pv[i]] === true', 'c.okp.indexOf(c.pv[i]) >= 0')], 'C'),
    ('core: the old agreement is lost', C, [("a.ok === 1 ? ['anthropic'] : []", '[]')], 'C'),
    ('core: a service she agreed to can fall out of her list', C, [('for (i = 0; i < okp.length; i++) if (pv.indexOf(okp[i]) < 0) pv.push(okp[i]);', '')], 'C'),
    ('core: a service in her list twice is kept twice', C, [('if (prov(a[i]) && out.indexOf(a[i]) < 0) out.push(a[i]);', 'if (prov(a[i])) out.push(a[i]);')], 'C'),
    ('core: the order text uses another word between names', C, [("return out.join(' ثم ');", "return out.join(' و ');")], 'C'),
    ('core: a switch from a service to itself is worded', C, [("if (!a || !b || a === b) return '';", "if (!a || !b) return '';")], 'C'),
    ('core: two failed services are not listed together', C, [('if (tried.length >= 2) {', 'if (tried.length >= 3) {')], 'C'),
    ('core: a bad key is not offered the settings when all failed', C, [("if (tried[i].kind === 'key' || tried[i].kind === 'credit'", "if (tried[i].kind === 'keyx' || tried[i].kind === 'credit'")], 'C'),
    ('core: a service in the failed list twice is listed twice', C, [('if (p && !seen[p.id]) {', 'if (p) {')], 'C'),
    ('core: Gemini is told its billing text is the same as the others', C, [("if (p.id === 'gemini') return { t: 'مفتاح Gemini يحتاج فوترة", "if (false) return { t: 'مفتاح Gemini يحتاج فوترة")], 'C'),
]


def source(path):
    return open(os.path.join(ROOT, path), encoding='utf-8').read()


def check():
    bad = 0
    for i, m in enumerate(M, 1):
        base = source(m[1])
        for old, new in m[2]:
            c = base.count(old)
            if c != 1:
                bad += 1
                print('%3d %-70s found %d times: %s' % (i, m[0], c, old[:100].replace('\n', '\\n')))
            if old == new:
                bad += 1
                print('%3d %-70s the replacement is the same text' % (i, m[0]))
    print('%d breakages, %d problems' % (len(M), bad))
    return bad


def run_group(cmd, env, limit):
    """Run a command in its own process group; on timeout kill the whole group, so a test
    process that never exits cannot keep the pipe open and stall the run."""
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=env, start_new_session=True)
    try:
        out, _ = p.communicate(timeout=limit)
        return p.returncode, out or '', False
    except subprocess.TimeoutExpired:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        out, _ = p.communicate()
        return -9, out or '', True


def one(n):
    name, target, pairs, kind = M[n - 1]
    scratch = '/tmp/mutai-%d' % n
    t = time.time()
    if os.path.isdir(scratch):
        shutil.rmtree(scratch)
    os.makedirs(scratch + '/' + JAVA)
    os.makedirs(scratch + '/tests')
    os.makedirs(scratch + '/' + WWW)
    for f in os.listdir(os.path.join(ROOT, JAVA)):
        if f.endswith('.java'):
            shutil.copy(os.path.join(ROOT, JAVA, f), scratch + '/' + JAVA + f)
    for f in TEST_FILES:
        shutil.copy(os.path.join(ROOT, 'tests', f), scratch + '/tests/' + f)
    shutil.copy(os.path.join(ROOT, C), scratch + '/' + C)
    text = source(target)
    for old, new in pairs:
        if text.count(old) != 1:
            raise SystemExit('the piece to break is not found exactly once (%d): %s' % (text.count(old), old[:100]))
        text = text.replace(old, new)
    with open(scratch + '/' + target, 'w', encoding='utf-8') as fh:
        fh.write(text)
    env = dict(os.environ, JAVA_TOOL_OPTIONS='', _JAVA_OPTIONS='')
    code, out, hung = run_group([NODE, scratch + '/' + TESTS[kind]], env, 180)
    shutil.rmtree(scratch, ignore_errors=True)
    secs = time.time() - t
    if 'do not compile' in out or 'does not compile' in out:
        return n, name, 'INVALID', 'the broken code does not compile', secs
    fails = [l for l in out.splitlines() if l.startswith('FAIL')]
    if hung:
        return n, name, 'killed', 'the tests hang (stopped after 180 s)' + ((' after: ' + fails[0][:70]) if fails else ''), secs
    if code != 0:
        return n, name, 'killed', (fails[0][:110] if fails else 'exit %d' % code), secs
    return n, name, 'ALIVE', 'all tests still pass', secs


def main():
    args = sys.argv[1:]
    if args and args[0] == '--check':
        sys.exit(1 if check() else 0)
    pick = [int(a) for a in args] or list(range(1, len(M) + 1))
    alive, invalid, killed = [], [], 0
    with ThreadPoolExecutor(max_workers=2) as ex:
        for f in [ex.submit(one, n) for n in pick]:
            n, name, st, why, secs = f.result()
            if st == 'killed':
                killed += 1
                print('killed  %3d %-70s %s  (%ds)' % (n, name, why, secs), flush=True)
            elif st == 'INVALID':
                invalid.append((n, name))
                print('INVALID %3d %-70s %s' % (n, name, why), flush=True)
            else:
                alive.append((n, name))
                print('ALIVE   %3d %-70s %s  (%ds)' % (n, name, why, secs), flush=True)
    print('\n%d of %d deliberate breakages caught' % (killed, len(pick)))
    if invalid:
        print('INVALID (fix the breakage): ' + ', '.join('%d %s' % a for a in invalid))
    if alive:
        print('NOT CAUGHT: ' + ', '.join('%d %s' % a for a in alive))
    sys.exit(1 if (alive or invalid) else 0)


main()
