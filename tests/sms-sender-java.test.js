// Compiles SmsSenderPolicy exactly as the app is built (Java 8, all lint warnings on, warnings are errors), then runs SmsSenderJavaTest against it:
// which senders of text messages the app may read (names with letters, short numbers of 3 to 6 digits; never a personal phone number).
// It also checks that Bridge.readSms really asks the policy (a policy nobody calls protects nothing).
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), src = process.env.FAYYAD_SRC || path.join(root, 'src', 'app', 'saveplan', 'budget');   // FAYYAD_SRC: a mutated copy, to prove the tests can fail
const env = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-smssender-'));
const prod = path.join(tmp, 'prod'), test = path.join(tmp, 'test'); fs.mkdirSync(prod); fs.mkdirSync(test);
const run = (cmd, args, timeout) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 64 * 1024 * 1024 });
const fail = (why, out) => { console.log('FAIL ' + why); if (out) console.log(out.split('\n').filter(l => l && !l.startsWith('Picked up')).slice(0, 40).join('\n')); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); };

const bridge = fs.readFileSync(path.join(src, 'Bridge.java'), 'utf8');
if (!/SmsSenderPolicy\.readable\(ad\)/.test(bridge)) fail('Bridge.readSms does not ask SmsSenderPolicy.readable(ad)');
if (/HAS_LETTER/.test(bridge)) fail('Bridge still has its own letter rule (HAS_LETTER): the policy and the bridge could disagree');
console.log('ok   Bridge.readSms asks the policy and has no rule of its own');

let r = run('javac', ['--release', '8', '-Xlint:all', '-Xlint:-options', '-Werror', '-encoding', 'UTF-8', '-d', prod, path.join(src, 'SmsSenderPolicy.java')]);
if (r.status !== 0) fail('SmsSenderPolicy does not compile cleanly for Java 8', r.stdout + r.stderr);
r = run('javac', ['-Xlint:all', '-Xlint:-options', '-encoding', 'UTF-8', '-cp', prod, '-d', test, path.join(__dirname, 'SmsSenderJavaTest.java')]);
if (r.status !== 0) fail('SmsSenderJavaTest does not compile', r.stdout + r.stderr);
r = run('java', ['-cp', prod + path.delimiter + test, 'app.saveplan.budget.SmsSenderJavaTest'], 120000);
const lines = (r.stdout || '').split('\n');
const bad = lines.filter(l => l.startsWith('FAIL')), summary = lines.filter(l => /\d+ passed, \d+ failed/.test(l))[0] || '';
bad.forEach(l => console.log(l));
fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || bad.length || !summary) { if (!summary) console.log((r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); console.log('sms sender java: FAILED'); process.exit(1); }
console.log('all sms sender checks pass (' + summary.trim() + ')');
