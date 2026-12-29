// Unit tests for the 1.17.1 parts of assets/www/sms.js that are pure functions (no DOM, no page data): her list of OTHER accounts («حساباتي الثانية»).
// A transfer from one of her accounts to another of hers (at another bank) reads as money out in one message and as money in (or as spending) in the next. She lists her own accounts:
// a name as the messages write it, or the last digits of an account. A transfer or a deposit whose OTHER side is one of them is handled like a move between her own accounts.
// These are the rules for that:
//  - what may be written in the list (a name of two words or more, or 4 digits or more; nothing else) and how the saved list is cleaned
//  - which part of a message is "the other side" (what follows «إلى / to» for money out, «من / from» for money in)
//  - when a message names one of her accounts there (digits stand alone, every word of a name, only a transfer out or a deposit in, never the account the message is about)
//  - what is remembered when a message is read as hers, how undo gives it back, and what the saved log accepts
// The settings block, the sweep of waiting messages, the review list and undo are tested in uitests/sms-mine.ui.test.js.
// The names and numbers below are made up.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }

// ---- what may be written in the list ----
const P = (x) => S.smsMineParse(x);
eq(P('0893'), { ok: true, t: 'd', d: '0893', e: '0893' }, 'parse: 4 digits are an account');
eq(P('٠٨٩٣'), { ok: true, t: 'd', d: '0893', e: '0893' }, 'parse: Arabic-Indic digits are read as the same digits');
eq(P(' **0893 '), { ok: true, t: 'd', d: '0893', e: '**0893' }, 'parse: stars and spaces around the digits are kept in the entry and left out of the digits');
eq(P('1234 5678 9012'), { ok: true, t: 'd', d: '123456789012', e: '1234 5678 9012' }, 'parse: digits written in groups are one number');
eq(P('123'), { ok: false, why: 'short' }, 'parse: 3 digits are too few');
eq(P('1234567890123456789012345'), { ok: false, why: 'long' }, 'parse: 25 digits are too many');
eq(P('Noura Alharbi'), { ok: true, t: 'w', w: 'noura alharbi', e: 'Noura Alharbi' }, 'parse: two words are a name');
eq(P('  Noura    Alharbi  '), { ok: true, t: 'w', w: 'noura alharbi', e: 'Noura Alharbi' }, 'parse: spaces are collapsed in the entry');
eq(P('نورة بنت علي الحربي').ok, true, 'parse: an Arabic name of four words');
eq(P('نورة'), { ok: false, why: 'one' }, 'parse: one word alone could be a shop or a person with the same first name');
eq(P('SA0380000000608010167519'), { ok: true, t: 'w', w: 'sa0380000000608010167519', e: 'SA0380000000608010167519' }, 'parse: an IBAN may stand alone');
eq(P('Noura1234'), { ok: false, why: 'one' }, 'parse: a word with a number in it is still one word');
eq(P('AB12'), { ok: false, why: 'one' }, 'parse: letters and digits that are too short for an IBAN are one word');
eq(P('SA03 8000 0000 6080 1016 7519').ok, true, 'parse: an IBAN written in groups');
eq(P('نورة ع'), { ok: false, why: 'short' }, 'parse: a word of one letter is refused');
eq(P(''), { ok: false, why: 'empty' }, 'parse: nothing');
eq(P('   '), { ok: false, why: 'empty' }, 'parse: only spaces');
eq(P('---'), { ok: false, why: 'empty' }, 'parse: only marks');
eq([P(null), P(undefined), P(5), P({}), P(['0893'])].map((r) => r.why), ['empty', 'empty', 'empty', 'empty', 'empty'], 'parse: a value that is not text is refused');
eq(P('x'.repeat(41)), { ok: false, why: 'long' }, 'parse: more than 40 letters are refused');
eq(P('ab '.repeat(13).trim()).ok, true, 'parse: 38 letters in short words are fine');

// ---- the saved list ----
const C = (a) => S.smsMineClean(a);
eq(C(['0893', ' 0893 ', 'Noura Alharbi', 'noura  alharbi', 'x', 5, null, '٠٨٩٣', 'NOURA ALHARBI']), ['0893', 'Noura Alharbi'], 'clean: good entries only, each one once (digits in any script, a name in any case or spacing)');
eq(C([]), [], 'clean: an empty list stays empty');
eq([C(undefined), C(null), C('0893'), C({ 0: '0893' }), C(5)], [[], [], [], [], []], 'clean: anything that is not a list is an empty list');
const many = Array.from({ length: 25 }, (_, i) => String(1000 + i));
eq([C(many).length, C(many)[0], C(many)[19], S.SMS_MINE_MAX], [20, '1005', '1024', 20], 'clean: the newest 20 stay');
const raw0 = ['0893', 'Noura Alharbi', 'x'], j0 = JSON.stringify(raw0);
C(raw0);
eq(JSON.stringify(raw0), j0, 'clean: the list it is given is not changed');
eq(C(['Noura Alharbi', '0893', 'Noura Alharbi']), ['Noura Alharbi', '0893'], 'clean: the first of two equal entries stays, in its place');
eq(C(['نورة الحربي', 'الحربي نورة', 'نوره الحربي']), ['نورة الحربي'], 'clean: the same words in another order (or with ة / ه) are one entry, because they match the same messages');
eq(C(['Noura Alharbi', 'Noura Alharbi Sr']), ['Noura Alharbi', 'Noura Alharbi Sr'], 'clean: a name with one more word is another entry');
eq(C([{ toString: () => '0893' }, ['0893'], 0893]), [], 'clean: an object or a list that only prints like an entry is not an entry');

// ---- which part of a message is the other side ----
const side = (raw, isOut) => S.smsMineSide(raw, isOut);
const OUT1 = 'حوالة صادرة\nمن:1843\nمبلغ:SR 4000\nإلى:0893;نورة الحربي';
eq(side(OUT1, true), '0893;نورة الحربي', 'side: money out reads what follows «إلى»');
eq(side(OUT1, false), '1843', 'side: money in reads what follows «من» (the account the money left)');
const IN1 = 'حوالة داخلية واردة بـSR 100\nلـ1843\nمن2342;نورة الحربي';
eq(side(IN1, false), '2342;نورة الحربي', 'side: a deposit reads what follows «من», with the digits right after it');
eq(side(IN1, true), '1843', 'side: «لـ» is the money-out marker (the account it went to)');
eq(side('Outward Internal transfer\nAmount:30SR\nTo: 1234', true), '1234', 'side: «To:» on its own line');
eq(side('Outward Internal transfer\nAmount:30SR\nTo: 1234', false), '', 'side: a message with no «from» has no sender side');
eq(side('Outgoing transfer SAR 400.00 To: Sara Ali on 12/03/2026 using card ending 4417', true), 'Sara Ali', 'side: on one line, the name stops where the next part of the message starts («on»)');
eq(side('Incoming transfer SAR 300.00 from Sara Ali via mobile', false), 'Sara Ali', 'side: on one line, a name stops at «via»');
eq(side('حوالة صادرة بمبلغ 500.00 ريال إلى: محمد بتاريخ 03/12/2026', true), 'محمد', 'side: in Arabic on one line the name stops at «بتاريخ»');
eq(side('حوالة صادرة بمبلغ 500.00 ريال إلى: محمد', true), 'محمد', 'side: a name at the very end of the message');
eq(side('Transfer SAR 50 to 0893 on 12/03/2026', true), '0893', 'side: digits then a date');
eq(side('Transfer SAR 50 to 0893 12/03/2026', true), '0893', 'side: a date written right after the digits ends the side');
eq(side('إلى: ٠٨٩٣', true), '0893', 'side: Arabic-Indic digits are read as digits');
eq(side('Purchase SAR 25 at KAFE card ending 4417', true), '', 'side: a message with no marker has no side');
eq(side('Total: SR 4000 Auto payment Toronto', true), '', 'side: «to» inside another word is no marker');
eq(side('', true), '', 'side: nothing in, nothing out');
eq(side(null, true), '', 'side: not text, nothing out');
eq(side('To: Sara Ali\nTo: 0893', true), 'Sara Ali\n0893', 'side: two markers give both sides, one per line');
eq(side('FROM: Sara Ali', false), 'Sara Ali', 'side: capital letters are fine');
eq(side('المستفيد: نورة الحربي', true), 'نورة الحربي', 'side: «المستفيد» is a money-out marker');
eq(side('المرسل: نورة الحربي', false), 'نورة الحربي', 'side: «المرسل» is a money-in marker');

// ---- digits and words stand alone ----
eq([S.smsMineDigits('0893', 'To: 0893'), S.smsMineDigits('0893', '10893'), S.smsMineDigits('0893', '08931'), S.smsMineDigits('0893', '0893;Name'), S.smsMineDigits('0893', '**0893'), S.smsMineDigits('0893', '')], [true, false, false, true, true, false], 'digits: found as a whole number, never inside a longer one');
eq([S.smsMineWords('sara ali', 'Ali bin Sara'), S.smsMineWords('sara ali', 'Alison Sara'), S.smsMineWords('sara ali', 'sara'), S.smsMineWords('sara ali', '')], [true, false, false, false], 'words: every word of the entry, as whole words, in any order');

// ---- when a message names one of her accounts on the other side ----
const msg = (raw, kind, sub) => ({ kind: kind || 'out', sub: sub || 'transfer', raw: raw, src: 'AlRajhiBank', amt: 4000, ts: 1e12 });
const hit = (list, p) => S.smsMineHit(list, p);
eq(hit(['0893'], msg(OUT1)), '0893', 'hit: the digits of her other account after «إلى»');
eq(hit(['1843'], msg(OUT1)), '', 'hit: the account the message is about (it is in every message of it) never matches money out');
eq(hit(['نورة الحربي'], msg(OUT1)), 'نورة الحربي', 'hit: her name after «إلى»');
eq(hit(['الحربي نورة'], msg(OUT1)), 'الحربي نورة', 'hit: the words of a name in another order');
eq(hit(['نوره الحربي'], msg(OUT1.replace('نورة', 'نوره'))), 'نوره الحربي', 'hit: the same word with ة or ه is the same word');
eq(hit(['نورة العتيبي'], msg(OUT1)), '', 'hit: a person with her first name only is not hers');
eq(hit(['نورة محمد الحربي'], msg(OUT1)), '', 'hit: every word of the entry has to be there');
eq(hit(['نورة الحربي'], msg(OUT1.replace('نورة الحربي', 'نورة بنت سعد الحربي'))), 'نورة الحربي', 'hit: a longer name that holds all the words of the entry matches (a limit she can undo)');
eq(hit(['9999', '0893', 'نورة الحربي'], msg(OUT1)), '0893', 'hit: the first entry of the list that matches is the one named');
eq(hit(['x', 5, null, '0893'], msg(OUT1)), '0893', 'hit: damaged entries in the list are passed over');
eq(hit(['0893'], msg('Transfer SAR 50\nTo: 10893', 'out', 'transfer')), '', 'hit: digits inside a longer number are another account');
eq(hit(['0893'], msg('To: Sara Ali', 'out', 'transfer')), '', 'hit: digits never match a name');
eq(hit(['Sara Ali'], msg('To: SARA ALI', 'out', 'transfer')), 'Sara Ali', 'hit: a Latin name in any case');
eq(hit(['0893'], msg('إلى: ٠٨٩٣', 'out', 'transfer')), '0893', 'hit: Arabic-Indic digits in the message');
eq(hit(['2342'], msg(IN1, 'in', 'deposit')), '2342', 'hit: a deposit from her other account (the digits after «من»)');
eq(hit(['نورة الحربي'], msg(IN1, 'in', 'deposit')), 'نورة الحربي', 'hit: a deposit from her name');
eq(hit(['1843'], msg(IN1, 'in', 'deposit')), '', 'hit: the account that received the deposit never matches a deposit');
eq(hit(['نورة الحربي'], msg(IN1, 'in', 'salary')), '', 'hit: a salary is never read as hers');
eq(hit(['نورة الحربي'], msg(IN1, 'in', 'refund')), '', 'hit: a refund is never read as hers');
eq(hit(['نورة الحربي'], msg(OUT1, 'out', 'purchase')), '', 'hit: a purchase is never read as hers');
eq(hit(['نورة الحربي'], msg(OUT1, 'out', 'bill')), '', 'hit: a bill is never read as hers');
eq(hit(['نورة الحربي'], msg(OUT1, 'out', 'atm')), '', 'hit: a cash withdrawal is never read as hers');
eq(hit(['نورة الحربي'], msg(OUT1, 'own', 'own')), '', 'hit: a move the bank already calls between her accounts has nothing to add');
eq(hit(['نورة الحربي'], msg(OUT1.replace('إلى', 'من'), 'out', 'transfer')), '', 'hit: money out whose name is only on the «من» side does not match');
eq(hit(['نورة الحربي'], msg(IN1.replace('من2342', 'إلى2342'), 'in', 'deposit')), '', 'hit: a deposit whose name is only on the «إلى» side does not match');
eq([hit([], msg(OUT1)), hit(null, msg(OUT1)), hit('0893', msg(OUT1)), hit(undefined, msg(OUT1)), hit({ 0: '0893' }, msg(OUT1))], ['', '', '', '', ''], 'hit: no list, no hit');
eq([hit(['0893'], null), hit(['0893'], {}), hit(['0893'], { kind: 'out', sub: 'transfer' }), hit(['0893'], { kind: 'out', sub: 'transfer', raw: 5 }), hit(['0893'], { kind: 'out', sub: 'transfer', raw: '' })], ['', '', '', '', ''], 'hit: no message or no text, no hit');
eq(hit(['0893'], msg('Transfer SAR 50')), '', 'hit: a transfer with no other side in it is never touched');
const l0 = ['0893', 'نورة الحربي'], m0 = msg(OUT1), lj = JSON.stringify(l0), mj = JSON.stringify(m0);
hit(l0, m0);
eq([JSON.stringify(l0), JSON.stringify(m0)], [lj, mj], 'hit: neither the list nor the message is changed');

// the real messages, parsed first (what the page does): the parser decides the kind, the list decides the rest
const real = (t) => { const p = S.smsParse(t, 1, 2); if (p) p.raw = S.smsNorm(t); return p; };
const rOut = real('حوالة صادرة\nمن:1843\nمبلغ:SR 4000\nإلى:0893;نورة الحربي'), rIn = real('حوالة داخلية واردة بـSR 100\nلـ1843\nمن2342;نورة الحربي'), rOwn = real('حوالة بين حساباتك\nمبلغ:SR 4000\nمن:1843\nالى:0893');
const rStc = real('Outward Internal transfer\nAmount:30SR\nTo: 1234'), rOne = real('حوالة صادرة بمبلغ 500.00 ريال إلى: محمد'), rBuy = real('Purchase SAR 25.00 at KAFE card ending 4417');
eq([rOut.kind + '/' + rOut.sub, rIn.kind + '/' + rIn.sub, rOwn.kind + '/' + rOwn.sub, rStc.kind + '/' + rStc.sub, rOne.kind + '/' + rOne.sub, rBuy.kind + '/' + rBuy.sub], ['out/transfer', 'in/deposit', 'own/own', 'out/transfer', 'out/transfer', 'out/purchase'], 'real: the parser reads the six message shapes as expected');
eq([hit(['0893'], rOut), hit(['نورة الحربي'], rOut), hit(['2342'], rIn), hit(['1234'], rStc)], ['0893', 'نورة الحربي', '2342', '1234'], 'real: her accounts are found in the transfers of the banks');
eq([hit(['1843'], rOut), hit(['1843'], rIn), hit(['0893', 'نورة الحربي'], rOne), hit(['0893'], rOwn), hit(['0893', 'نورة الحربي'], rBuy)], ['', '', '', '', ''], 'real: her main account, another person, a move the bank already knows and a purchase are never hers');

// ---- what is remembered when a message is read as hers ----
const mk = () => ({ kind: 'out', sub: 'transfer', amt: 4000 });
const t1 = mk(); S.smsMineTag(t1);
eq(t1, { kind: 'own', sub: 'own', amt: 4000, mine: ['out', 'transfer'] }, 'tag: a transfer out becomes a move between her accounts and remembers what it was');
S.smsMineUntag(t1);
eq(t1, mk(), 'untag: back to the plain transfer it was, with no mark left');
const t2 = { kind: 'in', sub: 'deposit', amt: 100 }; S.smsMineTag(t2);
eq(t2, { kind: 'own', sub: 'own', amt: 100, mine: ['in', 'deposit'] }, 'tag: a deposit too');
S.smsMineUntag(t2);
eq(t2, { kind: 'in', sub: 'deposit', amt: 100 }, 'untag: a deposit goes back to a deposit');
const own0 = { kind: 'own', sub: 'own', amt: 5 }; S.smsMineUntag(own0);
eq(own0, { kind: 'own', sub: 'own', amt: 5 }, 'untag: a move the bank called between her accounts stays as it is');
const bad1 = { kind: 'own', sub: 'own', mine: ['out', 'x'] }, bad2 = { kind: 'own', sub: 'own', mine: 'out' }, bad3 = { kind: 'own', sub: 'own', mine: ['in', 'transfer'] }, bad4 = { kind: 'own', sub: 'own', mine: ['<img onerror=alert(1)>', 'x'] };
[bad1, bad2, bad3, bad4].forEach((x) => S.smsMineUntag(x));
eq([bad1, bad2, bad3, bad4], [{ kind: 'own', sub: 'own' }, { kind: 'own', sub: 'own' }, { kind: 'own', sub: 'own' }, { kind: 'own', sub: 'own' }], 'untag: a damaged mark is dropped and nothing from it reaches the message');
eq([S.smsMineOk(['out', 'transfer']), S.smsMineOk(['in', 'deposit']), S.smsMineOk(['in', 'transfer']), S.smsMineOk(['out', 'purchase']), S.smsMineOk(['out']), S.smsMineOk(['out', 'transfer', 'x']), S.smsMineOk('out,transfer'), S.smsMineOk(null), S.smsMineOk(undefined), S.smsMineOk({ 0: 'out', 1: 'transfer', length: 2 })], [true, true, false, false, false, false, false, false, false, false], 'ok: only the two pairs that can be read as hers');

// ---- what the saved log accepts ----
const log = (p, o) => Object.assign({ n: 'تحويل بين حساباتك', k: 'x', y: 2026, m: 12, a: 4000, t: 'skip', p: Object.assign({ h: 'h1', ts: 1e12, amt: 4000, kind: 'own', sub: 'own' }, p) }, o);
eq(S.smsAutoOk(log({ mine: ['out', 'transfer'] })), true, 'log: a message read as hers, with what it was, is a good entry');
eq(S.smsAutoOk(log({ mine: ['in', 'deposit'] })), true, 'log: so is a deposit');
eq(S.smsAutoOk(log({})), true, 'log: a move the bank called between her accounts is still a good entry');
eq(S.smsAutoOk(log({ mine: ['out', 'purchase'] })), false, 'log: a mark that is not one of the two pairs is refused');
eq(S.smsAutoOk(log({ mine: 'out' })), false, 'log: a mark that is not a list is refused');
eq(S.smsAutoOk(log({ mine: [] })), false, 'log: an empty mark is refused');
eq(S.smsAutoOk(log({ kind: 'out', sub: 'transfer', mine: ['out', 'transfer'] })), false, 'log: a mark on a message that is not hers is refused');
eq(S.smsAutoOk(log({ kind: 'out', sub: 'transfer' })), true, 'log: the plain transfer is still a good entry');
eq(S.smsAutoOk(log({ mine: ['out', 'transfer'] }, { t: 'new' })), false, 'log: a message read as hers is never an added expense');
eq(S.smsAutoOk(log({ mine: ['in', 'deposit'] }, { t: 'inc' })), false, 'log: nor an added income');

// ---- the words and marks the matching stands on, written out one by one (a word dropped from the code shows here) ----
// what she may write: the separators inside digits, the edges of the sizes
for (const [sep, nm] of [[' ', 'spaces'], ['*', 'stars'], ['•', 'bullets'], ['·', 'middle dots'], ['-', 'dashes'], ['_', 'underscores'], ['.', 'dots']]) {
  eq(P('1234' + sep + '5678'), { ok: true, t: 'd', d: '12345678', e: '1234' + sep + '5678' }, 'parse: ' + nm + ' inside digits are left out of the digits');
}
eq([P('1234').ok, P('12345').ok, P('1'.repeat(23)).ok, P('1'.repeat(24)).ok], [true, true, true, true], 'parse: 4 to 24 digits are fine at both edges');
eq(P('Al Ba').ok, true, 'parse: words of two letters are fine');
eq(P('Noura\nAlharbi').e, 'Noura Alharbi', 'parse: a line break inside a name is a space');
eq(P('Noura\u00a0\u00a0Alharbi\t').e, 'Noura Alharbi', 'parse: a hard space and a tab are spaces too');
eq(C([' 0893 ', '  Noura    Alharbi  ', '٠٨٩٤']), ['0893', 'Noura Alharbi', '0894'], 'clean: each entry is kept as it is cleaned, not as it was written');
eq([P('ab ' + 'c'.repeat(37)).ok, P('ab ' + 'c'.repeat(38)).why], [true, 'long'], 'parse: 40 letters are fine, 41 are too long');
eq([P('SA03' + '0'.repeat(10)).why, P('SA03' + '0'.repeat(11)).ok, P('SA03' + '0'.repeat(30)).ok, P('SA03' + '0'.repeat(31)).why], ['one', true, true, 'one'], 'parse: an IBAN stands alone with 11 to 30 characters after its first four');
eq(P('1a03' + '0'.repeat(11)).why, 'one', 'parse: an IBAN starts with two letters');
eq(P('SA03' + '0'.repeat(11)).e, 'SA03' + '0'.repeat(11), 'parse: an IBAN is kept as written');
// the marks: every word that opens the other side, one by one
for (const [w, t] of [['الى', 'الى: 0893'], ['إلى', 'إلى: 0893'], ['لـ', 'لـ0893'], ['لحساب', 'لحساب 0893'], ['المستفيد', 'المستفيد: 0893'], ['المستلم', 'المستلم: 0893'], ['to', 'To: 0893'], ['beneficiary', 'Beneficiary: 0893'], ['recipient', 'Recipient: 0893'], ['payee', 'Payee: 0893']]) {
  eq([side(t, true), side(t, false)], ['0893', ''], 'side: «' + w + '» opens the side of money out, and only of money out');
}
for (const [w, t] of [['من', 'من: 0893'], ['from', 'From: 0893'], ['المرسل', 'المرسل: 0893'], ['sender', 'Sender: 0893']]) {
  eq([side(t, false), side(t, true)], ['0893', ''], 'side: «' + w + '» opens the side of money in, and only of money in');
}
eq(side('To： 0893', true), '0893', 'side: a wide colon after the marker is skipped');
eq(side('Total To:0893', true), '0893', 'side: a colon right after the marker, no space');
// the cut: every word that ends the other side, one by one (a marker word is tried on the other direction)
for (const w of ['by', 'on', 'using', 'via', 'with', 'date', 'card', 'ending', 'at', 'from', 'in', 'your', 'amount', 'balance', 'remaining', 'available', 'sar', 'sr',
  'في', 'بـ', 'بواسطة', 'بتاريخ', 'بطاقة', 'بالبطاقة', 'ببطاقة', 'باستخدام', 'بمبلغ', 'مبلغ', 'الرصيد', 'رصيد', 'ريال', 'لحسابك', 'حسابك']) {
  eq(side('To: Sara Ali ' + w + ' 4417', true), 'Sara Ali', 'cut: «' + w + '» ends the side');
}
for (const w of ['to', 'إلى', 'الى', 'لحساب']) {
  eq(side('From: Sara Ali ' + w + ' 4417', false), 'Sara Ali', 'cut: «' + w + '» ends the side of money in');
}
eq(side('To: Sara Ali ON 12/03/2026', true), 'Sara Ali', 'cut: capital letters end the side too');
eq(side('To: Sara Ali on: 4417', true), 'Sara Ali', 'cut: a cut word followed by a colon');
eq(side('To: Sara Ali on', true), 'Sara Ali', 'cut: a cut word at the very end');
eq(side('To: 0893 12-03-2026', true), '0893', 'cut: a date with dashes ends the side');
eq(side('To: 0893 12/03/2026', true), '0893', 'cut: a date with slashes ends the side');
for (const n of ['Sara Atheer Ali', 'Sara Inas Ali', 'Sara Onaizah Ali', 'Sara Byan Ali', 'Sara Withers Ali', 'Sara Dates Ali', 'Ali bin Amin', 'Sara Sarah', 'عبدالله فيصل العتيبي', 'سارة بدر']) {
  eq(side('To: ' + n, true), n, 'cut: a name that only starts or ends like a cut word is not cut (' + n + ')');
}
// the matching on the things above
eq(hit({ 0: '0893', length: 1 }, msg(OUT1)), '', 'hit: an object that looks like a list is not a list');
eq([hit(['0893'], msg('To: 0893', 'in', 'transfer')), hit(['0893'], msg('From: 0893', 'out', 'deposit'))], ['', ''], 'hit: only a transfer out and a deposit in, never the other way round');
eq(hit(['0893'], msg('To: 0893\nFrom: 1843', 'out', 'transfer')), '0893', 'hit: the other side of money out, with the account it left written under it');
eq(hit(['1843'], msg('To: 0893\nFrom: 1843', 'out', 'transfer')), '', 'hit: the account it left is not looked at for money out');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
