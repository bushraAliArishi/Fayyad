/* node tests/onboard.test.js: the friends' edition welcome (tools/share/onboard.js), the part that needs no browser.
   1) what a person may type for the salary and the pay day, and what is said when it is wrong,
   2) those sentences are said in the feminine in the file and the converter turns them masculine (nothing is left over),
   3) step 1 (shown before anyone has chosen) carries no gendered word at all, except the two protected examples.
   The screens themselves are tested in a browser (spwork/tests/share.ui.test.js). */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'tools', 'share', 'onboard.js');
if (!fs.existsSync(FILE)) { console.log('onboard.js is not part of this copy; nothing to test'); process.exit(0); }
const O = require(FILE);
const G = require(path.join(ROOT, 'assets', 'www', 'gender.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '  [got ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b) + ']');

/* ---------- 1) the salary ---------- */
const GOOD = [
  ['8000', 8000], ['8,000', 8000], ['8 000', 8000], ['١٢٠٠٠', 12000], ['٨٥٠٠', 8500], ['۸۵۰۰', 8500], ['8٬500', 8500], ['1,234,567', 1234567],
  ['8500.5', 8500.5], ['8500.50', 8500.5], ['8500,50', 8500.5], ['٨٥٠٠٫٥', 8500.5], ['8,500.25', 8500.25], ['0.5', 0.5], ['10000000', 10000000],
  [' 8500 ', 8500], ['8500 ', 8500], ['‏8500', 8500], [8500, 8500]
];
GOOD.forEach(([raw, v]) => { const r = O.parseSalary(raw); ok(r.ok && r.v === v, 'salary ' + JSON.stringify(raw) + ' is ' + v + '  [got ' + JSON.stringify(r) + ']'); });
const BAD = [
  ['', 'empty'], ['   ', 'empty'], [null, 'empty'], [undefined, 'empty'],
  ['abc', 'shape'], ['8000 ريال', 'shape'], ['-5', 'shape'], ['1e5', 'shape'], ['8500.567', 'shape'], ['.5', 'shape'], ['8.5.5', 'shape'], ['٨٥٠٠ريال', 'shape'], ['8500-', 'shape'],
  ['0', 'zero'], ['0.00', 'zero'], ['٠', 'zero'],
  ['10000001', 'big'], ['99999999999999999999', 'big']
];
BAD.forEach(([raw, key]) => { const r = O.parseSalary(raw); ok(!r.ok && r.err === O.MSG[key] && r.field === 's', 'salary ' + JSON.stringify(raw) + ' says "' + key + '"  [got ' + JSON.stringify(r) + ']'); });

/* ---------- the pay day ---------- */
[['25', 25], ['٢٧', 27], ['1', 1], ['01', 1], ['31', 31], ['۱۵', 15], [' 26 ', 26], ['2 5', 25], [5, 5]].forEach(([raw, v]) => { const r = O.parseDay(raw); ok(r.ok && r.v === v, 'day ' + JSON.stringify(raw) + ' is ' + v + '  [got ' + JSON.stringify(r) + ']'); });
['', '0', '00', '32', '40', '-1', '1.5', '031', 'abc', null, undefined].forEach(raw => { const r = O.parseDay(raw); ok(!r.ok && r.err === O.MSG.day && r.field === 'd', 'day ' + JSON.stringify(raw) + ' is refused  [got ' + JSON.stringify(r) + ']'); });

/* ---------- both together: the first wrong field is the one reported ---------- */
eq(O.parseForm('8500', '25'), { ok: true, salary: 8500, day: 25 }, 'a good form');
eq(O.parseForm('٨٥٠٠', '٢٥'), { ok: true, salary: 8500, day: 25 }, 'a good form in Arabic digits');
ok(O.parseForm('', '40').field === 's', 'salary is reported before the day');
ok(O.parseForm('8500', '40').field === 'd', 'then the day');
ok(O.parseForm('0', '25').err === O.MSG.zero, 'zero is not a salary');

/* ---------- 2) the sentences ---------- */
const FEM = /اكتبي|تأكدي|تبين|تحطينه|اضغطي|ابدئي|اختاري|تقدرين|حطي/;
['empty', 'zero', 'big'].forEach(k => {
  ok(FEM.test(O.MSG[k]), 'message "' + k + '" is written in the feminine in the file (the converter handles the masculine)');
  const m = G.text(O.MSG[k]);
  ok(m !== O.MSG[k] && !FEM.test(m), 'message "' + k + '" becomes masculine with nothing feminine left  [got "' + m + '"]');
});
['shape', 'day'].forEach(k => eq(G.text(O.MSG[k]), O.MSG[k], 'message "' + k + '" says the same to everyone'));
eq(G.text(O.MSG.empty), 'اكتب راتبك بالأرقام، مثل 8000.', 'empty, masculine');
eq(G.text(O.MSG.big), 'الرقم كبير مرة، تأكد من الراتب.', 'big, masculine');
eq(G.text(O.MSG.zero), 'الراتب لازم يكون أكبر من صفر. وإذا ما تبي تحطه الحين اضغط «أضبطها بعدين».', 'zero, masculine');
ok(O.MSG.zero.indexOf('«أضبطها بعدين»') >= 0, 'the zero message names the button that really exists ("أضبطها بعدين")');
ok(fs.readFileSync(FILE, 'utf8').indexOf('id="onb-skip"') > 0 && /أضبطها بعدين<\/button>/.test(fs.readFileSync(FILE, 'utf8')), 'and that button is in the screen');

/* ---------- 3) step 1 is neutral ---------- */
const src = fs.readFileSync(FILE, 'utf8');
const m = src.match(/function show1\(\) \{[\s\S]*?\n  \}\n/);
ok(!!m, 'step 1 (show1) is found in the file');
if (m) {
  const body = m[0].replace(/opt\('([fm])',\s*'[^']*',\s*'[^']*'\)/g, "opt('$1')");
  ok((body.match(/opt\('[fm]'\)/g) || []).length === 2, 'step 1 has the two choices, whose examples are protected from the converter');
  eq(G.text(body), body, 'step 1 holds no feminine "you" form outside the two protected examples');
  ok(/data-gen-skip/.test(src.match(/function opt[\s\S]*?\n  \}\n/)[0]), 'the examples carry data-gen-skip');
  ok(/جمل التطبيق تنكتب بالمؤنث أو بالمذكر/.test(body), 'step 1 explains the choice and that it can change later');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
