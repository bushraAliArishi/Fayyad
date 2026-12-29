// Unit tests for the rule that decides whether ONE bank message may be added to a month by itself (assets/www/sms.js, "the switch").
// The rule is pure: it gets the message and a few facts about her months (ctx) and answers '' (may be added) or the reason it waits for her.
// The parts that touch the page (adding the entry, the undo list, the settings) are covered by uitests/sms-auto.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

const FROM = 1000000;
const msg = (o) => Object.assign({ src: 'AlRajhiBank', ts: FROM + 5000, kind: 'out', sub: 'purchase', cur: 'SAR', amt: 62.5, mer: 'Panda', h: 'h1' }, o || {});
const ctx = (o) => Object.assign({ on: true, from: FROM, year: true, locked: false, dup: false, plan: false, link: false, full: false }, o || {});
const why = (p, c) => S.smsAutoWhy(msg(p), ctx(c));

// ---- the limits are what the settings text promises ----
eq(S.SMS_AUTO_MAX, 3000, 'a purchase above 3000 riyals is always looked at by her');
eq(S.SMS_AUTO_BATCH, 20, 'at most 20 additions in one look at the inbox');
eq(S.SMS_AUTO_KEEP, 60, 'the undo list keeps the last 60 (1.16.0: it also lists links and ignored messages)');

// ---- the one case that is added ----
eq(why(), '', 'a plain riyal purchase from the inbox, after the switch was turned on, in an open month, is added');
eq(why({ ts: FROM }), '', 'a message that arrived at the very moment of the switch counts as after it');
eq(why({ amt: 3000 }), '', '3000 riyals exactly is still added');
eq(why({ mer: 'AB' }), '', 'a two-letter merchant name is enough');
eq(why({ mer: 'مطعم البيك' }), '', 'an Arabic merchant name is enough');

// ---- every other case waits, and says why ----
eq(why({}, { on: false }), 'off', 'switch off: nothing is added');
eq(why({}, { on: undefined }), 'off', 'switch missing: nothing is added');
eq(S.smsAutoWhy(msg(), null), 'off', 'no context: nothing is added');
eq(why({ chk: 1 }), 'seen', 'a message already looked at is never looked at again');
eq(why({ noauto: 1 }), 'undone', 'a message she took back goes to review for good');
eq(why({ src: '' }), 'pasted', 'pasted or shared text (no sender) always waits');
eq(why({ src: undefined }), 'pasted', 'no sender field: waits');
eq(why({ src: 5 }), 'pasted', 'a sender that is not text: waits');
eq(why({ ts: FROM - 1 }), 'old', 'a message from before the switch waits');
eq(why({}, { from: 0 }), 'old', 'no switch-on time recorded: nothing is added');
eq(why({}, { from: undefined }), 'old', 'switch-on time missing: nothing is added');
eq(why({}, { from: '1000000' }), 'old', 'switch-on time as text: nothing is added');
eq(why({ ts: '1005000' }), 'old', 'message time as text: waits');
eq(why({ ts: NaN }), 'old', 'message time NaN: waits');
['atm', 'transfer', 'bill', 'refund', 'salary', 'deposit'].forEach(sub => eq(why({ sub }), 'kind', sub + ' waits'));
eq(why({ kind: 'in', sub: 'purchase' }), 'kind', 'money coming in waits even if it says purchase');
eq(why({ cur: 'USD' }), 'cur', 'a foreign currency waits');
eq(why({ cur: '' }), 'cur', 'no currency waits');
eq(why({ amt: 3000.01 }), 'amt', 'just above the limit waits');
eq(why({ amt: 0 }), 'amt', 'zero waits');
eq(why({ amt: -5 }), 'amt', 'a negative amount waits');
eq(why({ amt: NaN }), 'amt', 'NaN waits');
eq(why({ amt: Infinity }), 'amt', 'infinity waits');
eq(why({ amt: '62.5' }), 'amt', 'an amount stored as text waits');
eq(why({ mer: '' }), 'mer', 'no merchant name waits');
eq(why({ mer: '  ' }), 'mer', 'a blank merchant name waits');
eq(why({ mer: 'A' }), 'mer', 'a one-letter merchant name waits');
eq(why({ mer: undefined }), 'mer', 'a missing merchant name waits');
eq(why({ mer: { x: 1 } }), 'mer', 'a merchant name that is not text waits');
eq(why({ dp: 'STC Pay' }), 'dp', 'the same purchase reported by another sender waits');
eq(why({}, { year: false }), 'noyr', 'a year the app does not have waits');
eq(why({}, { locked: true }), 'lock', 'a closed month waits');
eq(why({}, { dup: true }), 'dup', 'something already paid with the same amount waits');
eq(why({}, { plan: true }), 'plan', 'an installment plan match waits');
eq(why({}, { link: true }), 'link', 'a match with an existing item waits');
eq(why({}, { full: true }), 'batch', 'when the batch is full the rest wait');

// ---- the first reason wins ----
eq(why({ cur: 'USD', amt: 99999 }, { on: false }), 'off', 'off comes before everything');
eq(why({ chk: 1, noauto: 1 }), 'seen', 'seen before undone');
eq(why({ src: '', ts: 1 }), 'pasted', 'pasted before old');
eq(why({ kind: 'in', cur: 'USD' }), 'kind', 'kind before currency');
eq(why({ amt: 5000 }, { locked: true, dup: true, full: true }), 'amt', 'amount before the month checks');
eq(why({}, { locked: true, dup: true }), 'lock', 'closed month before duplicate');

// ---- the noun after a count ----
eq([1, 2, 3, 10, 11, 12, 20, 100].map(n => S.smsOpsWord(n)), ['عملية', 'عمليات', 'عمليات', 'عمليات', 'عملية', 'عملية', 'عملية', 'عملية'], 'counts: 1 عملية, 2-10 عمليات, 11 and more عملية');

// ---- the saved list: only what can be shown and undone ----
const entry = (o) => Object.assign({ p: msg(), y: 2026, m: 12, n: 'Panda', a: 62.5, k: 'k', at: 1, u: 0 }, o || {});
eq(S.smsAutoOk(entry()), true, 'a normal entry is kept');
eq(S.smsAutoOk(null), false, 'null is dropped');
eq(S.smsAutoOk('x'), false, 'text is dropped');
eq(S.smsAutoOk(entry({ p: null })), false, 'no suggestion inside: dropped');
eq(S.smsAutoOk(entry({ p: 'x' })), false, 'suggestion that is text: dropped');
eq(S.smsAutoOk(entry({ p: msg({ kind: 'in' }) })), false, 'suggestion that is not a purchase out: dropped');
eq(S.smsAutoOk(entry({ p: msg({ ts: 'x' }) })), false, 'suggestion without a time: dropped');
eq(S.smsAutoOk(entry({ p: msg({ amt: '5' }) })), false, 'suggestion amount as text: dropped');
eq(S.smsAutoOk(entry({ p: msg({ h: 5 }) })), false, 'suggestion id not text: dropped');
eq(S.smsAutoOk(entry({ m: 0 })), false, 'month 0: dropped');
eq(S.smsAutoOk(entry({ m: 13 })), false, 'month 13: dropped');
eq(S.smsAutoOk(entry({ y: '2026' })), false, 'year as text: dropped');
eq(S.smsAutoOk(entry({ a: NaN })), false, 'amount NaN: dropped');
eq(S.smsAutoOk(entry({ n: 5 })), false, 'name not text: dropped');
eq(S.smsAutoOk(entry({ k: undefined })), false, 'no note: dropped');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
