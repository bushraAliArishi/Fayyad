// Compiles SmsWatch (with SmsSenderPolicy) exactly as the app is built (Java 8, all lint warnings on, warnings are errors), then runs SmsWatchJavaTest against it:
// which arriving text messages wake the page and which senders may show a notice. It also checks the receiver's promises in the source: it reads the SENDER only
// (never the text), it answers to the system only, and nothing in it writes the message anywhere.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), src = process.env.FAYYAD_SRC || path.join(root, 'src', 'app', 'saveplan', 'budget');   // FAYYAD_SRC: a mutated copy, to prove the tests can fail
const env = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-smswatch-'));
const prod = path.join(tmp, 'prod'), test = path.join(tmp, 'test'); fs.mkdirSync(prod); fs.mkdirSync(test);
const run = (cmd, args, timeout) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 64 * 1024 * 1024 });
const fail = (why, out) => { console.log('FAIL ' + why); if (out) console.log(out.split('\n').filter(l => l && !l.startsWith('Picked up')).slice(0, 40).join('\n')); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); };
const read = f => fs.readFileSync(path.join(src, f), 'utf8');

// the receiver: sender only, asks the policy, never the text
const rc = read('SmsReceiver.java').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
if (/getMessageBody|getDisplayMessageBody|getUserData|getPdu\b|getDisplayOriginatingAddress/.test(rc)) fail('SmsReceiver reads more than the sender of the message');
if (!/getOriginatingAddress\(\)/.test(rc)) fail('SmsReceiver does not read the sender');
if (!/SmsWatch\.wanted\(/.test(rc)) fail('SmsReceiver does not ask SmsWatch.wanted before it wakes the page');
if (!/SmsWatch\.known\(/.test(rc)) fail('SmsReceiver does not ask SmsWatch.known before it shows a notice');
if (!/SMS_RECEIVED_ACTION\.equals\(/.test(rc)) fail('SmsReceiver does not check the action');
if (/putString|putLong|openFileOutput|SQLite|getContentResolver/.test(rc)) fail('SmsReceiver writes or reads storage');
console.log('ok   the receiver reads the sender only, asks both policies and writes nothing');
const sn = read('SmsNote.java').replace(/\/\*[\s\S]*?\*\//g, '');
if (!/VISIBILITY_PRIVATE/.test(sn)) fail('the notice is not private on the lock screen');
console.log('ok   the notice is private on the lock screen');
// the manifest: the receiver is the SMS edition's only, and guarded
const man = fs.readFileSync(path.join(root, 'AndroidManifest.xml'), 'utf8');
const blk = /<!--SMS-ONLY-->([\s\S]*?)<!--\/SMS-ONLY-->/.exec(man);
if (!blk || !/android:name="\.SmsReceiver"/.test(blk[1]) || !/android:permission="android\.permission\.BROADCAST_SMS"/.test(blk[1]) || !/Telephony\.SMS_RECEIVED/.test(blk[1])) fail('the manifest does not keep the receiver inside the SMS-only block with the system-only guard');
if ((man.match(/SmsReceiver/g) || []).length !== 1) fail('SmsReceiver is named outside the SMS-only block');
if (/RECEIVE_SMS/.test(man.replace(blk[0], '')) && !/<uses-permission android:name="android\.permission\.RECEIVE_SMS" \/>/.test(man)) fail('RECEIVE_SMS is not a plain uses-permission line (the build strips it by that name)');
console.log('ok   the manifest keeps the receiver in the SMS-only block with the system-only guard');
const bs = fs.readFileSync(path.join(root, 'build.sh'), 'utf8');
if (!/SMS-ONLY/.test(bs) || !/android\.permission\.RECEIVE_SMS/.test(bs)) fail('build.sh does not take the receiver and RECEIVE_SMS out of the builds that do not read messages');
console.log('ok   build.sh takes the receiver and RECEIVE_SMS out of the other builds');

let r = run('javac', ['--release', '8', '-Xlint:all', '-Xlint:-options', '-Werror', '-encoding', 'UTF-8', '-d', prod, path.join(src, 'SmsSenderPolicy.java'), path.join(src, 'SmsWatch.java')]);
if (r.status !== 0) fail('SmsWatch does not compile cleanly for Java 8', r.stdout + r.stderr);
r = run('javac', ['-Xlint:all', '-Xlint:-options', '-encoding', 'UTF-8', '-cp', prod, '-d', test, path.join(__dirname, 'SmsWatchJavaTest.java')]);
if (r.status !== 0) fail('SmsWatchJavaTest does not compile', r.stdout + r.stderr);
r = run('java', ['-cp', prod + path.delimiter + test, 'app.saveplan.budget.SmsWatchJavaTest'], 120000);
const lines = (r.stdout || '').split('\n');
const bad = lines.filter(l => l.startsWith('FAIL')), summary = lines.filter(l => /\d+ passed, \d+ failed/.test(l))[0] || '';
bad.forEach(l => console.log(l));
fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || bad.length || !summary) { if (!summary) console.log((r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); console.log('sms watch java: FAILED'); process.exit(1); }
console.log('all sms watch checks pass (' + summary.trim() + ')');
