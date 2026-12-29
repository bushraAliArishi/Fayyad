const assert = require('assert'); const P = require('../assets/www/pet-core.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const M = (free, left, line) => P.mood({ free, left, line });
// boundaries with line 50, 10 days left: allowance = free/10, x = free/500
ok(M(3000, 10, 50).n === 1, 'x=6 is rich');            ok(M(2999, 10, 50).n === 2, 'just under 6 is happy');
ok(M(2000, 10, 50).n === 2, 'x=4 is happy');           ok(M(1999, 10, 50).n === 3, 'just under 4 relaxed');
ok(M(1250, 10, 50).n === 3, 'x=2.5 relaxed');          ok(M(1249, 10, 50).n === 4, 'just under 2.5 so-so');
ok(M(750, 10, 50).n === 4, 'x=1.5 so-so');             ok(M(749, 10, 50).n === 5, 'just under 1.5 worried');
ok(M(500, 10, 50).n === 5, 'x=1 worried');             ok(M(499, 10, 50).n === 6, 'just under 1 on the line');
ok(M(0, 10, 50).n === 6, 'zero is on the line');       ok(M(0.01, 10, 50).n === 6, 'one halala is on the line');
ok(M(-0.01, 10, 50).n === 7, 'a halala in debt');      ok(M(-349.99, 10, 50).n === 7, 'debt under a week of the line');
ok(M(-350, 10, 50).n === 8, 'a week of the line drowns'); ok(M(-5000, 1, 50).n === 8, 'deep debt drowns');
// days left matters: the same money is comfortable late in the period and tight early
ok(M(300, 2, 50).n === 2 || M(300, 2, 50).n === 3, '300 for 2 days is comfy: ' + M(300, 2, 50).n);
ok(M(300, 28, 50).n === 6, '300 for 28 days is the line');
ok(M(300, 0, 50).n === M(300, 1, 50).n, 'left 0 counts as 1');
ok(M(300, -3, 50).n === M(300, 1, 50).n, 'negative days count as 1');
ok(M(300, 2.9, 50).n === M(300, 2, 50).n, 'fractional days floor');
// the line setting
ok(M(1000, 10, 100).n === 5, 'bigger line, tighter');   ok(M(1000, 10, 25).n === 2 && M(1500, 10, 25).n === 1, 'smaller line, richer');
ok(M(1000, 10, 0).n === M(1000, 10, 50).n, 'line 0 falls back to 50'); ok(M(1000, 10, -5).n === M(1000, 10, 50).n, 'negative line falls back');
ok(M(1000, 10, 'abc').n === M(1000, 10, 50).n, 'junk line falls back'); ok(M(1000, 10, undefined).n === M(1000, 10, 50).n, 'no line falls back');
// junk money
ok(M(NaN, 10, 50) === null, 'NaN is no mood'); ok(M(undefined, 10, 50) === null, 'undefined is no mood'); ok(M('x', 10, 50) === null, 'text is no mood');
ok(M('1500', 10, 50).n === 3, 'numeric text works'); ok(P.mood() === null, 'no args is no mood');
ok(M(Infinity, 10, 50) === null, 'Infinity is no mood');
// monotonic: more money never makes her sadder
let prev = 9; for (let f = -2000; f <= 6000; f += 7) { const s = M(f, 12, 50).n; ok(s <= prev, 'monotonic at ' + f); prev = s; }
// every state is reachable
const seen = new Set(); for (let f = -2000; f <= 6000; f += 5) seen.add(M(f, 10, 50).n); ok(seen.size === 8, 'all eight reachable: ' + [...seen]);
// three-state mode
ok([1, 2, 3, 4].every(s => P.to3(s) === 2), 'rich..so-so show art 2'); ok([5, 6].every(s => P.to3(s) === 6), 'worried and line show art 6'); ok([7, 8].every(s => P.to3(s) === 7), 'debt shows art 7');
ok(P.name(2, true) === 'مبسوطة' && P.name(6, true) === 'على خط الفقر' && P.name(7, true) === 'مديونة', '3-mode names');
ok(P.name(1) === 'ثريّة' && P.name(8) === 'غرقانة' && P.name(9) === '', 'names');
// lines: all states have 3, rotate, never empty, never shame
for (let s = 1; s <= 8; s++) { ok(P.LINES[s].length === 3, 'three lines for ' + s); for (let k = 0; k < 7; k++) ok(P.line(s, k).length > 5, 'line ' + s + '/' + k); }
ok(P.line(3, 0) !== P.line(3, 1), 'lines rotate'); ok(P.line(3, 3) === P.line(3, 0), 'lines wrap'); ok(P.line(99, 0) === P.line(4, 0), 'unknown state falls back'); ok(typeof P.line(3, -1) === 'string', 'negative k ok'); ok(typeof P.line(3, NaN) === 'string', 'NaN k ok');
ok(!Object.values(P.LINES).flat().some(t => /[٠-٩]|\d/.test(t)), 'lines carry no numbers (privacy mode safe)');
// bands
const B = P.bands(50); ok(B[1].from === 300 && B[2].from === 200 && B[3].from === 125 && B[4].from === 75 && B[5].from === 50 && B[6].to === 50 && B[7].debt[1] === 350 && B[8].debt[0] === 350, 'bands for 50');
const B2 = P.bands(80); ok(B2[1].from === 480 && B2[7].debt[1] === 560, 'bands scale'); ok(P.bands(0)[1].from === 300, 'bands fallback');
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' pet-core checks pass'); process.exit(bad ? 1 : 0);
