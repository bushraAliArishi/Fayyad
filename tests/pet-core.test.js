const assert = require('assert'); const P = require('../assets/www/pet-core.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
// pay 3000 over 30 days = 100 a day; 10 days left, so allowance = free/10 and the percent of the daily pay is free/10
const M = (free, left, inc, days) => P.mood({ free, left, inc: inc === undefined ? 3000 : inc, days: days === undefined ? 30 : days });
// the nine states of the money she still has to spend (percent of the daily pay: 80, 60, 45, 32, 22, 15, 10, 6)
for (const [free, st] of [[800, 1], [799, 2], [600, 2], [599, 3], [450, 3], [449, 4], [320, 4], [319, 5], [220, 5], [219, 6], [150, 6], [149, 7], [100, 7], [99, 8], [60, 8], [59, 9], [0, 9], [0.01, 9]])
  ok(M(free, 10).n === st, 'free ' + free + ' is state ' + st + ' (got ' + M(free, 10).n + ')');
// in debt: the shortfall as a percent of the whole pay (4% = 120, 15% = 450)
for (const [free, st] of [[-0.01, 10], [-119.99, 10], [-120, 11], [-449.99, 11], [-450, 12], [-5000, 12]])
  ok(M(free, 10).n === st, 'free ' + free + ' is state ' + st + ' (got ' + M(free, 10).n + ')');
ok(M(-0.01, 1).n === 10 && M(-120, 28).n === 11 && M(-450, 1).n === 12, 'debt does not depend on the days left');
ok(M(500, 10).p === 50 && M(-300, 10).p === -10, 'p is the percent of the daily pay, or minus the shortfall percent');
// days left matters: the same money is comfortable late in the period and tight early
ok(M(300, 2).n === 1 && M(300, 28).n === 7, '300 for 2 days is rich, for 28 days tight: ' + M(300, 2).n + ' / ' + M(300, 28).n);
ok(M(300, 0).n === M(300, 1).n && M(300, -3).n === M(300, 1).n && M(300, 2.9).n === M(300, 2).n && M(300, 'x').n === M(300, 1).n, 'left 0, negative, junk count as 1; fractions floor');
// her pay matters: the same money is comfortable on a small pay and tight on a big one (the percent of the pay is what counts)
ok(M(1000, 10, 6000).n === 3 && M(1000, 10, 3000).n === 1 && M(1000, 10, 12000).n === 5, 'bigger pay, tighter: ' + [M(1000, 10, 6000).n, M(1000, 10, 3000).n, M(1000, 10, 12000).n]);
ok(M(1000, 10, 3000, 31).n === 1 && M(300, 20, 3000, 20).n === 7 && M(300, 20, 3000, 40).n === 6, 'the length of the period counts');
ok(M(1000, 10, 3000, 0).n === M(1000, 10, 3000, 30).n && M(1000, 10, 3000, 'abc').n === M(1000, 10, 3000, 30).n && M(1000, 10, 3000, undefined).n === M(1000, 10, 3000, 30).n, 'junk days fall back to 30');
// junk
ok(M(NaN, 10) === null && M(undefined, 10) === null && M('x', 10) === null && M(null, 10) === null && M('', 10) === null && M(Infinity, 10) === null, 'no money figure is no mood');
ok(M(1500, 10, 0) === null && M(1500, 10, -5) === null && M(1500, 10, 'abc') === null && M(1500, 10, NaN) === null && M(1500, 10, Infinity) === null, 'no pay is no mood');
ok(P.mood({ free: 1500, left: 10, days: 30 }) === null, 'no pay at all is no mood');
ok(M('1500', 10).n === 1 && M('150', 10).n === 6, 'numeric text works'); ok(P.mood() === null && P.mood(null) === null, 'no args is no mood');
// monotonic: more money never makes her sadder
let prev = 13; for (let f = -2000; f <= 6000; f += 7) { const s = M(f, 12).n; ok(s <= prev, 'monotonic at ' + f); prev = s; }
// every state is reachable
const seen = new Set(); for (let f = -2000; f <= 9000; f += 5) seen.add(M(f, 10).n); ok(seen.size === 12, 'all twelve reachable: ' + [...seen]);
// three-state mode
ok([1, 2, 3, 4, 5, 6].every(s => P.to3(s) === 3), '1..6 show art 3'); ok([7, 8, 9].every(s => P.to3(s) === 9), '7..9 show art 9'); ok([10, 11, 12].every(s => P.to3(s) === 11), 'debt shows art 11');
ok(P.name(3, true) === 'مبسوطة' && P.name(9, true) === 'على الحديدة' && P.name(11, true) === 'مديونة', '3-mode names (feminine)');
ok(P.name(3, true, 'm') === 'مبسوط' && P.name(9, true, 'm') === 'على الحديدة' && P.name(11, true, 'm') === 'مديون', '3-mode names (masculine)');
ok(P.name(4, true) === '' && P.name(1, true) === '', 'the 3-mode has only its own three states');
// the twelve names, in both genders
for (const g of ['f', 'm']) {
  const names = []; for (let s = 1; s <= 12; s++) { const t = P.name(s, false, g); names.push(t); ok(typeof t === 'string' && t.length > 2 && t.length <= 14, g + ' name ' + s + ' fits the chip: ' + t); }
  ok(new Set(names).size === 12, g + ': twelve different names');
}
ok(P.name(1) === 'ملكة الوفرة' && P.name(12) === 'غرقانة' && P.name(13) === '' && P.name(0) === '', 'names (default feminine, nothing outside 1..12)');
ok(P.name(1, false, 'm') === 'ملك الوفرة' && P.name(12, false, 'm') === 'غرقان', 'masculine names');
ok(P.name(3, false, 'x') === P.name(3, false, 'f') && P.name(3, false, undefined) === P.name(3, false, 'f') && P.name(3, false, 1) === P.name(3, false, 'f'), 'an unknown gender is feminine');
ok(P.name(9, false, 'f') === P.name(9, false, 'm'), 'a name with no gendered word is the same for both');
// lines: every state has 4, rotate, never empty, both genders, never shame, no digits
for (let s = 1; s <= 12; s++) {
  ok(P.LINES[s].length === 4, 'four lines for ' + s);
  for (let k = 0; k < 9; k++) for (const g of ['f', 'm']) { const t = P.line(s, k, g); ok(typeof t === 'string' && t.length > 5 && t.length <= 60, 'line ' + s + '/' + k + '/' + g + ' is a short sentence: ' + t); }
}
ok(P.line(3, 0) !== P.line(3, 1) && P.line(3, 4) === P.line(3, 0) && P.line(99, 0) === P.line(5, 0) && typeof P.line(3, -1) === 'string' && typeof P.line(3, NaN) === 'string', 'lines rotate, wrap, fall back, survive junk k');
ok(!Object.values(P.LINES).flat(2).some(t => /[٠-٩]|\d/.test(t)), 'lines carry no numbers (privacy mode safe)');
// the gendered lines: a pair differs, and each side keeps to its own gender
const FEM = ['ملكة', 'طايرة', 'مبسوطة', 'رايقة', 'حاسبة', 'قلقانة', 'غرقانة', 'مديونة', 'مضيّقة', 'متضايقة'], MASC = ['ملك', 'طاير', 'مبسوط', 'رايق', 'حاسب', 'قلقان', 'غرقان', 'مديون', 'مضيّق', 'متضايق'];
const toks = t => t.replace(/[،.!؟…,]/g, ' ').split(/\s+/).filter(Boolean);
let pairs = 0;
for (let s = 1; s <= 12; s++) for (const e of P.LINES[s]) if (Array.isArray(e)) {
  pairs++; ok(e.length === 2 && e[0] !== e[1], 'a pair differs: ' + e[0]);
  ok(!toks(e[1]).some(w => FEM.includes(w)), 'masculine line has no feminine word: ' + e[1]); ok(!toks(e[0]).some(w => MASC.includes(w)), 'feminine line has no masculine word: ' + e[0]);
}
ok(pairs >= 7, 'at least six lines speak in her own gender (' + pairs + ')');
for (let s = 1; s <= 12; s++) for (let k = 0; k < 4; k++) { ok(!toks(P.line(s, k, 'm')).some(w => FEM.includes(w)), 'masculine voice ' + s + '/' + k); }
for (let s = 1; s <= 12; s++) ok(!toks(P.name(s, false, 'm')).some(w => FEM.includes(w)) && !toks(P.name(s, false, 'f')).some(w => MASC.includes(w)), 'names keep to their gender ' + s);
// bands: money for a pay of 3000 over 30 days (100 a day)
const B = P.bands(3000, 30);
ok(B[1].from === 80 && B[1].to === null && B[1].pFrom === 80 && B[1].pTo === null, 'band 1');
ok(B[2].from === 60 && B[2].to === 80 && B[3].from === 45 && B[3].to === 60 && B[4].from === 32 && B[5].from === 22 && B[6].from === 15 && B[7].from === 10 && B[8].from === 6 && B[9].from === 0 && B[9].to === 6, 'bands 2..9 in money per day');
ok(B[10].from === 0 && B[10].to === 120 && B[11].from === 120 && B[11].to === 450 && B[12].from === 450 && B[12].to === null, 'bands 10..12 in total shortfall (4% and 15% of 3000)');
ok(B[10].pTo === 4 && B[11].pTo === 15 && B[12].pFrom === 15, 'the shortfall percents');
ok(P.bands(6000, 30)[1].from === 160 && P.bands(3100, 31)[1].from === 80 && P.bands(6000, 30)[12].from === 900, 'bands scale with the pay and the length of the period');
const B0 = P.bands(0, 30); ok(B0[1].from === null && B0[1].pFrom === 80 && B0[10].to === null && P.bands(undefined)[1].from === null && P.bands('x', 'y')[2].pFrom === 60, 'no pay: the percents stay, the money is null');
ok(B.length === 13 && B[0] === null, 'one band per state, index = state');
// the bands agree with the mood rule: the money at the bottom of a band is that state, a halala less is the next one down
for (let s = 1; s <= 9; s++) { const free = B[s].from * 10; ok(M(free, 10).n === s, 'band ' + s + ' starts where the mood does'); if (s > 1) ok(M(B[s].to * 10 - .01, 10).n === s, 'band ' + s + ' ends where the next begins'); }
ok(M(-B[11].from, 10).n === 11 && M(-B[11].from + .01, 10).n === 10 && M(-B[12].from, 10).n === 12 && M(-B[12].from + .01, 10).n === 11, 'the debt bands agree with the mood rule');
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' pet-core checks pass'); process.exit(bad ? 1 : 0);
