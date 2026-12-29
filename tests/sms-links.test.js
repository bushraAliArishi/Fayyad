// Unit tests for the "links" part of assets/www/sms.js (pure functions, no DOM): a rule she makes with «اربطي كل رسالة مثل هذي»
// (words and names, the shape check of a saved link, which link covers a message, what a link would do and when it may do it by itself,
// the shape check of the undo list). The page's own behaviour (review sheet, undo, months, debts) is tested in uitests/sms-links.ui.test.js.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

// ---- words and names ----
eq(S.smsWn('  First-Imami  Co. '), 'first imami co', 'words: lower case, punctuation and extra spaces gone');
eq(S.smsWn('إحسان') === S.smsWn('احسان') && S.smsWn('مدرسة') === S.smsWn('مدرسه') && S.smsWn('على') === S.smsWn('علي'), true, 'words: hamza, ta marbuta and ya are one spelling');
eq(S.smsWn('عَبْدُالعزيز'), 'عبدالعزيز', 'words: Arabic marks are removed');
eq(S.smsWn('٩٠٠'), '900', 'words: Arabic-Indic digits become digits');
eq(S.smsWn(null) + '|' + S.smsWn(undefined) + '|' + S.smsWn(42), '|' + '|42', 'words: no text is no word');
eq(S.smsWordIn('علي', 'علي محمد عريشي'), true, 'a whole word is found');
eq(S.smsWordIn('علي', 'عليان محمد'), false, 'a part of a longer word is not');
eq(S.smsWordIn('محمد عريشي', 'من3176; علي محمد عريشي'), true, 'a phrase of two words is found');
eq(S.smsWordIn('عريشي محمد', 'علي محمد عريشي'), false, 'the words of a phrase keep their order');
eq(S.smsWordIn('', 'anything'), true, 'an empty word is inside everything');
eq(S.smsWordIn('first imami', 'من0978; First Imami Co Business Services'), true, 'English names ignore letter case');
eq(S.smsBillWord('سداد فاتورة\nالجهة: STC\nمبلغ: SAR 600'), 'stc', 'the biller of a bill: STC');
eq(S.smsBillWord('فاتورة موبايلي'), 'موبايلي', 'the biller of a bill: Mobily in Arabic');
eq(S.smsBillWord('سداد فاتورة SADAD رقم 12'), '', 'a bill with no known biller has no word');
eq(S.smsBillWord('stcpay purchase'), '', 'a word that only starts like a biller is not a biller');

// ---- the groups her senders belong to (a first guess) ----
eq(['Ehsan', 'ehsan', 'احسان', 'إحسان'].map(S.smsSenderGroup), ['give', 'give', 'give', 'give'], 'sender group: charity');
eq(['Tabby', 'TAMARA', 'تابي', 'تمارا'].map(S.smsSenderGroup), ['inst', 'inst', 'inst', 'inst'], 'sender group: instalment companies');
eq(['900', '٩٠٠', 'STC', 'stc'].map(S.smsSenderGroup), ['bills', 'bills', 'bills', 'bills'], 'sender group: the phone company');
eq(['AlRajhiBank', 'STC Bank', 'alinma', '9000', ''].map(S.smsSenderGroup), ['', '', '', '', ''], 'sender group: banks and other numbers have none');

// ---- the shape of a saved link ----
const L1 = { id: 'k1', k: 'in', src: 'alrajhibank', sub: 'deposit', w: 'عبدالعزيز عريشي', a: 'loan', who: 'عبدالعزيز', at: 1 };
const good = (o) => Object.assign({}, L1, o);
eq(S.smsLinkOk(L1), true, 'a loan link is valid');
eq(S.smsLinkOk(good({ a: 'sal', who: undefined, w: 'first imami', nm: undefined })), true, 'a salary link is valid');
eq(S.smsLinkOk(good({ k: 'out', a: 'item', it: 'i7', itn: 'اشتراك', who: undefined })), true, 'an item link is valid (item id as text)');
eq(S.smsLinkOk(good({ k: 'out', a: 'item', it: 7, itn: 'اشتراك', who: undefined })), true, 'an item link is valid (item id as number)');
eq(S.smsLinkOk(good({ k: 'out', a: 'new', nm: 'صدقة', c: 1, g: 'give', w: '', sub: 'purchase', who: undefined })), true, 'a link by kind only (no word) is valid');
eq(S.smsLinkOk(good({ k: 'out', a: 'pay', who: 'عبدالعزيز' })), true, 'a repayment link is valid');
eq(S.smsLinkOk(good({ a: 'skip', who: undefined })), true, 'a skip link is valid');
const bad = {
  'null': null, 'a string': 'x', 'an array': [], 'no id': good({ id: undefined }), 'empty id': good({ id: '' }), 'long id': good({ id: 'x'.repeat(41) }),
  'bad direction': good({ k: 'both' }), 'bad direction (ignore)': good({ k: 'both', a: 'skip', who: undefined }), 'a direction that is only for own accounts': good({ k: 'own', a: 'skip', who: undefined }), 'no sender': good({ src: '' }), 'long sender': good({ src: 'x'.repeat(61) }),
  'no word and no kind': good({ w: '', sub: undefined }), 'long word': good({ w: 'x'.repeat(81) }), 'word not text': good({ w: 5 }),
  'unknown action': good({ a: 'delete' }), 'inherited action': good({ a: 'constructor' }), 'proto action': good({ a: '__proto__' }),
  'salary going out': good({ k: 'out', a: 'sal' }), 'item coming in': good({ a: 'item', it: 'i1', itn: 'x' }), 'loan going out': good({ k: 'out', a: 'loan' }),
  'ask not 0/1': good({ ask: 2 }), 'time not a number': good({ at: 'now' }), 'long name': good({ nm: 'x'.repeat(61) }),
  'item without id': good({ k: 'out', a: 'item', who: undefined }), 'item id empty': good({ k: 'out', a: 'item', it: '', who: undefined }),
  'long person': good({ who: 'x'.repeat(61) }), 'person not text': good({ who: 5 }),
  'loan without a person': good({ who: undefined }), 'loan with a blank person': good({ who: '   ' }),
  'type out of range': good({ k: 'out', a: 'new', c: 5, who: undefined }), 'type not whole': good({ k: 'out', a: 'new', c: 1.5, who: undefined }),
  'group with markup': good({ k: 'out', a: 'new', g: '<b>', who: undefined }), 'group too long': good({ k: 'out', a: 'new', g: 'abcdefghijklmn', who: undefined })
};
Object.keys(bad).forEach(k => eq(S.smsLinkOk(bad[k]), false, 'a link with ' + k + ' is refused'));

// ---- which link covers a message ----
const msg = (o) => Object.assign({ kind: 'in', sub: 'deposit', src: 'AlRajhiBank', mer: 'عبدالعزيز عريشي', raw: 'حوالة داخلية واردة بـSR 100', amt: 100, cur: 'SAR', ts: 1e12 }, o);
eq(S.smsLinkHit(L1, msg()), true, 'hit: same sender (any letter case), kind and name');
eq(S.smsLinkHit(L1, msg({ src: 'alrajhibank' })) && S.smsLinkHit(L1, msg({ src: 'ALRAJHIBANK' })), true, 'hit: the sender is compared in lower case');
eq(S.smsLinkHit(L1, msg({ src: 'BankAlbilad' })), false, 'no hit: another sender');
eq(S.smsLinkHit(L1, msg({ kind: 'out' })), false, 'no hit: the other direction');
eq(S.smsLinkHit(L1, msg({ mer: 'علي محمد عريشي' })), false, 'no hit: another person');
eq(S.smsLinkHit(L1, msg({ src: '' })), false, 'no hit: pasted text has no sender and is never covered');
eq(S.smsLinkHit(L1, msg({ src: undefined })), false, 'no hit: a message without a sender field');
eq(S.smsLinkHit(L1, msg({ mer: '', raw: 'حوالة من عبدالعزيز عريشي' })), true, 'hit: the name may be in the message text when the reader found no merchant');
eq(S.smsLinkHit(null, msg()) || S.smsLinkHit(L1, null), false, 'no hit: nothing to compare');
const Lk = good({ w: '', sub: 'bill', k: 'out', a: 'new', nm: 'STC', who: undefined, src: '900' });
eq(S.smsLinkHit(Lk, msg({ kind: 'out', sub: 'bill', src: '900', mer: '' })), true, 'hit: a link by kind covers every message of that kind from the sender');
eq(S.smsLinkHit(Lk, msg({ kind: 'out', sub: 'purchase', src: '900', mer: '' })), false, 'no hit: a link by kind does not cover another kind');
const A = good({ id: 'a', w: 'عريشي', at: 1 }), B = good({ id: 'b', w: 'عبدالعزيز عريشي', at: 1 }), C = good({ id: 'c', w: 'عبدالعزيز عريشي', at: 5 });
eq(S.smsLinkFor([A, B], msg()).id, 'b', 'several links: the longest word wins');
eq(S.smsLinkFor([B, C], msg()).id, 'c', 'several links of the same length: the newest wins');
eq(S.smsLinkFor([A], msg({ mer: 'سارة' })), null, 'no link covers an unrelated message');
eq(S.smsLinkFor(undefined, msg()), null, 'no links at all');

// ---- what a link would do, and whether it may do it without asking ----
const env = (o) => Object.assign({ year: true, locked: false, dup: '', sal: 8012.5, item: null, owe: 0 }, o);
const plan = (L, p, e) => S.smsLinkPlan(L, p, e);
const why = (L, p, e) => plan(L, p, e).why;
const LS = good({ id: 's', a: 'sal', who: undefined, w: 'first imami' }), LI = good({ id: 'i', a: 'inc', nm: 'دخل', who: undefined }), LL = L1;
const LT = good({ id: 't', k: 'out', a: 'item', it: 'i7', itn: 'اشتراك', who: undefined, sub: 'purchase', w: 'netflix' });
const LN = good({ id: 'n', k: 'out', a: 'new', nm: 'صدقة', c: 1, g: 'give', who: undefined });
const LP = good({ id: 'p', k: 'out', a: 'pay', who: 'عبدالعزيز' });
const LX = good({ id: 'x', a: 'skip', who: undefined });
eq(plan(LS, msg({ amt: 8012.5 }), env()).ok && plan(LS, msg({ amt: 8012.5 }), env()).same, true, 'salary: the same amount as the month salary is ignored by itself');
eq(plan(LS, msg({ amt: 8012.9 }), env()).ok, true, 'salary: less than one riyal of difference is the same salary');
eq(why(LS, msg({ amt: 9000 }), env()), 'diff', 'salary: a different amount waits (and says so)');
eq(plan(LS, msg({ amt: 9000 }), env()).set, true, 'salary: a different amount would change the month salary');
eq(why(LS, msg({ amt: 9000 }), env({ locked: true })), 'lock', 'salary: a different amount in a closed month waits');
eq(plan(LS, msg({ amt: 8012.5 }), env({ locked: true })).ok, true, 'salary: the same amount in a closed month is still just ignored');
eq(why(LS, msg({ amt: 9000, cur: 'USD' }), env()), 'cur', 'salary: another currency waits');
eq([plan(LI, msg(), env()).ok, why(LI, msg({ amt: 3001 }), env()), why(LI, msg(), env({ locked: true })), why(LI, msg(), env({ year: false })), why(LI, msg({ dp: 'x' }), env()), why(LI, msg({ cur: 'EUR' }), env()), why(LI, msg({ amt: 0 }), env())],
  [true, 'amt', 'lock', 'noyr', 'dp', 'cur', 'amt'], 'income: ok, over the limit, closed month, no year, two senders, other currency, no amount');
eq([plan(LL, msg(), env()).ok, why(LL, msg({ amt: 3001 }), env()), why(LL, msg(), env({ locked: true }))], [true, 'amt', 'lock'], 'loan: ok, over the limit, closed month');
eq(plan(LT, msg({ kind: 'out', amt: 45 }), env({ item: { found: true, paid: false, amt: 45 } })).ok, true, 'item: found, unpaid, the amount fits');
eq(why(LT, msg({ kind: 'out', amt: 45 }), env({ item: { found: true, paid: true, amt: 45 } })), 'paid', 'item: already paid this month waits');
eq(why(LT, msg({ kind: 'out', amt: 45 }), env({ item: { found: false } })), 'noitem', 'item: not found waits');
eq(why(LT, msg({ kind: 'out', amt: 45 }), env({ item: null })), 'noitem', 'item: no information waits');
eq(why(LT, msg({ kind: 'out', amt: 60 }), env({ item: { found: true, paid: false, amt: 45 } })), 'over', 'item: more than the amount of the item waits (the extra needs her decision)');
eq(plan(LT, msg({ kind: 'out', amt: 30 }), env({ item: { found: true, paid: false, amt: 45 } })).ok, true, 'item: less than the amount of the item is fine');
eq([why(LN, msg({ kind: 'out' }), env()), why(LN, msg({ kind: 'out' }), env({ dup: 'قهوة' }))], ['', 'dup'], 'new expense: waits when an equal one is already in the month');
eq([why(LP, msg({ kind: 'out', amt: 100 }), env({ owe: 100 })), why(LP, msg({ kind: 'out', amt: 100 }), env({ owe: 60 })), why(LP, msg({ kind: 'out', amt: 100 }), env({ owe: undefined }))], ['', 'owe', 'owe'], 'repayment: only when she owes at least that much');
eq(why(LP, msg({ kind: 'out', amt: 100 }), env({ owe: 100, locked: true })), 'lock', 'repayment: not into a closed month');
eq([plan(LX, msg(), env({ locked: true })).ok, plan(LX, msg(), env({ year: false })).ok, plan(LX, msg({ cur: 'EUR', amt: 0 }), env()).ok], [true, true, true], 'skip: always allowed');
eq(why(good({ ask: 1 }), msg(), env()), 'ask', 'a link she made with "ask me each time" never acts by itself');
eq(why(good({ ask: 1 }), msg({ amt: 5000 }), env()), 'amt', 'a link with "ask" that also has a real problem names the problem');
eq(plan(LL, msg(), undefined).why, 'noyr', 'no facts about her months: it waits');
eq(S.smsOwnPlan().ok && S.smsOwnPlan().t === 'skip', true, 'a move between her own accounts is always ignored');

// ---- when the switch lets it act ----
const ctx = (o) => Object.assign({ on: true, from: 1000, full: false }, o);
const mp = (o) => msg(Object.assign({ ts: 2000 }, o));
const ok1 = plan(LL, mp(), env());
eq(S.smsLinkAutoWhy(mp(), ok1, ctx()), '', 'the switch is on, the message is newer than the switch, the plan is fine: it acts');
eq(S.smsLinkAutoWhy(mp(), ok1, ctx({ on: false })), 'off', 'the switch is off: nothing acts by itself');
eq(S.smsLinkAutoWhy(mp({ chk: 1 }), ok1, ctx()), 'seen', 'looked at once: never again');
eq(S.smsLinkAutoWhy(mp({ noauto: 1 }), ok1, ctx()), 'undone', 'undone by her: never by itself again');
eq(S.smsLinkAutoWhy(mp({ src: '' }), ok1, ctx()), 'pasted', 'pasted text never acts by itself');
eq(S.smsLinkAutoWhy(mp({ ts: 500 }), ok1, ctx()), 'old', 'a message from before she turned the switch on never acts by itself');
eq(S.smsLinkAutoWhy(mp(), ok1, ctx({ from: 0 })) + S.smsLinkAutoWhy(mp(), ok1, ctx({ from: NaN })), 'oldold', 'a switch without a start moment never acts');
eq([S.smsLinkAutoWhy(mp({ ts: 999 }), ok1, ctx()), S.smsLinkAutoWhy(mp({ ts: 1000 }), ok1, ctx())], ['old', ''], 'one millisecond before the switch waits, the very moment of the switch counts as after it');
eq(S.smsLinkAutoWhy(mp(), null, ctx()), 'nolink', 'no link: nothing to do');
eq(S.smsLinkAutoWhy(mp(), plan(LL, mp({ amt: 5000 }), env()), ctx()), 'amt', 'the reason of the plan is the reason it waits');
eq(S.smsLinkAutoWhy(mp(), ok1, ctx({ full: true })), 'batch', 'after 20 in one look the rest wait');
eq(S.smsLinkAutoWhy(mp(), S.smsOwnPlan(), ctx({ full: true })), '', 'ignoring a move between her accounts is not limited by the batch');
eq(S.smsLinkAutoWhy(mp(), plan(LS, mp({ amt: 8012.5 }), env()), ctx({ full: true })), '', 'ignoring the usual salary is not limited by the batch');

// ---- the instruction a link gives ----
eq(S.smsLinkOpts(LX, mp(), plan(LX, mp(), env())), { v: 'skip' }, 'options: skip');
eq(S.smsLinkOpts(LS, mp({ amt: 8012.5 }), plan(LS, mp({ amt: 8012.5 }), env())), { v: 'sal', amt: 8012.5, setSal: false }, 'options: the usual salary is only ignored');
eq(S.smsLinkOpts(LS, mp({ amt: 9000 }), plan(LS, mp({ amt: 9000 }), env())), { v: 'sal', amt: 9000, setSal: true }, 'options: another salary sets the month salary');
eq(S.smsLinkOpts(LI, mp(), null), { v: 'inc', name: 'دخل', amt: 100 }, 'options: income');
eq(S.smsLinkOpts(LL, mp(), null), { v: 'loan', who: 'عبدالعزيز', name: 'عبدالعزيز', amt: 100 }, 'options: a loan from a person');
eq(S.smsLinkOpts(LT, mp({ kind: 'out', amt: 45 }), null), { v: 'i:i7', amt: 45, learn: false }, 'options: mark an item paid');
eq(S.smsLinkOpts(LN, mp({ kind: 'out', amt: 20 }), null), { v: 'new', name: 'صدقة', amt: 20, c: 1, g: 'give', learn: false }, 'options: a new expense');
eq(S.smsLinkOpts(LP, mp({ kind: 'out', amt: 20 }), null), { v: 'pay', who: 'عبدالعزيز', name: 'عبدالعزيز', amt: 20 }, 'options: a repayment');

// ---- a short number reads the same in Latin and in Arabic digits ----
eq(S.smsSrcKey('٩٠٠'), '900', 'sender: Arabic digits become Latin digits');
eq(S.smsSrcKey(' AlRajhiBank '), 'alrajhibank', 'sender: lower case, no spaces around');
eq(S.smsLinkHit(good({ src: '900', w: '', sub: 'bill', k: 'out', a: 'new', nm: 'STC', who: undefined }), msg({ kind: 'out', sub: 'bill', src: '٩٠٠', mer: 'STC' })), true, 'sender: a link of «900» covers a message that comes from «٩٠٠»');
eq(S.smsLinkHit(good({ src: '900', w: '', sub: 'bill', k: 'out', a: 'new', nm: 'STC', who: undefined }), msg({ kind: 'out', sub: 'bill', src: '9000', mer: 'STC' })), false, 'sender: «9000» is another sender');
eq(S.smsLinkHit(good({ src: '900', w: '', sub: 'bill', k: 'out', a: 'new', nm: 'STC', who: undefined }), msg({ kind: 'out', sub: 'bill', src: 0, mer: 'STC' })) || S.smsLinkHit(good({ src: '900', w: '', sub: 'bill', k: 'out', a: 'new', nm: 'STC', who: undefined }), msg({ kind: 'out', sub: 'bill', src: 900, mer: 'STC' })), false, 'sender: a number instead of a text is never covered (not even 900 for «900»)');

// ---- which loan an outgoing transfer probably pays back ----
const DB1 = [{ who: 'عبدالعزيز عريشي', left: 150 }, { who: 'بابا', left: 200 }];
const out = (o) => msg(Object.assign({ kind: 'out', sub: 'transfer', mer: 'عبدالعزيز عريشي', raw: 'Outgoing Transfer SAR 120.00 To: عبدالعزيز عريشي' }, o));
eq((S.smsDebtorFor(out(), DB1, []) || {}).who, 'عبدالعزيز عريشي', 'repayment: the loan has the same name as the one in the message');
eq((S.smsDebtorFor(out({ mer: 'عبد العزيز عريشي' }), DB1, []) || {}).who, 'عبدالعزيز عريشي', 'repayment: a name that only differs by a space is the same person (1.16.1: the bank prints «عبدالاله», her loan says «عبد الاله»)');
eq((S.smsDebtorFor(out({ mer: 'عبدالعزيز الحربي' }), DB1, []) || {}).who, undefined, 'repayment: the same first name with another family name is not the loan of «عبدالعزيز عريشي»');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, []) || {}).who, undefined, 'repayment: the loan «بابا» is not guessed from his full name alone');
const dadLink = good({ id: 'dad', w: 'علي محمد عريشي', a: 'loan', who: 'بابا' });
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [dadLink]) || {}).who, 'بابا', 'repayment: «بابا» is found through the loan link of his full name');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), [{ who: 'عبدالعزيز عريشي', left: 5 }], [dadLink]) || {}).who, undefined, 'repayment: a link whose loan is gone (or paid) suggests nothing');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [good({ id: 'd2', w: 'علي محمد عريشي', a: 'inc', nm: 'بابا', who: undefined })]) || {}).who, undefined, 'repayment: an income link is not a loan link');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [good({ id: 'd3', w: 'علي محمد عريشي', k: 'out', a: 'pay', who: 'بابا' })]) || {}).who, undefined, 'repayment: only a link of money that came in counts');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [good({ id: 'd5', w: 'علي محمد عريشي', a: 'inc', nm: 'بابا', who: 'بابا' })]) || {}).who, undefined, 'repayment: a link that is not a loan link never names a person, even when a name was left on it');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [good({ id: 'd6', w: 'علي محمد عريشي', k: 'out', a: 'loan', who: 'بابا' })]) || {}).who, undefined, 'repayment: a loan link of money going out (it cannot be saved like that) is not used');
eq((S.smsDebtorFor(out({ mer: 'علي محمد عريشي', raw: 'To: علي محمد عريشي' }), DB1, [good({ id: 'd4', w: '', sub: 'deposit', a: 'loan', who: 'بابا' })]) || {}).who, undefined, 'repayment: a link with no word (every deposit) is never used to guess a person');
eq(S.smsDebtorFor(out({ mer: '' }), DB1, [dadLink]), null, 'repayment: a message without a name suggests nothing');
eq(S.smsDebtorFor(out(), null, [dadLink]), null, 'repayment: no list of loans, no suggestion');
eq((S.smsDebtorFor(out(), DB1, 'x') || {}).who, 'عبدالعزيز عريشي', 'repayment: links that are not a list are ignored');

// ---- the undo list: what a saved entry must look like (a backup or an older version can carry anything) ----
const P0 = { h: 'h1', ts: 1e12, amt: 10, kind: 'out' };
const E = (o) => Object.assign({ p: P0, y: 2026, m: 12, n: 'x', a: 10, k: 'note', at: 1, u: 0 }, o);
const cell = { y: 2026, m: 12, id: 'i1', was: [10, 0], now: [10, 1], au: 0 };
eq(S.smsAutoOk(E()), true, 'undo entry of 1.15.1 (no type) is a new expense');
eq(S.smsAutoOk(E({ t: 'new' })) && S.smsAutoOk(E({ t: 'pay', r: { pays: [{ did: 'd1', a: 10, d: '2026-12-01' }] } })), true, 'new and repayment entries are fine');
eq(S.smsAutoOk(E({ t: 'item', r: { cells: [cell] } })) && S.smsAutoOk(E({ t: 'item', r: { cells: [Object.assign({}, cell, { was: null })] } })), true, 'an item entry with its cells is fine (a cell that did not exist before is fine)');
eq(S.smsAutoOk(E({ t: 'inc', p: Object.assign({}, P0, { kind: 'in' }) })) && S.smsAutoOk(E({ t: 'loan', p: Object.assign({}, P0, { kind: 'in' }), r: { did: 'd9' } })), true, 'income and loan entries are fine');
eq(S.smsAutoOk(E({ t: 'sal', p: Object.assign({}, P0, { kind: 'in' }) })) && S.smsAutoOk(E({ t: 'sal', p: Object.assign({}, P0, { kind: 'in' }), r: { set: true, was: null, now: 9000 } })), true, 'a salary entry: ignored, or the month salary was set');
eq(S.smsAutoOk(E({ t: 'skip', p: Object.assign({}, P0, { kind: 'own' }) })) && S.smsAutoOk(E({ t: 'skip' })), true, 'an ignored message of any kind is fine');
const badE = {
  'no entry': undefined, 'a string': 'x', 'no name': E({ n: undefined }), 'no note': E({ k: undefined }), 'month 13': E({ m: 13 }), 'amount not a number': E({ a: '10' }), 'no message': E({ p: undefined }),
  'message without hash': E({ p: { ts: 1, amt: 1, kind: 'out' } }), 'unknown type': E({ t: 'delete' }), 'inherited type': E({ t: 'constructor' }), 'proto type': E({ t: '__proto__' }),
  'income going out': E({ t: 'inc' }), 'new expense that came in': E({ p: Object.assign({}, P0, { kind: 'in' }) }), 'item without cells': E({ t: 'item' }), 'item with no cell': E({ t: 'item', r: { cells: [] } }),
  'item with nine cells': E({ t: 'item', r: { cells: Array(9).fill(cell) } }), 'cell with a bad month': E({ t: 'item', r: { cells: [Object.assign({}, cell, { m: 0 })] } }),
  'cell with a long amount list': E({ t: 'item', r: { cells: [Object.assign({}, cell, { now: [1, 2, 3, 4] })] } }), 'cell without now': E({ t: 'item', r: { cells: [Object.assign({}, cell, { now: undefined })] } }),
  'loan without its debt': E({ t: 'loan', p: Object.assign({}, P0, { kind: 'in' }) }), 'loan with an empty id': E({ t: 'loan', p: Object.assign({}, P0, { kind: 'in' }), r: { did: '' } }),
  'repayment without payments': E({ t: 'pay' }), 'repayment with a bad payment': E({ t: 'pay', r: { pays: [{ did: 'd1', a: 'x', d: '2026-12-01' }] } }), 'salary record that is not a record': E({ t: 'sal', p: Object.assign({}, P0, { kind: 'in' }), r: { set: false, now: 1 } })
};
Object.keys(badE).forEach(k => eq(S.smsAutoOk(badE[k]), false, 'an undo entry with ' + k + ' is refused'));


// ---- 1.20.0: a loan or extra income that counts in the pay period after the message's ----
const LNX = good({ nx: 1 }), INX = good({ a: 'inc', nm: 'بابا', who: undefined, nx: 1 });
eq([S.smsLinkOk(LNX), S.smsLinkOk(INX)], [true, true], 'next period: a loan link and an income link may carry nx');
const badNx = { 'nx on a salary link': good({ a: 'sal', who: undefined, nx: 1 }), 'nx on an item link': good({ k: 'out', a: 'item', it: 'i1', itn: 'x', who: undefined, nx: 1 }), 'nx on a new-expense link': good({ k: 'out', a: 'new', who: undefined, nx: 1 }), 'nx 2': good({ nx: 2 }), 'nx true': good({ nx: true }), 'nx 0': good({ nx: 0 }), 'nx as text': good({ nx: '1' }) };
Object.keys(badNx).forEach(k => eq(S.smsLinkOk(badNx[k]), false, 'next period: a link with ' + k + ' is refused'));
eq(S.smsLinkOpts(LNX, mp(), null), { v: 'loan', who: 'عبدالعزيز', name: 'عبدالعزيز', amt: 100, nx: 1 }, 'next period: a loan link hands nx to the apply step');
eq(S.smsLinkOpts(INX, mp(), null), { v: 'inc', name: 'بابا', amt: 100, nx: 1 }, 'next period: so does an income link');
eq(S.smsLinkOpts(LL, mp(), null).nx, undefined, 'next period: a link without nx makes options without it');
eq([S.smsLinkLabel(LNX).indexOf('الفترة اللي بعدها') > 0, S.smsLinkLabel(LL).indexOf('الفترة اللي بعدها') < 0], [true, true], 'next period: the label of the link says so (only when it counts there)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
