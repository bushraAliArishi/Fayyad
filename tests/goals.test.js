// goals.js (the savings boxes): the numbers of a box. The page itself is covered by uitests/goals.ui.test.js.
const vm = require('vm'), fs = require('fs'), path = require('path');
const W = {}; W.window = W; vm.createContext(W);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/www/goals.js'), 'utf8'), W, { filename: 'goals.js' });
const GB = W.GB;
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };

ok(GB && typeof GB.bal === 'function' && typeof W.goalsPg === 'undefined', 'only the numbers load without a page (no document): GB is there, the page functions are not');

// ---- a box that exists from an older version: no monthly amount, no ticks, no opening money ----
const old = { n: 'لابتوب', b: 'Apple', p: 4500, u: '', td: '', done: 0 };
ok(GB.bal(old) === 0 && GB.mo(old) === 0 && GB.over(old) === 0 && GB.left(old) === 4500 && GB.pct(old) === 0 && !GB.ready(old) && GB.months(old) === 0, 'an older goal is an empty box: nothing in it, 4500 left, not ready');
ok(GB.bal(null) === 0 && GB.bal(undefined) === 0 && GB.bal({}) === 0 && GB.price({}) === 0 && GB.sum(null) === 0 && GB.sum(undefined) === 0, 'missing goals and empty goals are zero, never an error');

// ---- ticking months ----
const g = { n: 'سفرة', p: 3000, mo: 1000, done: 0 };
ok(GB.set(g, 2026, 5, 1000) === true && GB.bal(g) === 1000 && GB.on(g, 2026, 5) && !GB.on(g, 2026, 6), 'a tick puts the month amount in the box');
GB.set(g, 2026, 6, 1000); GB.set(g, 2026, 7, 1000);
ok(GB.bal(g) === 3000 && GB.ready(g) && GB.over(g) === 0 && GB.left(g) === 0 && GB.pct(g) === 100, 'three ticks fill a 3000 box exactly: ready, nothing over, nothing left');
GB.set(g, 2026, 8, 1000);
ok(GB.bal(g) === 4000 && GB.ready(g) && GB.over(g) === 1000 && GB.left(g) === 0 && Math.round(GB.pct(g)) === 133, 'a fourth tick goes past the price: 4000 in a 3000 box, 1000 over, 133%, still ready (nothing is capped)');
GB.set(g, 2026, 9, 1000); GB.set(g, 2026, 10, 1000); GB.set(g, 2026, 11, 1000); GB.set(g, 2026, 12, 1000);
ok(GB.bal(g) === 8000 && GB.over(g) === 5000, 'it keeps counting: 8000 in a 3000 box');
ok(GB.set(g, 2026, 12, 0) === false && !GB.on(g, 2026, 12) && GB.bal(g) === 7000, 'a zero amount takes the tick off');
ok(GB.set(g, 2026, 11, -50) === false && GB.bal(g) === 6000 && GB.set(g, 2026, 10, 'x') === false && GB.bal(g) === 5000 && GB.set(g, 2026, 9, NaN) === false && GB.bal(g) === 4000, 'a negative or junk amount also takes it off (never adds a negative)');
ok(GB.set(g, 2026, 8, 1250.456) === true && GB.tick(g, 2026, 8) === 1250.46, 'amounts are kept to the halala');
ok(GB.set(g, 2026, 8, 1000) && GB.bal(g) === 4000, 'a ticked month can be given another amount');

// ---- years and months ----
const y = { p: 1200, mo: 100 };
GB.set(y, 2026, 12, 100); GB.set(y, 2027, 1, 100); GB.set(y, 2027, 12, 100);
ok(GB.bal(y) === 300 && GB.on(y, 2027, 1) && !GB.on(y, 2028, 1) && GB.key(2027, 1) === '2027-1' && GB.key(2026, 12) === '2026-12', 'ticks are per year and per pay period (block 12 of 2026 is not block 12 of 2027)');
ok(Object.keys(y.k).sort().join() === '2026-12,2027-1,2027-12', 'stored as { "YYYY-B": amount }');

// ---- opening money ----
const o = { p: 2000, o: 500, mo: 300 };
ok(GB.bal(o) === 500 && GB.left(o) === 1500 && GB.months(o) === 5, 'opening money counts: 500 in, 1500 left, 5 months at 300');
GB.set(o, 2026, 1, 300); GB.set(o, 2026, 2, 300);
ok(GB.bal(o) === 1100 && GB.months(o) === 3, 'ticks come on top of the opening money (1100, 3 months left)');
ok(GB.bal({ o: -100 }) === 0 && GB.bal({ o: 'abc' }) === 0 && GB.bal({ o: 250.5 }) === 250.5, 'a negative or junk opening amount is ignored');

// ---- the months it still needs ----
ok(GB.months({ p: 1000, mo: 300 }) === 4 && GB.months({ p: 900, mo: 300 }) === 3 && GB.months({ p: 901, mo: 300 }) === 4 && GB.months({ p: 0.3, mo: 0.1 }) === 3, 'rounded up to whole months (floating point does not add one: 0.3 / 0.1)');
ok(GB.months({ p: 1000 }) === 0 && GB.months({ p: 1000, mo: 0 }) === 0 && GB.months({ mo: 100 }) === 0 && GB.months({ p: 100, mo: 100, o: 100 }) === 0, 'no monthly amount, no price, or already full: 0');
ok(GB.monthsText(1) === 'شهر' && GB.monthsText(2) === 'شهرين' && GB.monthsText(3) === '3 أشهر' && GB.monthsText(10) === '10 أشهر' && GB.monthsText(11) === '11 شهراً' && GB.monthsText(24) === '24 شهراً' && GB.monthsText(0) === '0 شهراً', 'months are said the Arabic way: شهر، شهرين، 3 أشهر … 11 شهراً');

// ---- ready ----
ok(!GB.ready({ p: 0, o: 100 }) && !GB.ready({ o: 100 }) && GB.ready({ p: 100, o: 100 }) && !GB.ready({ p: 100, o: 99.99 }), 'ready means the box holds the price (a goal with no price is never ready)');

// ---- the total in the boxes ----
const list = [{ p: 100, o: 40 }, { p: 100, o: 60, done: 1 }, { p: 50, mo: 10, k: { '2026-3': 10, '2026-4': 10 } }, null];
ok(GB.sum(list) === 60, 'the total counts the boxes that are still open (a bought goal is not in a box any more)');

// ---- damaged data (an old backup, a hand-edited file) never breaks the maths ----
const dmg = { p: 100, k: { '2026-1': 10, 'abc': 99, '2026-13': 99, '2026-0': 99, '20260-1': 99, '2026-2': '25', '2026-3': -5, '2026-4': 'x', '2026-5': null, '2026-06': 99 } };
ok(GB.bal(dmg) === 35 && Object.keys(GB.ticks(dmg)).sort().join() === '2026-1,2026-2', 'bad keys and bad amounts are left out; numeric text counts (35)');
ok(GB.bal({ k: [5, 6] }) === 0 && GB.bal({ k: 'x' }) === 0 && GB.bal({ k: null }) === 0 && GB.bal({ k: 7 }) === 0, 'k that is not an object is an empty box');
const fix = { p: 10, k: { 'zzz': 5, '2026-1': 4 } }; GB.set(fix, 2026, 2, 6);
ok(JSON.stringify(fix.k) === '{"2026-1":4,"2026-2":6}', 'a change keeps only the good ticks');
const rt = JSON.parse(JSON.stringify(g)); ok(GB.bal(rt) === GB.bal(g) && GB.mo(rt) === 1000, 'it survives a save and load (JSON)');
ok(Math.abs(GB.bal({ p: 1, o: .1, k: { '2026-1': .2 } }) - .3) < 1e-9 && GB.bal({ p: 1, o: .1, k: { '2026-1': .2 } }) === 0.3, 'no floating point crumbs: 0.1 + 0.2 is 0.3');

console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' goals checks pass'); process.exit(bad ? 1 : 0);
