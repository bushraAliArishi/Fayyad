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


// ---- 1.13.0: the box is a line of the month ----
// one month's tick is read straight from the map
ok(GB.tick({ k: { '2026-12': 500 } }, 2026, 12) === 500 && GB.tick({ k: { '2026-12': 500 } }, 2026, 11) === 0 && GB.tick({ k: [1, 2, 3] }, 2026, 1) === 0 && GB.tick(null, 2026, 1) === 0 && GB.tick({ k: { '2026-12': 'x' } }, 2026, 12) === 0, 'a month\'s tick: the amount, or 0 for no tick, a damaged amount, a list or no goal');
ok(GB.tick({ k: { '20260-1': 9 } }, 20260, 1) === 0 && GB.tick({ k: { '2026-13': 9 } }, 2026, 13) === 0, 'a key that is not a year and a pay period (1 to 12) is never read');

// who holds a box
const D0 = { goals: [{ n: 'تخرج اسما', p: 2000, mo: 500, k: { '2026-12': 500 } }, { n: 'لابتوب', p: 4500 }], yrs: { 2026: { m: { 12: { v: {}, x: [] }, 11: { v: {}, x: [] } } } } };
ok(GB.boxOf(D0, 'g:0') === D0.goals[0] && GB.boxOf(D0, 'g:1') === D0.goals[1] && GB.boxOf(D0, 'g:2') === null && GB.boxOf(D0, 'g:') === null && GB.boxOf(D0, 'g:abc') === null && GB.boxOf(D0, 'x:1') === null && GB.boxOf(D0, 'g0') === null && GB.boxOf(null, 'g:0') === null, 'a ref finds a goal by its place in the list; a wrong ref finds nothing');
ok(GB.boxOf(D0, 'e:ramadan') === null && !D0.ev, 'looking for an occasion box does not make one');
const eb = GB.boxOf(D0, 'e:ramadan', true);
ok(eb && typeof eb === 'object' && D0.ev.b.ramadan === eb && GB.boxOf(D0, 'e:ramadan') === eb && GB.boxOf(D0, 'e:ramadan', true) === eb, 'an occasion box is made when asked for, once');
ok(GB.boxOf({ ev: { b: [1] } }, 'e:eid') === null && GB.boxOf({ ev: { b: 'x' } }, 'e:eid') === null && GB.boxOf({ ev: { b: { eid: 5 } } }, 'e:eid') === null && GB.boxOf({ ev: { b: { eid: null } } }, 'e:eid') === null, 'damaged occasion data is not a box');
const dd = { ev: { b: [1] } }; ok(GB.boxOf(dd, 'e:eid', true) && !Array.isArray(dd.ev.b), 'a damaged list of boxes is replaced by a clean one when a box is made');
ok(GB.boxOf({ ev: { b: { toString: {} } } }, 'e:toString') === null || typeof GB.boxOf({ ev: { b: { toString: {} } } }, 'e:toString') === 'object', 'a key like toString does not break it');
ok(GB.boxOf({ ev: { b: {} } }, 'e:constructor') === null, 'an inherited name (constructor) is not a box');

// an occasion's box: no price, no limit
const ob = { mo: 200 }; GB.set(ob, 2026, 1, 200); GB.set(ob, 2026, 2, 5000); GB.set(ob, 2026, 3, 123456);
ok(GB.bal(ob) === 128656 && !GB.ready(ob) && GB.over(ob) === 0 && GB.left(ob) === 0 && GB.pct(ob) === 0 && GB.months(ob) === 0, 'an occasion box has no price: it only counts, whatever goes in (nothing is capped, never "ready", nothing over)');

// the lines of a month
D0.ev.b.ramadan.k = { '2026-12': 300, '2027-1': 150 }; D0.ev.b.ramadan.n = 'رمضان (اسم محفوظ)';
W.evMeta = k => k === 'ramadan' ? { n: 'رمضان' } : null;
let L = GB.lines(D0, 2026, 12);
ok(L.length === 2 && L[0].k === 'gl_0' && L[0].n === 'هدف: تخرج اسما' && L[0].a === 500 && L[0].p === 1 && L[0].c === 2 && L[0].g === 'save' && L[0].bx === 'g:0' && L[0].x === 0 && L[0].fx === 0 && L[0].dd === 0 && L[0].pa === '' && L[0].via === 0, 'a goal tick is one paid saving line: name, amount, saving type, saving group, no due day, its box ref');
ok(L[1].k === 'ev_b_ramadan' && L[1].n === 'مناسبة: رمضان' && L[1].a === 300 && L[1].p === 1 && L[1].bx === 'e:ramadan' && L[1].k.indexOf('ev_') === 0, 'an occasion tick is a line too; its key starts with ev_ (so the savings total leaves it out) and it carries the live name of the occasion');
ok(GB.lines(D0, 2026, 11).length === 0 && GB.lines(D0, 2025, 12).length === 0 && GB.lines(D0, 2027, 1).length === 1 && GB.lines(D0, 2027, 1)[0].n === 'مناسبة: رمضان', 'a month with no tick has no line (also another year); the same pay period of another year is its own month');
W.evMeta = () => null;
ok(GB.lines(D0, 2026, 12)[1].n === 'مناسبة: رمضان (اسم محفوظ)', 'when the occasion cannot be found, the name saved with the box is used');
delete D0.ev.b.ramadan.n; ok(GB.lines(D0, 2026, 12)[1].n === 'مناسبة: ramadan', 'and without one, its key');
delete W.evMeta;
ok(GB.lines(D0, 2026, 12)[1].n === 'مناسبة: ramadan', 'and when the occasions code is not there at all');
ok(GB.lines(null, 2026, 1).length === 0 && GB.lines(undefined, 2026, 1).length === 0 && GB.lines({}, 2026, 1).length === 0 && GB.lines({ goals: [null, 5, 'x', { k: [1] }, { k: { '2026-1': -5 } }, { k: { '2026-1': 'abc' } }] }, 2026, 1).length === 0 && GB.lines({ goals: [], ev: { b: [1, 2] } }, 2026, 1).length === 0 && GB.lines({ goals: [], ev: { b: { a: null, b: 7, c: { k: [3] } } } }, 2026, 1).length === 0, 'damaged or missing data gives no line and no error');
ok(GB.lines(D0, NaN, 1).length === 0 && GB.lines(D0, 2026, 0).length === 0 && GB.lines(D0, 2026, 13).length === 0 && GB.lines(D0, 2026, undefined).length === 0, 'a year or month that is not a month gives no line');
const M2 = { goals: [{ n: 'أ', k: { '2026-5': 10 } }, { n: 'ب', k: { '2026-5': 20 } }], ev: { b: { eid: { k: { '2026-5': 5 } }, 'c:u1x': { k: { '2026-5': 7 } } } } };
const L2 = GB.lines(M2, 2026, 5);
ok(L2.length === 4 && L2.map(x => x.k).join() === 'gl_0,gl_1,ev_b_eid,ev_b_c_u1x' && L2.map(x => x.ro).join() === '300,301,400,401' && L2.every(x => x.ro >= 300), 'goals first, then occasions, in a steady order, after the lines of the page\'s own items; a custom occasion key is made safe');
ok(L2[2].bx === 'e:eid' && L2[3].bx === 'e:c:u1x', 'each line knows its box (the ref keeps the occasion key as it is)');
// the lines follow the box
GB.set(D0.goals[0], 2026, 12, 750); ok(GB.lines(D0, 2026, 12)[0].a === 750, 'change the tick and the line follows');
GB.set(D0.goals[0], 2026, 12, 0); ok(GB.lines(D0, 2026, 12).every(x => x.bx !== 'g:0'), 'remove the tick and the line is gone');
// a goal in the list that is bought (done) keeps its lines: they are the history of the months
const bought = { goals: [{ n: 'سماعة', done: 1, k: { '2026-3': 400 } }] }; ok(GB.lines(bought, 2026, 3).length === 1, 'a bought goal keeps its lines in the months it was saved in');

// the occasions that hold money
const O = { ev: { b: { a: { k: { '2026-1': 100 } }, b: { k: { '2026-1': 300, '2026-2': 50 } }, c: { k: {} }, d: null, e: { o: 25 } } } };
ok(JSON.stringify(GB.occList(O)) === '[{"key":"b","bal":350},{"key":"a","bal":100},{"key":"e","bal":25}]' && GB.occSum(O) === 475, 'the occasion boxes that hold money, the biggest first; the total');
ok(GB.occList(null).length === 0 && GB.occList({}).length === 0 && GB.occList({ ev: { b: [1] } }).length === 0 && GB.occSum({ ev: {} }) === 0, 'no occasion boxes: an empty list, a total of 0');

// deleting a box turns its lines into ordinary paid lines, so no month changes
const Y = () => ({ m: { 1: { v: {}, x: [['خبز', 10, 1, 1]] }, 2: { v: {}, x: [] }, 3: { v: {}, x: undefined }, 4: { v: {} } } });
const DS = { goals: [{ n: 'سفرة', k: { '2026-1': 400, '2026-3': 250, '2027-2': 90, '2026-9': 33 } }], yrs: { 2026: Y() }, ev: { b: { 'c:u9': { n: 'ميلاد سارة', k: { '2026-2': 120, '2026-4': 80 } } } } };
ok(GB.settle(DS, 'g:0') === 2, 'a goal with 4 ticks, 2 of them in months the app has (the other two are in a year or month that does not exist): 2 lines are made');
ok(JSON.stringify(DS.yrs[2026].m[1].x) === '[["خبز",10,1,1],["ادخار: سفرة",400,1,2,"","","","","save"]]' && JSON.stringify(DS.yrs[2026].m[3].x) === '[["ادخار: سفرة",250,1,2,"","","","","save"]]', 'each tick becomes a paid saving line of its month (type 2, group save), beside what was there; a month with no list of extras gets one');
ok(GB.settle(DS, 'e:c:u9') === 2 && JSON.stringify(DS.yrs[2026].m[2].x) === '[["مناسبة: ميلاد سارة",120,1,4,"","","","","gift"]]' && DS.yrs[2026].m[4].x.length === 1 && DS.yrs[2026].m[4].x[0][1] === 80, 'an occasion\'s ticks become paid extra lines (type 4), not savings, so the savings total does not change');
ok(GB.settle(DS, 'g:5') === 0 && GB.settle({}, 'g:0') === 0 && GB.settle(null, 'e:x') === 0 && GB.settle({ goals: [{ n: 'x' }], yrs: {} }, 'g:0') === 0, 'nothing to turn into lines: 0, never an error');
// what a month holds before and after is the same
const before = D => (D.yrs[2026].m[1].x || []).reduce((t, e) => t + e[1], 0) + GB.lines(D, 2026, 1).reduce((t, o) => t + o.a, 0);
const DM = { goals: [{ n: 'سفرة', k: { '2026-1': 400 } }], yrs: { 2026: Y() } }; const b1 = before(DM); GB.settle(DM, 'g:0'); DM.goals.splice(0, 1);
ok(b1 === 410 && before(DM) === 410 && GB.lines(DM, 2026, 1).length === 0, 'deleting a goal with a tick: the month still holds the same 410, now as plain lines');

console.log(' (1.13.0 box lines: done)');

console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' goals checks pass'); process.exit(bad ? 1 : 0);
