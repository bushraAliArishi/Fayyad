// Compiles PicMath (the numbers behind the pictures of the dream board) exactly as the app is built (Java 8, all lint warnings on, warnings are errors),
// then compiles and runs PicMathJavaTest against it on a normal JVM: the limits, the size a picture is read and kept at, the order of the tries,
// the eight EXIF orientations, transparent pixels on white, and the base64 text against the JDK's own encoder.
// It also checks that the phone's side and the page's side agree on the numbers that both enforce (the biggest picture, the tries).
// PicLoad (the part that reads the file with Android classes) cannot run on a plain JVM; the app build compiles it and nothing here claims more than that.
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..'), src = process.env.FAYYAD_SRC || path.join(root, 'src', 'app', 'saveplan', 'budget');   // FAYYAD_SRC: a mutated copy, to prove the tests can fail
const env = Object.assign({}, process.env, { JAVA_TOOL_OPTIONS: '', _JAVA_OPTIONS: '' });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fayyad-pic-'));
const prod = path.join(tmp, 'prod'), test = path.join(tmp, 'test'); fs.mkdirSync(prod); fs.mkdirSync(test);
const run = (cmd, args, timeout) => spawnSync(cmd, args, { env, encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 64 * 1024 * 1024 });
const fail = (why, out) => { console.log('FAIL ' + why); if (out) console.log(out.split('\n').filter(l => l && !l.startsWith('Picked up')).slice(0, 40).join('\n')); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(1); };

let r = run('javac', ['--release', '8', '-Xlint:all', '-Xlint:-options', '-Werror', '-encoding', 'UTF-8', '-d', prod, path.join(src, 'PicMath.java')]);
if (r.status !== 0) fail('PicMath does not compile cleanly for Java 8', r.stdout + r.stderr);
r = run('javac', ['-Xlint:all', '-Xlint:-options', '-encoding', 'UTF-8', '-cp', prod, '-d', test, path.join(__dirname, 'PicMathJavaTest.java')]);
if (r.status !== 0) fail('PicMathJavaTest does not compile', r.stdout + r.stderr);
r = run('java', ['-cp', prod + path.delimiter + test, 'app.saveplan.budget.PicMathJavaTest'], 120000);
const lines = (r.stdout || '').split('\n');
const bad = lines.filter(l => l.startsWith('FAIL')), summary = lines.filter(l => /\d+ passed, \d+ failed/.test(l))[0] || '';
bad.forEach(l => console.log(l));
let extra = 0;
function ok(c, m) { if (c) extra++; else { bad.push(m); console.log('FAIL ' + m); } }

/* the two sides agree: the same biggest picture, the same size to keep, the same order of tries */
const java = fs.readFileSync(path.join(src, 'PicMath.java'), 'utf8');
const num = (re) => { const m = re.exec(java); return m ? +m[1] : NaN; };
const javaMax = num(/MAX_CHARS\s*=\s*(\d+)/), javaSide = num(/\bSIDE\s*=\s*(\d+)/);
const tries = []; const mt = /\{\s*(\d+),\s*(\d+)\s*\}/g; const tb = java.slice(java.indexOf('TRIES = {'), java.indexOf('};', java.indexOf('TRIES = {')));
let m; while ((m = mt.exec(tb))) tries.push([+m[1], +m[2]]);
const core = require(path.join(root, 'assets', 'www', 'life-core.js'));
ok(javaMax === core.LIMITS.img, 'the biggest picture is the same on the phone (' + javaMax + ') and in the page (' + core.LIMITS.img + ')');
ok(javaSide === 512, 'the long side kept is 512 on the phone');
const pic = path.join(root, 'assets', 'www', 'life-pic.js');
if (fs.existsSync(pic)) {
  const ctx = require('vm').createContext({ window: undefined });
  require('vm').runInContext(fs.readFileSync(pic, 'utf8'), ctx, { filename: 'life-pic.js' });
  const P = require('vm').runInContext('typeof LIFEPIC==="undefined"?null:LIFEPIC', ctx);
  ok(!!P && P.SIDE === javaSide, 'the page keeps the same long side as the phone (' + (P && P.SIDE) + ' and ' + javaSide + ')');
  ok(!!P && JSON.stringify(P.TRIES.map(t => [Math.round(t[0] * 100), t[1]])) === JSON.stringify(tries), 'the page tries the same qualities and sizes in the same order as the phone');
  ok(!!P && P.MAXCHARS === javaMax, 'the page refuses the same biggest picture as the phone (' + (P && P.MAXCHARS) + ' and ' + javaMax + ')');
  /* the same sizes as PicMathJavaTest.sizes(): [width, height, percent] -> [kept width, kept height] */
  const vectors = [[4000, 3000, 100, 512, 384], [3000, 4000, 100, 384, 512], [500, 300, 100, 500, 300], [512, 512, 100, 512, 512], [1000, 1, 100, 512, 1], [100000, 1, 100, 512, 1], [0, 0, 100, 1, 1], [1000, 335, 100, 512, 172], [335, 1000, 100, 172, 512], [512, 384, 85, 435, 326], [512, 384, 70, 358, 269]];
  vectors.forEach(v => { const got = P ? P.fit(v[0], v[1], v[2]) : null; ok(!!got && got[0] === v[3] && got[1] === v[4], 'the page keeps ' + v.slice(0, 3).join(' x ') + ' at ' + v[3] + ' x ' + v[4] + ' like the phone (got ' + (got && got.join(' x ')) + ')'); });
  /* the page's check of a finished picture */
  ok(!!P && P.okData('data:image/jpeg;base64,/9j/4AAQ') && !P.okData('data:image/png;base64,iVBOR') && !P.okData('data:image/jpeg;base64,/9j/' + 'A'.repeat(P.MAXCHARS)) && !P.okData(null), 'okData accepts a short JPEG address and refuses a PNG, a too long one and nothing');
}
ok(tries.length === 10 && tries.every(t => t[0] >= 1 && t[0] <= 100 && t[1] >= 1 && t[1] <= 100), 'ten tries were read from the Java file');

fs.rmSync(tmp, { recursive: true, force: true });
if (r.status !== 0 || bad.length || !summary) { if (!summary) console.log((r.stdout || '').slice(-1500) + (r.stderr || '').slice(-1500)); console.log('picture java: FAILED'); process.exit(1); }
console.log('all picture java checks pass (' + summary.trim() + ', plus ' + extra + ' checks that the phone and the page agree)');
