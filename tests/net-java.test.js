// Compiles the network and page-load rules exactly as the app is built (Java 8, all lint warnings on, warnings are errors),
// then compiles and runs NetPolicyJavaTest against them: which addresses the page may read, which links go to the browser,
// what the WebView may load, and the shared fetch (redirects, size and time limits) against a local server.
// Needs a JDK 11+ (the local server is jdk.httpserver).
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), src = process.env.FAYYAD_SRC || path.join(root, 'src', 'app', 'saveplan', 'budget');   // FAYYAD_SRC: a mutated copy, to prove the tests can fail
const env = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' });
const PURE = ['HttpPolicy', 'PagePolicy', 'GuardedFetch'].map(n => path.join(src, n + '.java'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-net-'));
const prod = path.join(tmp, 'prod'), test = path.join(tmp, 'test'); fs.mkdirSync(prod); fs.mkdirSync(test);
const run = (cmd, args, timeout) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 64 * 1024 * 1024 });
const fail = (why, out) => { console.log('FAIL ' + why); if (out) console.log(out.split('\n').filter(l => l && !l.startsWith('Picked up')).slice(0, 40).join('\n')); process.exit(1); };

let r = run('javac', ['--release', '8', '-Xlint:all', '-Xlint:-options', '-Werror', '-encoding', 'UTF-8', '-d', prod, ...PURE]);
if (r.status !== 0) fail('network classes do not compile cleanly for Java 8', r.stdout + r.stderr);
r = run('javac', ['-Xlint:all', '-Xlint:-options', '-encoding', 'UTF-8', '-cp', prod, '-d', test, path.join(__dirname, 'NetPolicyJavaTest.java')]);
if (r.status !== 0) fail('NetPolicyJavaTest does not compile', r.stdout + r.stderr);
r = run('java', ['-cp', prod + path.delimiter + test, 'app.saveplan.budget.NetPolicyJavaTest'], 120000);
const lines = (r.stdout || '').split('\n');
const bad = lines.filter(l => l.startsWith('FAIL')), summary = lines.filter(l => /\d+ passed, \d+ failed/.test(l))[0] || '';
bad.forEach(l => console.log(l));
fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || bad.length || !summary) { if (!summary) console.log((r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); console.log('network java: FAILED'); process.exit(1); }
console.log('all network and page-load java checks pass (' + summary.trim() + ')');
