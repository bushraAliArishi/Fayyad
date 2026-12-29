// Unit tests for the pure parts of "bring the period's spending back from the bank messages" (assets/www/sms.js, 1.18.1).
// After «تنظيف الشهر» the month's lines are gone but the app has already seen the messages, so no scan adds them again. The rebuild reads the period's messages once
// more; these tests pin the three decisions that need no page: which messages are taken, how many may be added at once, and what she is told.
// The part that reads the inbox and writes her months is covered by uitests/sms-rebuild.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

const msg = (o) => Object.assign({ src: 'AlRajhiBank', ts: 1000, kind: 'out', sub: 'purchase', cur: 'SAR', amt: 62.5, mer: 'Panda' }, o || {});
const link = (a) => ({ k: 'out', src: 'AlRajhiBank', w: 'panda', a });

// ---- which messages are taken: only money going out, the thing the cleanup took away ----
eq(typeof S.smsRebuildTake, 'function', 'the function is exported');
eq(S.smsRebuildTake(msg(), null), true, 'a purchase with no link is taken');
['atm', 'transfer', 'bill', 'inst'].forEach(sub => eq(S.smsRebuildTake(msg({ sub }), null), true, 'an outgoing ' + sub + ' is taken (it waits in review if it is not a clear purchase)'));
eq(S.smsRebuildTake(msg({ kind: 'in', sub: 'deposit' }), null), false, 'money coming in is not taken: the cleanup never removed it');
eq(S.smsRebuildTake(msg({ kind: 'in', sub: 'salary' }), null), false, 'the salary deposit is not taken');
eq(S.smsRebuildTake(msg({ kind: 'own', sub: 'own' }), null), false, 'a move between her own accounts is not taken');
eq(S.smsRebuildTake(null, null), false, 'nothing is not taken');
eq(S.smsRebuildTake(undefined, null), false, 'undefined is not taken');
eq(S.smsRebuildTake(msg({ kind: undefined }), null), false, 'a message with no direction is not taken');
eq(S.smsRebuildTake(msg(), link('item')), true, 'a message linked to an item is taken (the link decides what happens)');
eq(S.smsRebuildTake(msg(), link('new')), true, 'a message linked to a new line is taken');
eq(S.smsRebuildTake(msg(), link('pay')), false, 'a repayment of a loan is never played again: the loan keeps its payment, a second one would count it twice');
eq(S.smsRebuildTake(msg(), link('skip')), false, 'a message she told the app to ignore never had a line');
eq(S.smsRebuildTake(msg({ kind: 'in' }), link('item')), false, 'money in stays out even when a link covers it');

// ---- how many may be added at once: every addition must fit the undo list ----
eq(typeof S.smsRebuildCut, 'function', 'the cut is exported');
eq(S.smsRebuildCut(['', '', 'dup', '', ''], 2), ['', '', 'dup', 'batch', 'batch'], 'the first two that may be added stay, the next ones wait');
eq(S.smsRebuildCut(['', '', ''], 5), ['', '', ''], 'under the limit nothing changes');
eq(S.smsRebuildCut(['', '', ''], 3), ['', '', ''], 'exactly at the limit nothing changes');
eq(S.smsRebuildCut(['', '', '', ''], 3), ['', '', '', 'batch'], 'one over the limit: the last waits');
eq(S.smsRebuildCut(['lock', 'link', ''], 1), ['lock', 'link', ''], 'a reason that is already there is kept, and it does not use up the limit');
eq(S.smsRebuildCut(['dup', '', 'plan', '', ''], 1), ['dup', '', 'plan', 'batch', 'batch'], 'reasons in between do not count');
eq(S.smsRebuildCut(['', ''], 0), ['batch', 'batch'], 'a limit of zero adds nothing');
eq(S.smsRebuildCut([], 3), [], 'nothing in, nothing out');
const orig = ['', '', ''];
S.smsRebuildCut(orig, 1);
eq(orig, ['', '', ''], 'the list that comes in is not changed');
eq(S.smsRebuildCut(new Array(70).fill(''), S.SMS_AUTO_KEEP).filter(w => w === '').length, 60, 'with the real limit a month of 70 clear purchases adds 60 (the size of the undo list)');
eq(S.smsRebuildCut(new Array(70).fill(''), S.SMS_AUTO_KEEP).filter(w => w === 'batch').length, 10, 'and the other 10 wait');

// ---- what she is told ----
eq(typeof S.smsRebuildText, 'function', 'the text is exported');
const tx = (o) => S.smsRebuildText(Object.assign({ add: 0, wait: 0, dup: 0, trunc: false }, o));
eq(tx({ add: 18, wait: 5, dup: 3 }), 'أضفت 18 عملية من رسائل البنك، و5 عمليات تنتظر مراجعتك، و3 عمليات موجودة أصلاً في الشهر ✓', 'added, waiting and already there');
eq(tx({ add: 18 }), 'أضفت 18 عملية من رسائل البنك ✓', 'only added');
eq(tx({ add: 1 }), 'أضفت 1 عملية من رسائل البنك ✓', 'one: «عملية»');
eq(tx({ add: 2 }), 'أضفت 2 عمليات من رسائل البنك ✓', 'two: «عمليات»');
eq(tx({ add: 10 }), 'أضفت 10 عمليات من رسائل البنك ✓', 'ten: «عمليات»');
eq(tx({ add: 11 }), 'أضفت 11 عملية من رسائل البنك ✓', 'eleven: «عملية»');
eq(tx({ wait: 4 }), '4 عمليات تنتظر مراجعتك', 'only waiting: no tick, nothing was added');
eq(tx({ dup: 2 }), '2 عمليات موجودة أصلاً في الشهر', 'only already there');
eq(tx({}), 'ما لقيت في رسائل البنك عمليات ترجع للشهر', 'nothing at all');
eq(tx({ add: 3, trunc: true }), 'أضفت 3 عمليات من رسائل البنك. فيه رسائل أقدم ما قريتها ✓', 'a long inbox is mentioned');
eq(tx({ trunc: true }), 'ما لقيت في رسائل البنك عمليات ترجع للشهر. فيه رسائل أقدم ما قريتها', 'a long inbox with nothing found');
eq(S.smsRebuildText(null), 'ما لقيت في رسائل البنك عمليات ترجع للشهر', 'no result at all reads as nothing found');
eq(S.smsRebuildText({ add: 'x', wait: NaN, dup: -3 }), 'ما لقيت في رسائل البنك عمليات ترجع للشهر', 'garbage counts read as zero');

// ---- an undo entry whose line the cleanup took out: the purchase is about to be listed again, so the dead entry goes ----
eq(typeof S.smsAlogStale, 'function', 'the stale check is exported');
const ent = (o) => Object.assign({ t: 'new', y: 2026, m: 11, n: 'CARREFOUR', k: 'رسالة بنك 28/11/2026 • 4417 • تلقائي' }, o || {});
const cb = { y: 2026, m: 11 };
const ln = (n, k) => [n, 30.88, 1, 0, k];
eq(S.smsAlogStale(ent(), cb, []), true, 'the month has no lines: the entry is dead');
eq(S.smsAlogStale(ent(), cb, [ln('CARREFOUR', ent().k)]), false, 'its line is still there: the entry stays');
eq(S.smsAlogStale(ent(), cb, [[ 'CARREFOUR', 35, 1, 0, ent().k ]]), false, 'its line is there with an amount she changed: it stays (undo explains why it cannot undo)');
eq(S.smsAlogStale(ent(), cb, [ln('CARREFOUR', 'another note')]), true, 'the same name with another note is another purchase');
eq(S.smsAlogStale(ent(), cb, [ln('HALA', ent().k)]), true, 'the same note under another name is another line');
eq(S.smsAlogStale(ent({ t: undefined }), cb, []), true, 'an entry from 1.15.1 has no type and is a plain line');
['item', 'inc', 'loan', 'pay', 'sal', 'skip', 'fold'].forEach(t => eq(S.smsAlogStale(ent({ t }), cb, []), false, 'an entry of type «' + t + '» is never judged by the plain lines'));
eq(S.smsAlogStale(ent({ m: 10 }), cb, []), false, 'another month is not touched');
eq(S.smsAlogStale(ent({ y: 2025 }), cb, []), false, 'another year is not touched');
eq(S.smsAlogStale(ent(), cb, [null, 5, 'x', ln('CARREFOUR', ent().k)]), false, 'damaged lines in the month do not hide the right one');
eq(S.smsAlogStale(ent(), cb, [null, 5, 'x']), true, 'damaged lines only: dead');
eq(S.smsAlogStale(ent(), cb, null), true, 'no list of lines reads as an empty month');
eq(S.smsAlogStale(null, cb, []), false, 'no entry is not stale');
eq(S.smsAlogStale(ent(), null, []), false, 'no period is not stale');

console.log('\nsms-rebuild: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
