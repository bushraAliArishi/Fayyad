// 1.19.0: the ninth look «كرتون» (l): thirteen characters in twelve moods, drawn by pet-loop.js
// The same checks also run against deliberately broken copies of the file, so a check that can no longer fail is found here.
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '..', 'assets', 'www');
const BASE = ['pet-art.js', 'pet-ch.js', 'pet-px.js', 'pet-dual.js', 'pet-looks.js', 'pet-looks2.js'];
const SRC = fs.readFileSync(path.join(WWW, 'pet-loop.js'), 'utf8');
const GOLD = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'loop-fingerprints.json'), 'utf8'));

function load(loopSource) {
  const ctx = vm.createContext({ console });
  for (const f of BASE) vm.runInContext(fs.readFileSync(path.join(WWW, f), 'utf8'), ctx, { filename: f });
  if (loopSource != null) vm.runInContext(loopSource, ctx, { filename: 'pet-loop.js' });
  return vm.runInContext('PET', ctx);
}

// a small well-formedness check: tags balance, attributes are quoted, nothing stray
function xml(s) {
  const st = []; const re = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+="[^"<]*")*)\s*(\/?)>/g; let last = 0, m;
  while ((m = re.exec(s))) {
    const gap = s.slice(last, m.index); if (/[<>]/.test(gap)) return 'stray bracket near ' + m.index;
    last = re.lastIndex;
    if (m[1]) { const t = st.pop(); if (t !== m[2]) return 'closed ' + m[2] + ' but ' + t + ' was open'; }
    else if (!m[4]) st.push(m[2]);
  }
  if (/[<>]/.test(s.slice(last))) return 'stray bracket at the end';
  return st.length ? 'unclosed ' + st.join(',') : '';
}
const ids = s => (s.match(/ id="([^"]+)"/g) || []).map(x => x.slice(5, -1));
// ids are renamed in order of appearance, so two calls can be compared (every call draws with fresh ids)
function canon(s) {
  const seen = []; s.replace(/\bid="([^"]+)"/g, (m, i) => { if (seen.indexOf(i) < 0) seen.push(i); return m; });
  seen.forEach((i, k) => { s = s.split('"' + i + '"').join('"@' + k + '"').split('#' + i + ')').join('#@' + k + ')'); });
  return s;
}
const fp = s => crypto.createHash('sha256').update(canon(s)).digest('hex').slice(0, 16);

const LOOP13 = ['camel', 'oryx', 'cat', 'fennec', 'leopard', 'gazelle', 'lavender', 'palm', 'cactus', 'kadi', 'basil', 'rose', 'coffee'];
const TINT = ['#FFE7A0', '#FFE3B4', '#FFE6D2', '#EAF2C9', '#E7EFF9', '#E1EBF7', '#DAE5F4', '#D4DFF0', '#CED9EA', '#C9D4E6', '#C0CFE4', '#B2CFEE'];
const BUDGET = 16000; // bytes for one picture; the largest today is under 10,000

function suite(src, quiet) {
  let n = 0, bad = 0; const fails = [];
  const ok = (c, m) => { n++; if (!c) { bad++; fails.push(m); if (!quiet && bad < 40) console.log('FAIL', m); } };
  let PET; try { PET = load(src == null ? SRC : src); } catch (e) { ok(false, 'pet-loop.js loads (' + e.message + ')'); return { n, bad, fails }; }
  const without = load(null);
  const CH = PET.chars().map(c => c.id), OTHER = CH.filter(id => !LOOP13.includes(id));
  let big = 0, bigIcon = 0;

  // ---- the look is registered first, with its own name and description, and nothing else changes
  const LK = PET.LOOKS.map(l => l[0]);
  ok(LK.join('') === 'lpdgstwmn', 'nine looks, the cartoon one first: ' + LK.join(''));
  ok(PET.LOOKS[0] && PET.LOOKS[0][1] === 'كرتون', 'the cartoon look is called «كرتون»');
  ok(PET.LOOKS.every(l => typeof l[1] === 'string' && l[1].length > 1 && l[1].length < 9 && /^[\u0600-\u06FF]+$/.test(l[1])) && new Set(PET.LOOKS.map(l => l[1])).size === 9, 'nine different short Arabic names');
  ok(PET.LOOKD && typeof PET.LOOKD.l === 'string' && PET.LOOKD.l.length > 5 && PET.LOOKD.l.length < 60 && /[\u0600-\u06FF]/.test(PET.LOOKD.l) && !/\n/.test(PET.LOOKD.l), 'a one-line Arabic description');
  ok(new Set(LK.map(L => PET.LOOKD[L])).size === 9, 'no two descriptions are the same');
  ok(CH.length === 23 && LOOP13.every(id => CH.includes(id)), 'twenty-three characters, the thirteen among them');
  ok(OTHER.length === 10 && JSON.stringify(OTHER.slice().sort()) === JSON.stringify(PET.dualIds.slice().sort()), 'the other ten are the newer animals');
  // loading the look must not change how the eight others draw
  for (const L of ['p', 'd', 'g', 's', 't', 'w', 'm', 'n']) {
    for (const id of CH) ok(PET.canLook(L, id) === without.canLook(L, id), 'canLook ' + L + ' ' + id + ' is unchanged');
    for (const id of ['camel', 'wolf', 'rose']) for (const m of [1, 6, 12]) ok(PET.paint(L, m, { ch: id, uid: 'x' }) === without.paint(L, m, { ch: id, uid: 'x' }), 'look ' + L + ' ' + id + ' ' + m + ' is unchanged');
  }

  // ---- which characters have it
  ok(LOOP13.every(id => PET.loopHas(id) && PET.canLook('l', id)), 'the thirteen can be drawn in the cartoon look');
  ok(OTHER.every(id => !PET.loopHas(id) && !PET.canLook('l', id)), 'the ten newer animals cannot');
  for (const bad of ['nope', '', undefined, null, 7, '__proto__', 'constructor', 'toString', 'hasOwnProperty']) ok(!PET.loopHas(bad) && !PET.canLook('l', bad), 'no cartoon drawing for ' + String(bad));
  ok(!PET.canLook('l'), 'canLook needs a character');
  ok(LOOP13.length === PET.loopKit.ORDER.length && LOOP13.every(id => PET.loopKit.ORDER.includes(id)), 'the kit draws exactly the thirteen');
  ok(PET.loopTint.length === 12 && JSON.stringify(PET.loopTint) === JSON.stringify(TINT), 'twelve panel tints, one per mood, as approved');

  // ---- every character in every mood
  const per = {};
  for (const id of LOOP13) {
    per[id] = [];
    for (let m = 1; m <= 12; m++) {
      const svg = PET.paint('l', m, { ch: id, uid: 'x' }), tag = id + ' mood ' + m;
      per[id].push(svg); big = Math.max(big, svg.length);
      ok(typeof svg === 'string' && svg.length > 1500 && svg.startsWith('<svg') && svg.trim().endsWith('</svg>'), tag + ': a complete svg');
      ok(svg.startsWith('<svg class="pt lp pt-s' + m + ' pt-c-' + id + '" viewBox="-4 -25 226 226" xmlns="http://www.w3.org/2000/svg"'), tag + ': the root carries pt (reduced motion reaches it), lp, the mood and the character');
      ok(!/undefined|NaN|null|Infinity|\[object/.test(svg), tag + ': no stray values');
      const e = xml(svg); ok(e === '', tag + ': well-formed (' + e + ')');
      const idl = ids(svg); ok(idl.length >= 1 && new Set(idl).size === idl.length && idl.every(i => /^lp/.test(i)), tag + ': ids are unique inside the picture and carry the prefix lp');
      const refs = (svg.match(/url\(#[^)]*\)/g) || []).map(x => x.slice(5, -1)); ok(refs.length > 0 && refs.every(r => idl.includes(r)), tag + ': every url(#id) points at an id of the picture');
      ok(!/url\((?!#)/.test(svg), tag + ': nothing is loaded from outside the picture');
      ok(!/\son[a-z]+=|<script|javascript:|href=|<foreignObject|<image|<style|<use|data:|@import/i.test(svg), tag + ': no scripts, links, images or styles');
      ok(svg.includes('fill="' + TINT[m - 1] + '"'), tag + ': the panel has the tint of the mood');
      ok(svg.includes('<g class="' + (m === 12 ? 'lp-w' : 'pt-breathe') + '">'), tag + ': the drawing breathes (the last mood swells)');
      ok(/aria-hidden="true"/.test(svg.slice(0, svg.indexOf('>'))) && !/role="img"/.test(svg.slice(0, svg.indexOf('>'))), tag + ': hidden from screen readers without a label');
      // two pictures in one page never share an id (the card, the picker and the header icon sit side by side)
      const again = PET.paint('l', m, { ch: id, uid: 'x' }), a = new Set(idl); ok(ids(again).every(i => !a.has(i)), tag + ': two pictures never share an id');
      ok(canon(again) === canon(svg), tag + ': the same call draws the same picture');
      ok(GOLD.stage[id] && fp(svg) === GOLD.stage[id][m - 1], tag + ': the drawing is the one that was approved (fingerprint)');
      // the small icon: a 96 unit window on the face, on the same kind of panel
      const ic = PET.paint('l', m, { ch: id, uid: 'i', stage: false }); bigIcon = Math.max(bigIcon, ic.length);
      ok(/^<svg class="pt lp pt-s\d+ pt-c-[a-z]+" viewBox="-?[\d.]+ -?[\d.]+ 96 96"/.test(ic) && xml(ic) === '' && !/undefined|NaN|null|Infinity/.test(ic), tag + ': the icon is a well-formed 96 unit window');
      ok(ic.includes('fill="' + TINT[m - 1] + '"') && !/\son[a-z]+=|<script|href=/i.test(ic), tag + ': the icon has the tint and nothing active');
      ok(GOLD.icon[id] && fp(ic) === GOLD.icon[id][m - 1], tag + ': the icon is the one that was approved (fingerprint)');
    }
    ok(new Set(per[id].map(canon)).size === 12, id + ': twelve moods, twelve different pictures');
    ok(PET.paint('d', 5, { ch: id, uid: 'x' }) !== per[id][4], id + ': differs from the soft look');
  }
  for (let m = 1; m <= 12; m++) ok(new Set(LOOP13.map(id => canon(per[id][m - 1]))).size === 13, 'mood ' + m + ': thirteen different characters');
  ok(big < BUDGET && bigIcon < BUDGET, 'a picture stays small (largest ' + big + ' bytes, icon ' + bigIcon + ' bytes)');

  // ---- options reach the root, junk is tolerated
  for (const o of [{ ch: 'camel', uid: 'x', label: 'مرحبا', attrs: ' data-q="1"' }, { ch: 'rose', label: 'a&quot;b&lt;c&gt;&amp;d' }, { ch: 'cat', stage: false, label: 'x' }]) {
    const svg = PET.paint('l', 4, o), root = svg.slice(0, svg.indexOf('>') + 1);
    ok(xml(svg) === '' && root.includes('aria-label="' + o.label + '"') && root.includes('role="img"') && (!o.attrs || root.includes(o.attrs)) && !/aria-hidden/.test(root), 'a label and attributes reach the root of the svg');
  }
  for (const bad of [0, 13, -3, NaN, undefined, '7', 99, null, 2.7, Infinity]) { const svg = PET.paint('l', bad, { ch: 'camel', uid: 'j' }); ok(typeof svg === 'string' && svg.startsWith('<svg class="pt lp') && xml(svg) === '' && !/NaN|undefined|null|Infinity/.test(svg), 'mood ' + bad + ' still draws'); }
  const moodOf = (m) => +/pt-s(\d+)/.exec(PET.paint('l', m, { ch: 'camel' }))[1];
  ok(moodOf(0) === 1 && moodOf(-3) === 1 && moodOf(13) === 12 && moodOf(99) === 12 && moodOf('7') === 7 && moodOf(2.7) === 2 && moodOf(NaN) === 1, 'a mood outside 1 to 12 is moved to the nearest one');
  ok(/pt-c-camel/.test(PET.paint('l', 5)) && /pt-c-camel/.test(PET.paint('l', 5, {})) && /pt-c-camel/.test(PET.paint('l', 5, null)), 'no options at all draws the camel');
  // a character without cartoon art gets the soft drawing, the way an unknown look does
  for (const id of ['wolf', 'ibex', 'hedgehog', 'no-such-animal', '__proto__', 'constructor']) ok(PET.paint('l', 5, { ch: id, uid: 'j' }) === PET.svg(5, { ch: id, uid: 'j' }), id + ' has no cartoon drawing and falls back to the soft look');

  // ---- the style sheet: the swell of the last mood, switched off with the other pet animations
  ok(/\.lp \.lp-w\{animation:pt-bob [\d.]+s ease-in-out infinite\}/.test(PET.lkcss || '') && /@keyframes pt-bob/.test(PET.css), 'the swell of the last mood is in the style sheet and uses a keyframe that exists');
  ok(/prefers-reduced-motion:reduce\)\{\.pt,\.pt \*\{animation:none!important\}/.test(PET.css) && /body\.nomo \.pt,body\.nomo \.pt \*\{animation:none!important\}/.test(PET.css), 'reduced motion and "no motion" switch it off');

  // ---- the file itself: plain ES5, nothing that runs text, reads the page or reaches the network
  const code = (src == null ? SRC : src).replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/=>|`|\bconst\b|\blet\b|\.\.\.|\bclass\s+\w|\basync\b|\bawait\b|\byield\b|\bimport\b|\bexport\b/.test(code), 'plain ES5 (no arrows, template strings, const, let, spread, classes)');
  ok(!/\beval\s*\(|\bFunction\s*\(|setTimeout\s*\(\s*['"]|setInterval\s*\(\s*['"]|\bdocument\b|\bwindow\.(?!PET)|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|\binnerHTML\b|\bAndroid\b|\bimportScripts\b/.test(code), 'nothing evaluates text, reads the page, stores anything or uses the network');
  ok(/^\/\*[\s\S]*?\*\/\s*\(function \(W\) \{\s*'use strict';/.test(src == null ? SRC : src) && /\}\)\(typeof window !== 'undefined' \? window : \(typeof globalThis !== 'undefined' \? globalThis : this\)\);\s*$/.test(src == null ? SRC : src), 'one self-contained function in strict mode');
  return { n, bad, fails };
}

// ---- 1. the real file
const real = suite(null, false);

// ---- 2. deliberate breakages: each one changes one thing in a copy of the file and the checks must notice
const BREAKS = [
  ['a wrong tint', "'#FFE7A0'", "'#FFE7A1'"],
  ['a mood without its tint (the last one)', "'#B2CFEE'];", "'#B2CFEE'].slice(0, 11);"],
  ['the class pt left off the root', 'class="pt lp pt-s', 'class="lp pt-s'],
  ['the id prefix lost', "return 'lp' + (p || 'u') + (++_uid);", "return (p || 'u') + (++_uid);"],
  ['ids that repeat', "return 'lp' + (p || 'u') + (++_uid);", "return 'lp' + (p || 'u') + '1';"],
  ['a character that is not there is claimed', 'function has(ch) { return Object.prototype.hasOwnProperty.call(CH, ch); }', 'function has(ch) { return true; }'],
  ['a mood that is not clamped', 'function clampN(n) { return Math.max(1, Math.min(12, n | 0)); }', 'function clampN(n) { return n | 0; }'],
  ['text that is evaluated', "function num(v, d) {", "function num(v, d) { eval('1');"],
  ['an arrow function', 'function num(v, d) {', 'var arrow = function () { return (() => 1)(); }; function num(v, d) {'],
  ['the network', 'function num(v, d) {', "function num(v, d) { fetch('https://example.com');"],
  ['a script inside the picture', "'<defs><clipPath id=\"'", "'<script>1</script><defs><clipPath id=\"'"],
  ['the swell lost', "'.lp .lp-w{animation:pt-bob 3.6s ease-in-out infinite}'", "''"],
  ['the label dropped', "(opt.label ? ' role=\"img\" aria-label=\"' + opt.label + '\"' : ' aria-hidden=\"true\"')", "' aria-hidden=\"true\"'"],
  ['the look not registered first', "PET.LOOKS.unshift(['l', 'كرتون']);", "PET.LOOKS.push(['l', 'كرتون']);"],
  ['the base look changed by the wrapper', 'function paint(st, n, opt) { return st === \'l\' && has((opt || {}).ch || \'camel\') ? loop(n, opt) : basePaint(st, n, opt); }', 'function paint(st, n, opt) { return st === \'l\' && has((opt || {}).ch || \'camel\') ? loop(n, opt) : basePaint(st === \'d\' ? \'p\' : st, n, opt); }'],
  ['one stroke a little thicker (the drawing no longer matches)', 'stroke-width=\\"2\\" stroke-linejoin', 'stroke-width=\\"2.6\\" stroke-linejoin']
];
let broke = 0, missed = [];
for (const [label, a, b] of BREAKS) {
  const parts = SRC.split(a);
  if (parts.length !== 2) { console.log('FAIL the breakage "' + label + '" does not apply exactly once (' + (parts.length - 1) + ')'); missed.push(label); continue; }
  let r; try { r = suite(parts.join(b), true); } catch (e) { r = { bad: 1 }; }   /* a copy that crashes the checks has been noticed too */
  if (r.bad > 0) broke++; else { console.log('FAIL the breakage "' + label + '" was not noticed'); missed.push(label); }
}
const total = real.n + BREAKS.length, bad = real.bad + missed.length;
console.log(bad ? bad + ' FAILED' : 'pet-loop.js: ' + real.n + ' passed, 0 failed  (' + real.n + ' checks on the real file, ' + broke + ' deliberate breakages all noticed)');
process.exit(bad ? 1 : 0);
