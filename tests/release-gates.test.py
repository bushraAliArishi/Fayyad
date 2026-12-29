#!/usr/bin/env python3
"""Tests of the two release gates: tools/apk_audit.py (the manifest of a built apk) and tools/secret_scan.py (keys, passwords, key files).

    python3 -I tests/release-gates.test.py

A gate that never says no is worth nothing, so every rule is tested twice: the real manifest of the 1.22.0 build passes, and each deliberate damage
to it (the damage is a text edit of the real dump) is refused with the right message. The secret scan gets the same treatment with planted keys. Nothing here
contains a whole key: they are put together while the test runs, so the scan of the source folder stays clean.
"""
import base64
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import apk_audit  # noqa: E402
import secret_scan  # noqa: E402

PASSED = FAILED = 0
MUTANT_RUN = bool(os.environ.get('FAYYAD_GATES_MUTANT'))     # set for the copies that are run with one rule deliberately broken


def ok(cond, message, extra=None):
    global PASSED, FAILED
    if cond:
        PASSED += 1
    else:
        FAILED += 1
        print('FAIL ' + message + ('  -> ' + str(extra) if extra is not None else ''))


# ------------------------------------------------------------------ apk_audit

FIXTURE = open(os.path.join(HERE, 'fixtures', 'manifest-1.22.0.xmltree.txt'), encoding='utf-8').read()
SMS_FIXTURE = open(os.path.join(HERE, 'fixtures', 'manifest-1.22.0-sms.xmltree.txt'), encoding='utf-8').read()
PKG, CODE, NAME = 'app.saveplan.budget', '34', '1.22.0'
NS = 'http://schemas.android.com/apk/res/android'


def audit(text, package=PKG, code=CODE, name=NAME, sms=False):
    return apk_audit.audit(text, package, code, name, sms)


def once(text, old, new):
    """one text edit of the real dump; the thing to damage must exist exactly once, so a changed fixture cannot make a test pass by accident"""
    if text.count(old) != 1:
        raise SystemExit('fixture check: %r found %d times' % (old[:80], text.count(old)))
    return text.replace(old, new)


def permission_block(name):
    return ('      E: uses-permission (line=99)\n        A: %s:name(0x01010003)="%s" (Raw: "%s")\n' % (NS, name, name))


def component_block(kind, cls, exported):
    lines = '          E: %s (line=98)\n            A: %s:name(0x01010003)="%s" (Raw: "%s")\n' % (kind, NS, cls, cls)
    if exported is not None:
        lines += '            A: %s:exported(0x01010010)=%s\n' % (NS, 'true' if exported else 'false')
    return lines


def set_exported(text, cls, value):
    rx = re.compile(r'(="[^"]*\.%s" \(Raw: "[^"]*"\)\n\s*A: [^\n]*:exported\(0x01010010\)=)(true|false)' % cls)
    if len(rx.findall(text)) != 1:
        raise SystemExit('fixture check: component %s not found once' % cls)
    return rx.sub(lambda m: m.group(1) + value, text)


def drop_attribute(text, attr):
    rx = re.compile(r'^[ ]*A: [^\n]*:%s\(0x[0-9a-f]+\)=[^\n]*\n' % attr, re.M)
    if len(rx.findall(text)) != 1:
        raise SystemExit('fixture check: attribute %s not found once' % attr)
    return rx.sub('', text)


def add_after(text, anchor_regex, block):
    m = re.search(anchor_regex, text)
    if not m:
        raise SystemExit('fixture check: anchor not found ' + anchor_regex)
    return text[:m.end()] + block + text[m.end():]


def application_attribute(text, line):
    """a new attribute line directly under <application>"""
    return add_after(text, r'      E: application \(line=\d+\)\n', '        A: %s\n' % line)


def has(msgs, part):
    return any(part in m for m in msgs)


def apk_tests():
    # the real manifest of the release passes
    ok(audit(FIXTURE) == [], 'the real manifest of the 1.22.0 build passes every rule', audit(FIXTURE))
    # the friends edition has another package but the same classes
    friends = FIXTURE.replace('package="app.saveplan.budget" (Raw: "app.saveplan.budget")', 'package="app.saveplan.budget.friends" (Raw: "app.saveplan.budget.friends")')
    ok(friends != FIXTURE and audit(friends, package='app.saveplan.budget.friends') == [], 'the friends edition (another package, same classes) passes')
    # classes named with the friends package prefix pass too
    prefixed = FIXTURE.replace('"app.saveplan.budget.', '"app.saveplan.budget.friends.').replace('(Raw: "app.saveplan.budget.', '(Raw: "app.saveplan.budget.friends.')
    ok(audit(prefixed.replace('package="app.saveplan.budget" (Raw: "app.saveplan.budget")', 'package="app.saveplan.budget.friends" (Raw: "app.saveplan.budget.friends")'), package='app.saveplan.budget.friends') == [],
       'class names under the friends package are matched by their short name')

    # SMS edition (1.20.0: it also receives a message the moment it arrives: RECEIVE_SMS and one exported receiver guarded by the system-only BROADCAST_SMS)
    ok(audit(SMS_FIXTURE, sms=True) == [], 'the real manifest of the 1.22.0 SMS build passes when SMS is expected', audit(SMS_FIXTURE, sms=True))
    plain = audit(SMS_FIXTURE, sms=False)
    ok(has(plain, 'READ_SMS is requested but not allowed') and has(plain, 'RECEIVE_SMS is requested but not allowed'), 'both SMS permissions in a normal edition are refused', plain)
    ok(has(plain, 'receiver SmsReceiver exists in an edition that does not read messages'), 'the SMS receiver in a normal edition is refused', plain)
    missing = audit(FIXTURE, sms=True)
    ok(has(missing, 'READ_SMS is expected but missing') and has(missing, 'RECEIVE_SMS is expected but missing'), 'the SMS edition without the two permissions is refused', missing)
    ok(has(missing, 'receiver SmsReceiver is expected in the SMS edition but missing'), 'the SMS edition without its receiver is refused', missing)
    no_recv_perm = re.sub(r'      E: uses-permission \(line=\d+\)\n[^\n]*RECEIVE_SMS[^\n]*\n', '', SMS_FIXTURE)
    ok(no_recv_perm != SMS_FIXTURE and has(audit(no_recv_perm, sms=True), 'RECEIVE_SMS is expected but missing'), 'the SMS edition without RECEIVE_SMS is refused')
    no_read_perm = re.sub(r'      E: uses-permission \(line=\d+\)\n[^\n]*READ_SMS[^\n]*\n', '', SMS_FIXTURE)
    ok(no_read_perm != SMS_FIXTURE and has(audit(no_read_perm, sms=True), 'READ_SMS is expected but missing'), 'the SMS edition without READ_SMS is refused')
    ok(has(audit(drop_attribute(SMS_FIXTURE, 'permission'), sms=True), 'exported without the system-only guard'), 'the SMS receiver without a guard is refused')
    weak = once(SMS_FIXTURE, 'permission(0x01010006)="android.permission.BROADCAST_SMS" (Raw: "android.permission.BROADCAST_SMS")', 'permission(0x01010006)="android.permission.RECEIVE_SMS" (Raw: "android.permission.RECEIVE_SMS")')
    ok(has(audit(weak, sms=True), 'exported without the system-only guard'), 'the SMS receiver guarded by a permission that anyone can hold is refused')
    other = once(SMS_FIXTURE, '"android.provider.Telephony.SMS_RECEIVED" (Raw: "android.provider.Telephony.SMS_RECEIVED")', '"android.intent.action.BOOT_COMPLETED" (Raw: "android.intent.action.BOOT_COMPLETED")')
    ok(has(audit(other, sms=True), 'receiver SmsReceiver answers'), 'the SMS receiver answering another action is refused')
    more = add_after(SMS_FIXTURE, r'[^\n]*"android\.provider\.Telephony\.SMS_RECEIVED"[^\n]*\n',
                     '                  E: action (line=61)\n                    A: %s:name(0x01010003)="android.intent.action.BOOT_COMPLETED" (Raw: "android.intent.action.BOOT_COMPLETED")\n' % NS)
    ok(has(audit(more, sms=True), 'receiver SmsReceiver answers'), 'the SMS receiver answering one more action is refused')
    anchor_sms = r'(?=          E: activity \(line=\d+\)\n)'
    ok(has(audit(add_after(SMS_FIXTURE, anchor_sms, component_block('receiver', 'app.saveplan.budget.Extra', True)), sms=True), 'receiver Extra is exported'), 'a second exported receiver is refused in the SMS edition too')
    ok(has(audit(set_exported(SMS_FIXTURE, 'BootReceiver', 'true'), sms=True), 'BootReceiver is exported'), 'an exported boot receiver is refused in the SMS edition too')

    # wrong identity
    ok(has(audit(FIXTURE, package='app.other'), 'package is'), 'a different package is refused')
    ok(has(audit(FIXTURE, code='21'), 'versionCode is'), 'a different versionCode is refused')
    ok(has(audit(FIXTURE, name='1.15.1'), 'versionName is'), 'a different versionName is refused')
    ok(has(audit(once(FIXTURE, 'versionCode(0x0101021b)=34', 'versionCode(0x0101021b)=35')), 'versionCode is'), 'a changed versionCode in the manifest is refused')

    # target sdk
    ok(has(audit(once(FIXTURE, 'targetSdkVersion(0x01010270)=33', 'targetSdkVersion(0x01010270)=30')), 'targetSdkVersion is 30'), 'targetSdk below 33 is refused')
    ok(audit(once(FIXTURE, 'targetSdkVersion(0x01010270)=33', 'targetSdkVersion(0x01010270)=34')) == [], 'targetSdk 34 is fine')
    ok(has(audit(drop_attribute(FIXTURE, 'targetSdkVersion')), 'targetSdkVersion is 0'), 'no targetSdk at all is refused')

    # permissions
    for extra in ('android.permission.READ_CONTACTS', 'android.permission.CAMERA', 'android.permission.ACCESS_FINE_LOCATION',
                  'android.permission.WRITE_EXTERNAL_STORAGE', 'android.permission.READ_PHONE_STATE', 'android.permission.RECEIVE_SMS'):
        bad = audit(add_after(FIXTURE, r'      E: uses-permission \(line=\d+\)\n[^\n]*INTERNET[^\n]*\n', permission_block(extra)))
        ok(has(bad, extra + ' is requested'), 'an extra permission is refused: ' + extra, bad)
    for gone in ('INTERNET', 'RECEIVE_BOOT_COMPLETED', 'POST_NOTIFICATIONS'):
        text = re.sub(r'      E: uses-permission \(line=\d+\)\n[^\n]*%s[^\n]*\n' % gone, '', FIXTURE)
        ok(text != FIXTURE and has(audit(text), gone + ' is expected but missing'), 'a missing permission is reported: ' + gone)

    # application flags
    ok(has(audit(application_attribute(FIXTURE, '%s:debuggable(0x0101000f)=true' % NS)), 'debuggable'), 'a debuggable app is refused')
    ok(audit(application_attribute(FIXTURE, '%s:debuggable(0x0101000f)=false' % NS)) == [], 'debuggable=false is fine')
    ok(has(audit(once(FIXTURE, 'allowBackup(0x01010280)=false', 'allowBackup(0x01010280)=true')), 'allowBackup is not false'), 'allowBackup=true is refused')
    ok(has(audit(drop_attribute(FIXTURE, 'allowBackup')), 'allowBackup is not false'), 'no allowBackup (which means true) is refused')
    ok(has(audit(once(FIXTURE, 'usesCleartextTraffic(0x010104ec)=false', 'usesCleartextTraffic(0x010104ec)=true')), 'usesCleartextTraffic'), 'clear-text traffic allowed is refused')
    ok(has(audit(drop_attribute(FIXTURE, 'usesCleartextTraffic')), 'usesCleartextTraffic'), 'no explicit clear-text setting is refused')
    ok(has(audit(application_attribute(FIXTURE, '%s:networkSecurityConfig(0x01010527)=@0x7f060000' % NS)), 'network security config'), 'a network security config is refused')

    # components
    ok(has(audit(set_exported(FIXTURE, 'BootReceiver', 'true')), 'BootReceiver is exported'), 'an exported boot receiver is refused (the 1.14.0 state)')
    ok(has(audit(set_exported(FIXTURE, 'ReminderReceiver', 'true')), 'ReminderReceiver is exported'), 'an exported reminder receiver is refused')
    ok(has(audit(set_exported(FIXTURE, 'MainActivity', 'false')), 'launcher activity is not exported'), 'a launcher that is not exported is refused')
    no_flag = re.sub(r'(="[^"]*\.ReminderReceiver" \(Raw: "[^"]*"\)\n)\s*A: [^\n]*:exported\(0x01010010\)=false\n', r'\1', FIXTURE)
    ok(no_flag != FIXTURE and has(audit(no_flag), 'ReminderReceiver does not say whether it is exported'), 'a component that does not say whether it is exported is refused')
    anchor = r'(?=          E: activity \(line=\d+\)\n)'      # a zero-width place: just before the first activity
    ok(has(audit(add_after(FIXTURE, anchor, component_block('service', 'app.saveplan.budget.SyncService', False))), 'service SyncService exists'), 'a service is refused even when it is not exported')
    ok(has(audit(add_after(FIXTURE, anchor, component_block('provider', 'app.saveplan.budget.Files', False))), 'provider Files exists'), 'a content provider is refused')
    ok(has(audit(add_after(FIXTURE, anchor, component_block('receiver', 'app.saveplan.budget.Extra', True))), 'receiver Extra is exported'), 'a new exported receiver is refused')
    ok(has(audit(add_after(FIXTURE, anchor, component_block('activity-alias', 'app.saveplan.budget.Alias', True))), 'activity-alias Alias is exported'), 'an exported activity alias is refused')
    ok(has(audit(add_after(FIXTURE, anchor, component_block('activity', 'app.saveplan.budget.Other', None))), 'Other does not say whether it is exported'),
       'a new activity without an explicit exported is refused')

    # what MainActivity answers
    view = once(FIXTURE, 'android.intent.action.PROCESS_TEXT" (Raw: "android.intent.action.PROCESS_TEXT")', 'android.intent.action.VIEW" (Raw: "android.intent.action.VIEW")')
    ok(has(audit(view), 'MainActivity answers'), 'MainActivity answering VIEW instead of PROCESS_TEXT is refused')
    ok(has(audit(once(FIXTURE, 'android.intent.action.SEND" (Raw: "android.intent.action.SEND")', 'android.intent.action.SEND_MULTIPLE" (Raw: "android.intent.action.SEND_MULTIPLE")')), 'MainActivity answers'),
       'a changed share action is refused')
    link = once(FIXTURE, '          E: intent-filter (line=32)\n', '          E: intent-filter (line=32)\n                  E: action (line=31)\n                    A: %s:name(0x01010003)="android.intent.action.SEND" (Raw: "android.intent.action.SEND")\n' % NS)
    ok(audit(link) == [], 'a repeated action (same set) is not a problem')
    scheme = add_after(FIXTURE, r'                  E: data \(line=35\)\n', '                    A: %s:scheme(0x01010027)="https" (Raw: "https")\n' % NS)
    ok(has(audit(scheme), 'data rule other than mimeType'), 'a web scheme on MainActivity is refused')
    ok(has(audit(once(FIXTURE, 'mimeType(0x01010026)="text/plain" (Raw: "text/plain")\n              E: intent-filter (line=37)', 'mimeType(0x01010026)="*/*" (Raw: "*/*")\n              E: intent-filter (line=37)')), 'data rule'),
       'a mime type other than text/plain is refused')
    host = add_after(FIXTURE, r'                  E: data \(line=40\)\n', '                    A: %s:host(0x01010028)="example.com" (Raw: "example.com")\n' % NS)
    ok(has(audit(host), 'data rule other than mimeType'), 'a host rule on MainActivity is refused')

    # garbage
    ok(has(audit(''), 'could not be read'), 'an empty dump is refused')
    ok(has(audit('not a manifest at all'), 'could not be read'), 'text that is not a dump is refused')
    ok(has(audit(FIXTURE.replace('      E: application (line=12)\n', '      E: not-application (line=12)\n')), 'exactly one <application>'), 'a manifest without <application> is refused')

    # the command line
    r = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'apk_audit.py'), os.path.join(HERE, 'no-such.apk'), '--package', PKG, '--version-code', CODE, '--version-name', NAME],
                       capture_output=True, text=True)
    ok(r.returncode != 0 and 'aapt2' in (r.stderr + r.stdout), 'the command line stops when the apk cannot be read', (r.returncode, r.stderr[:120]))


# ------------------------------------------------------------------ secret_scan

def parts(*p):
    return ''.join(p)


def planted():
    """(rule it must trigger, the line put into a file, the secret part that must never be printed whole, does the report start with its first characters)"""
    rnd = base64.b64encode(hashlib.sha256(b'fayyad-test-seed').digest() + hashlib.sha256(b'fayyad-test-seed-2').digest()).decode().rstrip('=').replace('+', 'Q').replace('/', 'Z')
    anthropic = parts('sk', '-ant-', 'api03-', rnd[:40])
    sk = parts('sk', '-', rnd[:34])
    aws = parts('AK', 'IA', 'ABCDEFGH12345678')
    google = parts('AI', 'za', rnd[:35])
    github = parts('gh', 'p_', rnd[:40])
    slack = parts('xo', 'xb-', '123456789012-abcdefghij')
    jwt = parts('ey', 'JhbGciOiJIUzI1NiJ9', '.', 'ey', 'JzdWIiOiIxMjM0NTY3ODkwIn0', '.', 'abcdefghijklmnop')
    pw = parts('correct-horse-', '9')
    return [
        ('anthropic api key', 'const k = "' + anthropic + '";', anthropic, True),
        ('api key (sk-)', 'const k = "' + sk + '";', sk, True),
        ('aws access key id', 'aws = ' + aws, aws, True),
        ('google api key', 'key=' + google, google, True),
        ('github token', 'GH=' + github, github, True),
        ('slack token', 'hook: ' + slack, slack, True),
        ('private key block', parts('-----BEGIN ', 'RSA PRIVATE', ' KEY-----'), 'RSA PRIVATE', True),
        ('json web token', 'Authorization: Bearer ' + jwt, jwt, True),
        ('hard-coded password', parts('pass', 'word', ' = "') + pw + '"', pw, False),
        ('hard-coded password', parts('"sec', 'ret": "') + pw + '"', pw, False),
        ('hard-coded password', parts('api', '_key: \'') + pw + "'", pw, False),
        ('long random-looking token', 'const k = "' + rnd + '";', rnd, False),
    ]


def random_token():
    return base64.b64encode(hashlib.sha256(b'fayyad-test-seed').digest() + hashlib.sha256(b'fayyad-test-seed-2').digest()).decode().rstrip('=').replace('+', 'Q').replace('/', 'Z')


def run_cli(*args):
    r = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'secret_scan.py')] + list(args), capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def scan(path, ignore=()):
    findings = []
    secret_scan.scan_path(path, set(ignore), findings)
    return findings


def write(folder, name, data):
    full = os.path.join(folder, name)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, 'wb') as f:
        f.write(data if isinstance(data, bytes) else data.encode('utf-8'))
    return full


def make_zip(path, members):
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:      # compressed, like a real apk: stored members would show their text in the raw bytes of an outer archive
        for name, data in members.items():
            z.writestr(name, data)


def secret_tests():
    tmp = tempfile.mkdtemp(prefix='fayyad-scan-test-')
    try:
        # a clean folder passes, including the things that look random but are known: CSP hashes, data: URIs, hex digests, long identifiers, the signer digest
        clean = os.path.join(tmp, 'clean')
        sha = "'sha256-" + base64.b64encode(hashlib.sha256(b'x').digest()).decode() + "'"
        write(clean, 'index.html', '<meta http-equiv="Content-Security-Policy" content="script-src ' + sha + '">\n<img src="data:image/png;base64,' + 'iVBORw0KGgo' * 8 + '">\n')
        write(clean, 'app.js', 'const a = 1;\n// ' + hashlib.sha256(b'y').hexdigest() + '\n// ' + hashlib.sha1(b'z').hexdigest() + '\nfunction aVeryLongFunctionNameThatKeepsGoingAndGoingAndGoing_and_more_more() {}\n'
              'const path = "assets/www/some/very/long/folder/name/with-dashes/index.html";\nconst signer = "67656625bf2fe38369b4ff260551cd4d57e9a656ff1cb89748df25fc2ef32104";\n')
        write(clean, 'notes.md', 'Remember: never commit a key. A password policy needs 12 characters.\n')
        found = scan(clean)
        ok(found == [], 'a clean folder (CSP hash, data URI, digests, long names, the signer digest) has no findings', found)
        rc, out = run_cli(clean)
        ok(rc == 0 and 'secret scan ok' in out, 'the command line says ok for a clean folder (exit 0)', (rc, out[:200]))

        # each rule finds its planted secret, in a plain file, and the report never prints the secret whole
        for n, (rule, line, core, starts) in enumerate(planted()):
            folder = os.path.join(tmp, 'rule-%d' % n)
            write(folder, 'src/config.js', line + '\n')
            found = scan(folder)
            ok(any(f[0] == rule for f in found), 'planted %s (%d) is found as that rule' % (rule, n), sorted({f[0] for f in found}))
            rc, out = run_cli(folder)
            ok(rc == 1 and 'secret scan FAILED' in out and 'FOUND' in out, 'planted %s (%d): the command line exits 1 and says FAILED' % (rule, n), (rc, out[:160]))
            ok(core not in out, 'planted %s (%d): the secret is never printed whole' % (rule, n), out[:200])
            if starts:
                ok(core[:6] in out or line[:6] in out, 'planted %s (%d): the report shows its first characters so it can be recognised' % (rule, n), out[:200])
        # the same secrets are found inside an apk, whatever the file inside is called
        for n, (rule, line, core, starts) in enumerate(planted()):
            apk = os.path.join(tmp, 'planted-%d.apk' % n)
            make_zip(apk, {'classes.dex': b'dex\n035\0' + os.urandom(32), 'assets/www/app.js': line})
            ok(any(f[0] == rule and 'assets/www/app.js' in f[1] for f in scan(apk)), 'planted %s (%d) inside an apk is found with its place' % (rule, n))

        # placeholders are skipped
        ph = os.path.join(tmp, 'placeholder')
        write(ph, 'AiTest.java', 'String key = "' + parts('sk', '-ant-', 'api03-', 'EXAMPLEKEY', 'A' * 30) + '";\n')
        write(ph, 'doc.md', 'api_key = "' + 'XXXXXXXX' * 3 + '"\ntoken = "PLACEHOLDER-TOKEN-123"\n')
        ok(scan(ph) == [], 'obvious placeholders (EXAMPLE, XXXXXXXX, PLACEHOLDER) are not reported', scan(ph))

        # a placeholder word elsewhere in the file does not hide a real key
        mixed = os.path.join(tmp, 'mixed')
        write(mixed, 'a.js', '// EXAMPLE usage below\n' + planted()[0][1] + '\n')
        ok(any(f[0] == 'anthropic api key' for f in scan(mixed)), 'the word EXAMPLE in a comment does not hide a real key on the next line')

        # secret file names
        names = ['.env', '.env.production', 'config/.env.local', 'release.keystore', 'a/b/my.jks', 'cert.p12', 'cert.pfx', 'server.pem', 'private.key', 'putty.ppk',
                 'password.txt', 'passwords-old.txt', 'id_rsa', 'id_ed25519', 'credentials.json', 'credentials', 'secrets.yml', 'secret.json']
        for n in names:
            folder = os.path.join(tmp, 'name-' + re.sub(r'\W+', '-', n))
            write(folder, n, 'x')
            found = scan(folder)
            ok(any(f[0] == 'key or secret file by name' for f in found), 'a file named ' + n + ' is reported', found)
        for n in ('keystore.md', 'password-policy.md', 'environment.js', 'secretary.txt', 'monkey.txt', 'index.html', 'credits.json'):
            folder = os.path.join(tmp, 'ok-' + re.sub(r'\W+', '-', n))
            write(folder, n, 'x')
            ok(scan(folder) == [], 'a file named ' + n + ' is not a secret file', scan(folder))

        # inside archives: zip, apk, jar, nested
        key = planted()[2][2]
        for ext in ('zip', 'apk', 'jar'):
            folder = os.path.join(tmp, 'arc-' + ext)
            os.makedirs(folder)
            make_zip(os.path.join(folder, 'pack.' + ext), {'assets/a.js': 'var k = "' + key + '";', 'readme.txt': 'hello'})
            found = scan(folder)
            ok(any(f[0] == 'aws access key id' and 'pack.' + ext + '!assets/a.js' in f[1] for f in found), 'a key inside a .' + ext + ' is found with its place', found)
        folder = os.path.join(tmp, 'arc-key-name')
        os.makedirs(folder)
        make_zip(os.path.join(folder, 'x.zip'), {'inner/saveplan-release.keystore': b'\xfe\xed\xfe\xed' + os.urandom(16), 'inner/password.txt': 'abc'})
        found = scan(folder)
        ok(sum(1 for f in found if f[0] == 'key or secret file by name') == 2, 'a keystore and a password file inside a zip are both reported', found)
        buf = io.BytesIO(); make_zip(buf, {'deep/a.js': 'var k = "' + key + '";'})
        inner = os.path.join(tmp, 'arc-nest'); os.makedirs(inner)
        make_zip(os.path.join(inner, 'outer.zip'), {'inner.zip': buf.getvalue()})
        found = scan(inner)
        ok(any(f[0] == 'aws access key id' and 'outer.zip!inner.zip!deep/a.js' in f[1] for f in found), 'a key inside a zip inside a zip is found', found)
        l3 = io.BytesIO(); make_zip(l3, {'a.js': 'var k = "' + key + '";'})            # the key is inside a zip ...
        l2 = io.BytesIO(); make_zip(l2, {'l3.zip': l3.getvalue()})                      # ... inside a zip ...
        l1 = io.BytesIO(); make_zip(l1, {'l2.zip': l2.getvalue()})                      # ... inside a zip ...
        deep = os.path.join(tmp, 'arc-deep'); os.makedirs(deep)
        make_zip(os.path.join(deep, 'l0.zip'), {'l1.zip': l1.getvalue()})              # ... inside a zip: four levels under the file
        found = scan(deep)
        ok(not any(f[0] == 'aws access key id' for f in found) and not any(f[0] == 'archive that cannot be opened' for f in found),
           'documented limit: archives nested more than three deep are not opened (and that is not an error)', found)
        three = os.path.join(tmp, 'arc-three'); os.makedirs(three)
        make_zip(os.path.join(three, 'l0.zip'), {'l1.zip': l2.getvalue()})              # l0 > l1 (= l2's bytes) > l3.zip > a.js ... three levels
        found = scan(three)
        ok(any(f[0] == 'aws access key id' and 'l0.zip!l1.zip!l3.zip!a.js' in f[1] for f in found), 'a key three archives deep is found with its whole place', found)
        bad_inner = os.path.join(tmp, 'arc-bad'); os.makedirs(bad_inner)
        make_zip(os.path.join(bad_inner, 'outer.zip'), {'broken.zip': b'this is not a zip'})
        ok(any(f[0] == 'archive that cannot be opened' for f in scan(bad_inner)), 'an archive that cannot be opened is reported, not skipped')
        single = os.path.join(tmp, 'single.apk')
        make_zip(single, {'classes.dex': b'dex\n035\0' + os.urandom(64), 'res/raw/x.txt': 'sk' + '-ant-' + 'A' * 30})
        ok(any(f[0] == 'anthropic api key' for f in scan(single)), 'a path that is itself an apk is read (binary members are scanned for key shapes too)')
        big = os.path.join(tmp, 'arc-big'); os.makedirs(big)
        old_max = secret_scan.MAX_MEMBER
        secret_scan.MAX_MEMBER = 100
        make_zip(os.path.join(big, 'big.zip'), {'huge.bin': b'a' * 200})
        found = scan(big)
        secret_scan.MAX_MEMBER = old_max
        ok(any(f[0] == 'member too large to read' for f in found), 'a member too large to read is reported, not skipped', found)

        # --ignore skips a top-level folder only
        ig = os.path.join(tmp, 'ignore')
        write(ig, 'keystore/saveplan-release.keystore', 'x')
        write(ig, 'keystore/password.txt', 'x')
        write(ig, 'src/keystore/oops.keystore', 'x')
        found = scan(ig, ignore=('keystore',))
        ok(len(found) == 1 and 'oops.keystore' in found[0][1], '--ignore keystore skips the top-level keystore folder but not one nested deeper', found)
        rc, out = run_cli(ig, '--ignore', 'keystore')
        ok(rc == 1 and 'oops.keystore' in out and 'password.txt' not in out, 'the same through the command line')

        # entropy rule edges
        edge = os.path.join(tmp, 'entropy')
        rnd = 'const k = "' + random_token() + '";'
        write(edge, 'a.js', rnd + '\n')
        ok(any(f[0] == 'long random-looking token' for f in scan(edge)), 'a long random-looking token in a script is found')
        write(edge, 'b.js', rnd.replace('const k = "', 'integrity="sha512-') + '\n')
        ok(not any(f[1] == 'b.js' for f in scan(edge)), 'the same token on a line that says sha512- (an integrity value) is allowed')
        write(edge, 'c.bin', rnd.encode())
        ok(not any(f[1] == 'c.bin' and f[0] == 'long random-looking token' for f in scan(edge)), 'the entropy rule only reads text files (a binary file is checked for key shapes only)')

        # public folder
        pub = os.path.join(tmp, 'public')
        for n, d in (('index.html', '<html></html>'), ('app.js', 'x'), ('style.css', 'x'), ('manifest.webmanifest', '{}'), ('_headers', '/*\n  X-Frame-Options: DENY\n'), ('.nojekyll', ''),
                     ('icons/a.png', b'\x89PNG'), ('fonts/f.woff2', b'wOF2'), ('robots.txt', 'x')):
            write(pub, n, d)
        files, problems = secret_scan.check_public(pub)
        ok(problems == [] and len(files) == 9, 'a normal static site folder has no problems', problems)
        rc, out = run_cli('--public', pub)
        ok(rc == 0 and 'secret scan ok' in out and 'public folder' in out, 'the command line says ok for it', (rc, out[:200]))
        for n, expect in (('.env', 'hidden file'), ('.git/config', 'hidden folder'), ('.github/workflows/ci.yml', 'hidden folder'), ('.DS_Store', 'hidden file'), ('app.js.map', 'source map'), ('notes.md', 'not needed'), ('build.py', 'not needed'),
                          ('Makefile', 'without a known type'), ('release.keystore', 'not needed'), ('data.sql', 'not needed'), ('server.pem', 'secret file')):
            p2 = os.path.join(tmp, 'public-' + re.sub(r'\W+', '-', n))
            shutil.copytree(pub, p2)
            write(p2, n, 'x')
            files, problems = secret_scan.check_public(p2)
            ok(any(expect in p for p in problems), 'a public folder with ' + n + ' is refused (' + expect + ')', problems)
            rc, out = run_cli('--public', p2)
            ok(rc == 1 and 'PUBLIC ' in out, 'the command line exits 1 for it', (rc, out[:160]))
        p3 = os.path.join(tmp, 'public-with-key'); shutil.copytree(pub, p3)
        write(p3, 'app.js', 'var k = "' + planted()[4][2] + '";')
        rc, out = run_cli('--public', p3)
        ok(rc == 1 and 'FOUND github token' in out, 'a public folder whose script holds a key is refused')

        # the command line
        rc, out = run_cli(os.path.join(tmp, 'does-not-exist'))
        ok(rc != 0 and 'no such path' in out, 'a path that does not exist stops the scan (a typo must not look like a clean result)', (rc, out[:120]))
        rc, out = run_cli()
        ok(rc != 0, 'no arguments: usage, not a pass', (rc, out[:80]))
        rc, out = run_cli(clean, os.path.join(tmp, 'rule-4'))
        ok(rc == 1, 'several paths: one dirty path makes the whole scan fail')

        # the working copy itself
        if not MUTANT_RUN:
            rc, out = run_cli(ROOT, '--ignore', 'keystore')
            ok(rc == 0, 'the working copy of the app is clean (keystore folder aside)', out[-400:])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# ------------------------------------------------------------------ the gates themselves, broken on purpose

NEVER = '(?<=NEVER)'     # put in front of a pattern, it can only match after the word NEVER, which no test text contains: the rule is switched off

MUTANTS = [
    # apk_audit.py: one rule off, or one rule weakened
    ('apk_audit.py', 'the minimum target sdk is 0', 'MIN_TARGET_SDK = 33', 'MIN_TARGET_SDK = 0'),
    ('apk_audit.py', 'a missing target sdk is accepted', "attrs.get('targetSdkVersion', 0)", "attrs.get('targetSdkVersion', 99)"),
    ('apk_audit.py', 'the package is not checked', "if a.get('package') != package:", 'if False:'),
    ('apk_audit.py', 'the versionCode is not checked', "if str(a.get('versionCode')) != str(version_code):", 'if False:'),
    ('apk_audit.py', 'the versionName is not checked', "if a.get('versionName') != version_name:", 'if False:'),
    ('apk_audit.py', 'extra permissions are ignored', 'for extra in sorted(have - want):', 'for extra in []:'),
    ('apk_audit.py', 'missing permissions are ignored', 'for missing in sorted(want - have):', 'for missing in []:'),
    ('apk_audit.py', 'READ_SMS is never expected', '({SMS_PERMISSION, SMS_RECEIVE_PERMISSION} if sms else set())', 'set()'),
    ('apk_audit.py', 'READ_SMS is not expected in the SMS edition', '({SMS_PERMISSION, SMS_RECEIVE_PERMISSION} if sms else set())', '({SMS_RECEIVE_PERMISSION} if sms else set())'),
    ('apk_audit.py', 'a debuggable app is accepted', "if app.attrs.get('debuggable') is True:", 'if False:'),
    ('apk_audit.py', 'a missing allowBackup (default true) is accepted', "if app.attrs.get('allowBackup') is not False:", "if app.attrs.get('allowBackup') is True:"),
    ('apk_audit.py', 'a missing clear-text setting is accepted', "if app.attrs.get('usesCleartextTraffic') is not False:", "if app.attrs.get('usesCleartextTraffic') is True:"),
    ('apk_audit.py', 'a network security config is accepted', "if 'networkSecurityConfig' in app.attrs:", 'if False:'),
    ('apk_audit.py', 'services and providers are accepted', "if kind in ('service', 'provider'):", 'if False:'),
    ('apk_audit.py', 'a component without exported is accepted', 'if exported is None:', 'if False:'),
    ('apk_audit.py', 'an exported receiver is accepted', 'elif exported is True and name != MAIN_ACTIVITY:', 'elif False:'),
    ('apk_audit.py', 'the SMS receiver is accepted in an edition that does not read messages', '                if not sms:\n', '                if False:\n'),
    ('apk_audit.py', 'the SMS receiver may lack the system-only guard', "elif c.attrs.get('permission') != SMS_GUARD:", 'elif False:'),
    ('apk_audit.py', 'the SMS receiver may answer other actions', 'if acts != {SMS_RECEIVED}:', 'if False:'),
    ('apk_audit.py', 'RECEIVE_SMS is not expected in the SMS edition', '({SMS_PERMISSION, SMS_RECEIVE_PERMISSION} if sms else set())', '({SMS_PERMISSION} if sms else set())'),
    ('apk_audit.py', 'the SMS edition may lack its receiver', 'if sms and not any(short(str(c.attrs.get', 'if False and not any(short(str(c.attrs.get'),
    ('apk_audit.py', 'a launcher that is not exported is accepted', 'elif exported is False and name == MAIN_ACTIVITY:', 'elif False:'),
    ('apk_audit.py', 'activity aliases are not looked at', "COMPONENTS = ('activity', 'activity-alias', 'receiver', 'service', 'provider')", "COMPONENTS = ('activity', 'receiver', 'service', 'provider')"),
    ('apk_audit.py', 'the answered actions are not compared', 'if actions != MAIN_ACTIONS:', 'if False:'),
    ('apk_audit.py', 'data rules are not checked', "if set(d) - {'mimeType'} or d.get('mimeType') != 'text/plain':", 'if False:'),
    ('apk_audit.py', 'class names are not shortened (friends edition)', "return name.rsplit('.', 1)[-1]", 'return name'),
    # secret_scan.py: each token rule switched off in turn
    ('secret_scan.py', 'the anthropic key rule is off', "('anthropic api key', re.compile(rb'", "('anthropic api key', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the sk- key rule is off', "('api key (sk-)', re.compile(rb'", "('api key (sk-)', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the aws key rule is off', "('aws access key id', re.compile(rb'", "('aws access key id', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the google key rule is off', "('google api key', re.compile(rb'", "('google api key', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the github token rule is off', "('github token', re.compile(rb'", "('github token', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the slack token rule is off', "('slack token', re.compile(rb'", "('slack token', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the private key rule is off', "('private key block', re.compile(rb'", "('private key block', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the json web token rule is off', "('json web token', re.compile(rb'", "('json web token', re.compile(rb'" + NEVER),
    ('secret_scan.py', 'the hard-coded password rule is off', "('hard-coded password', re.compile(rb'(?i)", "('hard-coded password', re.compile(rb'(?i)" + NEVER),
    ('secret_scan.py', 'placeholders are reported', 'if any(w in m.group(0) for w in PLACEHOLDER_WORDS):', 'if False:'),
    ('secret_scan.py', 'the whole secret is printed', "return s[:6] + '…(%d chars)' % len(s)", 'return s'),
    ('secret_scan.py', 'the entropy rule is off', 'if entropy(tok) >= ENTROPY_MIN:', 'if False:'),
    ('secret_scan.py', 'the entropy rule flags everything', 'ENTROPY_MIN = 4.6', 'ENTROPY_MIN = 0.0'),
    ('secret_scan.py', 'known contexts (CSP hashes, data URIs) are flagged', 'if any(a in line for a in ALLOWED_CONTEXT):', 'if False:'),
    ('secret_scan.py', 'id_rsa is not a secret file name', 'id_rsa|', ''),
    ('secret_scan.py', '.keystore is not a secret file name', 'keystore|jks|', 'jks|'),
    ('secret_scan.py', 'archives in folders are not read', 'if f.lower().endswith(ARCHIVES):', 'if False:'),
    ('secret_scan.py', 'a path that is an archive is not read', 'elif path.lower().endswith(ARCHIVES):', 'elif False:'),
    ('secret_scan.py', 'nested archives are not read', "and depth < 2:", "and depth < 0:"),
    ('secret_scan.py', 'archives are read without a depth limit', "and depth < 2:", "and depth < 20:"),
    ('secret_scan.py', 'an archive that cannot be opened is skipped', "findings.append(('archive that cannot be opened', place, info.filename))", 'pass'),
    ('secret_scan.py', 'big members are read without a word', 'if info.file_size > MAX_MEMBER:', 'if False:'),
    ('secret_scan.py', '--ignore skips folders at any depth', "if rel == '.':\n                dirs[:] =", "if True:\n                dirs[:] ="),
    ('secret_scan.py', '--ignore does nothing', 'dirs[:] = [d for d in dirs if d not in ignore]', 'pass'),
    ('secret_scan.py', 'hidden files are public', "if base.startswith('.') and base not in PUBLIC_OK_HIDDEN:", 'if False:'),
    ('secret_scan.py', 'hidden folders are public', "if any(part.startswith('.') and part not in PUBLIC_OK_HIDDEN_FOLDERS for part in rel.split('/')[:-1]):", 'if False:'),
    ('secret_scan.py', 'source maps are public', "if base.endswith('.map'):", 'if False:'),
    ('secret_scan.py', 'any file type is public', 'elif ext and ext not in PUBLIC_OK_EXTENSIONS:', 'elif False:'),
    ('secret_scan.py', 'files without a type are public', 'elif not ext and base not in PUBLIC_OK_NO_EXTENSION and base not in PUBLIC_OK_HIDDEN:', 'elif False:'),
    ('secret_scan.py', 'secret file names in a public folder are fine', "            if SECRET_FILE_NAMES.search(rel):\n                problems.append", "            if False:\n                problems.append"),
    ('secret_scan.py', 'the public folder is not scanned for keys', '        scan_path(public, set(), findings)', '        pass'),
    ('secret_scan.py', 'findings exit with 0', "sys.exit(1)\n    print('secret scan ok", "sys.exit(0)\n    print('secret scan ok"),
    ('secret_scan.py', 'a missing path is ignored', "if not os.path.exists(p):", 'if False:'),
    ('secret_scan.py', 'no arguments is a pass', 'if not paths and not public:', 'if False:'),
]


def mutant_tests():
    caught, alive = 0, []
    for n, (tool, name, old, new) in enumerate(MUTANTS, 1):
        tmp = tempfile.mkdtemp(prefix='fayyad-gate-mutant-')
        try:
            shutil.copytree(os.path.join(ROOT, 'tools'), os.path.join(tmp, 'tools'), ignore=shutil.ignore_patterns('__pycache__'))
            os.makedirs(os.path.join(tmp, 'tests'))
            shutil.copy(os.path.join(HERE, 'release-gates.test.py'), os.path.join(tmp, 'tests'))
            shutil.copytree(os.path.join(HERE, 'fixtures'), os.path.join(tmp, 'tests', 'fixtures'))
            path = os.path.join(tmp, 'tools', tool)
            text = open(path, encoding='utf-8').read()
            if text.count(old) != 1:
                raise SystemExit('mutant %d (%s): the piece to break is found %d times: %r' % (n, name, text.count(old), old[:70]))
            broken = text.replace(old, new)
            compile(broken, path, 'exec')                         # a breakage that does not even compile would be "caught" for the wrong reason
            open(path, 'w', encoding='utf-8').write(broken)
            r = subprocess.run([sys.executable, '-I', os.path.join(tmp, 'tests', 'release-gates.test.py')], capture_output=True, text=True,
                               env=dict(os.environ, FAYYAD_GATES_MUTANT='1'), timeout=300)
            if r.returncode != 0:
                caught += 1
                if os.environ.get('FAYYAD_GATES_VERBOSE'):
                    first = [l for l in (r.stdout + r.stderr).splitlines() if l.startswith('FAIL') or 'Error' in l or 'Traceback' in l][:1]
                    print('  caught %2d %-58s %s' % (n, name, (first[0] if first else '(exit %d, no FAIL line)' % r.returncode)[:120]))
            else:
                alive.append('%d %s: %s' % (n, tool, name))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    ok(not alive, '%d of %d deliberate breakages of the two gates were caught' % (caught, len(MUTANTS)), alive)


apk_tests()
secret_tests()
if not MUTANT_RUN:
    mutant_tests()
print('%d passed, %d failed' % (PASSED, FAILED))
sys.exit(1 if FAILED else 0)
