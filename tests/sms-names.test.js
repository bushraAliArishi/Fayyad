// Unit tests for the 1.16.3 parts of assets/www/sms.js that are pure functions (no DOM, no page data): a bank message and the item that has the same name.
// Her STC bill is an item («STC», 700) that stays open while the two bank messages of the month (644 and 59.94) were added as two more paid lines, and the Claude subscription
// is ticked by hand (100) while the message of the bank («ANTHRO», 88.07) became one more line. The same thing was counted twice. These are the rules that stop it:
//  - the item of a month a message is about because the names are the same (a whole name, or a whole word of it; one item only)
//  - a paid item that takes one more message: added to what the messages made it (644 + 59.94), or set to what the bank says when she ticked it herself
//  - the paid items of a month a message can be put on
//  - the lines that were made from bank messages and have an open item with their name (the duplicates already in her months)
// The review sheet itself (options, hints, what is written into her months, the banner that tidies them) is tested in uitests/sms-names.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

const b = { y: 2026, m: 11 };   // the month of her bills below; its number for a retired item is 2026 * 12 + 11 - 1
const MON = 2026 * 12 + 11 - 1;
const items = [
  { id: '1', n: 'STC', c: 0, g: 'bills' },
  { id: '2', n: 'اشتراك كلاود', c: 1, g: 'subs' },
  { id: '3', n: 'قوقل', c: 1, g: 'subs' },
  { id: '4', n: 'فاتورة موبايلي', c: 0, g: 'bills' },
  { id: '5', n: 'بنزين', c: 0, g: 'car' },
  { id: 'ev_1', n: 'STC', c: 0, g: 'bills' },
  { id: '6', n: 'Netflix', c: 1, g: 'subs', rt: MON },
  { id: '7', n: 'Zain', c: 1, g: 'bills', rt: MON + 1 }
];
const mk = () => ({ v: { '1': [700, 0], '2': [100, 1], '3': [50, 1], '4': [120, 0], '5': [200, 0], '6': [45, 0], '7': [90, 0] }, x: [] });
const P = (mer, extra) => Object.assign({ h: 'h1', ts: 1e12, amt: 644, cur: 'SAR', kind: 'out', sub: 'bill', mer: mer, raw: '' }, extra || {});
const nm = (p, d, its, bb) => { const r = S.smsNameItem(p, d === undefined ? mk() : d, its === undefined ? items : its, bb === undefined ? b : bb); return r ? [r.id, r.paid, r.a] : null; };

// ---- the item with the name of the message ----
eq(nm(P('STC')), ['1', 0, 700], 'name: the merchant is the whole name of an item (STC)');
eq(nm(P('stc')), ['1', 0, 700], 'name: the letter case does not matter');
eq(nm(P('  S.T.C ')), null, 'name: letters with dots are not the same word');
eq(nm(P('Stc'), mk(), items.filter((i) => i.id !== 'ev_1')), ['1', 0, 700], 'name: the same without the event item');
eq(nm(P('قوقل')), ['3', 1, 50], 'name: an Arabic name; a paid item is found too (it says it is paid, and its amount)');
eq(nm(P('قُوقِل')), ['3', 1, 50], 'name: the marks on Arabic letters do not matter');
eq(nm(P('موبايلى')), ['4', 0, 120], 'name: the word of the merchant is a whole word of the name of the item (ya and alef maqsura are one letter)');
eq(nm(P('موبايل')), null, 'name: part of a word is not a word');
eq(nm(P('اشتراك')), ['2', 1, 100], 'name: one word of the name of the item is enough when only one item has it');
eq(nm(P('كلاود')), ['2', 1, 100], 'name: the last word of the name');
eq(nm(P('فاتورة')), ['4', 0, 120], 'name: a word that only one item has is enough');
eq(nm(P('فاتورة'), mk(), items.concat([{ id: '8', n: 'فاتورة الكهرباء', c: 0, g: 'bills' }])), null, 'name: a word that two items have is not enough (not one item)');
eq(nm(P('STC'), mk(), items.concat([{ id: '8', n: 'STC فاتورة', c: 0, g: 'bills' }])), ['1', 0, 700], 'name: the item whose whole name it is wins over an item that has it as a word');
eq(nm(P('STC'), mk(), items.concat([{ id: '8', n: 'stc', c: 0, g: 'bills' }])), null, 'name: two items with the same whole name are not one item');
eq(nm(P('مو'), mk(), items.concat([{ id: '8', n: 'مو ذهب', c: 0, g: 'other' }])), null, 'name: a word shorter than three letters is only a whole name, never a word of a name');
eq(nm(P('مو'), mk(), items.concat([{ id: '8', n: 'مو', c: 0, g: 'other' }])), ['8', 0, 0], 'name: but a whole name of any length is');
eq(nm(P('x'), mk(), [{ id: '8', n: 'x', c: 0, g: 'other' }]), null, 'name: one letter is never a name');
eq(nm(P('بنزين')), ['5', 0, 200], 'name: an unpaid item');
eq(nm(P('Netflix')), null, 'name: an item that was stopped in this month or before it is not an item of the month');
eq(nm(P('Zain')), ['7', 0, 90], 'name: an item that is stopped after this month still is');
eq(nm(P('Zain'), mk(), items, { y: 2026, m: 12 }), null, 'name: the month after it was stopped');
eq(nm(P('Netflix'), mk(), items, null), ['6', 0, 45], 'name: without the month nothing counts as stopped');
eq(S.smsNameItem(P('STC'), mk(), items.filter((i) => i.id === 'ev_1'), b), null, 'name: an item of an occasion (its number starts with ev_) is never matched');
eq(nm(P('STC'), { v: {}, x: [] }), ['1', 0, 0], 'name: an item with no cell in the month is open with nothing in it');
eq(nm(P('STC'), { x: [] }), ['1', 0, 0], 'name: a month with no cells at all');
eq(nm(P('STC'), null), null, 'name: no month is nothing, not an error');
eq(nm(P('STC'), mk(), null), null, 'name: no items is nothing, not an error');
eq(nm(P('STC'), mk(), [null, 5, { id: 'q' }, { id: 'z', n: 7 }]), null, 'name: items that are not items are skipped');
eq(nm(P('')), null, 'name: a message with no name and no biller has none');
eq(nm(P(undefined)), null, 'name: no name at all');
eq(nm(P('', { raw: 'سداد فاتورة STC للرقم 05' })), ['1', 0, 700], 'name: a bill with no name of a shop is read by its biller (STC)');
eq(nm(P('', { raw: 'سداد فاتورة موبايلي' })), ['4', 0, 120], 'name: an Arabic biller');
eq(nm(P('', { sub: 'purchase', raw: 'شراء STC' })), null, 'name: only a bill falls back to its biller');
eq(nm(P('STC PAY')), null, 'name: a longer name that has the item name in it is another place');
eq(nm(P('STC'), { v: { '1': [700, 1, 1] }, x: [] }), ['1', 1, 700], 'name: an item that was paid together with another is still the item (the page decides what to do with it)');
eq(S.smsNameItem(P('STC'), mk(), items, b).n, 'STC', 'name: the result carries the name of the item');
eq(nm(P('STC', { kind: 'in' })), null, 'name: money coming in is never an item');
eq(nm(P('STC', { kind: 'own' })), null, 'name: a move between her own accounts is never an item');
eq(S.smsNameItem(null, mk(), items, b), null, 'name: no message is nothing, not an error');

// ---- what the messages made of a paid item ----
const k = (m, id) => b.y + ':' + (m || b.m) + ':' + id;
const setl = { [k(11, '1')]: 644, [k(11, '2')]: 88.07 };
eq(S.smsSetlOk(setl, b, '1', [644, 1, 0]), true, 'made by messages: the paid amount is what the messages made it');
eq(S.smsSetlOk(setl, b, '1', [644, 0, 0]), false, 'made by messages: an item that is not paid is not');
eq(S.smsSetlOk(setl, b, '1', [650, 1, 0]), false, 'made by messages: an amount she changed herself is hers');
eq(S.smsSetlOk(setl, b, '1', [644.004, 1, 0]), true, 'made by messages: a thousandth does not matter');
eq(S.smsSetlOk(setl, b, '1', [644.01, 1, 0]), false, 'made by messages: a hundredth does');
eq(S.smsSetlOk(setl, b, '3', [50, 1, 0]), false, 'made by messages: an item the messages never touched is not');
eq(S.smsSetlOk(setl, { y: 2026, m: 10 }, '1', [644, 1, 0]), false, 'made by messages: another month is another item');
eq(S.smsSetlOk(setl, { y: 2025, m: 11 }, '1', [644, 1, 0]), false, 'made by messages: and another year');
eq(S.smsSetlOk(undefined, b, '1', [644, 1, 0]) + '|' + S.smsSetlOk(null, b, '1', [644, 1, 0]) + '|' + S.smsSetlOk({}, b, '1', [644, 1, 0]) + '|' + S.smsSetlOk('x', b, '1', [644, 1, 0]), 'false|false|false|false', 'made by messages: no memory of it is no');
eq(S.smsSetlOk(setl, b, '1', null) + '|' + S.smsSetlOk(setl, b, '1', undefined) + '|' + S.smsSetlOk(setl, b, '1', []), 'false|false|false', 'made by messages: no cell is no');
eq(S.smsSetlOk({ [k(11, '1')]: 'x' }, b, '1', [0, 1, 0]), false, 'made by messages: a memory that is not a number is no');
eq(S.smsSetlOk(setl, b, 1, [644, 1, 0]), true, 'made by messages: the number 1 and the text «1» are the same item');

// ---- what a paid item becomes when one more message is put on it ----
eq(S.smsPaidTarget([644, 1, 0], true, 59.94), 703.94, 'put on it: added to what the messages made it (644 + 59.94)');
eq(S.smsPaidTarget([100.1, 1, 0], true, 200.2), 300.3, 'put on it: money is rounded to the halala');
eq(S.smsPaidTarget([100, 1, 0], false, 88.07), 88.07, 'put on it: set to the bank amount when she ticked it herself (100 becomes 88.07)');
eq(S.smsPaidTarget([100, 1, 0], false, 188.073), 188.07, 'put on it: and rounded');
eq(S.smsPaidTarget(null, true, 10) + '|' + S.smsPaidTarget([], false, 10), '10|10', 'put on it: no cell is as if it held nothing');

// ---- the paid items a message can be put on ----
const pi = (d, its, bb) => S.smsPaidItems(d === undefined ? mk() : d, its === undefined ? items : its, bb === undefined ? b : bb).map((r) => [r.id, r.a]);
eq(pi(), [['2', 100], ['3', 50]], 'paid items: the items that are paid in the month, with what they were paid');
eq(pi({ v: { '1': [700, 1, 1], '2': [100, 1, 0] }, x: [] }), [['2', 100]], 'paid items: an item that was paid together with another is part of that one');
eq(pi({ v: { '1': [0, 1, 0], '2': [-100, 1, 0], '3': [50, 1, 0] }, x: [] }), [['3', 50]], 'paid items: an item with nothing or a negative amount in it is not');
eq(pi({ v: { '6': [45, 1, 0], '7': [90, 1, 0], 'ev_1': [10, 1, 0] }, x: [] }), [['7', 90]], 'paid items: not a stopped item, not an item of an occasion');
eq(pi({ v: { '6': [45, 1, 0] }, x: [] }, items, null), [['6', 45]], 'paid items: without the month nothing counts as stopped');
eq(pi(null) + '|' + pi({ v: {}, x: [] }, null) + '|' + pi({ x: [] }), '||', 'paid items: nothing is not an error');
eq(S.smsPaidItems(mk(), items, b).map((r) => r.n), ['اشتراك كلاود', 'قوقل'], 'paid items: with their names');

// ---- the lines made from bank messages that have an open item with their name ----
const note = (d) => 'رسالة بنك ' + d + ' • 6754';
const ln = (n, a, paid, nt, o) => Object.assign([n, a, paid, 1, nt, '', '', '', 'bills', 0, '', 0], o || {});
const fd = (d, its, bb) => S.smsFoldFind(d, its === undefined ? items : its, bb === undefined ? b : bb).map((g) => [g.id, g.own, g.sum, g.lines.map((l) => [l.ix, l.a])]);
{
  const d = mk(); d.x = [ln('STC', 644, 1, note('01/12/2026')), ln('STC', 59.94, 1, note('02/12/2026')), ln('ANTHRO', 88.07, 1, note('02/12/2026')), ln('اغراض لماما', 70, 1, note('05/12/2026'))];
  eq(fd(d), [['1', 700, 703.94, [[0, 644], [1, 59.94]]]], 'duplicates: the two STC lines of her screen are the open item STC (700): together 703.94; ANTHRO has no item with its name');
  eq(S.smsFoldFind(d, items, b)[0].n, 'STC', 'duplicates: the group carries the name of the item');
  eq(S.smsFoldFind(d, items, b)[0].lines.map((l) => l.n), ['STC', 'STC'], 'duplicates: and the name of each line');
}
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, 'مصروف كتبته بيدي')] })), [], 'duplicates: a line she wrote herself (not from a bank message) is never touched');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 0, note('01/12/2026'))] })), [], 'duplicates: a line that is not paid is not');
eq(fd(Object.assign(mk(), { x: [ln('STC', 0, 1, note('01/12/2026')), ln('STC', -5, 1, note('01/12/2026'))] })), [], 'duplicates: a line with nothing or a negative amount in it is not');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026'), { 6: 'p1' })] })), [], 'duplicates: a payment of an instalment plan is not');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026'), { 10: '0' })] })), [], 'duplicates: a line linked under an item is not');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026'), { 8: 'debt' })] })), [], 'duplicates: the repayment of a loan is not');
eq(fd(Object.assign(mk(), { v: Object.assign(mk().v, { '1': [700, 1, 0] }), x: [ln('STC', 644, 1, note('01/12/2026'))] })), [], 'duplicates: when the item is paid already nobody can say which is right, so nothing is offered');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026'))] }), items, null), [['1', 700, 644, [[0, 644]]]], 'duplicates: the month may be left out');
eq(fd(Object.assign(mk(), { x: [ln('Netflix', 45, 1, note('01/12/2026'))] })), [], 'duplicates: a stopped item has no duplicates');
eq(fd(Object.assign(mk(), { x: [ln('فاتورة', 60, 1, note('01/12/2026'))] }), items.concat([{ id: '8', n: 'فاتورة الكهرباء', c: 0, g: 'bills' }])), [], 'duplicates: a word that two items have is not enough');
eq(fd(Object.assign(mk(), { x: [ln('موبايلي', 120, 1, note('03/12/2026')), ln('بنزين', 80, 1, note('04/12/2026'))] })), [['4', 120, 120, [[0, 120]]], ['5', 200, 80, [[1, 80]]]], 'duplicates: one group per item, in the order of her items');
{
  const d = mk(); d.v['1'] = [700, 0, 0]; d.x = [ln('STC', 644, 1, note('01/12/2026'))];
  d.v['9'] = [300, 0, 0]; const its = items.concat([{ id: '9', n: 'قسط STC', c: 0, g: 'bills', pa: '1' }]);
  eq(fd(d, its), [], 'duplicates: an item with something still open linked under it is left alone (that is a different decision)');
  d.v['9'] = [300, 1, 1];
  eq(fd(d, its), [['1', 700, 644, [[0, 644]]]], 'duplicates: once what is linked under it is paid it is an item like the others');
}
eq(fd(Object.assign(mk(), { x: [null, 'x', [], ln('STC', 644, 1, note('01/12/2026'))] })), [['1', 700, 644, [[3, 644]]]], 'duplicates: lines that are not lines are skipped and the place of the others is kept');
eq(fd(null) + '|' + fd({ v: {}, x: null }) + '|' + fd(mk(), null), '||', 'duplicates: nothing is not an error');
{
  const many = mk(); many.x = [];
  for (let i = 0; i < 80; i++) many.x.push(ln('STC', 1 + i, 1, note('01/12/2026')));
  eq(S.smsFoldFind(many, items, b)[0].lines.length, S.SMS_FOLD_MAX, 'duplicates: no more than ' + S.SMS_FOLD_MAX + ' lines of one item are looked at');
}
// ---- the edges of the tidy-up ----
eq(fd(Object.assign(mk(), { x: [ln('STC', 100.1, 1, note('01/12/2026')), ln('STC', 200.2, 1, note('02/12/2026'))] })), [['1', 700, 300.3, [[0, 100.1], [1, 200.2]]]], 'duplicates: the sum is money (100.1 + 200.2 is 300.3, not 300.29999999999995)');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, 'كتبتها من رسالة بنك 01/12/2026')] })), [], 'duplicates: a note that only mentions a bank message is hers (the app writes «رسالة بنك» at the start)');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, 'رسالة بنك ' + 'x'.repeat(290))] })), [['1', 700, 644, [[0, 644]]]], 'duplicates: a note of exactly 300 letters is still put back as it was by undo');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, 'رسالة بنك ' + 'x'.repeat(291))] })), [], 'duplicates: a note of 301 letters could not be put back as it was, so the line is not folded');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026')).concat(['a', 'b'])] })), [['1', 700, 644, [[0, 644]]]], 'duplicates: a row of 14 columns is put back as it was');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026')).concat(['a', 'b', 'c'])] })), [], 'duplicates: a row of 15 columns is not folded (the app never writes one)');
eq(fd(Object.assign(mk(), { x: Array(4999).fill(null).concat([ln('STC', 644, 1, note('01/12/2026'))]) })), [['1', 700, 644, [[4999, 644]]]], 'duplicates: the line in place 4999 is folded');
eq(fd(Object.assign(mk(), { x: Array(5000).fill(null).concat([ln('STC', 644, 1, note('01/12/2026'))]) })), [], 'duplicates: the line in place 5000 is not (undo would not accept the place)');
eq(fd(Object.assign(mk(), { x: [ln('STC', 644, 1, note('01/12/2026')).slice(0, 5)] })), [['1', 700, 644, [[0, 644]]]], 'duplicates: a row of 5 columns is put back as it was');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
