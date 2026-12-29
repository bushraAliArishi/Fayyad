// Unit tests for the 1.16.2 parts of assets/www/sms.js that are pure functions (no DOM, no page data): an item with items linked under it («مرتبط»).
// Her monthly transfer to her father is one bank message of 4000. In the app it is the item «تحويل بابا» (1500) with the instalment of the car (2500) linked under it, and
// ticking the item ticks what is linked under it. So the message has to be matched against the item together with what is linked under it:
//  - what is linked under an item in a month (items and one-month lines, not the retired ones, not an empty amount)
//  - what the item stands for: its own amount, what is still open under it, what was paid with it
//  - the paid entries of a month that a message could be the same as (the item counts together with what was paid with it)
//  - what a link may do by itself with such an item, and what an entry of the undo list must carry
// The review sheet itself (options, line that says what will be ticked, what is written into her months, undo) is tested in uitests/sms-kids.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

const b = { y: 2026, m: 11 };   // the month of her items below; its number for a retired item is 2026 * 12 + 11 - 1
const K = (extra) => Object.assign({ k: 'i', ref: '23', n: 'قسط السيارة', a: 2500, paid: 0, via: 0 }, extra || {});
const items = [
  { id: '0', n: 'تحويل بابا', c: 1, g: 'fam' },
  { id: '23', n: 'قسط السيارة', c: 1, g: 'car', pa: '0' },
  { id: '5', n: 'الإنترنت', c: 1, g: 'bills' },
  { id: '30', n: 'رسوم تحويل', c: 1, g: 'fam', pa: '0' },
  { id: '31', n: 'بند أُوقف', c: 1, g: 'fam', pa: '0', rt: 2026 * 12 + 10 },
  { id: '32', n: 'بند يوقف بعد', c: 1, g: 'fam', pa: '0', rt: 2026 * 12 + 11 },
  { id: '33', n: 'بند جديد بلا خلية', c: 1, g: 'fam', pa: '0' }
];
const line = (n, a, paid, pa, via) => [n, a, paid, 1, '', '', '', '', 'other', 0, pa, via || 0];
const mk = () => ({
  v: { '0': [1500, 0], '23': [2500, 0], '5': [100, 0], '30': [0, 0], '31': [400, 0], '32': [60, 0] },
  x: [line('قسط مؤقت', 300, 0, '0'), line('ما يخص بابا', 50, 0, ''), line('سالب', -20, 0, '0')]
});

// ---- what is linked under an item ----
eq(S.smsKidsIn(mk(), items, '0', b), [
  { k: 'i', ref: '23', n: 'قسط السيارة', a: 2500, paid: 0, via: 0 },
  { k: 'i', ref: '32', n: 'بند يوقف بعد', a: 60, paid: 0, via: 0 },
  { k: 'x', ref: 0, n: 'قسط مؤقت', a: 300, paid: 0, via: 0 }
], 'kids: the items linked under it, then the lines of the month linked to it; an item with no amount, a retired item and a negative line are not there');
eq(S.smsKidsIn(mk(), items, '5', b), [], 'kids: an item nothing is linked to has none');
eq(S.smsKidsIn(mk(), items, '23', b), [], 'kids: an item that is itself linked under another has none of its own');
eq(S.smsKidsIn(mk(), items, 0, b).length, 3, 'kids: the number 0 and the text «0» are the same item');
{
  const d = mk(); d.v['23'] = [2500, 1, 1]; d.v['32'] = [60, 1, 0]; d.x[0][2] = 1; d.x[0][11] = 1;
  eq(S.smsKidsIn(d, items, '0', b).map((c) => [c.ref, c.paid, c.via]), [['23', 1, 1], ['32', 1, 0], [0, 1, 1]], 'kids: paid or not, and whether it was paid together with the item (via)');
}
eq(S.smsKidsIn(mk(), items, '0').length, 4, 'kids: without the month no item counts as retired');
eq(S.smsKidsIn({ v: {}, x: [] }, items, '0', b), [], 'kids: a month with no amounts has none');
eq(S.smsKidsIn({ x: [] }, items, '0', b), [], 'kids: a month with no item cells at all has none (and nothing throws)');
eq(S.smsKidsIn({ v: { '23': [2500, 0] } }, items, '0', b).map((c) => c.ref), ['23'], 'kids: a month with no lines list still has its items');
eq(S.smsKidsIn(mk(), items, '0', b).some((c) => c.ref === '33'), false, 'kids: an item linked under it that has no cell in the month is not counted');
eq(S.smsKidsIn(null, items, '0', b) + '|' + S.smsKidsIn(mk(), null, '0', b) + '|' + S.smsKidsIn(mk(), items, undefined, b), '||', 'kids: no month, no items or no item is nothing, not an error');
eq(S.smsKidsIn({ v: { '23': [-5, 0] }, x: [] }, items, '0', b), [], 'kids: an item linked under it with a negative amount is not counted (it would take away from the total)');
{
  const d = mk(); d.v['7'] = [10, 0];
  eq(S.smsKidsIn(d, [{ id: '7', n: 'ذاتي', pa: '7' }].concat(items), '7', b), [], 'kids: an item is never linked under itself');
}
{
  const d = { v: { a: [1, 0], b: [2, 0], c: [3, 0] }, x: [line('بلا بند', 4, 0, '')] }, its = [{ id: 'p', n: 'p' }, { id: 'a', n: 'a', pa: 'p' }, { id: 'b', n: 'b', pa: '' }, { id: 'c', n: 'c' }];
  eq(S.smsKidsIn(d, its, 'p', b).map((c) => c.ref), ['a'], 'kids: only the items that name it');
  eq(S.smsKidsIn(d, its, '', b), [], 'kids: nothing is linked to «no item», however many items and lines have no item');
}
{
  const many = []; const dv = { v: {}, x: [] };
  for (let i = 0; i < 30; i++) { many.push({ id: 'k' + i, n: 'k' + i, pa: 'p' }); dv.v['k' + i] = [10, 0]; }
  eq(S.smsKidsIn(dv, [{ id: 'p', n: 'p' }].concat(many), 'p', b).length, S.SMS_KID_MAX, 'kids: no more than ' + S.SMS_KID_MAX + ' are looked at');
}

// ---- what the item stands for ----
const kk = [K(), K({ ref: '5', a: 300, paid: 1, via: 1 }), K({ ref: '6', a: 200, paid: 1, via: 0 })];
eq(S.smsItemSum(1500, kk, false), { own: 1500, open: 2500, left: 4000, sent: 1800, all: 4500 }, 'sum of an item not paid yet: still to send = its own amount and what is open; sent = with what was paid together; all = with every kid');
eq(S.smsItemSum(1500, kk, true), { own: 1500, open: 2500, left: 0, sent: 1800, all: 4500 }, 'sum of a paid item: nothing is left to send');
eq(S.smsItemSum(1500, [], false), { own: 1500, open: 0, left: 1500, sent: 1500, all: 1500 }, 'sum of an item with nothing linked is its own amount');
eq(S.smsItemSum(100.1, [K({ a: 200.2 })], false).left, 300.3, 'sum: money is rounded to the halala (100.1 + 200.2 is 300.3)');

// ---- does the message pay the item with what is linked under it, or the item alone ----
eq([[1500, 2500, 4000], [1500, 2500, 1500], [1500, 2500, 4200], [1500, 2500, 3000], [1500, 2500, 2500], [1500, 2500, 2000], [1500, 0, 4000], [1500, 500, 1500], [1500, 500, 2000], [0, 2500, 2500], [0, 2500, 100]].map((a) => S.smsKidsMode(a[0], a[1], a[2])),
  ['with', 'only', 'with', 'with', 'with', 'only', 'only', 'only', 'with', 'with', 'only'],
  'mode: the whole when the message is at least what is open under the item (and not exactly the item alone), the item alone otherwise or when nothing is open');
eq(S.smsKidsMode(1500, 2500, 1500.004), 'only', 'mode: the halala is the same amount');
eq(S.smsKidsMode(2500, 2500, 2500.004), 'only', 'mode: the item alone wins when the item and what is open under it are the same amount');
eq(S.smsKidsMode(1500, 2500, 2499.996), 'with', 'mode: a halala short of what is open is still the whole');
eq(S.smsKidsMode(1500, 2500, 2499.99), 'only', 'mode: but a hundredth short is not');

// ---- paid entries a message could be the same as ----
{
  const d = mk(); d.v['0'] = [1500, 1, 0]; d.v['23'] = [2500, 1, 1]; d.v['32'] = [60, 1, 1]; d.x[0][2] = 1; d.x[0][11] = 1;
  eq(S.smsPaidAmts(d, items, items[0], b), [1500, 4360], 'paid amounts: the item alone, and the item with everything that was paid together with it');
  eq(S.smsPaidMatches(d, items, 4360, b).map((m) => [m.k, m.ref, m.n, m.a]), [['i', '0', 'تحويل بابا', 4360]], 'paid entries: the message of 4360 is the item «تحويل بابا» with what was paid with it');
  eq(S.smsPaidMatches(d, items, 1500, b).map((m) => [m.k, m.ref, m.a]), [['i', '0', 1500]], 'paid entries: and it is still the item alone when the amount is the item amount');
  eq(S.smsPaidMatches(d, items, 2500, b).map((m) => [m.k, m.ref, m.a]), [['i', '23', 2500]], 'paid entries: an item linked under it is still an entry of its own');
  eq(S.smsPaidMatches(d, items, 4000, b), [], 'paid entries: 4000 is not what was paid here');
  d.v['31'] = [400, 1, 1];
  eq(S.smsPaidAmts(d, items, items[0], b), [1500, 4360], 'paid amounts: an item that was stopped is not part of it, however it was paid');
  eq(S.smsPaidAmts(d, items, items[0]).slice(-1)[0], 4760, 'paid amounts: it counts when the month is left out (so the month is what leaves it out above)');
  d.v['23'] = [2500, 1, 0];
  eq(S.smsPaidAmts(d, items, items[0], b), [1500, 1860, 4360], 'paid amounts: an item paid by itself is not part of what was sent with the item, but it is part of the total shown');
  d.v['0'] = [1500, 0, 0];
  eq(S.smsPaidAmts(d, items, items[0], b), [], 'paid amounts: an item that is not paid has none');
  eq(S.smsPaidMatches(d, items, 1500, b).map((m) => m.ref), [], 'paid entries: and matches nothing');
}
{
  const d2 = { v: { '0': [1500, 1, 0], '23': [2500, 0, 0] }, x: [] };
  eq(S.smsPaidAmts(d2, items.slice(0, 2), items[0], b), [1500, 4000], 'paid amounts: an item that was ticked and has one open under it was still sent as the total shown in the month (the item with every kid)');
  eq(S.smsPaidMatches(d2, items.slice(0, 2), 4000, b).map((m) => [m.ref, m.a]), [['0', 4000]], 'paid entries: so the message of 4000 is that item');
  eq(S.smsPaidMatches(d2, items.slice(0, 2), 4000).length, 1, 'paid entries: the month of the message may be left out');
}
{
  const dn = { v: { x: [-300, 1, 0] }, x: [] };
  eq(S.smsPaidMatches(dn, [{ id: 'x', n: 'استرداد' }], 300, b).map((m) => [m.ref, m.a]), [['x', -300]], 'paid entries: an item with a negative amount of its own keeps its sign when the message is that amount');
}

// ---- what a link may do by itself ----
const Lk = { id: 'k1', k: 'out', src: 'alrajhibank', sub: 'transfer', w: 'عريشي', a: 'item', it: '0', itn: 'تحويل بابا', at: 1 };
const P = (amt) => ({ h: 'h1', ts: 1e12, amt: amt, cur: 'SAR', kind: 'out', sub: 'transfer', mer: 'علي محمد عريشي' });
const env = (item) => ({ year: true, locked: false, dup: '', sal: null, item: item, owe: 0 });
const kid = (open) => env({ found: true, paid: false, amt: 1000, open: open });
eq(S.smsLinkPlan(Lk, P(2500), kid(1500)).why, '', 'link: the item with what is open under it is a message it may handle by itself');
eq(S.smsLinkPlan(Lk, P(1000), kid(1500)).why, '', 'link: so is the item alone');
eq(S.smsLinkPlan(Lk, P(2700), kid(1500)).why, 'over', 'link: more than the item with what is open under it waits (the extra needs her decision)');
eq(S.smsLinkPlan(Lk, P(2000), kid(1500)).why, 'kids', 'link: an amount between the two waits: it is not clear what it pays');
eq(S.smsLinkPlan(Lk, P(700), kid(1500)).why, 'kids', 'link: less than the item alone waits too when something is open under it');
eq(S.smsLinkPlan(Lk, P(1000.004), kid(1500)).why, '', 'link: the halala does not matter');
eq(S.smsLinkPlan(Lk, P(2500.004), kid(1500)).why, '', 'link: nor for the item with what is open under it');
eq(S.smsLinkPlan(Lk, P(2500.5), kid(1500)).why, 'over', 'link: but half a riyal more is more');
eq(S.smsLinkPlan(Lk, P(1000.5), kid(1500)).why, 'kids', 'link: and half a riyal more than the item alone is in between');
eq(S.smsLinkPlan(Lk, P(4000), kid(3000)).why, 'amt', 'link: the limit for what is done by itself is the same');
eq(S.smsLinkPlan(Lk, P(1000), env({ found: true, paid: true, amt: 1000, open: 1500 })).why, 'paid', 'link: a paid item waits whatever is under it');
eq(S.smsLinkPlan(Lk, P(1000), env({ found: true, paid: false, amt: 1000 })).why, '', 'link: an item with nothing under it is as before (the same amount)');
eq(S.smsLinkPlan(Lk, P(900), env({ found: true, paid: false, amt: 1000, open: 0 })).why, '', 'link: and a smaller amount is as before');
eq(S.smsLinkPlan(Lk, P(1200), env({ found: true, paid: false, amt: 1000, open: 0 })).why, 'over', 'link: and a bigger one waits as before');
eq(S.smsLinkPlan(Object.assign({}, Lk, { ask: 1 }), P(2500), kid(1500)).why, 'ask', 'link: a link that asks every time still asks');
eq(S.smsLinkPlan(Lk, P(2500), env({ found: false })).why, 'noitem', 'link: an item that is gone waits');

// ---- the undo list: what an entry that ticked items together must carry ----
const P0 = { h: 'h1', ts: 1e12, amt: 10, kind: 'out' };
const E = (o) => Object.assign({ p: P0, y: 2026, m: 11, n: 'x', a: 10, k: 'note', at: 1, u: 0 }, o);
const cell = { y: 2026, m: 11, id: 'i1', was: [10, 0], now: [10, 1], au: 0 };
const kc = { y: 2026, m: 11, id: '23', was: [2500, 0], now: [2500, 1, 1], au: 0 };
const xl = { y: 2026, m: 11, n: 'قسط مؤقت', a: 300, p: '0' };
eq(S.smsAutoOk(E({ t: 'item', r: { cells: [cell], kids: [kc, kc], xs: [xl] } })), true, 'undo entry: an item that was ticked with items and lines linked under it is fine');
eq(S.smsAutoOk(E({ t: 'item', r: { cells: [cell], kids: [], xs: [] } })), true, 'undo entry: empty lists are fine');
eq(S.smsAutoOk(E({ t: 'item', r: { cells: [cell] } })), true, 'undo entry: an entry of an older version has neither list');
const badK = {
  'kids not a list': E({ t: 'item', r: { cells: [cell], kids: 'x' } }), 'a kid that is not a cell': E({ t: 'item', r: { cells: [cell], kids: [{ id: 'a' }] } }),
  'too many kids': E({ t: 'item', r: { cells: [cell], kids: Array(S.SMS_KID_MAX + 1).fill(kc) } }), 'a kid with a bad month': E({ t: 'item', r: { cells: [cell], kids: [Object.assign({}, kc, { m: 13 })] } }),
  'lines not a list': E({ t: 'item', r: { cells: [cell], xs: {} } }), 'too many lines': E({ t: 'item', r: { cells: [cell], xs: Array(S.SMS_KID_MAX + 1).fill(xl) } }),
  'a line without a name': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { n: undefined })] } }), 'a line with a name that is not text': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { n: 5 })] } }),
  'a line with a very long name': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { n: 'ن'.repeat(201) })] } }), 'a line with a bad amount': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { a: '300' })] } }),
  'a line with a bad month': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { m: 0 })] } }), 'a line without its item': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { p: undefined })] } }),
  'a line with a very long item': E({ t: 'item', r: { cells: [cell], xs: [Object.assign({}, xl, { p: 'a'.repeat(61) })] } }), 'nine cells are still too many': E({ t: 'item', r: { cells: Array(9).fill(cell), kids: [kc] } })
};
Object.keys(badK).forEach((k) => eq(S.smsAutoOk(badK[k]), false, 'undo entry: ' + k + ' is refused'));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
