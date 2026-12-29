// Compiles the assistant's phone-side classes exactly as the app is built (Java 8, all lint warnings on),
// then compiles and runs AiJavaTest against them: JSON, key sealing, request rules, the stream parser and the
// HTTP client against a local mock of the Anthropic API, then (AiProvidersJavaTest, run from inside it) the provider list, the
// ChatGPT and Gemini readers and clients, and the router that moves on to the next provider. Needs a JDK 11+ (the mock server is jdk.httpserver).
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'src', 'app', 'saveplan', 'budget');
const env = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' });
const PURE = ['Json', 'SecretBox', 'SseReader', 'AiProviders', 'AiPolicy', 'AiSink', 'AiStream', 'AiStreamOpenAi', 'AiStreamGemini', 'AiWire', 'DeltaBatcher', 'AiClient', 'AiRouter', 'AiKeyBook'].map(n => path.join(src, n + '.java'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-ai-'));
const prod = path.join(tmp, 'prod'), test = path.join(tmp, 'test'); fs.mkdirSync(prod); fs.mkdirSync(test);
const run = (cmd, args, timeout) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 64 * 1024 * 1024 });
const fail = (why, out) => { console.log('FAIL ' + why); if (out) console.log(out.split('\n').filter(l => l && !l.startsWith('Picked up')).slice(0, 40).join('\n')); process.exit(1); };

let r = run('javac', ['--release', '8', '-Xlint:all', '-Xlint:-options', '-Werror', '-encoding', 'UTF-8', '-d', prod, ...PURE]);
if (r.status !== 0) fail('app classes do not compile cleanly for Java 8', r.stdout + r.stderr);
r = run('javac', ['-Xlint:all', '-Xlint:-options', '-encoding', 'UTF-8', '-cp', prod, '-d', test, path.join(__dirname, 'AiJavaTest.java'), path.join(__dirname, 'AiProvidersJavaTest.java')]);
if (r.status !== 0) fail('AiJavaTest does not compile', r.stdout + r.stderr);
r = run('java', ['-cp', prod + path.delimiter + test, 'app.saveplan.budget.AiJavaTest'], 240000);
const lines = (r.stdout || '').split('\n');
const bad = lines.filter(l => l.startsWith('FAIL')), summary = lines.filter(l => /\d+ passed, \d+ failed/.test(l))[0] || '';
bad.forEach(l => console.log(l));
fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || bad.length || !summary) { if (!summary) console.log((r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); console.log('assistant java: FAILED'); process.exit(1); }
console.log('all assistant java checks pass (' + summary.trim() + ')');
