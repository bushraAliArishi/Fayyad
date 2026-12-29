// Unit tests for the bank-message parser in assets/www/sms.js (pure functions, no DOM).
// The samples are modelled on public examples (the SNB one comes from a third-party site) and on common Saudi bank wording.
// They are NOT verified copies of her bank's real messages; the paste box in Settings is how she checks her own.
const S = require('../assets/www/sms.js');
let pass = 0, fail = 0;
function eq(a, b, m) { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m + '\n   got:  ' + JSON.stringify(a) + '\n   want: ' + JSON.stringify(b)); } }
const NOW = new Date('2026-12-03T12:00:00+03:00').getTime();
const P = (t, ts) => { const r = S.smsParse(t, ts || NOW - 1000, NOW); return r ? { kind: r.kind, sub: r.sub, amt: r.amt, cur: r.cur, mer: r.mer, card: r.card } : null; };

// ---- English, single line ----
eq(P('POS Purchase Amount 62.50 SAR At Panda By Credit Card **1234 (Apple Pay) On 12/10/26 18:30 Remaining limit 5000.00 SAR'),
  { kind: 'out', sub: 'purchase', amt: 62.5, cur: 'SAR', mer: 'Panda', card: '1234' }, 'SNB single line: amount, merchant, card; limit is not the amount');
eq(P('Purchase of SAR 30.88 on card ending 4417 at CARREFOUR'),
  { kind: 'out', sub: 'purchase', amt: 30.88, cur: 'SAR', mer: 'CARREFOUR', card: '4417' }, 'Al Rajhi-style one line');
eq(P('Online Purchase\nAmount: SAR 1,299.00\nCard: xxxx5566\nMerchant: JARIR BOOKSTORE\nDate: 2026-12-03 11:05\nAvailable Balance SAR 8,400.12'),
  { kind: 'out', sub: 'purchase', amt: 1299, cur: 'SAR', mer: 'JARIR BOOKSTORE', card: '5566' }, 'key:value lines, thousands separator, balance ignored');
eq(P('Your available balance is SAR 5,000.00. Purchase SAR 45.00 at STARBUCKS on card 9876'),
  { kind: 'out', sub: 'purchase', amt: 45, cur: 'SAR', mer: 'STARBUCKS', card: '9876' }, 'balance sentence first, real amount second');
eq(P('You paid SAR 25.00 to HungerStation using mada Pay'), { kind: 'out', sub: 'purchase', amt: 25, cur: 'SAR', mer: 'HungerStation', card: '' }, 'wallet payment "paid ... to"');
eq(P('ATM Withdrawal\nAmount: SAR 500.00\nCard: **4417'), { kind: 'out', sub: 'atm', amt: 500, cur: 'SAR', mer: '', card: '4417' }, 'ATM withdrawal');
eq(P('Outgoing Transfer SAR 1,500.00 To: Ahmed Ali'), { kind: 'out', sub: 'transfer', amt: 1500, cur: 'SAR', mer: 'Ahmed Ali', card: '' }, 'outgoing transfer');
eq(P('Salary credited to your account SAR 7,650.00 from AMAMI'), { kind: 'in', sub: 'salary', amt: 7650, cur: 'SAR', mer: 'AMAMI', card: '' }, 'salary deposit');
eq(P('Incoming transfer SAR 300.00 from Sara'), { kind: 'in', sub: 'deposit', amt: 300, cur: 'SAR', mer: 'Sara', card: '' }, 'incoming transfer');
eq(P('Refund SAR 120.00 from NOON to card ending 4417'), { kind: 'in', sub: 'refund', amt: 120, cur: 'SAR', mer: 'NOON', card: '4417' }, 'refund counts as money in');
eq(P('Purchase USD 12.99 at NETFLIX.COM card ending 4417'), { kind: 'out', sub: 'purchase', amt: 12.99, cur: 'USD', mer: 'NETFLIX.COM', card: '4417' }, 'foreign currency is reported as such');

// ---- Arabic ----
eq(P('شراء عبر نقاط البيع\nبطاقة: 1234 ; مدى\nمن: STARBUCKS\nمبلغ: SAR 25.00\nفي: 03-12-26 14:20'),
  { kind: 'out', sub: 'purchase', amt: 25, cur: 'SAR', mer: 'STARBUCKS', card: '1234' }, 'Arabic multi-line key:value');
eq(P('شراء انترنت\nبـSAR 29.99\nمن Netflix\nبطاقة:*1234\nفي 11/12/26 10:11'),
  { kind: 'out', sub: 'purchase', amt: 29.99, cur: 'SAR', mer: 'Netflix', card: '1234' }, 'Arabic with currency right before the number and "من X" without a colon');
eq(P('تمت عملية شراء بمبلغ 45.00 ريال لدى كارفور بالبطاقة 1234'), { kind: 'out', sub: 'purchase', amt: 45, cur: 'SAR', mer: 'كارفور', card: '1234' }, 'Arabic sentence style');
eq(P('شراء نقاط بيع\nمبلغ: 62.50 SAR\nلدى: Panda\nبطاقة: **1234\nفي: 12/10/26 18:30\nالرصيد المتبقي: 5000.00 SAR'),
  { kind: 'out', sub: 'purchase', amt: 62.5, cur: 'SAR', mer: 'Panda', card: '1234' }, 'Arabic SNB-like, remaining balance ignored');
eq(P('شراء: ٤٥٫٥٠ ريال لدى: مطعم البيك بطاقة: ١٢٣٤'), { kind: 'out', sub: 'purchase', amt: 45.5, cur: 'SAR', mer: 'مطعم البيك', card: '1234' }, 'Arabic-Indic digits and decimal mark');
eq(P('تم خصم 25.00 ريال من محفظتك لدى HungerStation'), { kind: 'out', sub: 'purchase', amt: 25, cur: 'SAR', mer: 'HungerStation', card: '' }, 'wallet debit wording');
eq(P('سحب نقدي\nمبلغ: SAR 300.00\nبطاقة: 4417'), { kind: 'out', sub: 'atm', amt: 300, cur: 'SAR', mer: '', card: '4417' }, 'Arabic ATM');
eq(P('سداد فاتورة STC بمبلغ 120.00 ريال'), { kind: 'out', sub: 'bill', amt: 120, cur: 'SAR', mer: '', card: '' }, 'SADAD bill');
eq(P('حوالة صادرة بمبلغ 500.00 ريال إلى: محمد'), { kind: 'out', sub: 'transfer', amt: 500, cur: 'SAR', mer: 'محمد', card: '' }, 'Arabic outgoing transfer');
eq(P('حوالة واردة بمبلغ 7650.00 ريال من: AMAMI'), { kind: 'in', sub: 'deposit', amt: 7650, cur: 'SAR', mer: 'AMAMI', card: '' }, 'Arabic incoming transfer');
eq(P('إيداع راتب 7,650.00 ريال'), { kind: 'in', sub: 'salary', amt: 7650, cur: 'SAR', mer: '', card: '' }, 'Arabic salary');
eq(P('استرداد مبلغ 60.00 ريال من متجر نون'), { kind: 'in', sub: 'refund', amt: 60, cur: 'SAR', mer: 'نون', card: '' }, 'Arabic refund');

// ---- things that must NOT become transactions ----
eq(P('Your OTP is 123456 for purchase of SAR 250.00 at AMAZON. Do not share it.'), null, 'OTP message ignored even though it has an amount');
eq(P('رمز التحقق 4455 لعملية شراء بمبلغ 250 ريال. لا تشارك الرمز'), null, 'Arabic OTP ignored');
eq(P('Purchase declined SAR 90.00 at ZARA. Insufficient funds'), null, 'declined purchase ignored');
eq(P('تم رفض عملية الشراء بمبلغ 90 ريال لعدم كفاية الرصيد'), null, 'Arabic declined ignored');
eq(P('احصل على خصم 20% على مشترياتك من جرير هذا الأسبوع'), null, 'promotion ignored');
eq(P('Your account balance is SAR 5,000.00 as of 12/10/26'), null, 'balance-only message ignored');
eq(P('مرحبا بك في خدمة الرسائل'), null, 'plain greeting ignored');
eq(P('Hi'), null, 'too short');

// ---- date handling ----
eq(S.smsDate('On 12/10/26 18:30') === new Date(2026, 9, 12, 18, 30).getTime(), true, 'date in text is read day-first');
eq(S.smsDate('Date: 2026-12-03 11:05') === new Date(2026, 11, 3, 11, 5).getTime(), true, 'ISO date with time');
eq(S.smsDate('في 1446/06/12'), null, 'Hijri date is not used');
eq(S.smsDate('no date here'), null, 'no date');
const fut = S.smsParse('Purchase SAR 10.00 at X On 01/01/2030', 0, NOW);
eq(Math.abs(fut.ts - NOW) < 1000, true, 'a date far in the future falls back to now');
const paste = S.smsParse('Purchase SAR 10.00 at STARBUCKS card 1234 On 02/12/26 09:00', 0, NOW);
eq(paste.ts === new Date(2026, 11, 2, 9, 0).getTime(), true, 'pasted message uses the date inside the text');
const inbox = S.smsParse('Purchase SAR 10.00 at STARBUCKS card 1234 On 02/12/26 09:00', NOW - 5000, NOW);
eq(inbox.ts, NOW - 5000, 'inbox message uses the received time');

// ---- her real Al Rajhi messages (she pasted these on 22 December 2026; the exact wording and layout are hers) ----
const PT = (t, now) => { const r = S.smsParse(t, 0, now || NOW); return r ? { kind: r.kind, sub: r.sub, amt: r.amt, cur: r.cur, mer: r.mer, card: r.card, ts: r.ts } : null; };
const at = (y, m, d, h, mi) => new Date(y, m - 1, d, h, mi).getTime();
const R = {
  borrow: 'حوالة داخلية واردة بـSR 100\nلـ1843\nمن2342;عبدالعزيز عريشي\n26/11/26 15:10',
  loan: 'قسط شركة تمويلية\nمبلغ: SAR 696.67\nمن: 1843\n26/11/26 09:36',
  dad: 'حوالة داخلية واردة بـSR 200\nلـ1843\nمن3176;علي محمد عريشي\n26/11/24 06:59',
  tabby: 'بطاقة ائتمانية استرداد مبلغ\nبطاقة: 0868; فيزا\nمبلغ: 8.72 SAR\nالتاجر: TABBY\nفي: 22/11/26 10:31',
  salary: 'حوالة محلية واردة بـSR 8012.50\nلـ1843\nمن0978;First Imami Co Business Services\n26/11/3 09:01',
  own: 'حوالة بين حساباتك\nمبلغ:SR 4000\nمن:1843\nالى:0893\n26/11/3 09:05'
};
eq(PT(R.borrow), { kind: 'in', sub: 'deposit', amt: 100, cur: 'SAR', mer: 'عبدالعزيز عريشي', card: '', ts: at(2026, 11, 26, 15, 10) }, 'real: money in from a person (the name after the account digits is kept, day/month/year)');
eq(PT(R.loan), { kind: 'out', sub: 'inst', amt: 696.67, cur: 'SAR', mer: 'قسط شركة تمويلية', card: '', ts: at(2026, 11, 26, 9, 36) }, 'real: a loan instalment is money out (it used to be ignored)');
eq(PT(R.dad), { kind: 'in', sub: 'deposit', amt: 200, cur: 'SAR', mer: 'علي محمد عريشي', card: '', ts: at(2026, 11, 24, 6, 59) }, 'real: money in from Dad, date written year/month/day');
eq(PT(R.tabby), { kind: 'in', sub: 'refund', amt: 8.72, cur: 'SAR', mer: 'TABBY', card: '0868', ts: at(2026, 11, 22, 10, 31) }, 'real: a Tabby instalment refund on the credit card');
eq(PT(R.salary), { kind: 'in', sub: 'deposit', amt: 8012.5, cur: 'SAR', mer: 'First Imami Co Business Services', card: '', ts: at(2026, 11, 3, 9, 1) }, 'real: the salary deposit, 3 November written 26/11/3 (year/month/day)');
eq(PT(R.own), { kind: 'own', sub: 'own', amt: 4000, cur: 'SAR', mer: '', card: '', ts: at(2026, 11, 3, 9, 5) }, 'real: a move between her own accounts is its own kind');
eq(P("We've received your payment of SAR 94.55"), { kind: 'out', sub: 'inst', amt: 94.55, cur: 'SAR', mer: '', card: '' }, 'Tabby: "we received your payment" is money she paid, not money in');
eq(P('تأكيد استلام دفعتك بقيمة SAR 94.55'), { kind: 'out', sub: 'inst', amt: 94.55, cur: 'SAR', mer: '', card: '' }, 'the same confirmation in Arabic');
eq(P('Outward Internal transfer\nAmount:30SR\nTo: 1234'), { kind: 'out', sub: 'transfer', amt: 30, cur: 'SAR', mer: '', card: '' }, 'STC Bank: outward internal transfer');
eq(P('شراء عبر Samsung Wallet\nمبلغ: ريال سعودي 30\nمن: STARBUCKS'), { kind: 'out', sub: 'purchase', amt: 30, cur: 'SAR', mer: 'STARBUCKS', card: '' }, 'alinma: Samsung Wallet purchase, amount written "ريال سعودي 30"');
eq(P('تم رفض العملية: الرصيد غير كاف. العملية: شراء\nمبلغ: SAR 30'), null, 'a declined operation is not money that moved');
// a salary deposit is only told apart from other money in by her link (the bank says "حوالة محلية واردة"): the parser never calls it salary by itself
eq(PT(R.salary).sub === 'deposit', true, 'the salary is a plain deposit for the parser: the app knows it from the salary amount or from her link');
// the date numbers of one message: day/month/year when the first number is the day, year/month/day when it is the year, never in the future, never a Hijri year
eq(S.smsDate('26/11/26 15:10', NOW) === at(2026, 11, 26, 15, 10), true, 'date 26/11/26 is day/month/year');
eq(S.smsDate('26/11/3 09:01', NOW) === at(2026, 11, 3, 9, 1), true, 'date 26/11/3 is year/month/day');
eq(S.smsDate('26/11/24 06:59', NOW) === at(2026, 11, 24, 6, 59), true, 'date 26/11/24 is year/month/day');
eq(S.smsDate('22/11/26 10:31', NOW) === at(2026, 11, 22, 10, 31), true, 'date 22/11/26 is day/month/year');

// ---- splitting pasted text ----
eq(S.smsSplit('Purchase SAR 10.00 at A card 1\n\nPurchase SAR 20.00 at B card 2').length, 2, 'two messages separated by a blank line');
eq(S.smsSplit('Purchase SAR 10.00 at A card 1234\nPurchase SAR 20.00 at B card 5678').length, 2, 'two single-line messages, one per line');
eq(S.smsSplit('شراء عبر نقاط البيع\nبطاقة: 1234\nمن: STARBUCKS\nمبلغ: SAR 25.00').length, 1, 'one multi-line message stays one');

// ---- helpers ----
eq(S.smsKey('  Starbucks #12 '), 'starbucks12', 'merchant key');
eq(S.smsKey('مطعم البيك'), 'مطعمالبيك', 'Arabic merchant key');
eq(S.smsGroupGuess('STARBUCKS', 'purchase'), [1, 'food'], 'group guess: coffee shop -> food');
eq(S.smsGroupGuess('NETFLIX.COM', 'purchase'), [1, 'subs'], 'group guess: streaming -> subscriptions');
eq(S.smsGroupGuess('', 'bill'), [0, 'bills'], 'group guess: bill -> bills as an obligation');
eq(S.smsGroupGuess('XYZ', 'purchase'), [1, 'other'], 'group guess: unknown -> other');
eq(S.smsHash('a') !== S.smsHash('b') && S.smsHash('a') === S.smsHash('a'), true, 'hash is stable and differs');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
