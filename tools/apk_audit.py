#!/usr/bin/env python3
"""apk_audit.py: reads the manifest of a BUILT apk and fails when it does not say what the release promises.

    python3 -I tools/apk_audit.py <apk> --package app.saveplan.budget --version-code 20 --version-name 1.15.0 [--sms]

What it checks (every line is a rule of the security review, so a later change that breaks one cannot ship unnoticed):
  - package, versionCode and versionName are the ones expected;
  - the app is not debuggable, does not allow backups, does not allow clear-text traffic and has no custom network security config;
  - the permissions are exactly INTERNET, RECEIVE_BOOT_COMPLETED, POST_NOTIFICATIONS (+ READ_SMS and RECEIVE_SMS in the SMS edition only);
  - every component says explicitly whether it is exported; only MainActivity is, and (SMS edition only) SmsReceiver, guarded by the system-only BROADCAST_SMS permission and answering
    nothing but SMS_RECEIVED; there is no service and no content provider;
  - MainActivity answers exactly three intents (open from the launcher, share text, process text), text/plain only, no web links or custom schemes;
  - targetSdk is not below 33.
The apk is read with aapt2 (the same tool that built it). Exit code 0 = every rule holds."""
import argparse
import re
import subprocess
import sys

BASE_PERMISSIONS = {'android.permission.INTERNET', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.POST_NOTIFICATIONS'}
SMS_PERMISSION = 'android.permission.READ_SMS'
SMS_RECEIVE_PERMISSION = 'android.permission.RECEIVE_SMS'   # 1.20.0: the SMS edition also receives a message the moment it arrives
SMS_RECEIVER = 'SmsReceiver'
SMS_RECEIVED = 'android.provider.Telephony.SMS_RECEIVED'
SMS_GUARD = 'android.permission.BROADCAST_SMS'   # only the system may send the broadcast: it is the one exported receiver
MAIN_ACTIVITY = 'MainActivity'
MAIN_ACTIONS = {'android.intent.action.MAIN', 'android.intent.action.SEND', 'android.intent.action.PROCESS_TEXT'}
MIN_TARGET_SDK = 33
COMPONENTS = ('activity', 'activity-alias', 'receiver', 'service', 'provider')

ELEMENT = re.compile(r'^(\s*)E: ([\w.-]+)')
ATTRIBUTE = re.compile(r'^(\s*)A: (?:\S*:)?([\w.-]+)(?:\(0x[0-9a-fA-F]+\))?=(.*)$')


class Node:
    def __init__(self, name, indent):
        self.name, self.indent, self.attrs, self.kids = name, indent, {}, []

    def find(self, name):
        return [k for k in self.kids if k.name == name]


def value_of(raw):
    """"text" (Raw: "text") -> text, true/false -> bool, 0x… and numbers stay text; the caller compares strings or bools"""
    raw = raw.strip()
    if raw.startswith('"'):
        return raw[1:raw.index('"', 1)]
    if raw in ('true', 'false'):
        return raw == 'true'
    return raw


def parse(text):
    """aapt2 dump xmltree output -> the root element (manifest)"""
    root, stack = None, []
    for line in text.splitlines():
        m = ELEMENT.match(line)
        if m:
            node = Node(m.group(2), len(m.group(1)))
            while stack and stack[-1].indent >= node.indent:
                stack.pop()
            if stack:
                stack[-1].kids.append(node)
            elif root is None:
                root = node
            stack.append(node)
            continue
        m = ATTRIBUTE.match(line)
        if m and stack:
            stack[-1].attrs[m.group(2)] = value_of(m.group(3))
    return root


def short(name):
    """the class name without its package (the friends edition has another applicationId but the same classes)"""
    return name.rsplit('.', 1)[-1]


def audit(text, package, version_code, version_name, sms):
    """the list of broken rules (empty = all hold)"""
    bad = []
    root = parse(text)
    if root is None or root.name != 'manifest':
        return ['the manifest could not be read']
    a = root.attrs
    if a.get('package') != package:
        bad.append('package is %r, expected %r' % (a.get('package'), package))
    if str(a.get('versionCode')) != str(version_code):
        bad.append('versionCode is %r, expected %r' % (a.get('versionCode'), version_code))
    if a.get('versionName') != version_name:
        bad.append('versionName is %r, expected %r' % (a.get('versionName'), version_name))

    sdk = root.find('uses-sdk')
    target = int(sdk[0].attrs.get('targetSdkVersion', 0)) if sdk else 0
    if target < MIN_TARGET_SDK:
        bad.append('targetSdkVersion is %d, below %d' % (target, MIN_TARGET_SDK))

    want = set(BASE_PERMISSIONS) | ({SMS_PERMISSION, SMS_RECEIVE_PERMISSION} if sms else set())
    have = {p.attrs.get('name') for p in root.find('uses-permission')}
    for extra in sorted(have - want):
        bad.append('permission %s is requested but not allowed in this edition' % extra)
    for missing in sorted(want - have):
        bad.append('permission %s is expected but missing' % missing)

    apps = root.find('application')
    if len(apps) != 1:
        return bad + ['there is not exactly one <application>']
    app = apps[0]
    if app.attrs.get('debuggable') is True:
        bad.append('the app is debuggable')
    if app.attrs.get('allowBackup') is not False:
        bad.append('allowBackup is not false')
    if app.attrs.get('usesCleartextTraffic') is not False:
        bad.append('usesCleartextTraffic is not false')
    if 'networkSecurityConfig' in app.attrs:
        bad.append('a network security config is set (the app has none on purpose; its address rules live in HttpPolicy.java)')

    for kind in COMPONENTS:
        for c in app.find(kind):
            name = short(str(c.attrs.get('name')))
            if kind in ('service', 'provider'):
                bad.append('%s %s exists; the app has none' % (kind, name))
            exported = c.attrs.get('exported')
            if exported is None:
                bad.append('%s %s does not say whether it is exported' % (kind, name))
            elif exported is True and name == SMS_RECEIVER and kind == 'receiver':
                if not sms:
                    bad.append('receiver %s exists in an edition that does not read messages' % name)
                elif c.attrs.get('permission') != SMS_GUARD:
                    bad.append('receiver %s is exported without the system-only guard %s' % (name, SMS_GUARD))
                else:
                    acts = {x.attrs.get('name') for f in c.find('intent-filter') for x in f.find('action')}
                    if acts != {SMS_RECEIVED}:
                        bad.append('receiver %s answers %s, expected only %s' % (name, sorted(acts), SMS_RECEIVED))
            elif exported is True and name != MAIN_ACTIVITY:
                bad.append('%s %s is exported' % (kind, name))
            elif exported is False and name == MAIN_ACTIVITY:
                bad.append('the launcher activity is not exported')

    if sms and not any(short(str(c.attrs.get('name'))) == SMS_RECEIVER for c in app.find('receiver')):
        bad.append('receiver %s is expected in the SMS edition but missing' % SMS_RECEIVER)

    mains = [c for c in app.find('activity') if short(str(c.attrs.get('name'))) == MAIN_ACTIVITY]
    if len(mains) != 1:
        bad.append('there is not exactly one MainActivity')
    else:
        actions, data = set(), []
        for f in mains[0].find('intent-filter'):
            actions |= {x.attrs.get('name') for x in f.find('action')}
            data += [d.attrs for d in f.find('data')]
        if actions != MAIN_ACTIONS:
            bad.append('MainActivity answers %s, expected %s' % (sorted(actions), sorted(MAIN_ACTIONS)))
        for d in data:
            if set(d) - {'mimeType'} or d.get('mimeType') != 'text/plain':
                bad.append('MainActivity has a data rule other than mimeType text/plain: %s' % d)
    return bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('apk')
    ap.add_argument('--package', required=True)
    ap.add_argument('--version-code', required=True)
    ap.add_argument('--version-name', required=True)
    ap.add_argument('--sms', action='store_true', help='the SMS edition: READ_SMS is expected')
    args = ap.parse_args()
    r = subprocess.run(['aapt2', 'dump', 'xmltree', '--file', 'AndroidManifest.xml', args.apk], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if r.returncode != 0:
        sys.exit('aapt2 could not read %s: %s' % (args.apk, r.stderr.strip()))
    bad = audit(r.stdout, args.package, args.version_code, args.version_name, args.sms)
    if bad:
        print('MANIFEST AUDIT FAILED for %s' % args.apk)
        for b in bad:
            print('  - ' + b)
        sys.exit(1)
    print('manifest audit ok: %s (%s%s)' % (args.apk.split('/')[-1], args.package, ', SMS edition' if args.sms else ''))


if __name__ == '__main__':
    main()
