/* node tests/neutral-labels.test.js: the words on controls name the action ("حذف", "تحليل"), they do not speak to her as a woman ("احذفي", "حلّلي").
   Sentences that explain something (hints, empty states, error messages) follow the voice setting and are not looked at here.
   What is a control: the text of a button, a heading, a label, an option, a summary or a link; a btn(...) call; the title of a starter chip of the
   assistant; and the placeholder / aria-label / title / alt of any tag.
   Which words are feminine commands: the first part of the list in assets/www/gender.js (commands, and commands that are also an ordinary word
   without the shadda, which are only taken with it, so "علمي" = scientific is left alone).
   1) the real sources: the page, the friends' edition, the iPhone patch and every script of the page must hold no such word on a control
   2) the scanner itself: each shape of control is caught on a made-up line; a neutral line and a look-alike word are left alone
   3) the scan is alive: it finds a few hundred controls in the real sources, so a broken pattern cannot pass as "nothing found"
   FAYYAD_ROOT=<dir> points at another copy of the work folder (used by nobody but this file's own mutation run). */
const fs = require('fs'), path = require('path');
const ROOT = process.env.FAYYAD_ROOT || path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } }

/* ---------- which words are feminine commands ---------- */
const SHADDA = '\u0651';
function strip(s) { return s.replace(/[\u064B-\u0650\u0652\u0670\u0640]/g, ''); }   // every vowel mark and the tatweel away, the shadda stays
function noShadda(s) { return s.split(SHADDA).join(''); }
const gsrc = fs.readFileSync(path.join(ROOT, 'assets', 'www', 'gender.js'), 'utf8');
const a = gsrc.indexOf('/* commands (you, feminine) */'), b = gsrc.indexOf('/* "you" in the present');
ok(a > 0 && b > a, 'the list of commands in gender.js was found');
const entries = (gsrc.slice(a, b).match(/'([^']+)'/g) || []).map(x => strip(x.slice(1, -1).split('>')[0]));
const WITH = new Set(entries.filter(e => e.indexOf(SHADDA) >= 0));       // only taken with the shadda
const PLAIN = new Set(entries.filter(e => e.indexOf(SHADDA) < 0));       // taken with or without it
const PRE = ['', '\u0648', '\u0641', '\u0644', '\u0628', '\u0643'];       // none, و ف ل ب ك
const END = ['', '\u0647\u0645', '\u0647\u0627', '\u0646\u064a', '\u0647'];   // the word whole, then without an object ending: هم ها ني ه ("جرّبيه" = try it)
function isFem(tok) {
  const t = strip(tok);
  return PRE.some(p => t.startsWith(p) && END.some(e => {
    if (e && !t.endsWith(e)) return false;
    const w = t.slice(p.length, e ? t.length - e.length : t.length);
    return w.length > 2 && (WITH.has(w) || PLAIN.has(noShadda(w)));
  }));
}
const WORDS = /[\u0621-\u064A\u0671][\u0621-\u064A\u0671\u064B-\u0652\u0670\u0640]*/g;
function femWords(text) { return (text.match(WORDS) || []).filter(isFem); }
ok(entries.length > 60 && WITH.size >= 10 && PLAIN.size >= 40, 'the list holds the commands (' + entries.length + ' entries, ' + WITH.size + ' with a shadda)');

/* ---------- which texts are controls ---------- */
function lineOf(src, i) { return src.slice(0, i).split('\n').length; }
function controls(src) {
  const out = [];
  const add = (kind, text, at) => out.push({ kind, text: text.replace(/\s+/g, ' ').trim(), line: lineOf(src, at) });
  let m;
  const tags = [[/<button\b[^>]*>([^<]*)<\/button>/g, 'button'], [/<(?:h[1-4]|label|summary|option|a)\b[^>]*>([^<]*)<\/(?:h[1-4]|label|summary|option|a)>/g, 'text'],
    [/\b(?:placeholder|aria-label|title|alt|data-title)="([^"]*)"/g, 'attribute'], [/\{\s*t:\s*'([^']*)'\s*,\s*q:/g, 'starter chip']];
  tags.forEach(([re, kind]) => { while ((m = re.exec(src))) add(kind, m[1], m.index); });
  /* a call such as btn('data-ax="news"', icon('news') + ' text', 'g'): the whole argument list, found by counting brackets outside of quotes */
  const re = /\bbtn\(/g;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, q = '';
    for (; i < src.length && depth; i++) {
      const c = src[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; }
      else if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
    }
    add('btn()', src.slice(m.index, i), m.index);
  }
  return out;
}
function hits(src) { return controls(src).map(c => ({ c, w: femWords(c.text) })).filter(x => x.w.length); }

/* ---------- 2) the scanner on made-up lines ---------- */
const cases = [
  ['<button class="bt g" id="x">حلّلي</button>', 1, 'a button spoken to her'],
  ['<button class="bt g" id="x">تحليل</button>', 0, 'the same button, neutral'],
  ['<button>${ic("x")} احذفي البند</button>', 1, 'a button with an icon in front'],
  ['<h3>اختاري الشهر</h3>', 1, 'a heading'],
  ['<label>الفحص يبدأ من (للأشهر السابقة اختاري مدة أطول)</label>', 1, 'a label with the word in brackets'],
  ['<option value="1">اختاري</option>', 1, 'an option'],
  ['<input placeholder="اكتبي سؤالك">', 1, 'a placeholder'],
  ['<span aria-label="افتحي القائمة">', 1, 'an aria-label'],
  ["btn('data-ax=\"retry\"', icon('refresh') + ' جرّبي مرة ثانية', 'g')", 1, 'a btn() call with the word after the icon'],
  ["btn('data-ax=\"retry\"', icon('refresh') + ' إعادة المحاولة', 'g')", 0, 'the same btn() call, neutral'],
  ["{ t: 'رتّبي لي أولويات الدفع', q: 'ما الترتيب المناسب؟' }", 1, 'the title of a starter chip'],
  ["{ t: 'ترتيب أولويات الدفع', q: 'رتّبي لي أولويات الدفع هذي الفترة.' }", 0, 'the question under a neutral chip is the text sent to the assistant, it may speak in any voice'],
  ['<p class="hint">اضغطي على البند لتعديله</p>', 0, 'a sentence that explains is not a control'],
  ['<button>الحاسبة العلمي</button>', 0, 'علمي = scientific is an ordinary word, only علّمي with the shadda is a command'],
  ['<button>علّمي</button>', 1, 'the command with the shadda'],
  ['<button>وافتحي</button>', 1, 'a command with the prefix و'],
  ['<button>فتح</button>', 0, 'the neutral noun'],
  ["btn('data-ax=\"open\"', 'جرّبيه')", 1, 'a command with an object ending (try it)'],
  ['<button>جرّبيها</button>', 1, 'a command with the ending ها'],
  ['<button>تجربة المساعد</button>', 0, 'a neutral noun phrase']
];
cases.forEach(([src, n, what]) => { const h = hits(src).length; ok(h === n, 'scanner, ' + what + ': expected ' + n + ', found ' + h + ' in ' + src); });

/* ---------- 1) the real sources ---------- */
const www = path.join(ROOT, 'assets', 'www'), tools = path.join(ROOT, 'tools');
const files = [];
fs.readdirSync(www).filter(f => /\.(js|html)$/.test(f) && f !== 'gender.js').forEach(f => files.push(path.join(www, f)));
files.push(path.join(tools, 'save-plan-app.html'), path.join(tools, 'pwa_patch.py'));
const shareDir = path.join(tools, 'share');
if (fs.existsSync(shareDir)) fs.readdirSync(shareDir).filter(f => /\.(js|html)$/.test(f)).forEach(f => files.push(path.join(shareDir, f)));
let total = 0;
files.forEach(f => {
  if (!fs.existsSync(f)) { ok(false, 'the file exists: ' + f); return; }
  const src = fs.readFileSync(f, 'utf8');
  total += controls(src).length;
  hits(src).forEach(h => ok(false, path.relative(ROOT, f) + ':' + h.c.line + ' ' + h.c.kind + ' speaks to her as a woman (' + h.w.join(' ') + '): ' + h.c.text.slice(0, 90)));
});
ok(files.length >= 25, 'the scan covers the page and its scripts (' + files.length + ' files)');

/* ---------- 3) the scan is alive ---------- */
ok(total >= 400, 'the scan finds the controls of the real sources (' + total + ' texts)');
const pg = controls(fs.readFileSync(path.join(www, 'index.html'), 'utf8'));
ok(pg.some(c => c.kind === 'button') && pg.some(c => c.kind === 'text') && pg.some(c => c.kind === 'attribute'), 'the page holds buttons, headings and attributes the scan sees');
ok(controls(fs.readFileSync(path.join(www, 'ai.js'), 'utf8')).some(c => c.kind === 'btn()'), 'the assistant script holds btn() calls the scan sees');
ok(controls(fs.readFileSync(path.join(www, 'ai-core.js'), 'utf8')).some(c => c.kind === 'starter chip'), 'the assistant core holds starter chips the scan sees');

console.log(fail ? 'neutral-labels: ' + pass + ' passed, ' + fail + ' FAILED' : 'neutral-labels: ' + pass + ' passed, 0 failed  (' + total + ' control texts looked at in ' + files.length + ' files)');
process.exit(fail ? 1 : 0);
