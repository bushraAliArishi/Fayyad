// debts.js (loans move the remaining of a pay period): the numbers. The page itself is covered by uitests/debts.ui.test.js.
const vm = require('vm'), fs = require('fs'), path = require('path');
const W = {}; W.window = W; vm.createContext(W);
// "now" for these checks is pay period 11 of 2026 (covers December 2026); a period before it is over
const NOW = 2026 * 12 + 11 - 1;
W.fxLocked = (y, b) => y * 12 + b - 1 < NOW;
vm.runInContext(fs.readFileSync(path.join(__dirname, '../assets/www/debts.js'), 'utf8'), W, { filename: 'debts.js' });
const DB = W.DB;
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };

ok(DB && typeof DB.flow === 'function' && typeof W.debtsHtml === 'undefined' && typeof W.dsheet === 'undefined' && typeof W.dpsheet === 'undefined', 'only the numbers load without a page (no document): DB is there, the page functions are not');

// ---- which pay period a date belongs to (the same rule as the page: before the pay day it is still the previous period) ----
const B = (d, p) => { const b = DB.blockOf(d, p); return b ? b.y + '-' + b.m : null; };
ok(B('2026-12-11', 26) === '2026-11' && B('2026-12-25', 26) === '2026-11' && B('2026-12-26', 26) === '2026-12' && B('2026-11-30', 26) === '2026-11', 'pay day 26: the 11th and 25th of December are still period 11, the 26th starts period 12; 30 November is period 11');
ok(B('2027-01-05', 26) === '2026-12' && B('2026-01-05', 26) === '2025-12' && B('2026-01-26', 26) === '2026-1', 'the first days of January belong to the last period of the year before');
ok(B('2026-12-11', 1) === '2026-12' && B('2026-12-14', 15) === '2026-11' && B('2026-12-15', 15) === '2026-12', 'pay day 1 never moves a date back; pay day 15 starts a period on the 15th');
ok(B('2026-12-11') === '2026-11' && B('2026-12-11', 0) === '2026-11' && B('2026-12-11', 'x') === '2026-11' && B('2026-12-11', -3) === '2026-11', 'a missing or junk pay day means 26');
ok(B('', 26) === null && B(null, 26) === null && B(undefined, 26) === null && B('2026-13-01', 26) === null && B('2026-00-10', 26) === null && B('2026-12-00', 26) === null && B('12-2026', 26) === null && B('2026-12-1', 26) === null && B(20261211, 26) === null, 'a date that is not YYYY-MM-DD gives no period');

// ---- what a debt moves ----
const mama = { id: 'd1', dir: 'owe', who: 'ماما', what: '٥٠٠', why: 'معرض الكتاب', amt: 500, date: '2026-12-11', pays: [] };
const abd = { id: 'd2', dir: 'owe', who: 'عبد العزيز', what: 'سلفه', why: '', amt: 300, date: '2026-11-30', pays: [] };
const asma = { id: 'd3', dir: 'owed', who: 'اسماء', what: 'سلفتها', why: '', amt: 1100, date: '2026-09-23', pays: [] };
ok(JSON.stringify(DB.stamp(mama, 26)) === '{"k":"2026-11","a":500}', 'a loan she took: +500 in period 11');
ok(JSON.stringify(DB.stamp(asma, 26)) === '{"k":"2026-8","a":-1100}', 'a loan she gave: -1100 in period 8');
ok(DB.stamp({ dir: 'owe', amt: 0, date: '2026-12-11' }, 26) === null && DB.stamp({ dir: 'owe', amt: -5, date: '2026-12-11' }, 26) === null && DB.stamp({ dir: 'owe', amt: 'x', date: '2026-12-11' }, 26) === null && DB.stamp({ dir: 'owe', amt: 5, date: '' }, 26) === null && DB.stamp(null, 26) === null, 'no amount or no date: nothing to count');
ok(DB.stamp({ dir: 'owe', amt: 10.456, date: '2026-12-11' }, 26).a === 10.46 && DB.stamp({ dir: 'owe', amt: '120.5', date: '2026-12-11' }, 26).a === 120.5, 'amounts are kept to the halala, text numbers are read');
ok(DB.sign({ dir: 'owed' }) === -1 && DB.sign({ dir: 'owe' }) === 1 && DB.sign({}) === 1 && DB.sign(null) === 1, 'a loan she gave is money out; anything else is money in');

// ---- counting a debt ----
const m1 = Object.assign({}, mama), a1 = Object.assign({}, asma), x1 = { dir: 'owe', amt: 5, date: 'nope' };
ok(DB.count(m1, 26) === 'on' && DB.counted(m1) && m1.cn.k === '2026-11' && m1.cn.a === 500, 'a loan in the open period is counted');
ok(DB.count(a1, 26) === 'closed' && !DB.counted(a1) && a1.cn === undefined, 'a loan in a period that is over is NOT counted, and nothing is written');
ok(DB.count(x1, 26) === 'date' && x1.cn === undefined, 'a loan with no usable date is not counted');
ok(DB.count({ dir: 'owe', amt: 40, date: '2027-03-30' }, 26) === 'on', 'a loan in a future period is counted (it is not over)');
DB.uncount(m1); ok(m1.cn === undefined && !DB.counted(m1), 'uncount takes the counting off');
ok(DB.counted({ cn: { k: '2026-11', a: 0 } }) === null && DB.counted({ cn: { k: 'x', a: 5 } }) === null && DB.counted({ cn: { k: '2026-13', a: 5 } }) === null && DB.counted({ cn: { k: '2026-0', a: 5 } }) === null && DB.counted({ cn: 'x' }) === null && DB.counted({ cn: { k: '2026-11', a: 'q' } }) === null && DB.counted(null) === null && DB.counted({}) === null, 'a counting that is zero, has a bad key or is not an object does not count');

// ---- the flow of a pay period ----
const D1 = { debts: [
  { dir: 'owe', amt: 500, cn: { k: '2026-11', a: 500 }, pays: [] },
  { dir: 'owe', amt: 300, cn: { k: '2026-11', a: 300 }, pays: [] },
  { dir: 'owed', amt: 200, cn: { k: '2026-11', a: -200 }, pays: [{ d: '2026-12-02', a: 50, cn: { k: '2026-11', a: 50 } }, { d: '2026-12-03', a: 20 }] },
  { dir: 'owe', amt: 90, cn: { k: '2026-12', a: 90 }, pays: [] },
  { dir: 'owe', amt: 70, pays: [] }, null, 'x', { pays: 'x' }, { cn: { k: '2026-11', a: 'q' } }
] };
ok(DB.flow(D1, 2026, 11) === 650, 'period 11: +500 +300 -200 +50 (a payment she received) = 650; a payment with no counting adds nothing');
ok(DB.flow(D1, 2026, 12) === 90 && DB.flow(D1, 2026, 10) === 0 && DB.flow(D1, 2027, 11) === 0, 'another period only sees its own');
ok(DB.flow({}, 2026, 11) === 0 && DB.flow(null, 2026, 11) === 0 && DB.flow({ debts: 'x' }, 2026, 11) === 0 && DB.flow({ debts: [] }, 2026, 11) === 0, 'no debts: zero, never an error');
ok(DB.flow({ debts: [{ cn: { k: '2026-11', a: 0.1 } }, { cn: { k: '2026-11', a: 0.2 } }] }, 2026, 11) === 0.3, 'sums stay clean to the halala (0.1 + 0.2 = 0.3)');
ok(DB.key(2026, 11) === '2026-11' && JSON.stringify(DB.parts('2027-1')) === '{"y":2027,"m":1}', 'keys are "YYYY-B"');

// ---- what the sheet does when she saves ----
const s1 = Object.assign({}, mama);
ok(DB.apply(s1, true, 26) === 'on' && s1.cn.a === 500, 'switch on: counted');
s1.amt = 650; ok(DB.apply(s1, true, 26) === 'on' && s1.cn.a === 650 && s1.cn.k === '2026-11', 'an open counted loan follows its amount');
s1.date = '2026-12-27'; ok(DB.apply(s1, true, 26) === 'on' && s1.cn.k === '2026-12', 'and its date (27 December starts period 12)');
s1.dir = 'owed'; ok(DB.apply(s1, true, 26) === 'on' && s1.cn.a === -650, 'and its direction');
ok(DB.apply(s1, false, 26) === 'off' && s1.cn === undefined, 'switch off: the counting goes away');
const s2 = Object.assign({}, mama, { date: '2026-09-23' });
ok(DB.apply(s2, true, 26) === 'closed' && s2.cn === undefined, 'a date in a period that is over: nothing is counted');
const s3 = Object.assign({}, mama, { cn: { k: '2026-8', a: 500 } });   // counted in a period that is over (it was open when she saved it)
ok(DB.frozen(s3) && DB.apply(Object.assign({}, s3, { amt: 999, date: '2026-12-11' }), true, 26) === 'frozen', 'a counting that sits in a period that is over is frozen: editing the loan does not touch it');
const s4 = Object.assign({}, s3, { amt: 999 }); DB.apply(s4, false, 26);
ok(s4.cn && s4.cn.a === 500 && s4.cn.k === '2026-8', 'even the switch cannot take a frozen counting off');
ok(!DB.frozen(mama) && !DB.frozen({ cn: { k: '2026-11', a: 5 } }) && DB.frozen({ cn: { k: '2026-10', a: 5 } }) && !DB.frozen(null), 'frozen only means: counted in a period before the current one');

// ---- the one-time step of 1.14.0 ----
const M1 = { pay: 26, debts: [Object.assign({}, mama), Object.assign({}, abd), Object.assign({}, asma), { id: 'd4', dir: 'owed', who: 'x', what: 'y', amt: 100, date: '2026-12-11', pays: [] },
  { id: 'd5', dir: 'owe', who: 'z', what: 'w', amt: 80, date: '', pays: [] }, { id: 'd6', dir: 'owe', who: 'q', what: 'r', amt: 0, date: '2026-12-11', pays: [] }, { id: 'd7', dir: 'owe', amt: 60, date: '2026-12-11', cn: { k: '2026-11', a: 60 }, pays: [] }, null] };
ok(DB.migrate(M1) === 2 && M1.dbv === 1, 'migrate counts the loans she took that are not over yet (ماما and عبد العزيز) and marks the step done');
ok(M1.debts[0].cn.a === 500 && M1.debts[1].cn.a === 300 && M1.debts[1].cn.k === '2026-11' && M1.debts[2].cn === undefined && M1.debts[3].cn === undefined && M1.debts[4].cn === undefined && M1.debts[5].cn === undefined && M1.debts[6].cn.a === 60, 'the loan she gave, the loan in a period that is over, the loans with no date or no amount are left alone; a counting that is already there is kept');
ok(DB.flow(M1, 2026, 11) === 860, 'period 11 now carries +500 +300 +60');
ok(DB.migrate(M1) === 0 && DB.flow(M1, 2026, 11) === 860, 'it runs once: a second call changes nothing');
M1.debts[0].cn = undefined; delete M1.debts[0].cn; DB.migrate(M1); ok(M1.debts[0].cn === undefined, 'a loan she switched off stays off (the step does not run again)');
ok(DB.migrate({}) === 0 && DB.migrate(null) === 0 && DB.migrate({ debts: 'x' }) === 0, 'no debts: nothing to do, never an error');
const M2 = { debts: [{ dir: 'owe', amt: 5, date: '2026-12-11', pays: [] }] }; DB.migrate(M2, 15);
ok(JSON.stringify(M2.debts[0].cn) === '{"k":"2026-11","a":5}', 'the step uses her pay day (15): the 11th of December is before it, so period 11');

// ---- deleting a debt that was counted ----
const Y = () => ({ m: { 8: { inc: [['علاوة', 100]], x: [['خبز', 10, 1, 1]] }, 9: { x: [] }, 11: { x: [] }, 12: { x: [] } } });
const DS = { yrs: { 2026: Y() } };
const gone1 = { who: 'اسماء', what: 'سلفتها', dir: 'owed', amt: 1100, cn: { k: '2026-8', a: -1100 }, pays: [{ a: 300, cn: { k: '2026-9', a: 300 } }, { a: 50 }] };
ok(DB.settle(DS, gone1) === 2, 'a loan she gave that was counted in a period that is over (and one payment she received in another): 2 plain entries are left behind');
ok(JSON.stringify(DS.yrs[2026].m[8].x) === '[["خبز",10,1,1],["سلفة: اسماء",1100,1,0,"سلفتها","","","","debt",0]]', 'the loan becomes a paid expense in that period (the remaining there stays the same)');
ok(JSON.stringify(DS.yrs[2026].m[9].inc) === '[["استلام سلفة: اسماء",300]]', 'the payment she received becomes an income line');
const gone2 = { who: 'ماما', what: '٥٠٠', dir: 'owe', amt: 500, cn: { k: '2026-8', a: 500 }, pays: [] };
ok(DB.settle(DS, gone2) === 1 && JSON.stringify(DS.yrs[2026].m[8].inc) === '[["علاوة",100],["سلفة: ماما",500]]', 'a loan she took that was counted in a period that is over becomes an income line there');
const gone3 = { who: 'م', what: 'ك', dir: 'owe', amt: 500, cn: { k: '2026-11', a: 500 }, pays: [{ a: 5, cn: { k: '2026-12', a: 5 } }] };
ok(DB.settle(DS, gone3) === 0 && DS.yrs[2026].m[11].x.length === 0 && !DS.yrs[2026].m[11].inc && !DS.yrs[2026].m[12].inc, 'counted in periods that are still open: nothing is left behind, the counting just goes with the debt');
ok(DB.settle(DS, { who: 'x', cn: { k: '2025-3', a: 5 } }) === 0 && DB.settle(DS, null) === 0 && DB.settle(null, gone3) === 0 && DB.settle({}, gone1) === 0 && DB.settle(DS, {}) === 0, 'a period the app does not have, or nothing to settle: 0, never an error');
// the remaining of a closed period before and after is the same
const rem = (Dd, y, b) => { const M = Dd.yrs[y].m[b]; return (M.inc || []).reduce((t, e) => t + e[1], 0) - (M.x || []).reduce((t, e) => t + (e[2] ? e[1] : 0), 0) + DB.flow(Dd, y, b); };
const DR = { yrs: { 2026: Y() }, debts: [{ who: 'اسماء', what: 's', dir: 'owed', amt: 1100, cn: { k: '2026-8', a: -1100 }, pays: [] }] };
const r0 = rem(DR, 2026, 8); const dd = DR.debts[0]; DB.settle(DR, dd); DR.debts.splice(0, 1);
ok(r0 === 100 - 10 - 1100 && rem(DR, 2026, 8) === r0, 'deleting a counted loan from a period that is over leaves that period\'s remaining exactly as it was');
ok(DB.left({ amt: 500, pays: [{ a: 120 }, { a: 30.5 }] }) === 349.5 && DB.left({ amt: 5 }) === 5 && DB.left(null) === 0, 'what is left of a debt');

// ---- 1.20.0: a loan that counts in the pay period AFTER the one of its date (money that arrives the day before the pay day is next period's money) ----
const BN = (d, p, nx) => { const b = DB.blockOf(d, p, nx); return b ? b.y + '-' + b.m : null; };
ok(BN('2026-12-24', 26, 1) === '2026-12' && BN('2026-12-24', 26, 0) === '2026-11' && BN('2026-12-24', 26) === '2026-11', 'next period: Dec 24 (period 11) counts in period 12; without nx nothing moves');
ok(BN('2026-12-30', 26, 1) === '2027-1' && BN('2026-11-27', 26, 1) === '2026-12' && BN('2026-12-11', 26, 2) === '2027-1', 'next period: it crosses the year, and two periods ahead works the same');
ok(BN('2026-12-24', 26, -1) === '2026-11' && BN('2026-12-24', 26, 'x') === '2026-11' && BN('2026-12-24', 26, null) === '2026-11', 'next period: a negative or junk shift means no shift');
const dadLoan = { id: 'd9', dir: 'owe', who: 'بابا', what: 'سلفة', why: '', amt: 200, date: '2026-12-24', nx: 1, pays: [] };
ok(JSON.stringify(DB.stamp(dadLoan, 26)) === '{"k":"2026-12","a":200}' && JSON.stringify(DB.stamp(Object.assign({}, dadLoan, { nx: undefined }), 26)) === '{"k":"2026-11","a":200}', 'next period: the snapshot of a loan sits in the next period; the same loan without nx sits in its own');
const dl = Object.assign({}, dadLoan);
ok(DB.apply(dl, true, 26) === 'on' && dl.cn.k === '2026-12' && DB.apply(dl, true, 26) === 'on' && dl.cn.k === '2026-12', 'next period: counting it (again, after an edit) keeps it in the next period');
ok(DB.flow({ debts: [dl] }, 2026, 12) === 200 && DB.flow({ debts: [dl] }, 2026, 11) === 0, 'next period: only period 12 gets the money');
const dlOver = Object.assign({}, dadLoan, { date: '2026-10-24' });
ok(DB.apply(dlOver, true, 26) === 'closed' && !dlOver.cn, 'next period: a loan whose next period is over is not counted (nothing changes)');
console.log(' (1.14.0 loans in the remaining: done)');
console.log(bad ? bad + ' FAILED of ' + n : 'all ' + n + ' debts checks pass'); process.exit(bad ? 1 : 0);
