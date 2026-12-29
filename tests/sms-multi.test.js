// Unit tests for the 1.16.1 parts of assets/www/sms.js that are pure functions (no DOM, no page data):
//  - one person written two ways («عبد الاله» in her loans, «عبدالاله عريشي» in the bank's message)
//  - which unpaid rows add up to the amount of ONE bank message (an installment company charged several payments at once)
//  - the paid entries of a month that a message could be the same as
// The review sheet itself (the choices, the ticking, the totals, what is written into her months) is tested in uitests/sms-multi.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

// ---- one person, two ways of writing the name ----
eq(S.smsWho('عبد الاله'), 'عبدالاله', 'name key: the spaces inside a name are gone');
eq(S.smsWho('عبدالإله  عريشي'), 'عبدالاله' + 'عريشي', 'name key: hamza and spaces are one spelling');
eq(S.smsWho(null) + '|' + S.smsWho(undefined), '|', 'name key: no text, no key');
eq(S.smsSameWho('عبد الاله', 'عبدالاله'), true, 'same person: only the space differs');
eq(S.smsSameWho('عبد الاله', 'عبدالاله عريشي'), true, 'same person: the loan is called by the first name, the bank prints the full name');
eq(S.smsSameWho('عبدالاله عريشي', 'عبد الاله'), true, 'same person: it works in both directions');
eq(S.smsSameWho('عبد الإله', 'عبدالاله عريشي'), true, 'same person: hamza is one spelling');
eq(S.smsSameWho('عبدالعزيز عريشي', 'عبد العزيز عريشي'), true, 'same person: a full name that only differs by a space');
eq(S.smsSameWho('علي', 'علي محمد عريشي'), true, 'same person: a first name stands for the full name');
eq(S.smsSameWho('علي محمد', 'علي محمد عريشي'), true, 'same person: two first names stand for the full name');
eq(S.smsSameWho('Ahmed', 'ahmed al harbi'), true, 'same person: English names ignore letter case');
eq(S.smsSameWho('عبدالله', 'عبدالاله'), false, 'two different names are two people (عبدالله / عبدالاله)');
eq(S.smsSameWho('علي', 'عليان محمد'), false, 'a first name is a whole word, not the start of a longer word');
eq(S.smsSameWho('محمد', 'علي محمد عريشي'), false, 'only the beginning of a full name can stand for it');
eq(S.smsSameWho('بابا', 'علي محمد عريشي'), false, 'a family word is not a name in the message');
eq(S.smsSameWho('', 'علي') + '|' + S.smsSameWho(null, 'علي') + '|' + S.smsSameWho('علي', undefined) + '|' + S.smsSameWho('', ''), 'false|false|false|false', 'same person: no name matches nothing, not even another empty name');

// ---- which loan an outgoing transfer pays back (names written differently) ----
const msg = (o) => Object.assign({ src: 'AlRajhiBank', ts: 1, kind: 'out', sub: 'transfer', cur: 'SAR', amt: 500, mer: 'عبدالاله عريشي', raw: 'حوالة داخلية صادرة بـSR 500', h: 'h' }, o || {});
eq((S.smsDebtorFor(msg(), [{ who: 'عبد الاله', left: 1000 }], []) || {}).who, 'عبد الاله', 'repayment: «عبد الاله» is the person the bank prints as «عبدالاله عريشي»');
eq((S.smsDebtorFor(msg(), [{ who: 'عبدالله', left: 1000 }], []) || {}).who, undefined, 'repayment: «عبدالله» is somebody else');
eq((S.smsDebtorFor(msg(), [{ who: 'عبدالاله', left: 5 }, { who: 'عبد الاله عريشي', left: 9 }], []) || {}).who, 'عبد الاله عريشي', 'repayment: the loan that carries the whole printed name wins over a loan called by the first name');
eq((S.smsDebtorFor(msg({ mer: 'علي محمد عريشي' }), [{ who: 'علي', left: 50 }, { who: 'علي محمد', left: 60 }], []) || {}).who, 'علي محمد', 'repayment: the longer matching name wins');
eq((S.smsDebtorFor(msg({ mer: 'علي محمد عريشي' }), [{ who: 'علي محمد', left: 60 }, { who: 'علي', left: 50 }], []) || {}).who, 'علي محمد', 'repayment: the longer matching name wins whatever the order of the loans');
eq((S.smsDebtorFor(msg({ mer: 'محمد عريشي', raw: 'حوالة إلى محمد عريشي' }), [{ who: 'عبد الاله', left: 100 }], [{ k: 'in', a: 'loan', w: 'عريشي', who: 'عبدالاله' }]) || {}).who, 'عبد الاله',
   'repayment: a loan found through a link of the name «عبدالاله» is the loan «عبد الاله» (spaces do not matter there either)');

// ---- the rows that add up to the amount of one message ----
const rows = (a) => a.map((x) => ({ a: x }));
eq(S.smsPickSum(rows([150, 150, 150, 80, 80]), 450), [0, 1, 2], 'pick: three instalments of 150 make 450, the earliest ones');
eq(S.smsPickSum(rows([150, 150, 150, 80, 80]), 230), [0, 3], 'pick: 150 + 80 = 230, the earliest pair');
eq(S.smsPickSum(rows([150, 150, 150, 80, 80]), 160), [3, 4], 'pick: 80 + 80 = 160');
eq(S.smsPickSum(rows([150, 150, 150, 80, 80]), 150), [0], 'pick: one row alone is the shortest answer');
eq(S.smsPickSum(rows([450, 150, 150, 150]), 450, 2), [1, 2, 3], 'pick: with at least two rows wanted, one row of 450 is not enough');
eq(S.smsPickSum(rows([150, 150, 150, 80, 80]), 100), null, 'pick: no combination, no answer');
eq(S.smsPickSum(rows([0.1, 0.2]), 0.3), [0, 1], 'pick: halalas add up exactly (0.1 + 0.2 = 0.3)');
eq(S.smsPickSum(rows([33.33, 33.33, 33.34]), 100), [0, 1, 2], 'pick: 33.33 + 33.33 + 33.34 = 100');
eq(S.smsPickSum(rows([150, 150]), 0) + '|' + S.smsPickSum(rows([150, 150]), -5) + '|' + S.smsPickSum(rows([150, 150]), NaN) + '|' + S.smsPickSum(rows([150, 150]), 'x') + '|' + S.smsPickSum(rows([150, 150]), null), 'null|null|null|null|null', 'pick: a target that is not a positive number has no answer');
eq(S.smsPickSum(null, 100) + '|' + S.smsPickSum([], 100) + '|' + S.smsPickSum('abc', 100), 'null|null|null', 'pick: no rows, no answer');
eq(S.smsPickSum([{ a: 'x' }, { a: null }, { a: -50 }, null, { a: 100 }, { a: 100 }, {}], 200), [4, 5], 'pick: rows with junk or negative amounts are skipped, the others keep their place');
eq(S.smsPickSum(rows([100, 100, 100]), 300, 4), null, 'pick: wanting more rows than exist has no answer');
{
  const many = Array.from({ length: 60 }, (_, i) => ({ a: 7.77 + (i % 3) * 0.01 }));
  const t0 = Date.now(), r = S.smsPickSum(many, 62.33), dt = Date.now() - t0;   // 8 rows of at most 7.79 are 62.32: the search is long and finds nothing
  eq(r, null, 'pick: an impossible target over many rows gives up with no answer');
  eq(dt < 1500, true, 'pick: and it does so quickly (' + dt + ' ms)');
}
{
  const r = S.smsPickSum(Array.from({ length: 60 }, () => ({ a: 10 })), 20);
  eq(r, [0, 1], 'pick: with many equal rows the earliest are taken');
  const big = Array.from({ length: 45 }, (_, i) => ({ a: i === 44 ? 12.5 : 100 }));
  eq(S.smsPickSum(big, 12.5), null, 'pick: only the first 30 rows are searched (a row beyond that is not used)');
}
eq(S.smsPickSum(rows([100, 100, 100, 200]), 300, 2), [0, 3], 'pick: the fewest rows come first (100 + 200 before 100 + 100 + 100)');
eq(S.smsPickSum(rows([0.65, 0.5]), 1.15, 2), [0, 1], 'pick: a target like 1.15 (114.99999999999999 as a float) is rounded to the halala before it is compared');
eq(S.smsPickSum(rows(Array(9).fill(10)), 90, 2), null, 'pick: at most 8 rows are used (nine rows of 10 are no answer for 90)');
eq(S.smsPickSum([{ a: 0 }, { a: 100 }], 100, 2), null, 'pick: a row of 0 is not a row (it cannot be the second one)');
eq(S.smsPickSum([{ a: NaN }, { a: 100 }, { a: 'x' }], 100, 2), null, 'pick: a row that is not a number is not a row');
{
  /* 24 rows of 1 and 6 rows of 1000: 6000 is the last six rows, but the search meets millions of combinations first and gives up (she ticks by hand then) */
  const rs = Array.from({ length: 24 }, () => ({ a: 1 })).concat(Array.from({ length: 6 }, () => ({ a: 1000 })));
  eq(S.smsPickSum(rs, 6000, 2), null, 'pick: the search stops after a fixed number of steps (it never finishes the 24 small rows)');
  eq(S.smsPickSum(rs.slice(21), 6000, 2), [3, 4, 5, 6, 7, 8], 'pick: the same answer with fewer rows to go through is found');
}

// ---- is the total right? ----
eq(S.smsMultiCheck(0, 450), { k: 'none', diff: 450 }, 'total: nothing ticked');
eq(S.smsMultiCheck(450, 450), { k: 'ok', diff: 0 }, 'total: equal');
eq(S.smsMultiCheck(449.996, 450), { k: 'ok', diff: 0 }, 'total: halalas are rounded before they are compared');
eq(S.smsMultiCheck(300, 450), { k: 'less', diff: 150 }, 'total: less than the message');
eq(S.smsMultiCheck(450.01, 450), { k: 'more', diff: 0.01 }, 'total: one halala more is more');
eq(S.smsMultiCheck(449.99, 450), { k: 'less', diff: 0.01 }, 'total: one halala less is less');
eq(S.smsMultiCheck(500.5, 450), { k: 'more', diff: 50.5 }, 'total: more than the message');
eq(S.smsMultiCheck(100, 0).k + '|' + S.smsMultiCheck(100, NaN).k + '|' + S.smsMultiCheck(NaN, 100).k + '|' + S.smsMultiCheck('x', 100).k, 'bad|bad|none|none', 'total: a message amount that is not a positive number is never right');

// ---- words that agree with a number ----
eq([1, 2, 3, 10, 11, 20, 100].map(S.smsInstWord), ['قسط', 'قسطين', 'أقساط', 'أقساط', 'قسط', 'قسط', 'قسط'], 'words: قسط / قسطين / أقساط');
eq([1, 2, 3, 10, 11].map(S.smsRowWord), ['بند', 'بندين', 'بنود', 'بنود', 'بند'], 'words: بند / بندين / بنود');

// ---- the paid entries of a month that a message could be the same as ----
const month = {
  x: [['سداد دين: عبد الاله', 500, 1, 0, '', '', '', '', 'debt', 0], ['تابي: سماعة', 500, 0, 0, '', '', 'p1', '1/4', 'inst', 0], ['قهوة', 500, 1, 1, '', '', '', '', 'food', 0], ['شي ثاني', 75, 1, 1, '', '', '', '', 'other', 0], ['تمارا: جوال', 500, 1, 0, '', '', 'p2', '2/3', 'inst', 0]],
  v: { 2: [500, 1], 3: [500, 0], 7: [-500, 1], 9: [42, 1] }
};
const items = [{ id: 2, n: 'اشتراك Netflix' }, { id: 3, n: 'بند غير مدفوع' }, { id: 7, n: 'استرداد' }, { id: 9, n: 'بند ثاني' }, { id: 11, n: 'بدون خانة' }];
const pm = S.smsPaidMatches(month, items, 500);
eq(pm.map((x) => x.k + ':' + x.ref + ':' + x.n), ['x:0:سداد دين: عبد الاله', 'x:2:قهوة', 'x:4:تمارا: جوال', 'i:2:اشتراك Netflix', 'i:7:استرداد'], 'paid: lines first, then items; unpaid ones and other amounts are left out');
eq(pm.map((x) => !!x.debt), [true, false, false, false, false], 'paid: only a «سداد دين: …» line of the debts group is a debt repayment');
eq(pm.map((x) => x.a), [500, 500, 500, 500, -500], 'paid: the amount as it is stored');
eq(S.smsPaidMatches(month, items, 500.004).length, 5, 'paid: halalas are compared with a tolerance of one halala');
eq(S.smsPaidMatches(month, items, 499).length + '|' + S.smsPaidMatches(month, items, 499.5).length + '|' + S.smsPaidMatches(month, items, 500.5).length, '0|0|0', 'paid: another amount (a riyal, half a riyal) is nothing');
eq(S.smsPaidMatches(null, items, 500).length + '|' + S.smsPaidMatches(month, null, 500).length + '|' + S.smsPaidMatches(month, items, 0).length + '|' + S.smsPaidMatches(month, items, NaN).length, '0|3|0|0', 'paid: no month, no items, no amount: no crash');
eq(S.smsPaidMatches({ x: [null, 5, ['', 500, 1]], v: null }, items, 500).map((x) => x.k + x.ref), ['x2'], 'paid: broken rows are skipped');
eq(S.smsPaidMatches({ x: [['صفر', 0, 1, 0, '', '', '', '', 'other', 0]], v: { 5: [0, 1] } }, [{ id: 5, n: 'بند صفر' }], 0).length, 0, 'paid: an amount of 0 matches nothing, not even a paid entry of 0');
eq(S.smsPaidMatches({ x: [['اسم ثاني', 500, 1, 0, '', '', '', '', 'debt', 0], ['سداد دين: فلان', 500, 1, 0, '', '', '', '', 'other', 0]], v: {} }, [], 500).map((x) => !!x.debt), [false, false],
   'paid: a repayment is a line of the debts group AND named «سداد دين: …»; one without the other is an ordinary line');

// ---- which rows are ticked for her ----
const pk = (amt, o) => Object.assign({ kind: 'out', cur: 'SAR', amt: amt }, o || {});
const rw = [{ key: 'p:1', t: 'p', a: 187.5 }, { key: 'p:2', t: 'p', a: 187.5 }, { key: 'p:3', t: 'p', a: 93.75 }, { key: 'p:4', t: 'p', a: 93.75 }, { key: 'i:5', t: 'i', a: 100 }];
const keysOf = (r) => (r || []).map((x) => x.key);
eq(keysOf(S.smsMultiPick(pk(375), [], rw)), ['p:1', 'p:2'], 'ticked: the earliest two instalments that add up to the amount');
eq(S.smsMultiPick(pk(187.5), [{ a: 187.5 }], rw), null, 'ticked: a near instalment with exactly the amount is the answer, not two halves of it');
eq(keysOf(S.smsMultiPick(pk(187.5), [{ a: 99 }], rw)), ['p:3', 'p:4'], 'ticked: a near instalment with another amount does not stop the search');
eq(S.smsMultiPick(pk(93.75), [], rw), null, 'ticked: one instalment alone (even one that has the amount) is not a several-choice');
eq(S.smsMultiPick(pk(193.75), [], rw), null, 'ticked: an item is never ticked for her (93.75 + the item of 100 would add up)');
eq(S.smsMultiPick(pk(375, { cur: 'USD' }), [], rw), null, 'ticked: nothing for a message that is not in riyals');
eq(S.smsMultiPick(pk(0), [], rw) + '|' + S.smsMultiPick(pk(NaN), [], rw) + '|' + S.smsMultiPick(pk(375), [], null) + '|' + S.smsMultiPick(pk(375), null, []), 'null|null|null|null', 'ticked: no amount, no rows: nothing');

// ---- what a repayment link does with a message ----
const lp = (env) => S.smsLinkPlan({ id: 'k', k: 'out', a: 'pay', who: 'عبد الاله' }, pk(500), Object.assign({ year: true, locked: false }, env));
eq(lp({ owe: 1000, dup: '' }).why + '|' + lp({ owe: 1000, dup: '' }).ok, '|true', 'repayment link: enough still owed and nothing equal in the month: it may act');
eq(lp({ owe: 1000, dup: 'سداد دين: عبد الاله' }).why, 'dup', 'repayment link: the same amount already paid in the month holds it (reason: dup)');
eq(lp({ owe: 0, dup: '' }).why, 'owe', 'repayment link: a loan that is too small holds it (reason: owe)');
eq(lp({ owe: 0, dup: 'سداد دين: عبد الاله' }).why, 'dup', 'repayment link: when both are true the reason is dup, because the loan is smaller by that very repayment');

// ---- a count with its noun ----
eq([1, 2, 3, 11].map((n) => S.smsCountOf(n, S.smsInstWord)).join('|') + '|' + [2, 5].map((n) => S.smsCountOf(n, S.smsRowWord)).join('|'), '1 قسط|قسطين|3 أقساط|11 قسط|بندين|5 بنود', 'count: «قسطين» alone for two, the number first for the rest');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
