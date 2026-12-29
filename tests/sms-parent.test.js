// Unit tests for the 1.17.0 parts of assets/www/sms.js that are pure functions (no DOM, no page data): a bank message that becomes a NEW line can be put under an item
// («يدخل ضمن بند», the same field the item sheet has). Her monthly transfer is one item; the other transfers of the month are lines that belong under it, so the month
// shows «أساسي + مرتبط» and the item's total grows with them. These are the rules for that:
//  - the items a line may be put under (a real item, not an occasion, not one that already sits under another item, not one that was stopped in this month or before)
//  - the item a chosen id stands for (the same rule again, so a stale choice is refused)
//  - a saved link that remembers the item (only a link that adds a new line may carry it; the shape check)
//  - what such a link does with a message, and when it has to wait because the item is gone
//  - how such a link is named in the list of links
// The review sheet itself (the dropdown, its hint, what is written into her months, undo, locked months) is tested in uitests/sms-parent.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

const b = { y: 2026, m: 11 };   // the month of her items below; its number for a stopped item is 2026 * 12 + 11 - 1
const MON = 2026 * 12 + 11 - 1;
const items = [
  { id: '1', n: 'الإيجار', c: 0, g: 'home' },
  { id: '2', n: 'قسط السيارة', c: 0, g: 'car' },
  { id: '3', n: 'مصروف البيت', c: 0, g: 'home', pa: '1' },
  { id: 'ev_1', n: 'العيد', c: 1, g: 'other' },
  { id: '4', n: 'النادي', c: 1, g: 'fun', rt: MON },
  { id: '5', n: 'التأمين', c: 0, g: 'other', rt: MON + 1 },
  { id: 7, n: 'اشتراك', c: 0, g: 'other' },
  { id: '8', n: 'بلا مبلغ', c: 0, g: 'other' },
  { id: '9', n: 'قريب', c: 0, g: 'other', pa: 2 }
];
const mk = () => ({ v: { '1': [3000, 1], '2': [1500, 0], '3': [200, 0, 0], '5': [90, 0], '7': [10, 0] }, x: [['قهوة', 25, 1, 1, 'رسالة بنك', '', '', '', 'other', 0, '2', 0]] });
const row = (r) => r ? [r.id, r.n, r.a, r.paid] : null;
const list = (d, its, bb) => S.smsParents(d === undefined ? mk() : d, its === undefined ? items : its, bb === undefined ? b : bb).map(row);

// ---- the items a line may be put under ----
eq(list(), [['1', 'الإيجار', 3000, 1], ['2', 'قسط السيارة', 1500, 0], ['5', 'التأمين', 90, 0], [7, 'اشتراك', 10, 0], ['8', 'بلا مبلغ', 0, 0]], 'parents: real items that sit under no other item, in the order of the items, with what the month holds and whether it is paid');
eq(list().some((r) => r[0] === 'ev_1'), false, 'parents: an occasion (ev_) is not offered');
eq(list().some((r) => r[0] === '3' || r[0] === '9'), false, 'parents: an item that already sits under another item is not offered (its id as text or as a number)');
eq(list().some((r) => r[0] === '4'), false, 'parents: an item that was stopped in this month is not offered');
eq(list().some((r) => r[0] === '5'), true, 'parents: an item that stops next month is still offered');
eq(list(mk(), items, { y: 2026, m: 12 }).some((r) => r[0] === '5'), false, 'parents: it is not offered in the month it stops');
eq(S.smsParents(mk(), items).some((r) => r.id === '4'), true, 'parents: without a month nothing counts as stopped');
eq(list(mk(), [{ id: 'a', n: 'x', pa: '' }, { id: 'b', n: 'y', pa: null }, { id: 'c', n: 'z', pa: 0 }, { id: 'd', n: 'w', pa: undefined }]).map((r) => r[0]), ['a', 'b', 'c', 'd'], 'parents: an empty, null or zero parent mark is no parent (the same test the app makes)');
eq(list({ x: [] }).map((r) => r[2]), [0, 0, 0, 0, 0], 'parents: a month with no cells holds nothing');
eq(list({ v: { '1': 'x', '2': null, '5': [], '7': [NaN, 0] }, x: [] }).map((r) => [r[0], r[2], r[3]]), [['1', 0, 0], ['2', 0, 0], ['5', 0, 0], [7, 0, 0], ['8', 0, 0]], 'parents: a damaged cell holds nothing and is not paid');
eq(list(null), [], 'parents: no month, no list');
eq(list(mk(), null), [], 'parents: no items, no list');
eq(list('x', items), [], 'parents: a month that is not an object, no list');
eq(list(mk(), [null, 'x', 5, [], {}, { id: 1 }, { n: 'x' }, { id: {}, n: 'x' }, { id: 2, n: 5 }, { id: 'k', n: 'نعم' }]).map((r) => r[0]), ['k'], 'parents: junk among the items is skipped, a good item stays');
const d0 = mk(), i0 = JSON.stringify(items), s0 = JSON.stringify(d0);
S.smsParents(d0, items, b);
eq([JSON.stringify(d0), JSON.stringify(items)], [s0, i0], 'parents: nothing is changed in the month or the items');

// ---- the item a chosen id stands for ----
const one = (id, d, its, bb) => row(S.smsParentOf(d === undefined ? mk() : d, its === undefined ? items : its, bb === undefined ? b : bb, id));
eq(one('2'), ['2', 'قسط السيارة', 1500, 0], 'parent of: an item that is offered');
eq(one(2), ['2', 'قسط السيارة', 1500, 0], 'parent of: the id may be a number');
eq(one('7'), [7, 'اشتراك', 10, 0], 'parent of: the id as text finds an item whose id is a number');
eq(one(7), [7, 'اشتراك', 10, 0], 'parent of: the id as a number finds it too');
eq(one('3'), null, 'parent of: an item that sits under another item is refused');
eq(one('ev_1'), null, 'parent of: an occasion is refused');
eq(one('4'), null, 'parent of: a stopped item is refused');
eq(one('99'), null, 'parent of: an item that is gone is refused');
eq([one(''), one(null), one(undefined), one({}), one([]), one(true)], [null, null, null, null, null, null], 'parent of: an empty or odd id is refused');
eq(one('2', null), null, 'parent of: no month, nothing found');
eq(one('2', mk(), null), null, 'parent of: no items, nothing found');
eq([one(['2']), one([2]), one({ toString: () => '2' })], [null, null, null], 'parent of: a list or an object that only prints like an id is not an id');
const dup = [{ id: 'd', n: 'الأول', c: 0, g: 'other' }, { id: 'd', n: 'الثاني', c: 0, g: 'other' }];
eq(one('d', mk(), dup), ['d', 'الأول', 0, 0], 'parent of: two items with one id: the first is the one found (the same one the dropdown selects)');
const many = (n) => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, n: 'بند ' + i, c: 0, g: 'other' }));
eq([list(mk(), many(199)).length, list(mk(), many(200)).length, list(mk(), many(201)).length, list(mk(), many(250)).length], [199, 200, 200, 200], 'parents: at most 200 items are offered');
eq([list(mk(), many(250))[199][0], S.SMS_PARENT_MAX], ['m199', 200], 'parents: the first 200 are the ones offered, and the limit is 200');
eq(one('4', mk(), items, undefined), null, 'parent of: the same stopped item is refused in the month it was stopped in');

// ---- the shape of a saved link that remembers the item ----
const N1 = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'purchase', w: 'قهوة', a: 'new', nm: 'قهوة', c: 1, g: 'other', at: 1 };
const good = (o) => Object.assign({}, N1, o);
eq(S.smsLinkOk(N1), true, 'link: a new-line link without an item is still valid');
eq(S.smsLinkOk(good({ pa: '2', pan: 'قسط السيارة' })), true, 'link: a new-line link with an item (id as text) is valid');
eq(S.smsLinkOk(good({ pa: 7, pan: 'اشتراك' })), true, 'link: the item id may be a number');
eq(S.smsLinkOk(good({ pa: '2' })), true, 'link: the item name is optional');
eq(S.smsLinkOk(good({ pa: '2', pan: '' })), true, 'link: an empty item name is fine');
eq(S.smsLinkOk(good({ pa: 'x'.repeat(60), pan: 'x'.repeat(60) })), true, 'link: an id and a name of 60 letters are fine');
const bad = {
  'an empty item id': good({ pa: '' }), 'an item id of 61 letters': good({ pa: 'x'.repeat(61) }), 'an item id that is an object': good({ pa: {} }), 'an item id that is a list': good({ pa: ['2'] }),
  'an item id that is true': good({ pa: true }), 'an item id that is not a number': good({ pa: NaN }), 'an item id that is infinite': good({ pa: Infinity }), 'an item id that is null': good({ pa: null }),
  'an item name without an item': good({ pan: 'قسط السيارة' }), 'an item name of 61 letters': good({ pa: '2', pan: 'x'.repeat(61) }), 'an item name that is a number': good({ pa: '2', pan: 5 }),
  'an item name that is null': good({ pa: '2', pan: null }),
  'an item on a link that marks an item paid': { id: 'k2', k: 'out', src: 'a', sub: 'purchase', w: 'x', a: 'item', it: 'i1', itn: 'x', at: 1, pa: '2', pan: 'y' },
  'an item on a repayment link': { id: 'k3', k: 'out', src: 'a', sub: 'purchase', w: 'x', a: 'pay', who: 'علي', at: 1, pa: '2' },
  'an item on a skip link': { id: 'k4', k: 'out', src: 'a', sub: 'purchase', w: 'x', a: 'skip', at: 1, pa: '2' },
  'an item on a link that is for money coming in': { id: 'k5', k: 'in', src: 'a', sub: 'deposit', w: 'x', a: 'inc', nm: 'x', at: 1, pa: '2' }
};
Object.keys(bad).forEach((k) => eq(S.smsLinkOk(bad[k]), false, 'link: a link with ' + k + ' is refused'));

// ---- what such a link tells smsApply ----
const msg = (o) => Object.assign({ kind: 'out', sub: 'purchase', src: 'AlRajhiBank', mer: 'قهوة', raw: 'شراء', amt: 25, cur: 'SAR', ts: 1e12 }, o);
const opts = (L, p) => S.smsLinkOpts(L, p || msg(), { t: 'new', ok: true, why: '' });
eq(opts(N1), { v: 'new', name: 'قهوة', amt: 25, c: 1, g: 'other', learn: false }, 'opts: a link without an item gives the same instruction as before (no item key at all)');
eq(opts(good({ pa: '2', pan: 'x' })), { v: 'new', name: 'قهوة', amt: 25, c: 1, g: 'other', learn: false, pa: '2' }, 'opts: a link with an item puts the line under it');
eq(opts(good({ pa: 7 })).pa, '7', 'opts: the item id is always text');
eq(opts(good({ pa: '2' }), msg({ amt: 40 })).amt, 40, 'opts: the amount is the message');
eq(S.smsLinkOpts({ id: 'k', k: 'out', a: 'item', it: 'i7', itn: 'x', pa: '2' }, msg(), { t: 'item', ok: true, why: '' }), { v: 'i:i7', amt: 25, learn: false }, 'opts: an item link ignores any item it should not have carried');

// ---- what a link does with a message, and when it has to wait ----
const plan = (L, p, e) => S.smsLinkPlan(L, p || msg(), e);
const env = (o) => Object.assign({ year: true, locked: false, dup: '', sal: null, item: null, owe: 0 }, o);
eq(plan(N1, msg(), env()), { t: 'new', ok: true, why: '' }, 'plan: a new line without an item is as before');
eq(plan(good({ pa: '2' }), msg(), env({ parent: { found: true } })), { t: 'new', ok: true, why: '' }, 'plan: with the item there, it may be done by itself');
eq(plan(good({ pa: '2' }), msg(), env({ parent: { found: false } })), { t: 'new', ok: false, why: 'noparent' }, 'plan: the item is gone, it waits');
eq(plan(good({ pa: '2' }), msg(), env()).why, 'noparent', 'plan: nobody looked for the item, it waits');
eq(plan(good({ pa: '2' }), msg(), env({ parent: null })).why, 'noparent', 'plan: no answer about the item, it waits');
eq(plan(good({ pa: '2' }), msg(), env({ dup: 'قهوة', parent: { found: false } })).why, 'dup', 'plan: an equal payment already in the month is named first');
eq(plan(good({ pa: '2' }), msg({ dp: 'Other' }), env({ parent: { found: false } })).why, 'dp', 'plan: two senders is named before the item');
eq(plan(good({ pa: '2' }), msg(), env({ locked: true, parent: { found: true } })).why, 'lock', 'plan: a closed month is named first');
eq(plan(good({ pa: '2' }), msg(), env({ year: false, parent: { found: true } })).why, 'noyr', 'plan: a year that is not in the app is named first');
eq(plan(good({ pa: '2' }), msg({ amt: S.SMS_AUTO_MAX + 1 }), env({ parent: { found: false } })).why, 'amt', 'plan: an amount that is too big is named first');
eq(plan(good({ pa: '2', ask: 1 }), msg(), env({ parent: { found: true } })).why, 'ask', 'plan: a link that asks every time still asks');
eq(plan(good({ pa: '2', ask: 1 }), msg(), env({ parent: { found: false } })).why, 'noparent', 'plan: the missing item is named before «ask»');
eq(plan(good({ pa: '2' }), msg({ cur: 'USD' }), env({ parent: { found: true } })).why, 'cur', 'plan: a foreign currency waits for the review');
eq(plan(good({ pa: '2' }), msg({ amt: 0 }), env({ parent: { found: true } })).why, 'amt', 'plan: no amount waits');

// ---- how such a link is named in the list of links ----
const lab = (L) => S.smsLinkLabel(L);
eq(lab(N1), 'مصروف: قهوة', 'label: a new-line link without an item is as before');
eq(lab(good({ pa: '2', pan: 'قسط السيارة' })), 'مصروف: قهوة ضمن «قسط السيارة»', 'label: the item is named');
eq(lab(good({ pa: '2', pan: 'قسط السيارة', nm: undefined })), 'مصروف ضمن «قسط السيارة»', 'label: without a name for the line, the item is still named');
eq(lab(good({ pa: '2' })), 'مصروف: قهوة ضمن بند', 'label: an item without a name is «بند»');
eq(lab({ id: 'k', k: 'out', a: 'item', it: 'i7', itn: 'التأمين', pa: '2', pan: 'x' }), 'يعلّم «التأمين» مدفوع', 'label: an item link never shows an item it should not have carried');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
